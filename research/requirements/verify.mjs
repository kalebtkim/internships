// Checks the postings' lists against O*NET, a second source that does not come from postings.
//
//   node research/requirements/verify.mjs path/to/db_31_1_csv [minimum share, default 20]
//
// For every role matched to O*NET occupations, each skill that at least `minimum` % of its postings name is looked for in what
// O*NET says about those occupations (description, tasks, technology examples, reported titles). A skill found nowhere there is
// printed: either the posting wording is about something else (a pattern that matches too much) or O*NET does not cover it.
// Read them; this does not fix anything by itself.

import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { LISTS, NAMES } from "../../site/reviewer/asked.js";
import * as ONET from "../../site/reviewer/onet.js";
import { skillFind } from "../../site/reviewer/skills.js";

const dir = process.argv[2], least = +(process.argv[3] ?? 20);
const row = (line) => { const out = []; let cur = "", quoted = false; for (let i = 0; i < line.length; i++) { const c = line[i];
  if (quoted) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else quoted = false; } else cur += c; } else if (c === '"') quoted = true; else if (c === ",") { out.push(cur); cur = ""; } else cur += c; } out.push(cur); return out; };
async function* rows(file) { let head; for await (const line of createInterface({ input: createReadStream(`${dir}/${file}`) })) { const r = row(line); if (!head) { head = r; continue; } yield Object.fromEntries(head.map((h, i) => [h, r[i]])); } }

const code = {}, text = {};
const add = (c, t) => { text[c] = (text[c] ?? "") + " " + t; };
for await (const o of rows("occupation_data.csv")) { code[o.Title] = o["O*NET-SOC Code"]; add(o["O*NET-SOC Code"], `${o.Title}. ${o.Description}`); }
for await (const o of rows("task_statements.csv")) add(o["O*NET-SOC Code"], o.Task);
for await (const o of rows("software_skills.csv")) add(o["O*NET-SOC Code"], `${o["Workplace Example"]} ${o["Element Name"]}`);
for await (const o of rows("job_titles.csv")) add(o["O*NET-SOC Code"], o["Job Title"]);
for await (const o of rows("sample_of_reported_titles.csv")) add(o["O*NET-SOC Code"], o["Reported Job Title"]);

const unsupported = {}, total = { roles: 0, pairs: 0, found: 0 };
for (const [key, l] of Object.entries(LISTS)) {
  const id = ONET.ID[key], role = ONET.ROLES[id];
  if (!role) continue;
  const corpus = role[0].map((n) => text[code[n]] ?? "").join(" ");
  total.roles++;
  for (let i = 0; i < l[2].length; i += 2) {
    const name = NAMES[l[2][i]], share = l[2][i + 1];
    if (share < least) continue;
    total.pairs++;
    if (skillFind(name).test(corpus)) total.found++;
    else (unsupported[name] ??= []).push(`${key} ${share}%`);
  }
}
console.log(`${total.roles} roles with O*NET occupations; ${total.found} of ${total.pairs} skills at ${least}%+ appear in O*NET too`);
for (const [name, where] of Object.entries(unsupported).sort((a, b) => b[1].length - a[1].length)) console.log(`${name} (${where.length}): ${where.slice(0, 6).join(", ")}`);
