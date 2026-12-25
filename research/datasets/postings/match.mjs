// Counts, for one prepared corpus (prep.py output), how many postings of each role name each skill/degree/major,
// with the SAME title->role rules, boilerplate stripping, skill patterns and sampling caps (3 per employer, 3000 per role)
// as research/requirements/mine.mjs, so the numbers are directly comparable with site/reviewer/asked.js.
//   [MINLEN=n MAXLEN=n] [RAW=1] node match.mjs <prep.jsonl> <out.json>     RAW=1: the text is a skill list, not prose, so no boilerplate stripping
import { createReadStream, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { SKILLS } from "../../../site/reviewer/skills.js";
import { DEGREES, ELIGIBILITY, MAJORS } from "../../../site/reviewer/majors.js";
import { TITLES, rolesFor } from "../../requirements/titles.mjs";
import { readFileSync } from "node:fs";

// mine.mjs starts its own worker handler on import, so its three text helpers are taken from its source instead.
const mineSrc = readFileSync(new URL("../../requirements/mine.mjs", import.meta.url), "utf8");
const grab = (start) => mineSrc.split("\n").find((l) => l.startsWith(start)).replace(/^export /, "");
const about = new Function(`${grab("const BOILERPLATE")}\n${grab("const plain")}\n${grab("export const about")}\nreturn about;`)();

const [, , file, out] = process.argv;
const MINLEN = +(process.env.MINLEN ?? 0), MAXLEN = +(process.env.MAXLEN ?? Infinity);   // optional description-length band (characters)
const PER_ROLE = 3000, PER_EMPLOYER = 3;
const names = [...Object.keys(SKILLS), ...Object.keys(DEGREES), ...Object.keys(MAJORS), ...Object.keys(ELIGIBILITY)];
const tests = [...Object.values(SKILLS), ...Object.values(DEGREES), ...Object.values(MAJORS), ...Object.values(ELIGIBILITY)];

if (!isMainThread) {
  parentPort.on("message", (batch) => {
    if (!batch) return process.exit();
    parentPort.postMessage(batch.map(([i, d]) => { const text = process.env.RAW ? d : about(d), hits = []; tests.forEach((re, k) => { if (re.test(text)) hits.push(k); }); return [i, hits]; }));
  });
} else {
const taken = new Map(), size = {}, employers = {}, count = {};
let seen = 0, matched = 0;
const bump = (k, h) => { const c = (count[k] ??= { n: 0, by: new Array(tests.length).fill(0) }); c.n++; for (const i of h) c.by[i]++; };
/** Not readline: it also splits on U+2028, which postings contain. */
async function* lines(path) {
  let rest = "";
  for await (const chunk of createReadStream(path, { encoding: "utf8" })) { const parts = (rest + chunk).split("\n"); rest = parts.pop(); yield* parts; }
  if (rest) yield rest;
}
const workers = Array.from({ length: availableParallelism() - 2 }, () => new Worker(new URL(import.meta.url)));
const roles = [], pending = new Set(), results = new Map();
let batch = [], free = [...workers];
const waiting = [];
const send = (b) => new Promise((resolve) => {
  const go = (w) => { w.once("message", (rows) => { for (const [i, h] of rows) results.set(i, h); free.push(w); const n = waiting.shift(); if (n) n(); resolve(); }); w.postMessage(b); };
  if (free.length) go(free.pop()); else waiting.push(() => go(free.pop()));
});
const inflight = [];
for await (const line of lines(file)) {
  if (!line) continue;
  const { co, t, intern, d } = JSON.parse(line);
  if (d.length < MINLEN || d.length > MAXLEN) continue;
  const level = intern ? "intern" : "job";
  seen++;
  const mine = [];
  for (const id of rolesFor(t)) {
    const key = `${level}:${id}`, one = `${key}:${co}`, n = taken.get(one) ?? 0;
    if (!n) (employers[key] ??= new Set()).add(co);
    (employers[`both:${id}`] ??= new Set()).add(co);
    if (n >= PER_EMPLOYER || (size[key] ?? 0) >= PER_ROLE) continue;
    taken.set(one, n + 1); size[key] = (size[key] ?? 0) + 1; mine.push(id);
  }
  if (!mine.length) continue;
  matched++;
  roles.push([level, mine]);
  batch.push([roles.length - 1, d]);
  if (batch.length >= 100) { inflight.push(send(batch)); batch = []; if (inflight.length > workers.length * 2) await inflight.shift(); }
}
if (batch.length) inflight.push(send(batch));
await Promise.all(inflight);
workers.forEach((w) => w.postMessage(null));
roles.forEach(([level, mine], i) => {
  const hits = results.get(i);
  bump(`all:${level}`, hits); bump("all:both", hits);
  for (const id of mine) { bump(`${level}:${id}`, hits); bump(`both:${id}`, hits); }
});
writeFileSync(out, JSON.stringify({ file, seen, matched, names, skills: Object.keys(SKILLS).length, degrees: Object.keys(DEGREES), employers: Object.fromEntries(Object.entries(employers).map(([k, s]) => [k, s.size])), count }));
console.log(file, seen, "postings,", matched, "matched a role,", Object.keys(count).length, "role lists");
}
