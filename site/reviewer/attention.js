// Where people look on a web page, from published eye tracking. No page code here, so it can be tested.
//
// Glance (first 1, 3 or 7 seconds): measured from UEyes, 495 web page screenshots looked at by 62 viewers (CC BY 4.0).
// The position prior is the mean fixation map; at 3 and 7 seconds a screenshot's own contrast, edges, brightness and colour
// improve it (tested on pages the model had not seen: research/reviewer/content.py). Data in attention-data.js.
//
// Whole visit (a task, scrolling). By depth, Nielsen Norman Group's published shares, 120+ people, 1920x1080:
//   57% of viewing time above the fold, 17% in the second screenful, 7% in the third (81% in three), 26% below the second.
// Across the page, 89 students' fixations while searching the open web on 1920x1080 screens (Salem et al., doi 10.6084/m9.figshare.35051584.v1, 1.04 million fixations, 110 hours,
// research/datasets/gaze): by tenths of the screen's width, left to right, .03 .08 .19 .19 .18 .14 .11 .06 .01 .01, so 67% on the left half and 3% on the leftmost 192 px,
// with the most in the content column. This replaces NN/g's published 80% on the left half and 6% on the leftmost 192 px, which three free-viewing sets (UEyes 63.5%,
// FiWI 66.1%, WebSaliency 71.1%) and two browsing studies (students 66.5%, ETTAC 59 to 61%) do not reproduce on pages in general; only Google result pages reach it (82%).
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
// UEyes (above) is 7 seconds of looking at one screenful, so past 7 seconds the page has to scroll. How far, from AdSERP (Latifzadeh, Gwizdka and Leiva, SIGIR 2025,
// zenodo 15236546, CC BY 4.0): 47 people shopping on 2,775 Google results pages with their gaze and scrolling logged. For viewers still looking at T seconds, the furthest
// the window had been scrolled by then, in px, at the 10th, 30th, 50th, 70th and 90th percentile of viewers (research/reviewer/adserp_scroll_quantiles.py, 2,329 viewers at 5 s down
// to 149 at 45 s). Between the measured times the line is straight. Past 45 s the five lines' average rate over 30 to 45 s (11.7 px a second) is carried on, a guess: only 11 viewers
// were still looking at 60 s, so 60 s and 2 minutes are estimates and the slider says so. Everyone is treated alike for the heat: it is the average over the five percentiles, so it
// spreads over a slow scroller's page and a fast one's.
//
// What it was checked against, and what it was not: research/reviewer/long_validate.mjs compares the share of looking above each depth with AdSERP's own gaze. This
// is the same data that gave the scroll, though not the same measurement, so it checks the shape and not whether portfolios are read like results pages: they are
// not, and nobody has measured how a hiring manager scrolls one. Two things were tried and rejected on that check. Milisavljevic et al. 2021 (doi
// 10.3389/fpsyg.2021.554595, 139 people freely viewing 18 long pages 5,000 to 19,230 px tall, Table 4): about 310, 506, 514 and 556 px in each of the first four 5-second
// bins (35.2 px per degree), 111 px a second after, which put the eye 17 to 25 points too deep at 20 to 30 s. And moving the looking toward the middle of the window once
// people scroll (the AdSERP and students' gaze relative to the window): it made the fit worse, because the page-level looking stays high on the page.
//
// How long a review lasts is set by what reviewers report: 55 seconds on average for a portfolio and cover letter (Presentum, 16 hiring managers, 243 applications),
// under 50 seconds a decision (Vasilev, same kind of study, 1,700 timed reviews), one to two minutes, 65% under four minutes the first time (UXfolio 2026).

export const LONG_WINDOWS = [15, 30, 60, 120];
const SCROLL_TIMES = [0, 5, 10, 15, 20, 30, 45];
/** Depth scrolled (px) at SCROLL_TIMES, by percentile of viewers still looking at that time. */
const SCROLL = {
  0.1: [0, 0, 0, 0, 0, 300, 500.1],
  0.3: [0, 0, 0, 200, 400.1, 700.1, 940.1],
  0.5: [0, 0, 200, 500.1, 700.1, 1100.2, 1300.2],
  0.7: [0, 100, 500.1, 800.1, 1100.2, 1400.2, 1535.2],
  0.9: [0, 400.1, 950.1, 1312, 1573.5, 1796.3, 1900.3],
};
/**
 * The share of the time after the first 7 seconds that people look at the top screen again, whatever they have scrolled to: they go back over what they passed. Fitted to AdSERP
 * (research/reviewer/long_validate.mjs): of 0 to 0.55 tried, 0.25 to 0.35 gave the smallest error against its gaze at 10, 20, 30 and 45 s (1.7 to 1.8 points against 4.5 with none), and at 60 s
 * it puts 56% of the looking in the first screen of a long page where Nielsen Norman Group measured 57% above the fold over whole visits (their visits average longer pages and times). One
 * fitted number, on results pages.
 */
