// Where people look on a web page, from published eye tracking. No page code here, so it can be tested.
//
// Glance (first 1, 3 or 7 seconds): measured from UEyes, 495 web page screenshots looked at by 62 viewers (CC BY 4.0).
// The position prior is the mean fixation map; at 3 and 7 seconds a screenshot's own contrast, edges, brightness and colour
// improve it (tested on pages the model had not seen: research/reviewer/content.py). Data in attention-data.js.
//
// Whole visit (a task, scrolling): Nielsen Norman Group's published shares by depth and by left/right, 120+ people, 1920x1080:
//   57% of viewing time above the fold, 17% in the second screenful, 7% in the third (81% in three), 26% below the second.
//   80% on the left half, 6% on the leftmost 192 px.
// The tail below the third screenful has no published shape, so it is spread evenly. Depth and left/right are taken as independent.

import { DATA } from "./attention-data.js";

export const { cols: COLS, rows: ROWS } = DATA;
export const GLANCES = [1, 3, 7];
export const SCREEN = { width: 1920, height: 1080 };   // the screen NN/g measured on; the fold is its bottom edge

const sum = (g) => g.reduce((a, row) => a + row.reduce((b, v) => b + v, 0), 0);
const unit = (g) => { const s = sum(g); return g.map((row) => row.map((v) => v / s)); };

/** Share of looking per cell, rows x columns, summing to 1, for a glance of 1, 3 or 7 seconds. Position only. */
export function positionDensity(seconds) {
  const g = DATA.position[String(seconds)];
  if (!g) throw new Error(`no glance of ${seconds} seconds`);
  return unit(g);
}

/** The four numbers per cell the content model reads, from the pixels of an image already scaled down (see scaleFor). */
export function featuresFromPixels(rgba, width, height) {
  const n = width * height, lum = new Float64Array(n), sat = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const r = rgba[i * 4] / 255, g = rgba[i * 4 + 1] / 255, b = rgba[i * 4 + 2] / 255;
    lum[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    sat[i] = Math.max(r, g, b) - Math.min(r, g, b);
  }
  const at = (x, y) => lum[Math.min(height - 1, Math.max(0, y < 0 ? -y - 1 : y)) * width + Math.min(width - 1, Math.max(0, x < 0 ? -x - 1 : x))];   // scipy's "reflect" edge
  const edge = new Float64Array(n);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    // Sobel as scipy.ndimage.sobel: a difference along one axis, smoothed 1-2-1 along the other.
    const gx = (at(x + 1, y - 1) - at(x - 1, y - 1)) + 2 * (at(x + 1, y) - at(x - 1, y)) + (at(x + 1, y + 1) - at(x - 1, y + 1));
    const gy = (at(x - 1, y + 1) - at(x - 1, y - 1)) + 2 * (at(x, y + 1) - at(x, y - 1)) + (at(x + 1, y + 1) - at(x + 1, y - 1));
    edge[y * width + x] = Math.hypot(gx, gy);
  }
  const sorted = Float64Array.from(lum).sort(), median = n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  const ys = Array.from({ length: ROWS + 1 }, (_, i) => Math.trunc((i * height) / ROWS)), xs = Array.from({ length: COLS + 1 }, (_, i) => Math.trunc((i * width) / COLS));
  const out = [];
  for (let r = 0; r < ROWS; r++) {
    const row = [];
    for (let c = 0; c < COLS; c++) {
      let m = 0, m2 = 0, e = 0, s = 0, k = 0;
      for (let y = ys[r]; y < ys[r + 1]; y++) for (let x = xs[c]; x < xs[c + 1]; x++) { const i = y * width + x; m += lum[i]; m2 += lum[i] * lum[i]; e += edge[i]; s += sat[i]; k++; }
      m /= k; const sd = Math.sqrt(Math.max(0, m2 / k - m * m));
      row.push([sd, e / k, Math.abs(m - median), s / k].map((v, i) => (v - DATA.featureMean[i]) / DATA.featureSd[i]));
    }
    out.push(row);
  }
  return out;
}

/** How far to scale an image down before reading its features: whole-number steps toward 640 px wide, as the model was fitted. */
export const scaleFor = (width, height) => { const k = Math.max(1, Math.floor(width / 640)); return { k, width: Math.max(COLS, Math.floor(width / k)), height: Math.max(ROWS, Math.floor(height / k)) }; };

