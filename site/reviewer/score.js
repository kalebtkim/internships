// The parts of a resume's score for one role, from the resume's layout and the simulated recruiters' scans. No page code here, so it can be tested.
//
// What a skill is worth depends on where it sits. A skill in a bullet under a job that is about the role counts in full. The same skill in a bullet
// under a job about something else counts for less, and one that is only in a skills list counts for half (recruiters skip lists, an applicant
// tracking system does not). So a resume cannot score well by listing every skill under a job that has nothing to do with the role.

import { totals } from "./check.js";
import { relevance } from "./relevance.js";
import { fieldSkills, otherTitles } from "./target.js";

/** What a skill in a bullet counts for before the job it sits under is considered, and what one only in a list counts for where lists count at all. */
export const FLOOR = 0.2, LISTED = 0.5;

/**
 * Relevance as the hold-back reads it: 0 at or below LOW (as unrelated as resumes get: a few stray keywords), 1 at or above HIGH (what a resume plainly
 * about the role scores), between them in proportion. Relevance itself is shown as it is; this is how much of it the score asks for. Judgements.
 */
export const GATE = { low: 0.15, high: 0.7 };
export const gate = (relevance) => Math.min(1, Math.max(0, (relevance - GATE.low) / (GATE.high - GATE.low)));

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/**
 * Sets `credit` on each result of check(): 0..1, how much of the skill counts. A part in a bullet counts FLOOR plus the rest in proportion to how much the
 * job or project it sits under is about the role (rel, from relevance()); a part only listed counts `listed` (0 where lists do not count, as in his lists).
 * A part of a bundle counts as covered and present do: all of them, or any one for an "any" item.
 * A skill only in a list is believable in proportion to how much the work behind it is about the role: a list of skills over unrelated jobs counts for little.
 */
export function credit(found, rel, listed = LISTED) {
  const about = new Map();
  rel?.entries.forEach((e) => [...e.head, ...e.body].forEach((id) => about.set(id, e.score)));
  const bullet = (lines) => (rel ? Math.max(0, ...lines.map((id) => FLOOR + (1 - FLOOR) * (about.get(id) ?? 0))) : 1);
  listed *= rel ? 0.3 + 0.7 * rel.score : 1;
  for (const r of found) {
    const each = r.parts.map((p) => (p.state === "shown" ? bullet(p.lines) : p.state === "listed" ? listed : 0));
    r.credit = r.any ? Math.max(0, ...each) : mean(each);
  }
}

/**
 * layout, scans: the resume and the simulated recruiters' fixations (heatmap.js).
 * found: check() over the role's skills. own: the role's own list, [{ key, find, weight }]. titles, field: patterns for jobs in the role's field (target.js);
 * fieldName: the field, for its skills. list: whether skills only in a list count at all (a postings list: yes; his list: no).
 * degree: 0..1 or null, clarity: 0..1.
 * Returns the parts overall() blends, with relevance's detail and margin.
 */
export function scoreParts(layout, scans, { found, own, titles, field, fieldName, list, degree, clarity }) {
  const rel = relevance(layout, { titles, field, others: otherTitles(fieldName), skills: fieldSkills(fieldName, own), min: 25 });
  credit(found, rel, list ? LISTED : 0);
  const t = totals(found, scans);
  return {
    requirements: t.credited, listed: list ? t.present : null, bullets: t.covered, visibility: t.visible, clarity, degree,
    relevance: rel ? rel.score : null, relevanceGate: rel ? gate(rel.score) : null, relMargin: rel ? (gate(rel.high) - gate(rel.low)) / 2 : 0, rel, typical: t.typical,
  };
}
