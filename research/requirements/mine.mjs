// Counts what postings ask for, role by role, and writes site/reviewer/asked.js.
//
//   node research/requirements/mine.mjs pick  work/requirements   chooses postings for every role -> picked.tsv
//   node research/requirements/mine.mjs count work/requirements   reads their text -> site/reviewer/asked.js
//
// Run after `collect.py titles`, with `collect.py text` in between.

import { createReadStream, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { SKILLS } from "../../site/reviewer/skills.js";
import { NEEDS } from "../../site/reviewer/needs.js";
import { DEGREES, ELIGIBILITY, MAJORS } from "../../site/reviewer/majors.js";
import { TITLES, rolesFor } from "./titles.mjs";

const PER_ROLE = 3000, PER_EMPLOYER = 3;       // so that no single employer decides what a role needs
const FEWEST = { intern: 20, job: 60 };        // employers; below this a share says little
const MIN_POSTINGS = 50;                       // below this a list is too noisy (+-14 points), so internship and full-time postings are pooled
const SHOWN = 24, SHARE = 0.08, LIFT = 1.25, Z = 1.645;   // a skill is listed if enough postings name it, and (even at the low end of what the sample allows) more than postings in general do

/** Lower end of the 90% Wilson interval for a share of k out of n. */
export const lower = (k, n) => { const p = k / n, z2 = Z * Z; return (p + z2 / (2 * n) - Z * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n))) / (1 + z2 / n); };

