// What O*NET says about each role: the occupations that match it, the usual education, and the tasks workers rate most important. Writes site/reviewer/onet.js.
//
//   node research/requirements/onet.mjs path/to/db_31_1_csv
//
// O*NET 31.1 Database, U.S. Department of Labor, Employment and Training Administration (USDOL/ETA), CC BY 4.0.
// https://www.onetcenter.org/database.html

import { createReadStream, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { TITLES, rolesFor } from "./titles.mjs";

const dir = process.argv[2];
const row = (line) => { const out = []; let cur = "", quoted = false; for (let i = 0; i < line.length; i++) { const c = line[i];
  if (quoted) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else quoted = false; } else cur += c; } else if (c === '"') quoted = true; else if (c === ",") { out.push(cur); cur = ""; } else cur += c; } out.push(cur); return out; };
async function* rows(file) { let head; for await (const line of createInterface({ input: createReadStream(`${dir}/${file}`) })) { const r = row(line); if (!head) { head = r; continue; } yield Object.fromEntries(head.map((h, i) => [h, r[i]])); } }
const clean = (t) => t.toLowerCase().replace(/[^a-z0-9+#/&]+/g, " ").trim();

// 1. which occupations match which role, by the titles people report for them
const score = {}, names = {};
const credit = (code, title, weight) => { for (const id of rolesFor(clean(title))) { ((score[id] ??= {})[code] ??= 0); score[id][code] += weight; } };
for await (const o of rows("occupation_data.csv")) { names[o["O*NET-SOC Code"]] = o.Title; credit(o["O*NET-SOC Code"], o.Title, 2); }
for await (const o of rows("job_titles.csv")) { credit(o["O*NET-SOC Code"], o["Job Title"], 1); if (o["Short Title"]) credit(o["O*NET-SOC Code"], o["Short Title"], 1); }
for await (const o of rows("sample_of_reported_titles.csv")) credit(o["O*NET-SOC Code"], o["Reported Job Title"], 1);
const chosen = {};
for (const [id, byCode] of Object.entries(score)) {
  const ranked = Object.entries(byCode).sort((a, b) => b[1] - a[1]), top = ranked[0][1];
  const picks = ranked.filter(([, s], i) => i < 2 && s >= Math.max(3, top * 0.6)).map(([c]) => c);
  if (picks.length) chosen[id] = picks;
}
// Where the titles pick a wrong occupation (geothermal managers for a thermal engineer) the right one is named here. null: O*NET has no occupation for it.
const FIX = {
  systems: ["Computer Systems Engineers/Architects"], integration: ["Software Developers", "Computer Systems Engineers/Architects"], thermal: ["Mechanical Engineers"], agronomy: ["Soil and Plant Scientists", "Agricultural Technicians"],
  operations: ["Management Analysts", "Logisticians"], superintendent: ["First-Line Supervisors of Construction Trades and Extraction Workers"], rf: ["Electronics Engineers, Except Computer"],
  energy: ["Solar Energy Systems Engineers", "Wind Energy Engineers"], "survey-res": ["Survey Researchers", "Sociologists"], emi: ["Electronics Engineers, Except Computer"], battery: ["Electrical Engineers"],
  pilot: ["Commercial Pilots"], propulsion: ["Aerospace Engineers"], structures: ["Aerospace Engineers"], success: ["Customer Service Representatives"], "process-analyst": ["Management Analysts"], consulting: ["Management Analysts"],
  controls: ["Electrical Engineers"], hwtest: ["Validation Engineers"], quality: ["Industrial Engineers"], backend: ["Software Developers"], tutor: ["Tutors"],
  custodian: ["Janitors and Cleaners, Except Maids and Housekeeping Cleaners"], warehouse: ["Laborers and Freight, Stock, and Material Movers, Hand"], carpenter: ["Carpenters", "Construction Laborers"],
  nlp: ["Computer and Information Research Scientists"], nuclear: ["Nuclear Engineers"], marine: ["Marine Engineers and Naval Architects"], intel: ["Intelligence Analysts"], mep: ["Mechanical Engineers"],
  pharma: null, labmanager: null, rpa: null, scribe: null, realestate: null, configmgmt: null, sports: null, product: null, accountexec: null, accountmgr: null, reliability: null, missionsys: null, groundsys: null,
  fieldeng: null, analogtech: null, projecteng: null, professor: null, researcheng: null, bizdev: null, techwriter: null, "techwriter-med": null, realtyops: null, process: ["Chemical Engineers"],
};
for (const [id, titles] of Object.entries(FIX)) {
  if (!titles) { delete chosen[id]; continue; }
  chosen[id] = titles.map((t) => Object.keys(names).find((c) => names[c] === t) ?? (() => { throw new Error(`no occupation called ${t}`); })());
}
const wanted = new Set(Object.values(chosen).flat());

// 2. what is known about those occupations
const zone = {}, edu = {}, tasks = {};
for await (const o of rows("job_zones.csv")) if (wanted.has(o["O*NET-SOC Code"])) zone[o["O*NET-SOC Code"]] = +o["Job Zone"];
for await (const o of rows("education.csv")) if (o["Scale ID"] === "RL" && wanted.has(o["O*NET-SOC Code"])) (edu[o["O*NET-SOC Code"]] ??= Array(13).fill(0))[+o.Category] = +o["Data Value"];
const core = {};
for await (const o of rows("task_statements.csv")) if (o["Task Type"] === "Core" && wanted.has(o["O*NET-SOC Code"])) core[o["Task ID"]] = [o["O*NET-SOC Code"], o.Task];
for await (const o of rows("task_ratings.csv")) if (o["Scale ID"] === "IM" && core[o["Task ID"]] && o["Recommend Suppress"] !== "Y") (tasks[o["O*NET-SOC Code"]] ??= []).push([+o["Data Value"], core[o["Task ID"]][1]]);

// 3. one entry per role
const LEVEL = ["", "Less than high school", "High school diploma", "Post-secondary certificate", "Some college", "Associate's degree", "Bachelor's degree", "Post-baccalaureate certificate", "Master's degree", "Post-master's certificate", "First professional degree", "Doctorate", "Post-doctorate"];
const out = {};
for (const [id, codes] of Object.entries(chosen)) {
  const mean = Array(13).fill(0), have = codes.filter((c) => edu[c]);
  for (const c of have) edu[c].forEach((v, i) => { mean[i] += v / have.length; });
  const top = mean.indexOf(Math.max(...mean)), bachelor = mean.slice(6).reduce((a, b) => a + b, 0);
  const seen = new Set(), pick = [];
  for (const [, t] of codes.flatMap((c) => tasks[c] ?? []).sort((a, b) => b[0] - a[0])) { const k = t.slice(0, 40); if (!seen.has(k)) { seen.add(k); pick.push(t); } if (pick.length === 5) break; }
  if (!pick.length) continue;     // nothing to show for it
  out[id] = [codes.map((c) => names[c]), Math.max(...codes.map((c) => zone[c] ?? 0)) || null, have.length ? [LEVEL[top], Math.round(mean[top]), Math.round(bachelor)] : null, pick];
}
const ID = {};
const { NEEDS } = await import("../../site/reviewer/needs.js");
for (const t of TITLES) for (const level of ["intern", "job"]) { for (const k of [t[level]].flat()) if (k && NEEDS[k]) ID[k] ??= t.id; ID[`${level === "intern" ? "i" : "j"}-${t.id}`] = t.id; }
writeFileSync(new URL("../../site/reviewer/onet.js", import.meta.url), `// Made by research/requirements/onet.mjs from the O*NET 31.1 Database, U.S. Department of Labor, Employment and Training
// Administration (USDOL/ETA), used under a CC BY 4.0 license (https://www.onetcenter.org/license_db.html). O*NET is a trademark of USDOL/ETA.
// This is a summary of O*NET, which has not approved it. Do not edit by hand.
// ID: a role's key in needs.js or asked.js -> the role id. ROLES: role id -> [occupations, job zone 1-5, [usual education, % who say so, % who say bachelor's or more], core tasks]
export const ID = ${JSON.stringify(ID)};
export const ROLES = ${JSON.stringify(out)};
`);
console.log(`${Object.keys(out).length} of ${TITLES.length} roles matched to ${wanted.size} occupations`);
