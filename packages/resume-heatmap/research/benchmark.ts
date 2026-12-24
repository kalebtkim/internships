/**
 * Scores the simulator against recruiters it was not fitted on (five folds split by recruiter), next to
 * simpler maps, then checks how much the assumed constants matter. Needs `python research/fit_sections.py` first.
 */
import { readFile } from "node:fs/promises";
import { layoutFromFile } from "../src/pdf-node.ts";
import { ASSUMED, simulate, type Assumed, type SectionModel } from "../src/simulate.ts";
import { summarise } from "../src/heat.ts";

interface Fold { model: SectionModel; heldOut: { seconds: number[]; share: number[][]; seen: number[][] } }
const here = (p: string) => new URL(p, import.meta.url);
const folds: Fold[] = JSON.parse(await readFile(here("data/folds.json"), "utf8"));
const study = await layoutFromFile(here("study-resume.pdf"));
if (study.sections.length !== 7) throw new Error(`Study resume parsed as ${study.sections.map((s) => s.type)}`);

const BINS = [[0, 5], [5, 10], [10, 15], [15, 25], [25, 40], [40, Infinity]];
const mean = (rows: number[][]) => rows[0].map((_, k) => rows.reduce((a, r) => a + r[k], 0) / rows.length);
/** Share of attention put in the wrong section. */
const wrong = (p: number[], q: number[]) => p.reduce((a, v, i) => a + Math.abs(v - q[i]), 0) / 2;
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

// Same page regions as the paper's Figure 1, as fractions of the page: x0, y0, x1, y1.
const BOXES = [[.266, .063, .743, .111], [.104, .111, .685, .159], [.104, .159, .902, .256], [.104, .256, .902, .591],
  [.104, .591, .902, .775], [.104, .775, .68, .849], [.104, .849, .902, .927]];
const fromMap = (f: (x: number, y: number) => number) => {
  const s = BOXES.map(([a, b, c, d]) => {
    let t = 0;
    for (let y = b; y < d; y += 0.002) for (let x = a; x < c; x += 0.004) t += f(x, y);
    return t;
  });
  const all = s.reduce((a, b) => a + b);
  return s.map((v) => v / all);
};
const words = study.sections.map((s) => s.words / study.words);
const fixed: Record<string, number[]> = {
  "Even over words": words,
  "80% on the top third": fromMap((_, y) => (y < 1 / 3 ? 2.4 : 0.3)),
  "F-pattern drawing": fromMap((x, y) => Math.exp(-y / .18) * (1 - .3 * x) + .8 * Math.exp(-(((y - .25) / .05) ** 2)) * +(x < .7) + .5 * Math.exp(-x / .15 - y / .6)),
  // research/export_saliency.py's network on this page, summed over the same boxes.
  "UNISAL saliency network": [.019, .060, .128, .403, .274, .078, .039],
};

const rows: Record<string, (number | string)>[] = [];
for (const [lo, hi] of BINS) {
  const real: number[][] = [], sim: number[][] = [], others: number[][] = [];
  const err = { sim: 0, ceiling: 0, seen: 0, n: 0 }, base = Object.fromEntries(Object.keys(fixed).map((k) => [k, 0]));
  folds.forEach((fold, i) => {
    const at = (f: Fold) => f.heldOut.seconds.flatMap((s, j) => (s >= lo && s < hi ? [j] : []));
    const ids = at(fold);
    const scans = ids.map((j) => summarise(study, simulate(study, { seconds: fold.heldOut.seconds[j], runs: 20, seed: j + 1, model: fold.model })));
    const share = scans.map((s) => s.sections.map((x) => x.share)), seen = scans.map((s) => s.sections.map((x) => x.seen));
    const truth = mean(ids.map((j) => fold.heldOut.share[j]));
    const rest = mean(folds.flatMap((f, k) => (k === i ? [] : at(f).map((j) => f.heldOut.share[j]))));
    const w = ids.length;
    err.n += w;
    err.sim += w * wrong(mean(share), truth);
    err.ceiling += w * wrong(rest, truth);
    err.seen += w * mean(seen).reduce((a, v, k) => a + Math.abs(v - mean(ids.map((j) => fold.heldOut.seen[j]))[k]), 0) / 7;
    for (const k in fixed) base[k] += w * wrong(fixed[k], truth);
    real.push(...ids.map((j) => fold.heldOut.share[j])); sim.push(...share); others.push(rest);
  });
  rows.push({ seconds: hi === Infinity ? `${lo}+` : `${lo}-${hi}`, scans: err.n, simulator: pct(err.sim / err.n), "other recruiters": pct(err.ceiling / err.n),
    ...Object.fromEntries(Object.entries(base).map(([k, v]) => [k, pct(v / err.n)])), "seen, off by": pct(err.seen / err.n) });
  if (process.argv.includes("--detail")) console.log(`${lo}-${hi}`, "\n  real", mean(real).map((v) => v.toFixed(3)).join(" "), "\n  sim ", mean(sim).map((v) => v.toFixed(3)).join(" "));
}
console.log("Attention placed in the wrong section, held-out recruiters (lower is better)");
console.table(rows);

const sample = await layoutFromFile(here("../public/sample.pdf")).catch(() => null);
if (sample) {
  const lineShare = (assumed: Assumed) => summarise(sample, simulate(sample, { seconds: 7.4, runs: 2000, assumed })).lines;
  const rank = (v: number[]) => { const o = v.map((_, i) => i).sort((a, b) => v[a] - v[b]); const r: number[] = []; o.forEach((i, k) => (r[i] = k)); return r; };
  const corr = (a: number[], b: number[]) => {
    const [x, y] = [rank(a), rank(b)], m = (x.length - 1) / 2;
    const cov = x.reduce((s, v, i) => s + (v - m) * (y[i] - m), 0), sd = x.reduce((s, v) => s + (v - m) ** 2, 0);
    return cov / sd;
  };
  const was = lineShare(ASSUMED);
  const test = (name: string, change: Partial<Assumed>) => {
    const now = lineShare({ ...ASSUMED, ...change });
    return { assumption: name, "rank correlation": corr(was, now).toFixed(3), "lines crossing the 1 in 5 cutoff": now.filter((v, i) => v >= 0.2 !== was[i] >= 0.2).length + ` of ${now.length}` };
  };
  const k = ASSUMED.kind;
  console.log("Effect of the assumed constants on the sample resume at 7.4 s");
  console.table([
    test("Title lines draw 2x instead of 4x", { kind: { ...k, role: 2 } }),
    test("Title lines draw 8x instead of 4x", { kind: { ...k, role: 8 } }),
    test("Pass over 1 in 4 lines, not 1 in 2", { hop: 0.25 }),
    test("Pass over 3 in 4 lines, not 1 in 2", { hop: 0.75 }),
    test("Cross 1 in 4 wide gaps, not 1 in 2", { gap: 0.25 }),
    test("No difference between kinds of line", { kind: { name: 1, contact: 1, heading: 1, role: 1, lead: 1, text: 1 } }),
  ]);
}