export const HOME = 0.3;
/** The percentiles of viewers there are scroll lines for: 0.1 scrolls least, 0.9 most. */
export const SPEEDS = [0.1, 0.3, 0.5, 0.7, 0.9];
/** After 45 s, px a second: what the five lines averaged between 30 and 45 s. The same for all, so a faster viewer stays ahead of a slower one. */
const LATE_RATE = SPEEDS.reduce((a, q) => a + (SCROLL[q].at(-1) - SCROLL[q].at(-2)) / (SCROLL_TIMES.at(-1) - SCROLL_TIMES.at(-2)), 0) / SPEEDS.length;

/** How far the page has moved after `t` seconds, in px, for the viewer at percentile `q` of the speeds (a viewer who reaches the bottom stops there: see reachedDepth). */
export function scrolled(t, q = 0.5) {
  const px = SCROLL[q];
  if (!px) throw new Error(`no scroll line for percentile ${q}`);
  if (t <= 0) return 0;
  for (let i = 1; i < SCROLL_TIMES.length; i++) if (t <= SCROLL_TIMES[i]) return px[i - 1] + ((px[i] - px[i - 1]) * (t - SCROLL_TIMES[i - 1])) / (SCROLL_TIMES[i] - SCROLL_TIMES[i - 1]);
  return px.at(-1) + LATE_RATE * (t - SCROLL_TIMES.at(-1));
}

/** The seconds until the page has moved far enough for something whose bottom edge is `y` px down to be on screen, or null if that takes over 4 minutes. */
export function secondsToReach(y, q = 0.5) {
  if (y <= SCREEN.height) return 0;
  let lo = 0, hi = 240;
  if (scrolled(hi, q) + SCREEN.height < y) return null;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (scrolled(mid, q) + SCREEN.height < y) lo = mid; else hi = mid; }
  return hi;
}

/** The depth in px below which a viewer has not yet seen anything after `seconds`, on a page `height` px tall at 1920 wide. */
export const reachedDepth = (seconds, height, q = 0.5) => Math.min(height, scrolled(seconds, q) + SCREEN.height);

/**
 * Share of looking per cell over a whole page of `height` px (1920 wide; rows as tall as the glance maps', 54 px) in the first `seconds`, for seconds over 7.
 * The first 7 seconds are the glance on the first screen. After that the screen moves down the page at the measured scroll speed and each second adds one
 * screenful's map at the place it has reached, until it hits the bottom of the page, where it stays. screenAt(offset) is a screenful's density (rows x
 * columns, summing to 1) for the screen starting `offset` px down: the glance map read through that screenful's own contrast and edges, or position alone.
 * speeds: the percentiles of scroll speed to average over (all five by default).
 */
export function pageDensity(seconds, height, screenAt = () => positionDensity(7), { speeds = SPEEDS, home = HOME } = {}) {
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
  const w = 1 / speeds.length;
  for (const q of speeds) {
    add(screenAt(0), 0, Math.min(seconds, 7) * w);
    for (let t = 7; t < seconds; t++) {
      const dt = Math.min(1, seconds - t), offset = Math.min(last, scrolled(t + dt / 2, q));
      add(screenAt(offset), offset, dt * w * (1 - home));
      if (home) add(screenAt(0), 0, dt * w * home);   // back at the top of the page: people look again at what they passed
    }
  }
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
const COLUMNS = [.03, .08, .19, .19, .18, .14, .11, .06, .01, .01].map((m, i) => [i * 192, (i + 1) * 192, m]);
const left = (x) => COLUMNS.reduce((a, [lo, hi, m]) => a + (x > lo ? m * (Math.min(x, hi) - lo) / (hi - lo) : 0), 0);

/** Share of a whole visit's looking inside a rectangle in px (x0, y0, x1, y1) on a 1920 px wide page `height` px tall. */
export function visitShare([x0, y0, x1, y1], height) {
  const cx = (v) => Math.min(1920, Math.max(0, v)), cy = (v) => Math.min(height, Math.max(0, v));
  return Math.max(0, (above(cy(y1), height) - above(cy(y0), height)) * (left(cx(x1)) - left(cx(x0))));
}

// ---- drawing the heat: what a picture is like, for display only. The scores never read these.

/** The mean luminance (0 black to 1 white) of RGBA pixels, from every 7th pixel. The heat is drawn in brighter colours over a dark picture. */
export function meanLuma(rgba) {
  let sum = 0, n = 0;
  for (let i = 0; i < rgba.length; i += 28) { sum += 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]; n++; }
  return n ? sum / n / 255 : 1;
}

