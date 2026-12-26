// One simulated viewer's scan of a page, for "Watch a scan". No page code here, so it can be tested; portfolio-page.js draws it.
//
// What real eyes do, measured (research/reviewer/scan_targets.py, 47 people on 2,434 long result pages, 121 people on web sites, tasks of up to 3 minutes; both give the
// same numbers): a step from one fixation to the next has a median length of 5.6% of the page's width, but the longest tenth are 24% or more. Eyes do not hop between
// far places; they stay in one spot, reading a line or looking over a picture, in short steps (a third of the steps are along a line of text, and one in three of those
// is followed by another), and every few fixations move on to somewhere else. The model does the same:
//   - it moves on to a place chosen from the heat map on the desk, the nearer the likelier (JUMP) and the places it has not been to likelier than those it has (REVISIT);
//   - it then stays: it takes a few short steps (HOLD, longer where the heat is higher), mostly along a line to the right and back to the start of the next line
//     at the end of one (LINE), and keeps to what has something on it (an optional `look(x, y)` that says how much detail the picture has there, 0 to 1);
//   - a fixation lasts about 190 ms (a lognormal, spread 0.52, cut to 100 ms to 1 s) with 40 ms between.
// The numbers are set so that over many scans the steps, the rate, the lengths and the runs along a line match those two sets (research/reviewer/scan_validate.mjs prints
// both side by side; tests/test_scan.mjs holds them). It is a picture of what the map means, not a recording of anyone, and nobody has recorded a person hiring.

export const MEDIAN = 0.19, SPREAD = 0.56, GAP = 0.04;
/** The jump to a new place: a lognormal bump over the distance, in widths of the page, so a near place is likelier than a far one but a far one still happens. */
export const JUMP = { median: 0.05, spread: 1.0 };
/** Fixations in one stay: one, plus a count that grows with the heat there (HOLD.base to HOLD.base + HOLD.heat, as a mean). */
export const HOLD = { base: 1.4, heat: 3.2 };
/** A step within a stay: its length, how often it runs along a line, how often that line goes back (a re-reading), and the gap between lines, all in widths. */
export const STEP = { median: 0.04, spread: 0.7, along: 0.45, back: 0.15, level: 0.004, line: 0.016 };
/** A place already looked at keeps this share of its heat for each time (a revisit still happens: half of fixations on long pages are within 0.04 of an earlier one). */
export const REVISIT = 0.6, NEARBY = 0.03;
/** How much a place with nothing printed on it is worth as the next place to look, against 1 for one that is printed all over. */
export const EMPTY = 0.1;

const gauss = (rand) => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
const lognormal = (rand, median, spread) => median * Math.exp(spread * gauss(rand));

/**
 * The fixations of one viewer over `seconds`: [{ t, dur, x, y }], x and y as fractions of the page's width and height, t and dur in seconds.
 * at(t) says where the viewer's screen is at time t: { grid, y0, y1 }, the grid of looking over the part of the page from y0 to y1 (fractions of its height);
 * for a look of 7 seconds or less that is the first screen throughout, for a longer one it moves down the page as people scrolled.
 * aspect is the page's height over its width, so that a step has the same length across as down. look(x, y), if given, is how much is on the picture there, 0 to 1.
 */
