// Share of documents naming each skill/degree (same patterns as asked.js), grouped by a "g" field. Used for corpora without role titles
// (Hacker News "Who is hiring" comments).  node plain.mjs <in.jsonl> <out.json> [filter-regex-on-d]
import { createReadStream, readFileSync, writeFileSync } from "node:fs";
import { SKILLS } from "../../../site/reviewer/skills.js";
import { DEGREES } from "../../../site/reviewer/majors.js";
const [, , file, out, only] = process.argv;
const names = [...Object.keys(SKILLS), ...Object.keys(DEGREES)], tests = [...Object.values(SKILLS), ...Object.values(DEGREES)];
const extra = { intern: /\b(?:interns?|internships?)\b/i, "new grad": /\b(?:new[- ]grads?|entry[- ]level|junior|recent graduates?)\b/i, student: /\bstudents?\b/i, remote: /\bremote\b/i };
const keep = only ? new RegExp(only, "i") : null;
const by = {};
let rest = "";
const row = (line) => {
  if (!line) return;
  const { month, type, d } = JSON.parse(line);
  if (type !== "permanent") return;
  if (keep && !keep.test(d)) return;
  const g = month.split(" ")[1], c = (by[g] ??= { n: 0, hit: {} });
  c.n++;
  const hit = (k) => (c.hit[k] = (c.hit[k] ?? 0) + 1);
  tests.forEach((re, i) => { if (re.test(d)) hit(names[i]); });
  for (const [k, re] of Object.entries(extra)) if (re.test(d)) hit(k);
};
for await (const chunk of createReadStream(file, { encoding: "utf8" })) { const p = (rest + chunk).split("\n"); rest = p.pop(); p.forEach(row); }
row(rest);
writeFileSync(out, JSON.stringify(by));
console.log(Object.entries(by).map(([g, c]) => `${g}:${c.n}`).join(" "));