/** Share of looking per cell for a screenshot. At 1 second, or with no features, position alone. */
export function density(seconds, features = null) {
  const model = DATA.content[String(seconds)];
  if (!features || !model) return positionDensity(seconds);
  const w = model.weights, u = [];
  let top = -Infinity;
  for (let r = 0; r < ROWS; r++) { u.push([]); for (let c = 0; c < COLS; c++) { const f = features[r][c], v = model.bias[r][c] + f[0] * w[0] + f[1] * w[1] + f[2] * w[2] + f[3] * w[3]; u[r].push(v); if (v > top) top = v; } }
  return unit(u.map((row) => row.map((v) => Math.exp(v - top))));
}

// ---- longer looks (7 seconds to 2 minutes)
//
// UEyes (above) is 7 seconds of looking at one screenful, so past 7 seconds the page has to scroll. How fast, from Milisavljevic et al. 2021 (doi 10.3389/fpsyg.2021.554595, Frontiers in
// Psychology): 139 people freely viewed 18 real web pages, 1920 px wide and 5,000 to 19,230 px tall, for 60 seconds, with eyes, mouse and scrolling recorded;
// the paper reports the first 20 seconds in 5-second bins (Table 4, free viewing): scrolls per bin 1.50, 2.22, 2.26, 2.33 and the page moved per scroll 5.88,
// 6.48, 6.46 and 6.78 degrees of visual angle. On their screen (24.5 inch, 1920 px, 57 cm away) a degree is 35.2 px, so the page moved about 310, 506, 514 and
// 556 px in those bins, and the authors say the movements settle after about 10 to 15 seconds, so the last rate (111 px a second) is kept after 20 seconds.
// What this is not: those people were mostly psychology students on French blogs and articles, not recruiters on portfolios, and the raw data are not public.
// A recruiter may scroll faster or slower, so the page shows it as an estimate. How long a review lasts is set by what reviewers report: 55 seconds on average
// for a portfolio and cover letter (Presentum, 16 hiring managers, 243 applications), under 50 seconds a decision (Vasilev, same kind of study, 1,700 timed
// reviews), one to two minutes, 65% under four minutes the first time (UXfolio 2026, 100+ hiring decision-makers). So the windows go up to 2 minutes.

export const LONG_WINDOWS = [15, 30, 60, 120];
const DEG_PX = 35.2;
/** Page movement in px in each of the first four 5-second bins of free viewing, then the last rate for ever after. */
const SCROLL_BINS = [1.5 * 5.88, 2.22 * 6.48, 2.26 * 6.46, 2.33 * 6.78].map((deg) => deg * DEG_PX);

/** How far the page has moved after `t` seconds of looking at a long page, in px (a viewer who reaches the bottom stops there: see reachedDepth). */
export function scrolled(t) {
  let px = 0;
  for (let i = 0; i < SCROLL_BINS.length && t > 0; i++, t -= 5) px += SCROLL_BINS[i] * Math.min(1, t / 5);
  return t > 0 ? px + (SCROLL_BINS.at(-1) / 5) * t : px;
}

/** The seconds until the page has moved far enough for something whose bottom edge is `y` px down to be on screen, or null if that takes over 4 minutes. */
export function secondsToReach(y) {
  if (y <= SCREEN.height) return 0;
  let lo = 0, hi = 240;
  if (scrolled(hi) + SCREEN.height < y) return null;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (scrolled(mid) + SCREEN.height < y) lo = mid; else hi = mid; }
  return hi;
}

/** The depth in px below which a viewer has not yet seen anything after `seconds`, on a page `height` px tall at 1920 wide. */
export const reachedDepth = (seconds, height) => Math.min(height, scrolled(seconds) + SCREEN.height);

/**
 * Share of looking per cell over a whole page of `height` px (1920 wide; rows as tall as the glance maps', 54 px) in the first `seconds`, for seconds over 7.
 * The first 7 seconds are the glance on the first screen. After that the screen moves down the page at the measured scroll speed and each second adds one
 * screenful's map at the place it has reached, until it hits the bottom of the page, where it stays. screenAt(offset) is a screenful's density (rows x
 * columns, summing to 1) for the screen starting `offset` px down: the glance map read through that screenful's own contrast and edges, or position alone.
 */
