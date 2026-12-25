// Decodes site/reviewer/asked.js into out/asked.json: "level:roleId" -> {key, n, employers, pooled, skills{name:pct}, majors{name:pct}, degrees[bach,mast,phd,hs], elig}
import { writeFileSync } from "node:fs";
import { LISTS, NAMES, POSTINGS, BUILT } from "../../../site/reviewer/asked.js";
import { NEEDS } from "../../../site/reviewer/needs.js";
import { TITLES } from "../../requirements/titles.mjs";
const out = { postings: POSTINGS, built: BUILT, roles: {} };
for (const role of TITLES) for (const level of ["intern", "job"]) {
  const known = [role[level]].flat().filter((k) => NEEDS[k]);
  const key = known.length ? known[0] : `${level === "intern" ? "i" : "j"}-${role.id}`;
  const e = LISTS[key];
  if (!e) continue;
  const pair = (a) => Object.fromEntries(Array.from({ length: a.length / 2 }, (_, i) => [NAMES[a[2 * i]], a[2 * i + 1]]));
  out.roles[`${level}:${role.id}`] = { key, name: role.name, group: role.group, n: e[0], employers: e[1], pooled: !!e[6], skills: pair(e[2]), majors: pair(e[3]), degrees: e[4], elig: e[7] };
}
writeFileSync("out/asked.json", JSON.stringify(out));
console.log(Object.keys(out.roles).length, "role lists");
for (const k of ["intern:software", "job:software", "intern:ml", "job:ml", "intern:embedded", "intern:electrical", "intern:mechanical", "intern:analyst", "intern:dataeng", "intern:ai"]) { const r = out.roles[k]; console.log(k, r ? `${r.key} n=${r.n} pooled=${r.pooled} ${Object.entries(r.skills).slice(0, 8).map(([a, b]) => a + " " + b).join(", ")} deg=${r.degrees}` : "-"); }
