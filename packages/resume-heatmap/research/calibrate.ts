/**
 * Corrects how long each kind of section holds the eye, so the simulated share of attention per section matches the
 * recruiters' at every scan length. The fitted model chooses where the eye goes next and how long a visit lasts, but
 * nothing in that fit looks at the resulting shares, and they drift: scans under 5 s put 43% of attention on
 * education where the model put 30%, and experience was 3-4 points short at 10-25 s.
 *
 * For each section type: log(real share / simulated share) is fitted against log(seconds / 15) over the training
 * recruiters, and the result is added to the log of the visit length (offset + slope * log time). Three rounds,
 * each moving 70% of the way. Fitting on four folds and scoring on the fifth keeps the check honest.
 *
 *   node research/calibrate.ts     after `python research/fit_sections.py`, before `npm run benchmark`
 *
 * Writes `calibration` into research/data/folds.json (one per fold) and src/model/sections.json (all recruiters).
 */
import { readFile, writeFile } from "node:fs/promises";
import { layoutFromFile } from "../src/pdf-node.ts";
import { simulate, type SectionModel } from "../src/simulate.ts";
import { summarise } from "../src/heat.ts";

const here = (p: string) => new URL(p, import.meta.url);
const RUNS = 10, ROUNDS = 3, STEP = 0.7;
const BINS = [[0, 5], [5, 10], [10, 15], [15, 25], [25, 40], [40, Infinity]];
const study = await layoutFromFile(here("study-resume.pdf"));
const TYPES = study.sections.map((s) => s.type);
if (TYPES.length !== 7) throw new Error(`Study resume parsed as ${TYPES}`);
type Cal = Record<string, number[]>;
interface Scan { seconds: number; share: number[]; id: number }

const mean = (rows: number[][]) => rows[0].map((_, k) => rows.reduce((a, r) => a + r[k], 0) / rows.length);
const shares = (model: SectionModel, scans: Scan[], calibration: Cal) => scans.map((s) =>
  summarise(study, simulate(study, { seconds: s.seconds, runs: RUNS, seed: s.id + 1, model: { ...model, calibration } })).sections.map((x) => x.share));

/** Fits the calibration for a model on scans of the recruiters it was fitted on. */
function calibrate(model: SectionModel, scans: Scan[]): Cal {
  const base = { ...model, calibration: undefined } as SectionModel;
  const cal: Cal = Object.fromEntries(TYPES.map((t) => [t, [0, 0]]));
  const at = BINS.map(([lo, hi]) => scans.flatMap((s, i) => (s.seconds >= lo && s.seconds < hi ? [i] : [])));
  for (let round = 0; round < ROUNDS; round++) {
    const sim = shares(base, scans, cal);
    const bins = at.map((ix) => ({ n: ix.length, x: Math.log(ix.reduce((a, i) => a + scans[i].seconds, 0) / ix.length / 15), real: mean(ix.map((i) => scans[i].share)), sim: mean(ix.map((i) => sim[i])) }));
    TYPES.forEach((type, k) => {
      let w = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
      for (const b of bins) { const y = Math.log((b.real[k] + 1e-3) / (b.sim[k] + 1e-3)); w += b.n; sx += b.n * b.x; sy += b.n * y; sxx += b.n * b.x * b.x; sxy += b.n * b.x * y; }
      const slope = (sxy - (sx * sy) / w) / (sxx - (sx * sx) / w), offset = sy / w - (slope * sx) / w;
      cal[type] = [cal[type][0] + STEP * offset, cal[type][1] + STEP * slope];
    });
  }
  return Object.fromEntries(Object.entries(cal).map(([t, [a, b]]) => [t, [Math.round(a * 1e4) / 1e4, Math.round(b * 1e4) / 1e4]]));
}

const folds = JSON.parse(await readFile(here("data/folds.json"), "utf8"));
const scansOf = (fold: { heldOut: { seconds: number[]; share: number[][] } }, k: number): Scan[] => fold.heldOut.seconds.map((seconds, j) => ({ seconds, share: fold.heldOut.share[j], id: k * 100000 + j }));
folds.forEach((fold: { model: SectionModel }, i: number) => {
  fold.model.calibration = calibrate(fold.model, folds.flatMap((f: never, k: number) => (k === i ? [] : scansOf(f, k))));
  console.log("fold", i, JSON.stringify(fold.model.calibration));
});
await writeFile(here("data/folds.json"), JSON.stringify(folds));

const path = here("../src/model/sections.json"), model = JSON.parse(await readFile(path, "utf8")) as SectionModel;
model.calibration = calibrate(model, folds.flatMap((f: never, k: number) => scansOf(f, k)));
await writeFile(path, `${JSON.stringify(model, null, 1)}\n`);
console.log("all recruiters", JSON.stringify(model.calibration));