export function scanPath({ seconds, at, aspect = 1, look = null, rand = Math.random }) {
  const out = [], seen = [];
  const rows = (w) => w.grid.length, cols = (w) => w.grid[0].length;
  let at0 = null, left = 0, start = null, line = 0;
  const cell = (w, x, y) => ({ r: Math.min(rows(w) - 1, Math.max(0, Math.floor(((y - w.y0) / (w.y1 - w.y0)) * rows(w)))), c: Math.min(cols(w) - 1, Math.max(0, Math.floor(x * cols(w)))) });
  const heat = (w, x, y) => { const { r, c } = cell(w, x, y); return w.grid[r][c]; };
  const peak = (w) => (w.peak ??= (() => { const v = Float32Array.from(w.grid.flat()).sort(); return v[Math.floor((v.length - 1) * 0.98)]; })());   // the 98th percentile, so one bright block is not the scale
  const detail = (x, y) => (look ? look(x, y) : 1);
  const inside = (w, x, y) => x >= 0 && x <= 1 && y >= w.y0 && y <= w.y1;
  /** The next place to go: a cell chosen by heat, nearness to the last place, and not having been there; then a spot in it that has something on it. */
  function jump(w) {
    const cw = 1 / cols(w), ch = ((w.y1 - w.y0) / rows(w)), weights = [];
    let total = 0;
    for (let r = 0; r < rows(w); r++) for (let c = 0; c < cols(w); c++) {
      const x = (c + 0.5) * cw, y = w.y0 + (r + 0.5) * ch;
      let v = w.grid[r][c];
      if (look && v > 0) v *= EMPTY + (1 - EMPTY) * detail(x, y);     // the eyes go to things, text and pictures, and not to the empty space between them
      if (at0) v *= Math.exp(-0.5 * (Math.log(Math.max(0.01, Math.hypot(x - at0.x, (y - at0.y) * aspect)) / JUMP.median) / JUMP.spread) ** 2);
      for (let k = Math.max(0, seen.length - 80); k < seen.length; k++) { const s = seen[k]; if (Math.abs(s.x - x) < NEARBY && Math.abs((s.y - y) * aspect) < NEARBY) v *= REVISIT; }
      weights.push(v); total += v;
    }
    let pick = rand() * total, i = 0;
    for (; i < weights.length - 1; i++) { pick -= weights[i]; if (pick <= 0) break; }
    const r = Math.floor(i / cols(w)), c = i % cols(w);
    let best = null, bestScore = -1;
    for (let k = 0; k < (look ? 4 : 1); k++) {     // of a few spots in the cell, the one with the most on it (with some chance of another)
      const x = (c + rand()) * cw, y = w.y0 + (r + rand()) * ch, score = detail(x, y) + rand() * 0.35;
      if (score > bestScore) { best = { x, y }; bestScore = score; }
    }
    return best;
  }
  /** A short step from `from`, along the line or not; null if it leaves the window. */
  function step(w, from) {
    const len = Math.min(0.3, lognormal(rand, STEP.median, STEP.spread));
    let x, y;
    if (rand() < STEP.along) {
      const back = rand() < STEP.back;
      x = from.x + (back ? -len : len); y = from.y + (gauss(rand) * STEP.level) / aspect;
      if (x > 0.98 || x < 0.02) { x = Math.min(0.98, Math.max(0.02, start.x + (rand() - 0.5) * 0.02)); y = from.y + STEP.line / aspect; line++; }   // end of the line: the next one
    } else {
      const a = rand() * 2 * Math.PI;
      x = from.x + len * Math.cos(a); y = from.y + (len * Math.sin(a)) / aspect;
    }
    return inside(w, x, y) ? { x, y } : null;
  }
  for (let t = 0; t < seconds;) {
    const w = at(t);
    let p = null;
    if (at0 && left > 0) {
      // a step within the stay keeps to what has something on it: of a few tries, the first that does, else the one with most
      let bestScore = -1;
      for (let k = 0; k < (look ? 3 : 1); k++) {
        const q = step(w, at0); if (!q || heat(w, q.x, q.y) <= 0.02 * peak(w)) continue;     // a stay does not run on into ground nobody looked at
        const score = detail(q.x, q.y);
        if (score > 0.12) { p = q; break; }
        if (score > bestScore) { p = q; bestScore = score; }
      }
      left--;
    }
    if (!p) {
      p = jump(w); start = p; line = 0;
      const mean = HOLD.base + HOLD.heat * Math.min(1, heat(w, p.x, p.y) / (peak(w) || 1));
      left = Math.floor(-Math.log(1 - rand()) * (mean - 1) + rand());     // an exponential count of further fixations
    }
    const dur = Math.min(1, Math.max(0.1, lognormal(rand, MEDIAN, SPREAD)));
    out.push({ t, dur, x: p.x, y: p.y });
    seen.push(p); at0 = p;
    t += dur + GAP;
  }
  return out;
}

/** Fixations belong to one stay while each is within STAY of the one before (65% of steps are shorter than that) and the stay stays within SPAN of where it began, in widths of the page. */
export const STAY = 0.08, SPAN = 0.2;
/**
 * The places the eye stayed, from a path: consecutive fixations that follow each other closely are one stop. [{ t, dur, x, y, n }]: when it began, how long the eye was there
 * (the fixations and the small gaps between them), where (the average of its fixations, weighted by how long each lasted) and how many fixations it took. aspect: height over width.
 */
export function stopsOf(path, aspect = 1) {
  const out = [], apart = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * aspect);
  let first = null, prev = null, looked = 0;   // looked: the time in fixations of the stop being built, the weight for its average
  for (const f of path) {
    const last = out.at(-1);
    if (last && apart(f, prev) < STAY && apart(f, first) < SPAN) {
      last.x = (last.x * looked + f.x * f.dur) / (looked + f.dur); last.y = (last.y * looked + f.y * f.dur) / (looked + f.dur);
      looked += f.dur; last.dur = f.t + f.dur - last.t; last.n++;
    } else { first = f; looked = f.dur; out.push({ t: f.t, dur: f.dur, x: f.x, y: f.y, n: 1 }); }
    prev = f;
  }
  return out;
}
