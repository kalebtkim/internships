// How much of a resume's work is about the role it is judged against, apart from how many of the role's skills it names.
//
// Naming Python and Git somewhere does not make a resume about software. So each job and project is judged on its own, from two things:
// whether its title line says the role's field, and how many of its lines (title and bullets) name one of the field's skills. The score is those
// entries averaged, the newest first counting most, so a good fit in an old job cannot carry a resume whose recent work is about something else.
// The numbers are a judgement, not measured; the page says so. No page code here, so it can be tested.

import { isWork, joined, linesOf } from "./check.js";
import { plainTitle } from "./target.js";

const MAX_ENTRIES = 6;          // a resume's first entries are its newest
const DECAY = 0.8;              // each older entry counts this much of the one above it
const TITLE = 0.4;              // of an entry: whether its title line is in the field; the rest is its bullets
const FULL = 0.34;             // a third of an entry's lines naming the field's skills is full marks for its bullets: plenty of good bullets name no tool
const FULL_RANGE = [0.5, 0.25]; // the score is also worked out with a stricter and a looser cutoff, and the page shows the spread, since the cutoff is a judgement
const FLOOR = 0.5;             // an entry whose title is in the field is about the field even if its bullets name no tool ("wrote the on-call runbook"): its bullets count for at least this
const LISTY = 4;               // a line naming this many of the field's skills is a list of keywords, not a sentence about work

const body = (l) => l.kind === "lead" || l.kind === "text";

/** The jobs and projects on a resume: { head: the title lines, body: the bullet lines under them }, in the order they appear. */
export function entries(layout) {
  const out = [];
  for (const section of layout.sections) {
    if (!isWork(section)) continue;
    let current = null, afterHead = false;
    for (const id of section.lines) {
      const line = layout.lines[id];
      if (line.kind === "role") {
        // A title line often takes two lines (the role, then the company and dates): they are one entry.
        if (current && afterHead) current.head.push(id); else out.push(current = { head: [id], body: [] });
        afterHead = true;
      } else if (body(line)) {
        if (!current) out.push(current = { head: [], body: [] });
        current.body.push(id);
        afterHead = false;
      }
    }
  }
  return out;
}

/**
 * target: { titles: a pattern for the words of a title in the role's field or null, field: a pattern for the kinds of job in its field or null,
 * skills: [{ find, weight }], min: the least weight a skill needs to count }. A title has a field's kind of job only on its first line, because
 * the next one is usually the company ("Northline Freight" is not a freight job).
 * others: a pattern for the kinds of job in other fields. An entry that is in none of the role's field, names none of its skills and has a title of no
 * field at all (a project called "Study Planner") says nothing either way, so it is left out of the average instead of counted as unrelated; one whose
 * title is a kind of job in another field (a cashier) is counted as not about the role.
 * Returns { score: 0..1, low, high: the score under a stricter and a looser cutoff, entries: [{ head, body, hits: the lines that name a field skill, title, known, lines: share of the entry's lines that do, score }] },
 * or null when there is nothing to judge: no jobs or projects on the resume that say anything, or nothing to compare them to.
 * A title line counts as a line: a project's stack ("Python, PostgreSQL, Docker") is often there and says what it is about.
 */
export function relevance(layout, { titles = null, field = null, others = null, skills = [], min = 0 }) {
  const main = skills.filter((s) => s.weight >= min), judged = titles || field;
  const found = entries(layout).slice(0, MAX_ENTRIES);
  if (!found.length || (!judged && !main.length)) return null;
  const rows = found.map((e) => {
    const every = [...e.head, ...e.body], text = joined(layout, every), named = new Map();
    for (const s of main) for (const id of linesOf(text, s.find)) named.set(id, (named.get(id) ?? 0) + 1);
    // A line that names four or more of the field's skills reads as a list of keywords, not as work, so it counts for half.
    const hits = new Set(named.keys()), lines = every.length ? [...named.values()].reduce((a, n) => a + (n >= LISTY ? 0.5 : 1), 0) / every.length : 0;
    const title = judged ? !!(titles?.test(plainTitle(e.head.map((id) => layout.lines[id].text).join(" "))) || field?.test(plainTitle(layout.lines[e.head[0]]?.text ?? ""))) : null;
    const first = plainTitle(layout.lines[e.head[0]]?.text ?? "");
    return { head: e.head, body: e.body, hits: [...hits], title, lines, known: !others || title !== false || hits.size > 0 || others.test(first) };
  });
  const said = rows.filter((r) => r.known);
  if (!said.length) return null;
  // One entry's score, under a cutoff for how many lines naming a skill is full marks for its bullets.
  const entry = (r, full) => {
    const bullets = main.length ? (r.title ? Math.max(FLOOR, Math.min(1, r.lines / full)) : Math.min(1, r.lines / full)) : null;
    return r.title == null ? bullets : bullets == null ? (r.title ? 1 : 0) : TITLE * (r.title ? 1 : 0) + (1 - TITLE) * bullets;
  };
  // Newest first counts most.
  const total = (full) => { let sum = 0, weight = 0; said.forEach((r, i) => { sum += DECAY ** i * entry(r, full); weight += DECAY ** i; }); return sum / weight; };
  const [strict, loose] = FULL_RANGE.map(total);
  return { score: total(FULL), low: strict, high: loose, entries: rows.map((r) => ({ ...r, score: entry(r, FULL) })) };
}
