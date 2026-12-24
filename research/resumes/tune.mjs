// Tries other values for the judgement constants of Relevance on real resumes and reports how well each tells a resume's own field from the others.
//
//   node research/resumes/tune.mjs <folder>
//
// A resume is labelled with a field from its title lines (bench.mjs fieldOfResume). Relevance is then worked out by skills alone, so the labels and the
// score do not read the same words. The measure is the area under the ROC curve (AUC) for "this role is in the resume's own field": 1 is perfect, 0.5 is a
// coin. It only judges the skill-reading constants (FULL, LISTY, MIN); how much a title counts (TITLE) cannot be judged this way and stays a judgement.

import { readdirSync } from "node:fs";
import { join } from "node:path";
import { layoutFromFile } from "../../packages/resume-heatmap/src/pdf-node.ts";
import { simulate } from "../../packages/resume-heatmap/src/simulate.ts";
import { clarity, habits } from "../../site/reviewer/check.js";
import { TUNE as RELEVANCE } from "../../site/reviewer/relevance.js";
import { LISTED_ROLES, TUNE as SCORE, scoreRole } from "../../site/reviewer/score.js";
import { OWN, ROLES, fieldOfResume, isEnglish } from "./bench.mjs";

const dir = process.argv[2];
const files = readdirSync(dir, { recursive: true }).filter((f) => f.toLowerCase().endsWith(".pdf")).sort();
const resumes = [];
for (const f of files) {
  try {
    const layout = await layoutFromFile(join(dir, f));
    if (!layout.words || layout.lines.length < 8 || !isEnglish(layout)) continue;
    const field = fieldOfResume(layout);
    if (OWN[field]?.length) resumes.push({ layout, field, neat: clarity(habits(layout)) });
  } catch { /* unreadable */ }
}
console.log(`${resumes.length} resumes labelled by their titles`);

function auc(pos, neg) {   // the chance a random own-field score is higher than a random other-field one, ties half
  const all = [...pos.map((v) => [v, 1]), ...neg.map((v) => [v, 0])].sort((a, b) => a[0] - b[0]);
  let rank = 0, sum = 0;
  for (let i = 0; i < all.length;) { let j = i; while (j < all.length && all[j][0] === all[i][0]) j++; const mid = (i + j + 1) / 2; for (let k = i; k < j; k++) if (all[k][1]) sum += mid; i = j; }
  return (sum - (pos.length * (pos.length + 1)) / 2) / (pos.length * neg.length);
}

const run = () => {
  const pos = [], neg = [];
  for (const r of resumes) for (const key of ROLES) {
    const p = scoreRole(r.layout, [], LISTED_ROLES, key, { clarity: r.neat, skillsOnly: true });
    if (p.relevance == null) continue;
    (OWN[r.field].includes(key) ? pos : neg).push(p.relevance);
  }
  return { auc: auc(pos, neg), own: pos.length, other: neg.length };
};

const base = { FULL: RELEVANCE.FULL, LISTY: RELEVANCE.LISTY, MIN: SCORE.MIN };
console.log("current", JSON.stringify(base), run());
const out = [];
for (const FULL of [0.2, 0.25, 0.34, 0.5, 0.7]) for (const LISTY of [3, 4, 99]) for (const MIN of [15, 25, 40]) {
  RELEVANCE.FULL = FULL; RELEVANCE.LISTY = LISTY; SCORE.MIN = MIN;
  out.push({ FULL, LISTY, MIN, ...run() });
}
Object.assign(RELEVANCE, { FULL: base.FULL, LISTY: base.LISTY }); SCORE.MIN = base.MIN;
out.sort((a, b) => b.auc - a.auc);
console.log("best 8 of", out.length);
for (const o of out.slice(0, 8)) console.log(JSON.stringify({ ...o, auc: +o.auc.toFixed(4) }));
console.log("worst", JSON.stringify({ ...out.at(-1), auc: +out.at(-1).auc.toFixed(4) }));
