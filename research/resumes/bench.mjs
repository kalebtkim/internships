// Runs the resume scoring on a folder of PDFs and writes one JSON line per resume: the role-independent numbers, then each role's parts and Fit.
//
//   node research/resumes/bench.mjs <folder> [seconds=20] > scores.jsonl
//   node research/resumes/stats.mjs scores.jsonl
//
// The resumes are other people's: keep them out of the repository and out of anything that is published. Output has no names, only file names and numbers
// (file names can be names: do not publish them either).
// The recruiters are simulated by position alone (the browser also reads where the eye is drawn from the page's picture), so Visibility is a little off.

import { readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { layoutFromFile } from "../../packages/resume-heatmap/src/pdf-node.ts";
import { simulate } from "../../packages/resume-heatmap/src/simulate.ts";
import { clarity, habits, overall } from "../../site/reviewer/check.js";
import { quality } from "../../site/reviewer/quality.js";
import { LISTED_ROLES, scoreRole } from "../../site/reviewer/score.js";
import { FIELDS, fieldTitles, plainTitle } from "../../site/reviewer/target.js";
import { entries } from "../../site/reviewer/relevance.js";

// The roles that belong to each field, for asking whether a resume scores higher for its own field's roles than for the others'.
export const OWN = { Software: ["software", "backend", "devops", "security"], "IT and support": [], Hardware: ["embedded", "electronics", "electrical"], Engineering: ["mechanical"], "Data and AI": ["ml", "analyst"], Business: ["finance", "supply", "marketing", "business", "i-accountant"], "Design and media": ["design"], "Office and service": ["i-retail"] };
export const ROLES = ["software", "backend", "devops", "security", "embedded", "electronics", "electrical", "mechanical", "ml", "analyst", "finance", "supply", "marketing", "business", "design", "i-accountant", "i-retail"];

const STOP = new Set("the and of to in for with a on at as by is was an from that this are be or".split(" "));
const HEADS = /^(summary|objective|profile|experience|education|skills|projects?|work|employment|professional|technical|certifications?|awards?|career|achievements)\b/i;
/**
 * Whether a resume is written in English the way the reviewer reads one: some of its words are the commonest English ones and a short line starts like
 * an English section heading. The public sets include many CVs in other languages and formats, which say nothing about a tool made for U.S. internship
 * applications, so the calibration leaves them out.
 */
export function isEnglish(layout) {
  const words = layout.lines.flatMap((l) => l.words.map((w) => w.text.toLowerCase()));
  return words.filter((w) => STOP.has(w)).length / Math.max(1, words.length) > 0.06 && layout.lines.some((l) => l.words.length <= 6 && HEADS.test(l.text.trim()));
}

/**
 * The field a resume's work is in, judged from its title-like lines (the short ones, which in a job entry are the title and the company) and its
 * first two lines: the field most of them are a kind of job in, earlier ones counting more. This is for checking the scoring against resumes
 * nobody labelled, so it is deliberately plain.
 */
export function fieldOfResume(layout) {
  const titles = layout.lines.filter((l) => l.kind === "role" && l.words.length <= 8).slice(0, 12).map((l) => plainTitle(l.text)), first = plainTitle(layout.lines.slice(0, 2).map((l) => l.text).join(" "));
  const score = Object.fromEntries(FIELDS.map((f) => [f, 0]));
  for (const f of FIELDS) { const re = fieldTitles(f); if (!re) continue; titles.forEach((t, i) => { if (re.test(t)) score[f] += 1 / (1 + i * 0.25); }); if (re.test(first)) score[f] += 1.5; }
  const [best, top] = Object.entries(score).sort((a, b) => b[1] - a[1])[0];
  return top > 0 ? best : null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, secs = "20"] = process.argv.slice(2);
  if (!dir || !existsSync(dir)) { console.error("usage: node research/resumes/bench.mjs <folder> [seconds]"); process.exit(2); }
  const files = readdirSync(dir, { recursive: true }).filter((f) => f.toLowerCase().endsWith(".pdf")).sort();
  const roles = Object.fromEntries(Object.entries(LISTED_ROLES));
  for (const file of files) {
    const row = { file };
    try {
      const layout = await layoutFromFile(join(dir, file));
      if (!layout.words || layout.lines.length < 8) { console.log(JSON.stringify({ ...row, error: "no text" })); continue; }
      const scans = simulate(layout, { seconds: +secs }), neat = clarity(habits(layout)), q = quality(layout);
      Object.assign(row, { words: layout.words, pages: layout.pages.length, lines: layout.lines.length, english: isEnglish(layout), field: fieldOfResume(layout), entries: entries(layout).length, quality: +q.score.toFixed(3), qparts: Object.fromEntries(Object.entries(q.parts).map(([k, v]) => [k, v == null ? null : +v.toFixed(3)])), clarity: +neat.toFixed(3), roles: {} });
      for (const key of ROLES) {
        const p = scoreRole(layout, scans, roles, key, { clarity: neat }), o = overall(p, { relevanceGate: p.relMargin });
        row.roles[key] = { fit: +o.score.toFixed(3), req: +p.requirements.toFixed(3), raw: +p.requirementsRaw.toFixed(3), listed: p.listed == null ? null : +p.listed.toFixed(3), vis: +p.visibility.toFixed(3), rel: p.relevance == null ? null : +p.relevance.toFixed(3), gate: p.relevanceGate == null ? null : +p.relevanceGate.toFixed(3) };
      }
    } catch (e) { row.error = String(e.message ?? e).slice(0, 120); }
    console.log(JSON.stringify(row));
  }
}
