// Reads the scores of real resumes (bench.mjs) and writes site/reviewer/calibration.js: the two ends of the relevance scale the hold-back uses, and how
// much to scale Requirements per field so that fields are comparable.
//
//   node research/resumes/bench.mjs <folder> > scores.jsonl
//   node research/resumes/calibrate.mjs scores.jsonl [scores-of-one-page-resumes.jsonl]
//
// Relevance gate. `low` is the relevance that three in four resumes reach for roles of fields that are not theirs (so below it a resume is as unrelated as
// resumes get) and `high` the relevance that one in four reach for roles of their own field (so at it a resume is plainly about the role).
// Requirements scale. A list of what postings ask for is longer and more demanding in some fields than others, so the same resume reads lower for them.
// For each field with enough resumes, scale = (the 75th percentile of Requirements over all fields' own roles) / (the 75th percentile for this field), kept
// between 0.6 and 2.5. That equalises fields without raising or lowering the level overall. A field with too few resumes is left at 1.
//
// Context. The Fit (per field, over the roles of that field) and resume quality that real resumes got, as 21 percentile points, so the page can say how
// many real resumes a score beats. These come from the scores as they were when bench.mjs ran, so run bench.mjs and this script twice after a change.
// Only resumes in English count (bench.mjs isEnglish): the public sets hold many CVs in other languages.
//
// The resumes are a convenience sample (a public set of resumes of mostly experienced people, labelled by their own title lines). The numbers say how
// the scoring behaves on them, not on every resume.

import { readFileSync, writeFileSync } from "node:fs";
import { OWN } from "./bench.mjs";

const rows = new Map();
for (const l of readFileSync(process.argv[2], "utf8").trim().split("\n")) { const r = JSON.parse(l); if (!rows.has(r.file) && !r.error && r.english) rows.set(r.file, r); }
const labelled = [...rows.values()].filter((r) => OWN[r.field]?.length);
const pct = (a, p) => { a = [...a].sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : 0; };

const own = [], other = [], byField = {}, fitBy = {};
for (const r of labelled) for (const [role, v] of Object.entries(r.roles)) {
  const mine = OWN[r.field].includes(role);
  if (v.rel != null) (mine ? own : other).push(v.rel);
  if (mine) { (byField[r.field] ??= []).push(v.raw); (fitBy[r.field] ??= []).push(v.fit); }
}
// 21 points, the 0th, 5th ... 100th percentile, so the page can say how many real resumes a score beats
const spread = (a) => ({ q: Array.from({ length: 21 }, (_, i) => +pct(a, Math.min(0.9999, i / 20)).toFixed(3)) });
const fit = {};
for (const [f, vals] of Object.entries(fitBy)) { const n = labelled.filter((r) => r.field === f).length; if (n >= 15) fit[f] = { resumes: n, ...spread(vals) }; }
const everyone = [...rows.values()].map((r) => r.quality);

// An optional second set of scores (bench.mjs on another folder), kept as its own reference group: Fit per field and quality, as percentile points. It does
// not touch the gate or the scales. The first group is mostly experienced people with long resumes; a set of one-page resumes is closer to who this is for.
let onePage = null;
if (process.argv[3]) {
  const more = new Map();
  for (const l of readFileSync(process.argv[3], "utf8").trim().split("\n")) { const r = JSON.parse(l); if (!more.has(r.file) && !r.error && r.english) more.set(r.file, r); }
  const by = {};
  for (const r of more.values()) if (OWN[r.field]?.length) for (const role of OWN[r.field]) (by[r.field] ??= []).push(r.roles[role].fit);
  const fitOne = {};
  for (const [f, vals] of Object.entries(by)) { const n = [...more.values()].filter((r) => r.field === f).length; if (n >= 15) fitOne[f] = { resumes: n, ...spread(vals) }; }
  onePage = { fit: fitOne, quality: { resumes: more.size, ...spread([...more.values()].map((r) => r.quality)) } };
}
const low = +pct(other, 0.75).toFixed(2), high = +pct(own, 0.75).toFixed(2);
const pooled = pct(Object.values(byField).flat(), 0.75), MIN_RESUMES = 15, scale = {};
for (const [f, vals] of Object.entries(byField)) {
  const n = labelled.filter((r) => r.field === f).length;
  if (n >= MIN_RESUMES && pct(vals, 0.75) > 0) scale[f] = +Math.min(2.5, Math.max(0.6, pooled / pct(vals, 0.75))).toFixed(2);
}
const out = `// Made by research/resumes/calibrate.mjs from ${labelled.length} real resumes labelled by their title lines (${new Date().toISOString().slice(0, 10)}). Do not edit by hand.
// gate: the relevance read as 0 and as 1 by the hold-back. requirements.scale: per field, how much Requirements is scaled so fields are comparable (reference is
// the 75th percentile of Requirements over all fields' own roles before scaling). Fields with fewer than ${MIN_RESUMES} resumes are not scaled.
export const CALIBRATION = ${JSON.stringify({ resumes: labelled.length, gate: { low, high }, requirements: { reference: +pooled.toFixed(3), pooled: 1, scale }, fit, quality: { resumes: everyone.length, ...spread(everyone) }, onePage }, null, 1)};
`;
writeFileSync(new URL("../../site/reviewer/calibration.js", import.meta.url), out);
console.log(out);
console.log("fields:", Object.entries(byField).map(([f, v]) => `${f} n=${labelled.filter((r) => r.field === f).length} p75=${pct(v, 0.75).toFixed(2)}`).join("; "));