/** Sentences about the employer, the law or the hiring process, which name skills nobody has to have. */
const BOILERPLATE = /equal (?:employment )?opportunit|without regard to|protected veteran|reasonable accommodat|e-?verify|discriminat|background check|drug (?:test|screen)|401 ?\(?k|paid time off|health insurance|dental,? (?:and )?vision|benefits (?:include|package)|(?:pay|salary|compensation) range|(?:artificial intelligence|\bAI\b).{0,80}(?:hiring|recruit|application|screen|candidate|resume|interview)|(?:hiring|recruit|application|candidate).{0,60}(?:artificial intelligence|\bAI\b)|is an? (?:leading|global|world|premier)|our mission|founded in|fortune \d+|privacy (?:policy|notice)|recruitment (?:agenc|fraud)|follow us|visit (?:us|our)|terms and conditions of employment|employment (?:practices|decisions)|affirmative action|title vii|americans with disabilities|veteran status|marital status|sexual orientation/i;
const plain = (s) => s.replace(/<[^>]{1,400}>/g, (tag) => (/^<\/?(?:p|div|li|ul|ol|br|h\d|tr)/i.test(tag) ? "\n" : " ")).replace(/&nbsp;|\u00a0/g, " ").replace(/&amp;/g, "&").replace(/[\u2018\u2019]/g, "'");
export const about = (text) => plain(text).split(/\n|(?<=[.!?;])\s+(?=[A-Z•*-])/).filter((x) => !BOILERPLATE.test(x)).join("\n");

const [, , step, dir] = process.argv;

/** Every pattern in his lists, once. */
function hisFinds() {
  const seen = new Map();
  for (const r of Object.values(NEEDS)) for (const n of r.needs) for (const p of n.parts ?? []) if (p.find) seen.set(p.find.source + p.find.flags, p.find);
  return [...seen].map(([k, re]) => [k, re]);
}
if (!isMainThread) {
  // Arrays, not one merged object: a skill and a major can share a name ("Statistics"), and the indexes below must line up.
  const tests = workerData?.mode === "his" ? hisFinds().map(([, re]) => re) : [...Object.values(SKILLS), ...Object.values(DEGREES), ...Object.values(MAJORS), ...Object.values(ELIGIBILITY)];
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
      (employers[`both:${id}`] ??= new Set()).add(co);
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
} else if (step === "count" || step === "his") {
  // Big files are cut up so that every worker stays busy.
  const names = Object.keys(SKILLS), extra = [...Object.keys(DEGREES), ...Object.keys(MAJORS)], D = Object.keys(DEGREES).length, width = names.length + extra.length + Object.keys(ELIGIBILITY).length;
  const files = readdirSync(`${dir}/text`).filter((f) => f.endsWith(".jsonl")).map((f) => `${dir}/text/${f}`);
  const hits = new Map(), queue = [...files];
  await Promise.all(Array.from({ length: Math.min(availableParallelism() - 2, 16) }, () => new Promise((done, fail) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { mode: step } });
    const next = () => w.postMessage(queue.shift() ?? null);
    w.on("message", (rows) => { for (const [id, h] of rows) hits.set(id, h); next(); });
    w.on("error", fail);
    w.on("exit", done);
    next();
  })));

  const { roles, employers } = JSON.parse(readFileSync(`${dir}/roles.json`, "utf8"));
  if (step === "his") {
    // How many of the postings for a role name each item on his list for it, so his list can be checked against them.
    const finds = hisFinds(), at = new Map(finds.map(([k], i) => [k, i])), per = {}, out = {};
    for (const [id, keys] of roles) { const h = hits.get(id); if (!h) continue; const set = new Set(h); for (const k of keys) { const c = (per[k] ??= []); c.push(set); } }
    for (const role of TITLES) for (const level of ["intern", "job"]) for (const key of [role[level]].flat().filter((k) => NEEDS[k])) {
      const docs = per[`${level}:${role.id}`] ?? [];
      if (docs.length < 50) continue;
      const share = (f) => Math.round(100 * docs.filter(f).length / docs.length);
      out[key] = [docs.length, NEEDS[key].needs.map((n) => {
        if (!n.parts?.length || n.ask) return null;
        const idx = n.parts.map((p) => at.get(p.find.source + p.find.flags));
        return [share((d) => (n.any ? idx.some((i) => d.has(i)) : idx.every((i) => d.has(i)))), idx.map((i) => share((d) => d.has(i)))];
      })];
    }
    writeFileSync(new URL("../../site/reviewer/hisshare.js", import.meta.url), `// Made by research/requirements/mine.mjs his. role -> [postings, [item -> [% of postings that name it (all of its parts, or any if it says "one of"), [% for each part]] or null]]. Do not edit by hand.
export const HIS = ${JSON.stringify(out)};
`);
    console.log(`${hits.size} read, ${Object.keys(out).length} of his lists checked`);
  } else {
  const count = {}, all = { intern: { n: 0, by: new Uint32Array(width) }, job: { n: 0, by: new Uint32Array(width) }, both: { n: 0, by: new Uint32Array(width) } };
  for (const [id, keys] of roles) {
    const h = hits.get(id);
    if (!h) continue;
    const bump = (c) => { c.n++; for (const i of h) c.by[i]++; };
    bump(all[keys[0].split(":")[0]]); bump(all.both);
    for (const k of keys) { bump((count[k] ??= { n: 0, by: new Uint32Array(width) })); bump((count[`both:${k.split(":")[1]}`] ??= { n: 0, by: new Uint32Array(width) })); }
  }

  const used = new Map(), lists = {}, shareOf = (c, i) => c.by[i] / c.n;
  const index = (name) => used.get(name) ?? (used.set(name, used.size), used.size - 1);
  for (const role of TITLES) for (const level of ["intern", "job"]) {
    const known = [role[level]].flat().filter((k) => NEEDS[k]);
    let c = count[`${level}:${role.id}`], base = all[level], employed = employers[`${level}:${role.id}`], pooled = 0;
    // Too few postings of this level: use internship and full-time postings together, and say so on the page.
    if (!c || c.n < MIN_POSTINGS || employed < (known.length ? 8 : FEWEST[level])) {
      c = count[`both:${role.id}`]; base = all.both; employed = employers[`both:${role.id}`]; pooled = 1;
      if (!c || c.n < MIN_POSTINGS || employed < FEWEST.job) continue;
    }
    // Listed if enough postings name it and, even at the low end of the sample's uncertainty, clearly more than postings in general do.
    const ranked = (from, to, least, lift) => Array.from({ length: to - from }, (_, i) => i + from)
      .filter((i) => shareOf(c, i) >= least && lower(c.by[i], c.n) >= lift * shareOf(base, i)).sort((a, b) => c.by[b] - c.by[a]);
    const flat = (ids, name) => ids.flatMap((i) => [index(name(i)), Math.round(shareOf(c, i) * 100)]);
    const skills = ranked(0, names.length, SHARE, LIFT).slice(0, SHOWN);
    if (skills.length < 4) continue;
    const majors = ranked(names.length + D, names.length + extra.length, 0.05, 1).slice(0, 6);
    const elig = Object.keys(ELIGIBILITY).map((_, i) => Math.round(shareOf(c, names.length + extra.length + i) * 100));
    const entry = [c.n, employed, flat(skills, (i) => names[i]), flat(majors, (i) => extra[i - names.length]), Object.keys(DEGREES).map((_, i) => Math.round(shareOf(c, names.length + i) * 100)),
      known.length ? 0 : [level, role.group, role.name, role.search], pooled, elig];
    for (const k of known) lists[k] = entry;
    if (!known.length) lists[`${level === "intern" ? "i" : "j"}-${role.id}`] = entry;
  }
  const total = roles.length, as = (x) => JSON.stringify(x);
  writeFileSync(new URL("../../site/reviewer/asked.js", import.meta.url), `// Made by research/requirements/mine.mjs from ${total.toLocaleString("en")} US postings in the open Stapply job dataset (CC0). Do not edit by hand.
// NAMES: skills and majors. LISTS: role -> [postings, employers, [skill, % that name it, ...], [major, %, ...], [% bachelor's, master's, PhD, high school], a role of its own: [level, group, name, search] (else 0), 1 if internship and full-time postings were pooled, [% naming U.S. citizenship or export control, % naming a clearance]]
export const POSTINGS = ${total};
export const BUILT = ${as(new Date().toISOString().slice(0, 10))};
export const NAMES = ${as([...used.keys()])};
export const LISTS = {
${Object.entries(lists).map(([k, v]) => `${as(k)}:${as(v)}`).join(",\n")}
};
`);
  console.log(`${hits.size} read, ${Object.keys(lists).length} lists (${Object.values(lists).filter((l) => l[5]).length} new, ${Object.values(lists).filter((l) => l[6]).length} pooled), ${used.size} names`);
}
}
