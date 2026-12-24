// What a field's jobs are called and what they ask for, for judging whether a resume's work is about a role (site/reviewer/relevance.js).
//
// The role lists name a role's own skills ("Software engineer" asks for Python and Git), which a backend or DevOps job barely mentions
// even though it is software work. So relevance reads the whole field a role belongs to: the title patterns of every role in its group
// (titles.mjs) and the skills in every one of those roles' lists (asked.js), each at the highest share any of them gives it.
//
// Run after mine.mjs count, from rebuild.sh:  node research/requirements/fields.mjs     (writes site/reviewer/fields.js)

import { writeFileSync } from "node:fs";
import { TITLES } from "./titles.mjs";
import { LISTS, NAMES } from "../../site/reviewer/asked.js";

// Help desk and systems or network administration are posted under "Software" in titles.mjs, but a resume of IT support work is not about
// building software. SPLIT names the fields that are cut out of a group, by the role's `search` key.
const SPLIT = { Software: { it: "IT and support" } };
const fieldKey = (group, search) => SPLIT[group]?.[search] ?? group;

const groups = [...new Set(TITLES.map((t) => fieldKey(t.group, t.search)))];
const titles = Object.fromEntries(groups.map((g) => [g, TITLES.filter((t) => fieldKey(t.group, t.search) === g).map((t) => `(?:${t.is.source})`).join("|")]));

const skills = {};
for (const [, a] of Object.entries(LISTS)) {
  const role = a[5];
  if (!role) continue;
  const flat = a[2], seen = (skills[fieldKey(role[1], role[3])] ??= new Map());
  for (let i = 0; i < flat.length; i += 2) seen.set(NAMES[flat[i]], Math.max(seen.get(NAMES[flat[i]]) ?? 0, flat[i + 1]));
}
// A skill that many fields ask for (Python, Excel, troubleshooting, project management) says nothing about which field a job is in, so only skills
// that at least a quarter of one role's postings name and that no more than three fields do are kept. A role's own list is kept whole by the page.
const SHARE = 25, SPREAD = 3;
const spread = new Map();
for (const m of Object.values(skills)) for (const [name, share] of m) if (share >= SHARE) spread.set(name, (spread.get(name) ?? 0) + 1);
const top = Object.fromEntries(Object.entries(skills).map(([g, m]) => [g, [...m].filter(([n, share]) => share >= SHARE && spread.get(n) <= SPREAD).sort((a, b) => b[1] - a[1])]));

const out = `// Made by research/requirements/fields.mjs from titles.mjs and asked.js. Do not edit by hand.
// SPLIT: group -> role search key -> the field a role of that kind belongs to instead of its group.
// TITLES: field (a role's group) -> a pattern for job titles in it, matched against a lower case title with punctuation turned into spaces.
// SKILLS: field -> [skill, the highest % of postings naming it in any of the field's roles], most named first.
export const SPLIT = ${JSON.stringify(SPLIT)};
export const TITLES = ${JSON.stringify(titles)};
export const SKILLS = ${JSON.stringify(top)};
`;
writeFileSync(new URL("../../site/reviewer/fields.js", import.meta.url), out);
console.log(`${groups.length} fields, ${Object.values(top).reduce((a, s) => a + s.length, 0)} skills, ${(out.length / 1024).toFixed(0)} KB`);