// ---- a reader with a task, and what is printed where
//
// The heat grid above is a model of free viewing (UEyes). A hiring manager going through a portfolio is reading it for information, and a reader with a task keeps to what is
// printed more than a free viewer does. How much more, from the cells of the 32 x 20 grid over the page (research/reviewer/task_lift.py, task-lift.json): the looking in a cell
// against how much of the cell is printed (the share of its pixels with an edge above the page's 70th percentile), for UEyes (free) and for Zheng et al. (ECCV 2018) saliency maps of
// people browsing 200 pages for information. A blank cell is looked at 0.32 times as much as an average cell in the task and 0.42 times in free viewing; a densely printed one
// 2.27 and 1.72 times. TASK is the task's lift over the free one, per bin of presence (pooled to rise with presence): at 0, 1 to 3%, 3 to 6%, 6 to 10%, 10 to 16%, 16 to 25%, over 25% printed.
const TASK = { at: [0.0001, 0.0191, 0.0477, 0.0787, 0.1259, 0.1972, 0.4072], ratio: [0.755, 1.169, 1.169, 1.203, 1.203, 1.203, 1.327] };
/** The multiple a cell's free-viewing heat is taken to for a reader with a task, given the share of it that is printed (0 to 1). */
export function taskRatio(presence) {
  const { at, ratio } = TASK;
  if (presence <= at[0]) return ratio[0];
  for (let i = 1; i < at.length; i++) if (presence <= at[i]) return ratio[i - 1] + ((ratio[i] - ratio[i - 1]) * (presence - at[i - 1])) / (at[i] - at[i - 1]);
  return ratio.at(-1);
}

/**
 * Where the picture has something printed, pixel by pixel, from the pixels of an image already scaled down (see scaleFor): a pixel counts where its edge (the difference of
 * the pixels either side of it) is above the 70th percentile of the non-zero edges of the picture. { w, h, strong (1 where printed), sat (summed-area table, for any box's share) }.
 */
export function strongMap(rgba, w, h) {
  const lum = new Float32Array(w * h), edge = new Float32Array(w * h);
  for (let i = 0, j = 0; j < lum.length; i += 4, j++) lum[j] = 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2];
  let n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, e = Math.hypot(lum[i + 1] - lum[i - 1], lum[i + w] - lum[i - w]); edge[i] = e; if (e > 0) n++; }
  const live = new Float32Array(n); let k = 0;
  for (let i = 0; i < edge.length; i++) if (edge[i] > 0) live[k++] = edge[i];
  live.sort();
  const cut = n ? live[Math.floor(n * 0.7)] : Infinity, W = w + 1, sat = new Uint32Array(W * (h + 1)), strong = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) { const s = edge[y * w + x] >= cut && edge[y * w + x] > 0 ? 1 : 0; strong[y * w + x] = s; row += s; sat[(y + 1) * W + x + 1] = sat[y * W + x + 1] + row; }
  }
  return { w, h, strong, sat };
}
/** The share of a box of the picture (fractions of its width and height) that is printed, 0 to 1. */
export function printedIn(map, x0, y0, x1, y1) {
  const { w, h, sat } = map, W = w + 1;
  const a = Math.max(0, Math.min(w, Math.floor(x0 * w))), b = Math.max(0, Math.min(h, Math.floor(y0 * h))), c = Math.max(a + 1, Math.min(w, Math.ceil(x1 * w))), d = Math.max(b + 1, Math.min(h, Math.ceil(y1 * h)));
  return (sat[d * W + c] - sat[b * W + c] - sat[d * W + a] + sat[b * W + a]) / ((c - a) * (d - b));
}
/** How printed each cell of a rows x cols grid is, when the grid spans the picture from y0 to y1 (fractions of its height). */
export const presenceGrid = (map, rows, cols, y0 = 0, y1 = 1) => Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => printedIn(map, c / cols, y0 + ((y1 - y0) * r) / rows, (c + 1) / cols, y0 + ((y1 - y0) * (r + 1)) / rows)));

/** A grid of looking for free viewing, taken to a reader with a task: each cell times taskRatio(how printed it is), summing to 1 again. */
export function forReader(grid, map, y0 = 0, y1 = 1) {
  const p = presenceGrid(map, grid.length, grid[0].length, y0, y1), g = grid.map((row, r) => row.map((v, c) => v * taskRatio(p[r][c])));
  return unit(g);
}
