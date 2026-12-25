// How well the reviewer's role-independent scores agree with someone's ratings of the same resumes.
//
//   node research/resumes/bench.mjs <folder> > scores.jsonl
//   node research/resumes/rate.mjs <folder> ratings.json        (rate in the browser)
//   node research/resumes/agree.mjs scores.jsonl ratings.json
//
// Prints a rank correlation (Spearman) with a bootstrap 95% interval for the resume quality score and for the share of layout checks passed, and
// the pairs that disagree most, as file names (they can be names: this is for the person whose folder it is, do not publish it).
// The ratings are one person's judgement, not outcomes: agreement with them shows the scores rank resumes as that person does.

import { readFileSync } from "node:fs";

const rows = new Map();
for (const l of readFileSync(process.argv[2], "utf8").trim().split("\n")) { const r = JSON.parse(l); if (!r.error && !rows.has(r.file)) rows.set(r.file, r); }
const ratings = JSON.parse(readFileSync(process.argv[3], "utf8"));
const pairs = Object.entries(ratings).filter(([f]) => rows.has(f)).map(([f, rating]) => ({ f, rating, ...rows.get(f) }));
console.log(`${pairs.length} rated resumes that could be scored (${Object.keys(ratings).length} rated in all)`);
if (pairs.length < 8) { console.log("too few to say anything"); process.exit(0); }

const rank = (xs) => { const idx = xs.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]), out = Array(xs.length); for (let i = 0; i < idx.length;) { let j = i; while (j < idx.length && idx[j][0] === idx[i][0]) j++; for (let k = i; k < j; k++) out[idx[k][1]] = (i + j - 1) / 2; i = j; } return out; };
const pearson = (a, b) => { const n = a.length, ma = a.reduce((x, y) => x + y) / n, mb = b.reduce((x, y) => x + y) / n; let s = 0, va = 0, vb = 0; for (let i = 0; i < n; i++) { s += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; } return s / Math.sqrt(va * vb); };
const spearman = (a, b) => pearson(rank(a), rank(b));
function interval(key) {
  const xs = pairs.map((p) => p[key]), ys = pairs.map((p) => p.rating), n = xs.length, boots = [];
  let seed = 3; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let b = 0; b < 2000; b++) { const pick = Array.from({ length: n }, () => Math.floor(rnd() * n)); const r = spearman(pick.map((i) => xs[i]), pick.map((i) => ys[i])); if (Number.isFinite(r)) boots.push(r); }
  boots.sort((a, b) => a - b);
  return { rho: spearman(xs, ys), low: boots[Math.floor(boots.length * 0.025)], high: boots[Math.floor(boots.length * 0.975)] };
}
for (const [key, name] of [["quality", "resume quality"], ["clarity", "layout checks passed"]]) {
  const r = interval(key);
  console.log(`${name.padEnd(22)} Spearman ${r.rho.toFixed(2)}  (95% ${r.low.toFixed(2)} to ${r.high.toFixed(2)})`);
}
const byRating = [1, 2, 3, 4, 5].map((v) => pairs.filter((p) => p.rating === v)).map((s, i) => `${i + 1}: n=${s.length}${s.length ? ` mean quality ${(100 * s.reduce((a, p) => a + p.quality, 0) / s.length).toFixed(0)}%` : ""}`);
console.log("by rating  ", byRating.join(" | "));
const q = rank(pairs.map((p) => p.quality)), r = rank(pairs.map((p) => p.rating));
const gap = pairs.map((p, i) => ({ ...p, gap: (q[i] - r[i]) / pairs.length })).sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap)).slice(0, 8);
console.log("largest disagreements (rank by score minus rank by rating, as a share of the set):");
for (const g of gap) console.log(`  ${g.gap > 0 ? "scored higher than rated" : "rated higher than scored"} ${Math.abs(g.gap * 100).toFixed(0)}%  rating ${g.rating}  quality ${(g.quality * 100).toFixed(0)}%  ${g.f}`);
