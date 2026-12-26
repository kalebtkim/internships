// Which few things to do first: the order, the duplicates, the cap, and nothing when nothing is wrong.
import assert from "node:assert/strict";
import { mergeFixes, resumeBrief, topActions } from "../site/reviewer/advice.js";

const skill = (say, share, state = "missing") => ({ say, share, covered: 0, parts: [{ name: say, state, lines: [] }] });
const gains = { A: 17, B: 9, C: 5, D: 3, E: 2 };
const points = (x) => gains[x.say] ?? null;
const entry = (head, score, known = true) => ({ head: [head], score, known, hits: [], title: false, lines: 0 });
const habit = (id, bad = `Fix ${id}`) => ({ id, ok: false, bad, why: "why", lines: [] });
const text = (ids) => ids.map((i) => `Job ${i}`).join(" ");

// nothing wrong, nothing suggested
assert.deepEqual(topActions({}), []);
assert.deepEqual(topActions({ gaps: [], entries: [entry(0, 0.9)], habits: [], checks: [], degree: { state: "match" } }), []);

// skills come in order of gain, with the gain shown; a skill with no known gain shows none
{
  const out = topActions({ gaps: [skill("B", 20), skill("A", 40), skill("C", 10)], points });
  assert.deepEqual(out.map((a) => a.title), ["Show A in a bullet", "Show B in a bullet", "Show C in a bullet"]);
  assert.deepEqual(out.map((a) => a.points), [17, 9, 5]);
  assert.equal(topActions({ gaps: [{ ...skill("X", null), share: null }], points })[0].points, null);
}

// a skill only in a skills list is asked to move into a bullet
assert.match(topActions({ gaps: [skill("A", 40, "listed")], points })[0].title, /Move A from your skills list into a bullet/);

// at most five, and no more than three skills while something else is wrong
{
  const gaps = ["A", "B", "C", "D", "E"].map((s) => skill(s, 30));
  const out = topActions({ gaps, points, habits: [habit("dates"), habit("columns"), habit("summary")] });
  assert.equal(out.length, 5);
  assert.equal(out.filter((a) => a.kind === "skill").length, 3);
  assert.equal(topActions({ gaps, points, limit: 2 }).length, 2);
  // with nothing else wrong, skills fill the list up to five
  assert.equal(topActions({ gaps, points }).length, 5);
}

// work that is not about the role, the degree, layout and quality all come through; strong work is left alone
{
  const out = topActions({ entries: [entry(0, 0.1), entry(1, 0.9), entry(2, 0.2, false)], text, habits: [habit("dates")], checks: [{ id: "tools", bad: "Name tools", why: "w", lines: [] }], degree: { state: "none" } });
  assert.deepEqual(new Set(out.map((a) => a.kind)), new Set(["work", "habit", "check", "degree"]));
  assert.equal(out.filter((a) => a.kind === "work").length, 2);
  assert.ok(!out.some((a) => a.title.includes("Job 1")));
}

// the same advice from a habit and a quality check is given once, the habit's
{
  const habits = [habit("numbers", "Put a number in more bullets (3 of 9 have one)")], checks = [{ id: "impact", bad: "Put a number in more bullets (3 of 9 lines have one)", why: "w", lines: [] }, { id: "voice", bad: "Open more bullets with what you did", why: "w", lines: [] }];
  assert.deepEqual(mergeFixes(habits, checks).map((f) => f.id), ["numbers", "voice"]);
  assert.equal(topActions({ habits, checks }).filter((a) => /number in more bullets/.test(a.title)).length, 1);
}

// the same skill named twice is one action; a GPA advisory ranks below a real problem
{
  assert.equal(topActions({ gaps: [skill("A", 40), skill("A", 40)], points }).length, 1);
  const out = topActions({ habits: [habit("dates")], checks: [{ id: "gpa", bad: "No GPA found", why: "w", lines: [] }] });
  assert.deepEqual(out.map((a) => a.kind), ["habit", "gpa"]);
}

// the plain sentences about a resume, and the score if the first actions were done
{
  const fit = { score: 0.4, low: 0.3, high: 0.5 }, parts = { requirements: 0.2, visibility: 0.8, relevance: null, clarity: 0.9, listed: 0.5, rel: { entries: [] } }, seconds = { quick: 7.4, usual: 20 };
  const acts = [{ kind: "skill", points: 12 }, { kind: "skill", points: 6 }, { kind: "habit", points: null }];
  const { lines, projected } = resumeBrief({ fit, parts, quick: 0.3, usual: 0.5, seconds, gaps: 5, listed: 2, offTopic: 1, entries: 4, actions: acts });
  assert.match(lines[0], /^Fit 40%, likely between 30% and 50%\. What works: clarity \(90%\) and visibility \(80%\)\. What holds it back: requirements \(20%\)\./);
  assert.match(lines[1], /7\.4 seconds would notice 30%.*20 seconds, 50%/);
  assert.match(lines[2], /5 skills this role asks for are missing or only in a skills list \(2 only in the list.*about 18 points to Requirements/);
  assert.match(lines[3], /1 of your 4 jobs or projects/);
  assert.deepEqual(projected, { lead: "Showing the top 2 skills in bullets (+12, +6 points)", count: 2, from: "20%", to: "38%", what: "Requirements" }, "only actions with a number are added, to Requirements, and the sentence says so");
  assert.equal(resumeBrief({ fit, parts, seconds, actions: [{ kind: "skill", points: 12 }] }).projected, null, "one action: nothing to add up");
  assert.equal(resumeBrief({ fit: { score: 0.95, low: 0.9, high: 1 }, parts: { requirements: 1 }, seconds, actions: [{ kind: "skill", points: 20 }, { kind: "skill", points: 20 }] }).projected.to, "100%", "never over 100%");
  assert.equal(resumeBrief({ fit, parts, seconds }).lines.length, 1, "nothing missing, nothing said about it");
}

console.log("advice ok");
