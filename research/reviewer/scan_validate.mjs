// The model side of the check on the scan path (site/reviewer/scan.js): simulate many viewers and set the same measures beside those of real eyes
// (scan-targets.json, written by scan_targets.py). Run: node research/reviewer/scan_validate.mjs
//
//   7 s     one screen, the first-screen heat map of UEyes (the whole of the 7 second glance), aspect 1080/1920
//   30 s    a page 3 screens tall, scrolled at the median pace as attention.js has it, with the longer-look heat over the page
// What is compared: the length of a step at 6 percentiles, steps along a line and the chance of another, steps more across than down, fixations a second, how long one lasts,
// and, for the screen that stays put, how many fixations land near an earlier one. Also how closely the places chosen follow the heat map they were drawn from.
import { readFileSync } from "node:fs";
import { SCREEN, COLS, ROWS, positionDensity, scrolled } from "../../site/reviewer/attention.js";
import { scanPath } from "../../site/reviewer/scan.js";

export const targets = JSON.parse(readFileSync(new URL("./scan-targets.json", import.meta.url)));
const Q = ["10", "25", "50", "75", "90", "99"];

/** Measures a set of paths the way scan_targets.py measures real ones. aspect: page height over width. */
export function measure(paths, aspect) {
  const amps = [], durs = [];
  let along = 0, steps = 0, chainN = 0, chainYes = 0, horizontal = 0, revisit = 0, revisitN = 0, fixations = 0, seconds = 0;
  for (const p of paths) {
    fixations += p.length; seconds += p.at(-1).t + p.at(-1).dur - p[0].t;
    const P = p.map((f) => [f.x, f.y * aspect]);
    for (const f of p) durs.push(f.dur);
    let prevAlong = false;
    for (let i = 1; i < P.length; i++) {
      const dx = P[i][0] - P[i - 1][0], dy = P[i][1] - P[i - 1][1], a = Math.hypot(dx, dy), a_ = Math.abs(dy) < 0.02 && dx > 0 && dx <= 0.1;
      amps.push(a); steps++; if (a_) along++; if (Math.abs(dx) > Math.abs(dy)) horizontal++;
      if (i > 1) { if (prevAlong) { chainN++; if (a_) chainYes++; } }
      prevAlong = a_;
    }
    for (let i = 2; i < P.length; i++) { let m = 9; for (let j = 0; j < i - 1; j++) m = Math.min(m, Math.hypot(P[j][0] - P[i][0], P[j][1] - P[i][1])); revisit += m < 0.04; revisitN++; }
  }
  amps.sort((a, b) => a - b);
  const logs = durs.map((d) => Math.log(Math.min(2, Math.max(0.05, d)))), mean = logs.reduce((a, b) => a + b, 0) / logs.length;
  durs.sort((a, b) => a - b);
  return {
    amp: Object.fromEntries(Q.map((q) => [q, amps[Math.floor((+q / 100) * (amps.length - 1))]])),
    along: along / steps, chain: chainYes / chainN, horizontal: horizontal / steps, rate: fixations / seconds,
    dur_median_ms: durs[Math.floor(durs.length / 2)] * 1000, dur_logsd: Math.sqrt(logs.reduce((a, b) => a + (b - mean) ** 2, 0) / logs.length), revisit: revisit / revisitN,
  };
}

/** Pearson correlation between where the paths' fixations fall (per cell of the grid) and the grid they were drawn from. */
export function followsHeat(paths, grid, y0 = 0, y1 = 1) {
  const n = ROWS * COLS, got = new Float64Array(n), want = grid.flat();
  for (const p of paths) for (const f of p) {
    if (f.y < y0 || f.y >= y1) continue;
    got[Math.min(ROWS - 1, Math.floor(((f.y - y0) / (y1 - y0)) * ROWS)) * COLS + Math.min(COLS - 1, Math.floor(f.x * COLS))]++;
  }
  const m = (a) => a.reduce((s, v) => s + v, 0) / a.length, mg = m(got), mw = m(want);
  let cov = 0, vg = 0, vw = 0;
  for (let i = 0; i < n; i++) { cov += (got[i] - mg) * (want[i] - mw); vg += (got[i] - mg) ** 2; vw += (want[i] - mw) ** 2; }
  return cov / Math.sqrt(vg * vw);
}

export const screenAt = () => ({ grid: positionDensity(7), y0: 0, y1: 1 });
/** The page of a 30 second look: 3 screens tall, the window scrolling down at the median pace, each window with the same screenful of heat. */
export const SCROLLING = { aspect: (3 * SCREEN.height) / SCREEN.width };
export function scrollingAt(t) {
  const h = 3 * SCREEN.height, top = Math.min(scrolled(t), h - SCREEN.height);
  return { grid: positionDensity(7), y0: top / h, y1: (top + SCREEN.height) / h };
}

export function simulate({ n = 400, seconds, at, aspect, look = null, rand = Math.random }) {
  return Array.from({ length: n }, () => scanPath({ seconds, at, aspect, look, rand }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const sets = { "7 s, one screen": measure(simulate({ seconds: 7, at: screenAt, aspect: SCREEN.height / SCREEN.width }), SCREEN.height / SCREEN.width),
    "30 s, scrolling": measure(simulate({ seconds: 30, at: scrollingAt, aspect: SCROLLING.aspect }), SCROLLING.aspect) };
  const fmt = (v, d = 3) => (v == null ? "   -  " : v.toFixed(d).padStart(6));
  console.log("measure".padEnd(14), ["model 7 s", "model 30 s", "AdSERP", "ETTAC", "FiWI", "UEyes"].map((s) => s.padStart(10)).join(""));
  const row = (name, get, d) => console.log(name.padEnd(14), [sets["7 s, one screen"], sets["30 s, scrolling"], targets.adserp, targets.ettac, targets.fiwi, targets.ueyes].map((s) => fmt(get(s), d).padStart(10)).join(""));
  for (const q of Q) row(`step p${q}`, (s) => s.amp[q]);
  row("along a line", (s) => s.along); row("chain", (s) => s.chain); row("horizontal", (s) => s.horizontal);
  row("fix/second", (s) => s.rate, 2); row("dur median ms", (s) => s.dur_median_ms ?? s.dur_median_ms, 0); row("dur log sd", (s) => s.dur_logsd); row("revisit", (s) => s.revisit);
  const paths = simulate({ seconds: 7, at: screenAt, aspect: SCREEN.height / SCREEN.width, n: 1000 });
  console.log("heat followed (7 s, correlation of where fixations fall with the map):", followsHeat(paths, positionDensity(7)).toFixed(3));
}