export function pageDensity(seconds, height, screenAt = () => positionDensity(7)) {
  const row = SCREEN.height / ROWS, rows = Math.max(ROWS, Math.ceil(height / row)), last = Math.max(0, height - SCREEN.height);
  const out = Array.from({ length: rows }, () => new Array(COLS).fill(0));
  const add = (grid, offset, weight) => {
    const at = offset / row, lo = Math.floor(at), f = at - lo;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const v = grid[r][c] * weight;
      if (lo + r < rows) out[lo + r][c] += v * (1 - f);
      if (f && lo + r + 1 < rows) out[lo + r + 1][c] += v * f;
    }
  };
  add(screenAt(0), 0, Math.min(seconds, 7));
  for (let t = 7; t < seconds; t++) { const dt = Math.min(1, seconds - t), offset = Math.min(last, scrolled(t + dt / 2)); add(screenAt(offset), offset, dt); }
  return unit(out);
}

/** The share of a grid inside a rectangle given as fractions of the image: x0, y0, x1, y1. */
export function mass(grid, [x0, y0, x1, y1]) {
  const over = (lo, hi, i) => Math.max(0, Math.min(i + 1, hi) - Math.max(i, lo));
  let m = 0, all = 0;
  for (let r = 0; r < ROWS; r++) { const wy = over(y0 * ROWS, y1 * ROWS, r); for (let c = 0; c < COLS; c++) { all += grid[r][c]; if (wy) m += wy * over(x0 * COLS, x1 * COLS, c) * grid[r][c]; } }
  return m / all;
}

/**
 * The chance that a viewer looks inside a region at least once in the first `seconds`: 1 - (1 - share)^k, with k the effective
 * number of independent fixations that fits the viewers best (1.7, 4.5 and 10.6 for 1, 3 and 7 seconds). On pages it was not
 * fitted on, this is off by 7, 12 and 17 percentage points on average, so show it as a range.
 */
export const reach = (share, seconds, content = false) => 1 - (1 - Math.min(1, Math.max(0, share))) ** (content ? DATA.reachContent[String(seconds)].content.k : DATA.reachK[String(seconds)]);
/** Typical error of reach() in percentage points, as a fraction: for any region at 1, 3 and 7 seconds, and for regions that hold something (a heading, a link, a picture). */
export const reachError = (seconds, content = false) => (content ? { 1: 0.08, 3: 0.13, 7: 0.18 } : { 1: 0.07, 3: 0.12, 7: 0.17 })[seconds];

/** The most share of looking a w x h region (fractions of the first screen) can get anywhere on it. */
const bests = new WeakMap();
export function bestShare(grid, w, h) {
  const key = `${Math.round(w * 50)}x${Math.round(h * 50)}`;
  if (!bests.has(grid)) bests.set(grid, new Map());
  const cache = bests.get(grid);
  if (!cache.has(key)) {
    let top = 0;
    for (let y = 0; y <= 1 - h + 1e-9; y += 0.04) for (let x = 0; x <= 1 - w + 1e-9; x += 0.04) top = Math.max(top, mass(grid, [x, y, x + w, y + h]));
    cache.set(key, top);
  }
  return cache.get(key);
}

// ---- a whole visit

const SEGMENTS = [[0, 540, 0.57 * 0.65], [540, 1080, 0.57 * 0.35], [1080, 2160, 0.17], [2160, 3240, 0.07]];
const TAIL = 0.19, FROM = 3240;
/** Share of a whole visit's viewing time above depth y (px at 1920 wide) on a page `height` px tall. */
function above(y, height) {
  const reachable = SEGMENTS.filter(([lo]) => lo < height).map(([lo, hi, m]) => [lo, Math.min(hi, height), m * (Math.min(hi, height) - lo) / (hi - lo)]);
  const tail = height > FROM ? TAIL : 0, total = reachable.reduce((a, [, , m]) => a + m, 0) + tail;
  let got = 0;
  for (const [lo, hi, m] of reachable) if (y > lo) got += m * (Math.min(y, hi) - lo) / (hi - lo);
  if (tail && y > FROM) got += tail * (Math.min(y, height) - FROM) / (height - FROM);
  return got / total;
}
const COLUMNS = [[0, 192, 0.06], [192, 960, 0.74], [960, 1920, 0.20]];
const left = (x) => COLUMNS.reduce((a, [lo, hi, m]) => a + (x > lo ? m * (Math.min(x, hi) - lo) / (hi - lo) : 0), 0);

/** Share of a whole visit's looking inside a rectangle in px (x0, y0, x1, y1) on a 1920 px wide page `height` px tall. */
export function visitShare([x0, y0, x1, y1], height) {
  const cx = (v) => Math.min(1920, Math.max(0, v)), cy = (v) => Math.min(height, Math.max(0, v));
  return Math.max(0, (above(cy(y1), height) - above(cy(y0), height)) * (left(cx(x1)) - left(cx(x0))));
}
