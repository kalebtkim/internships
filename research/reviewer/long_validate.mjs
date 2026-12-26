// Checks the longer-look model (attention.js pageDensity) against how long people looked at each depth of a page in their first T seconds, from AdSERP
// (long_validate.py writes /tmp/adserp_depth.json). Position only: no screenshot features. AdSERP pages are Google results pages and the people were shopping,
// so this tests the shape over depth and time, not portfolios. The window there is 1,023.5 px tall and the model's is 1,080, so depths are scaled by 1080/1023.5.
//   ~/gazevenv/bin/python research/reviewer/long_validate.py; node research/reviewer/long_validate.mjs
import { readFileSync } from "node:fs";
import { pageDensity } from "../../site/reviewer/attention.js";

const data = JSON.parse(readFileSync("/tmp/adserp_depth.json", "utf8")), S = 1080 / 1023.5, ROW = 54, DEPTHS = [540, 1080, 1620, 2160, 3240];
const cdfAt = (rows, rowPx, d) => { let acc = 0; for (let i = 0; i < rows.length; i++) { const lo = i * rowPx, hi = lo + rowPx; acc += d >= hi ? rows[i] : d > lo ? (rows[i] * (d - lo)) / rowPx : 0; } return acc; };
const norm = (v) => { const s = v.reduce((a, b) => a + b, 0); return v.map((x) => x / s); };
const sumCols = (g) => g.map((r) => r.reduce((a, b) => a + b, 0));

const one = (T, H, q) => sumCols(pageDensity(T, H, undefined, { speeds: [q], home: 0 }));
const VARIANTS = {
  "median only": (T, H) => one(T, H, 0.5),
  "slow (10th)": (T, H) => one(T, H, 0.1),
  "fast (90th)": (T, H) => one(T, H, 0.9),
  "all five": (T, H) => sumCols(pageDensity(T, H, undefined, { home: 0 })),
  "all five + back to top (used)": (T, H) => sumCols(pageDensity(T, H)),
};
const pct = (x) => (100 * x).toFixed(1).padStart(5);
const table = {};
for (const T of [5, 10, 20, 30, 45]) {
  const trials = data[String(T)], measured = DEPTHS.map(() => 0), model = Object.fromEntries(Object.keys(VARIANTS).map((k) => [k, DEPTHS.map(() => 0)]));
  for (const { H, hist } of trials) {
    const m = norm(hist);   // AdSERP rows of 54 px in AdSERP px; depths in model px = AdSERP px * S
    DEPTHS.forEach((d, i) => { measured[i] += cdfAt(m, ROW * S, d) / trials.length; });
    for (const [k, f] of Object.entries(VARIANTS)) { const g = f(T, H * S); DEPTHS.forEach((d, i) => { model[k][i] += cdfAt(g, ROW, d) / trials.length; }); }
  }
  console.log(`\nT = ${T} s, ${trials.length} trials. Share of looking above each depth (px): ${DEPTHS.join(" ")}`);
  console.log(`  measured      ${measured.map(pct).join(" ")}`);
  for (const [k, v] of Object.entries(model)) { const mae = v.reduce((a, x, i) => a + Math.abs(x - measured[i]), 0) / DEPTHS.length; (table[k] ??= []).push(mae); console.log(`  ${k.padEnd(13)} ${v.map(pct).join(" ")}   mean abs error ${pct(mae)} pts`); }
}
console.log("\nMean absolute error over depths, by T (5, 10, 20, 30, 45 s) and overall:");
for (const [k, v] of Object.entries(table)) console.log(`  ${k.padEnd(13)} ${v.map(pct).join(" ")}  | overall ${pct(v.reduce((a, b) => a + b, 0) / v.length)}`);
