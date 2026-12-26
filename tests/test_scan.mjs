// The scan path ("Watch a scan"): over many scans it must move the way real eyes do (research/reviewer/scan-targets.json, measured on 47 people on long result pages and
// 121 people on web sites) and keep to the heat map it is drawn from. A path that hops across the whole page between fixations, the way the first version did
// (median step 19% of the width against 5.6% measured), fails here.
import assert from "node:assert/strict";
import { SCREEN, COLS, ROWS, positionDensity } from "../site/reviewer/attention.js";
import { scanPath } from "../site/reviewer/scan.js";
import { measure, followsHeat, simulate, screenAt, scrollingAt, SCROLLING, targets } from "../research/reviewer/scan_validate.mjs";

const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= tol, `${what}: ${got.toFixed(3)}, wanted ${want.toFixed(3)} within ${tol}`);
const task = (q) => (targets.adserp.amp[q] + targets.ettac.amp[q]) / 2;     // the two long-task sets agree; the mean of them

const screenAspect = SCREEN.height / SCREEN.width;
for (const [name, seconds, at, aspect] of [["one screen, 7 s", 7, screenAt, screenAspect], ["scrolling, 30 s", 30, scrollingAt, SCROLLING.aspect]]) {
  const paths = simulate({ n: 500, seconds, at, aspect, rand: mulberry32(7) }), m = measure(paths, aspect);
  // how long a step is: the middle, and the long tail that makes the jumps
  near(m.amp["50"], task("50"), 0.012, `${name}: median step`);
  near(m.amp["25"], task("25"), 0.01, `${name}: 25th percentile step`);
  near(m.amp["75"], task("75"), 0.03, `${name}: 75th percentile step`);
  near(m.amp["90"], task("90"), 0.05, `${name}: 90th percentile step`);
  assert.ok(m.amp["99"] > 0.4 && m.amp["99"] < 0.65, `${name}: the longest steps are 40 to 65% of the width, got ${m.amp["99"]}`);
  // runs along a line of text, and the speed and length of looking
  assert.ok(m.along > 0.18 && m.along < 0.4, `${name}: steps along a line ${m.along}`);
  assert.ok(m.chain > 0.2 && m.chain < 0.45, `${name}: another step along the line after one ${m.chain}`);
  near(m.rate, (targets.adserp.rate + targets.ettac.rate) / 2, 0.45, `${name}: fixations a second`);
  near(m.dur_median_ms, (targets.adserp.dur_median_ms + targets.ettac.dur_median_ms) / 2, 15, `${name}: median fixation, ms`);
  // never off the page or out of the viewer's window
  const w = (t) => at(t);
  for (const p of paths) for (const f of p) { const win = w(f.t); assert.ok(f.x >= 0 && f.x <= 1 && f.y >= win.y0 - 1e-9 && f.y <= win.y1 + 1e-9, `${name}: fixation outside the window ${JSON.stringify(f)}`); }
}

// the places looked at are the places the map is red
const glance = simulate({ n: 800, seconds: 7, at: screenAt, aspect: screenAspect, rand: mulberry32(11) });
assert.ok(followsHeat(glance, positionDensity(7)) > 0.85, "fixations follow the heat map they are drawn from");

// with a picture, the eyes stay on what is on it: a page that is blank on the right gets few fixations there
const half = (x) => (x < 0.5 ? 1 : 0.02);
const blank = (paths) => paths.flat().filter((f) => f.x >= 0.5).length / paths.flat().length;
const flat = { grid: Array.from({ length: ROWS }, () => new Array(COLS).fill(1 / (ROWS * COLS))), y0: 0, y1: 1 };
const withLook = simulate({ n: 300, seconds: 10, at: () => flat, aspect: screenAspect, look: (x) => half(x), rand: mulberry32(3) });
const without = simulate({ n: 300, seconds: 10, at: () => flat, aspect: screenAspect, rand: mulberry32(3) });
assert.ok(blank(withLook) < blank(without) - 0.1, `a picture's blank side takes fewer fixations (${blank(withLook).toFixed(2)} against ${blank(without).toFixed(2)})`);

// a scan is repeatable with one random source, and a different one gives a different path
const a = scanPath({ seconds: 5, at: screenAt, aspect: screenAspect, rand: mulberry32(1) }), b = scanPath({ seconds: 5, at: screenAt, aspect: screenAspect, rand: mulberry32(1) }), c = scanPath({ seconds: 5, at: screenAt, aspect: screenAspect, rand: mulberry32(2) });
assert.deepEqual(a, b); assert.notDeepEqual(a, c);
// fixations are in order, one after another
for (let i = 1; i < a.length; i++) assert.ok(a[i].t >= a[i - 1].t + a[i - 1].dur, "each fixation starts after the last ended");
console.log("scan ok");
