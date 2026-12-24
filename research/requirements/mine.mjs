// Counts what postings ask for, role by role, and writes site/resume/asked.js.
//
//   node research/requirements/mine.mjs pick  work/requirements   chooses postings for every role -> picked.tsv
//   node research/requirements/mine.mjs count work/requirements   reads their text -> site/resume/asked.js
//
// Run after `collect.py titles`, with `collect.py text` in between.

import { createReadStream, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { SKILLS } from "../../site/resume/skills.js";
import { NEEDS } from "../../site/resume/needs.js";
import { DEGREES, MAJORS } from "../../site/resume/majors.js";
import { TITLES, rolesFor } from "./titles.mjs";

const PER_ROLE = 3000, PER_EMPLOYER = 3;       // so that no single employer decides what a role needs
const FEWEST = { intern: 20, job: 60 };        // employers; below this a share says little
const SHOWN = 24, SHARE = 0.08, LIFT = 1.25;   // a skill is listed if enough postings name it, and more than postings in general do

/** Sentences about the employer, the law or the hiring process, which name skills nobody has to have. */
const BOILERPLATE = /equal (?:employment )?opportunit|without regard to|protected veteran|reasonable accommodat|e-?verify|discriminat|background check|drug (?:test|screen)|401 ?\(?k|paid time off|health insurance|dental,? (?:and )?vision|benefits (?:include|package)|(?:pay|salary|compensation) range|(?:artificial intelligence|\bAI\b).{0,80}(?:hiring|recruit|application|screen|candidate|resume|interview)|(?:hiring|recruit|application|candidate).{0,60}(?:artificial intelligence|\bAI\b)|is an? (?:leading|global|world|premier)|our mission|founded in|fortune \d+|privacy (?:policy|notice)|recruitment (?:agenc|fraud)|follow us|visit (?:us|our)/i;
const plain = (s) => s.replace(/<[^>]{1,400}>/g, (tag) => (/^<\/?(?:p|div|li|ul|ol|br|h\d|tr)/i.test(tag) ? "\n" : " ")).replace(/&nbsp;|\u00a0/g, " ").replace(/&amp;/g, "&").replace(/[\u2018\u2019]/g, "'");
const about = (text) => plain(text).split(/\n|(?<=[.!?;])\s+(?=[A-Z•*-])/).filter((x) => !BOILERPLATE.test(x)).join("\n");

const [, , step, dir] = process.argv;
if (!isMainThread) {
  // Arrays, not one merged object: a skill and a major can share a name ("Statistics"), and the indexes below must line up.
  const tests = [...Object.values(SKILLS), ...Object.values(DEGREES), ...Object.values(MAJORS)];
  parentPort.on("message", (file) => {
    if (!file) return process.exit();
    const out = [];
    for (const line of readFileSync(file, "utf8").split("\n")) {
      if (!line) continue;
      const { id, d } = JSON.parse(line), text = about(d), hits = [];
      tests.forEach((t, i) => { if (t.test(text)) hits.push(i); });
      out.push([id, hits]);
    }
    parentPort.postMessage(out);
  });
} else if (step === "pick") {
  const taken = new Map(), size = {}, employers = {}, lines = [], roles = [];
  let seen = 0, matched = 0;
  for await (const row of createInterface({ input: createReadStream(`${dir}/titles.tsv`) })) {
    const [co, t, intern, src, r] = row.split("\t"), level = intern === "true" ? "intern" : "job", mine = [];
    seen++;
    for (const id of rolesFor(t)) {
      const key = `${level}:${id}`, one = `${key}:${co}`, n = taken.get(one) ?? 0;
      if (!n) (employers[key] ??= new Set()).add(co);
      if (n >= PER_EMPLOYER || (size[key] ?? 0) >= PER_ROLE) continue;
      taken.set(one, n + 1);
      size[key] = (size[key] ?? 0) + 1;
      mine.push(key);
    }
    matched += mine.length > 0;
    if (mine.length) roles.push([lines.push(`${src}\t${r}\t${lines.length}`) - 1, mine]);
  }
  writeFileSync(`${dir}/picked.tsv`, `${lines.join("\n")}\n`);
  writeFileSync(`${dir}/roles.json`, JSON.stringify({ roles, employers: Object.fromEntries(Object.entries(employers).map(([k, s]) => [k, s.size])) }));
  console.log(`${seen} titles, ${matched} postings chosen for ${Object.keys(size).length} role lists`);
} else if (step === "count") {
  // Big files are cut up so that every worker stays busy.
  const names = Object.keys(SKILLS), extra = [...Object.keys(DEGREES), ...Object.keys(MAJORS)], width = names.length + extra.length;
  const files = readdirSync(`${dir}/text`).filter((f) => f.endsWith(".jsonl")).map((f) => `${dir}/text/${f}`);
  const hits = new Map(), queue = [...files];
  await Promise.all(Array.from({ length: Math.min(availableParallelism() - 2, 16) }, () => new Promise((done, fail) => {
    const w = new Worker(new URL(import.meta.url), { workerData });
    const next = () => w.postMessage(queue.shift() ?? null);
    w.on("message", (rows) => { for (const [id, h] of rows) hits.set(id, h); next(); });
    w.on("error", fail);
    w.on("exit", done);
    next();
  })));

  const { roles, employers } = JSON.parse(readFileSync(`${dir}/roles.json`, "utf8"));
  const count = {}, all = { intern: { n: 0, by: new Uint32Array(width) }, job: { n: 0, by: new Uint32Array(width) } };
  for (const [id, keys] of roles) {
    const h = hits.get(id);
    if (!h) continue;
    for (const c of [all[keys[0].split(":")[0]], ...keys.map((k) => (count[k] ??= { n: 0, by: new Uint32Array(width) }))]) { c.n++; for (const i of h) c.by[i]++; }
  }

  const used = new Map(), lists = {}, shareOf = (c, i) => c.by[i] / c.n;
  const index = (name) => used.get(name) ?? (used.set(name, used.size), used.size - 1);
  for (const role of TITLES) for (const level of ["intern", "job"]) {
    const key = `${level}:${role.id}`, c = count[key];
    const known = [role[level]].flat().filter((k) => NEEDS[k]);
    if (!c || employers[key] < (known.length ? 8 : FEWEST[level])) continue;
    const ranked = (from, to, least, lift) => Array.from({ length: to - from }, (_, i) => i + from)
      .filter((i) => shareOf(c, i) >= least && shareOf(c, i) >= lift * shareOf(all[level], i)).sort((a, b) => c.by[b] - c.by[a]);
    const flat = (ids, name) => ids.flatMap((i) => [index(name(i)), Math.round(shareOf(c, i) * 100)]);
    const skills = ranked(0, names.length, SHARE, LIFT).slice(0, SHOWN);
    if (skills.length < 4) continue;
    const majors = ranked(names.length + Object.keys(DEGREES).length, width, 0.05, 1).slice(0, 6);
    const entry = [c.n, employers[key], flat(skills, (i) => names[i]), flat(majors, (i) => extra[i - names.length]), Object.keys(DEGREES).map((_, i) => Math.round(shareOf(c, names.length + i) * 100))];
    for (const k of known) lists[k] = entry;
    if (!known.length) lists[`${level === "intern" ? "i" : "j"}-${role.id}`] = [...entry, [level, role.group, role.name, role.search]];
  }
  const total = roles.length, as = (x) => JSON.stringify(x);
  writeFileSync(new URL("../../site/resume/asked.js", import.meta.url), `// Made by research/requirements/mine.mjs from ${total.toLocaleString("en")} US postings in the open Stapply job dataset (CC0). Do not edit by hand.
// NAMES: skills and majors. LISTS: role -> [postings, employers, [skill, % that ask, ...], [major, %, ...], [% bachelor's, master's, PhD, high school], a role of its own: [level, group, name, search]]
export const POSTINGS = ${total};
export const NAMES = ${as([...used.keys()])};
export const LISTS = {
${Object.entries(lists).map(([k, v]) => `${as(k)}:${as(v)}`).join(",\n")}
};
`);
  console.log(`${hits.size} read, ${Object.keys(lists).length} lists (${Object.values(lists).filter((l) => l[5]).length} new), ${used.size} names`);
}
