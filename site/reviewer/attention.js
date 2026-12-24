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
