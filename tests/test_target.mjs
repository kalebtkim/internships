// Judging against a job posting, how much of a resume's work is about the role, how well a resume is built, and the same posting on portfolios and GitHub.
import assert from "node:assert/strict";
import { check, clarity, degreeFit, degreeScore, habits, overall, totals, worth } from "../site/reviewer/check.js";
import { entries, relevance } from "../site/reviewer/relevance.js";
import { workLines } from "../site/reviewer/check.js";
import { quality } from "../site/reviewer/quality.js";
import { GATE, beats, credit, gate, requirementsScale, scoreParts } from "../site/reviewer/score.js";
import { CALIBRATION } from "../site/reviewer/calibration.js";
import { FIELDS, fieldSkills, fieldTitles, plainTitle, postingAsked, postingNeeds, postingRole, roleField, roleScore, roleTitles, termsOf, textFit, titleFind } from "../site/reviewer/target.js";
import { skillFind } from "../site/reviewer/skills.js";
import { assess } from "../site/reviewer/portfolio.js";
import { review as reviewGithub } from "../site/reviewer/github.js";
const near = (a, b, eps, what) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} is not within ${eps} of ${b}`);

// [section type, title, [[kind, text, x?, y?]]] to the shape heatmap.js reads from a PDF
function resume(...sections) {
  const layout = { pages: [{ width: 612, height: 792, top: 0 }], lines: [], sections: [] };
  let y = 0;
  sections.forEach(([type, title, rows], section) => {
    const lines = [["heading", title], ...rows].map(([kind, text, x = 40, at = (y += 14)]) => layout.lines.push({ kind, text, section, page: 0, x, y: at, w: 200, h: 10 }) - 1);
    layout.sections.push({ type, title, lines });
  });
  return layout;
}
const school = ["education", "Education", [["role", "Texas A&M University"], ["role", "Bachelor of Science in Computer Engineering Aug. 2026 May 2030"]]];
const job = (title, ...bullets) => ["experience", "Experience", [["role", title], ...bullets.map((t) => ["text", t])]];
const project = (title, ...bullets) => ["projects", "Projects", [["role", title], ...bullets.map((t) => ["text", t])]];

const POSTING = { title: "Embedded Software Intern", company: "Acme", level: "internship", field: "embedded software", titleTerms: ["embedded", "firmware"],
  required: ["RTOS", "Debugging", "Python"], preferred: ["Linux"], majors: ["Computer engineering"], citizen: true, clearance: false };

// ---- a posting as a role
{
  assert.deepEqual(termsOf("Embedded Software Engineering Intern, Summer 2027"), ["embedded", "software"]);
  assert.deepEqual(termsOf("Back end, Java"), ["back", "end", "java"]);
  assert.equal(titleFind([]), null);
  assert.ok(titleFind(["c++"]).test("C++ Developer"));
  assert.ok(titleFind(["embedded"]).test("Embedded Systems Intern") && !titleFind(["embedded"]).test("Unembedded"), "a term matches from the start of a word");
  const needs = postingNeeds(POSTING);
  assert.deepEqual(needs.map((n) => [n.say, n.share, n.label]), [["RTOS", 100, "required"], ["Debugging", 100, "required"], ["Python", 100, "required"], ["Linux", 50, "preferred"]]);
  const role = postingRole(POSTING);
  assert.deepEqual([role.level, role.group, role.name], ["intern", "Your job posting", "Embedded Software Intern, Acme"]);
  assert.ok(role.titles.test("Firmware Intern") && role.titles.test("Embedded Systems Intern") && !role.titles.test("Cashier"));
  assert.equal(postingRole({ ...POSTING, level: "full-time", company: "" }).level, "job");
  const a = postingAsked(POSTING);
  assert.deepEqual([a.posting, a.citizen, a.clearance, a.majors], [true, 100, 0, [["Computer engineering", 100]]]);
  assert.deepEqual(a.parts.map((p) => p.label), ["required", "required", "required", "preferred"]);
  assert.ok(roleTitles({ name: "Mechanical design", group: "Engineering" }).titles.test("Mechanical Engineering Intern"));
}

// ---- the posting's list is judged out of its whole weight
{
  const r = resume(school, job("Firmware Intern May 2026 Aug. 2026", "Debugged a motor driver on an RTOS", "Wrote Python test scripts"), ["skills", "Skills", [["text", "Linux"]]]);
  const found = check(r, { needs: postingNeeds(POSTING) });
  assert.deepEqual(found.map((f) => f.label), ["required", "required", "required", "preferred"], "the label survives check()");
  const t = totals(found, []);
  near(t.covered, 3 / 3.5, 1e-12, "three required skills shown in bullets, the preferred one only in a list");
  near(t.present, 1, 1e-12, "everything is somewhere on the page");
  assert.equal(t.typical, 4);
  assert.equal(worth(found, found[0]), Math.round(100 / 3.5), "a required skill is worth its share of the whole list");
  assert.equal(worth(found, found[3]), Math.round(50 / 3.5));
  const none = totals(check(resume(school), { needs: postingNeeds(POSTING) }), []);
  assert.deepEqual([none.covered, none.present], [0, 0]);
}

// ---- the same skills in work that is about something else
{
  const relevant = resume(school, job("Firmware Intern May 2026 Aug. 2026", "Debugged SPI faults on an RTOS with a logic analyzer", "Wrote Python scripts to test the boot path"), ["skills", "Skills", [["text", "Python, Linux, RTOS"]]]);
  const stuffed = resume(school, job("Cashier Jun. 2025 Aug. 2025", "Handled cash and helped customers find items", "Opened and closed the store", "Used Python, Linux, an RTOS and debugging tools at home"), ["skills", "Skills", [["text", "Python, Linux, RTOS, Debugging, C, Rust, Go, Java, Docker, Kubernetes, SQL, Git"]]]);
  const vague = resume(school, job("Software Intern Jun. 2025 Aug. 2025", "Responsible for helping with the website", "Worked on various tasks for the team"), ["skills", "Skills", [["text", "Python, RTOS"]]]);
  const needs = postingNeeds(POSTING), role = postingRole(POSTING);
  const own = needs.map((n) => ({ key: n.say, find: n.parts[0].find, weight: n.share }));
  const rate = (layout) => {
    const found = check(layout, { needs }), reading = [layout.lines.map((_, line) => ({ line }))];
    const parts = scoreParts(layout, reading, { found, own, titles: role.titles, field: role.field, fieldName: POSTING.group, list: true, clarity: clarity(habits(layout)), degree: degreeScore(degreeFit(layout, postingAsked(POSTING))) });
    return { parts, ...overall(parts, { relevanceGate: parts.relMargin }) };
  };
  const good = rate(relevant), bad = rate(stuffed), weak = rate(vague);
  assert.ok(good.parts.requirements > 0.85, `${good.parts.requirements}`);
  assert.ok(bad.parts.requirements < 0.5 && bad.parts.requirements < good.parts.requirements - 0.4, `naming everything under a cashier's job and in a list is not doing the work: ${bad.parts.requirements}`);
  assert.ok(bad.parts.listed > 0.9, "an applicant tracking system would still find every skill");
  assert.ok(good.parts.relevance > 0.9 && good.parts.relevanceGate === 1, `${good.parts.relevance}`);
  assert.ok(bad.parts.relevance < 0.45 && bad.parts.relevanceGate < 0.5, `${bad.parts.relevance}`);
  assert.ok(good.score > 0.7, `${good.score}`);
  assert.ok(bad.score < 0.3, `${bad.score}`);
  assert.ok(weak.score >= bad.score, `a weak resume in the right field (${weak.score}) is not worse than a stuffed one from another (${bad.score})`);
  assert.ok(good.score > weak.score + 0.3);
  assert.ok(bad.low <= bad.score && bad.score <= bad.high);
}
{
  const titles = titleFind(["embedded", "firmware"]), skills = [{ find: /\bRTOS\b/, weight: 1 }, { find: /\bPython\b/, weight: 1 }];
  const on = job("Firmware Intern May 2026", "Ported an RTOS to a new board", "Wrote a Python flasher"), off = job("Cashier Jun. 2025", "Handled cash", "Closed the store");
  // newest first counts most
  const newOn = relevance(resume(on, project("Pizza site", "Built a menu page")), { titles, skills }).score;
  const newOff = relevance(resume(off, ["projects", "Projects", [["role", "Rover firmware"], ["text", "Ran an RTOS on it"]]]), { titles, skills }).score;
  assert.ok(newOn > newOff, "the same two kinds of work, in the other order, score less");
  // each entry: title and bullets
  const titleOnly = relevance(resume(job("Embedded Intern", "Answered phones")), { titles, skills }).entries[0];
  near(titleOnly.score, 0.4 + 0.6 * 0.5, 1e-12, "a title in the field is 40% of an entry, and its bullets count for at least half even when they name no tool");
  const noTitleNoSkill = relevance(resume(job("Cashier", "Answered phones")), { titles, skills }).entries[0];
  assert.equal(noTitleNoSkill.score, 0, "without a title in the field, bullets that name no skill score nothing");
  const bulletsOnly = relevance(resume(job("Cashier", "Ported an RTOS", "Wrote a Python flasher")), { titles, skills }).entries[0];
  near(bulletsOnly.score, 0.6, 1e-12, "bullets that all name main skills are the other 60%");
  assert.deepEqual(bulletsOnly.hits.length, 2);
  // a phrase wrapped onto the next line still counts, on both lines
  const wrapped = relevance(resume(job("Cashier", "Tuned the real time", "operating system for the board")), { skills: [{ find: /real time operating system/i, weight: 1 }] }).entries[0];
  assert.equal(wrapped.hits.length, 2);
  // nothing to judge: no work, or nothing to compare to
  assert.equal(relevance(resume(school), { titles, skills }), null);
  assert.equal(relevance(resume(on), { titles: null, skills: [] }), null);
  // a skill with a small share of the top skill's weight is not a main skill
  const minor = relevance(resume(job("Cashier", "Used Excel daily")), { skills: [{ find: /\bRTOS\b/, weight: 40 }, { find: /Excel/, weight: 5 }], min: 25 });
  assert.equal(minor.score, 0);
  assert.ok(relevance(resume(job("Cashier", "Used Excel daily")), { skills: [{ find: /Excel/, weight: 5 }] }).score > 0, "no minimum counts every skill");
  // two title lines are one entry; bullets with no title are their own
  const two = resume(["experience", "Experience", [["role", "Firmware Intern"], ["role", "Acme Robotics Austin, TX May 2026"], ["text", "Ported an RTOS"], ["role", "Tutor"], ["text", "Taught algebra"]]]);
  assert.deepEqual(entries(two).map((e) => [e.head.length, e.body.length]), [[2, 1], [1, 1]]);
  assert.deepEqual(entries(resume(["experience", "Experience", [["text", "Ported an RTOS"]]])).map((e) => [e.head.length, e.body.length]), [[0, 1]]);
  // only the newest six count
  const many = resume(["experience", "Experience", Array.from({ length: 9 }, (_, i) => [["role", i < 6 ? "Cashier" : "Embedded Intern"], ["text", "Handled cash"]]).flat()]);
  assert.equal(relevance(many, { titles, skills }).entries.length, 6);
  assert.equal(relevance(many, { titles, skills }).score, 0, "entries past the sixth are not read");
}

// ---- a role's field: what its roles are called and what they ask for
{
  assert.deepEqual(FIELDS.slice(0, 3), ["Software", "IT and support", "Hardware"]);
  const softwareTitles = fieldTitles("Software");
  for (const t of ["Backend Engineer", "Software Engineering Intern", "DevOps Engineer"]) assert.ok(softwareTitles.test(plainTitle(t)), t);
  for (const t of ["Cashier", "Teaching Assistant", "Northline Freight"]) assert.equal(softwareTitles.test(plainTitle(t)), false, t);
  assert.equal(fieldTitles("Nonsense"), null);
  // help desk and administration work is its own field, not software
  const itTitles = fieldTitles("IT and support");
  for (const t of ["IT Support Intern", "Help Desk Technician", "Systems Administrator"]) assert.ok(itTitles.test(plainTitle(t)) && !softwareTitles.test(plainTitle(t)), t);
  assert.equal(roleField({ group: "Software", search: "it" }), "IT and support");
  assert.equal(roleField({ group: "Software", search: "backend" }), "Software");
  assert.equal(roleField({ group: "Hardware", search: "it" }), "Hardware", "only the cut-out kinds of role move");
  assert.equal(relevance(resume(school, job("IT Support Intern May 2026", "Reset passwords in Active Directory")), { ...roleTitles({ name: "Software engineer", group: "Software", search: "software" }), skills: fieldSkills("Software", []), min: 25 }).entries[0].title, false, "an IT job is not a software job");
  assert.equal(plainTitle("C++ Developer, (Intern)"), "c++ developer intern ");
  // a field adds the skills only a few fields ask for; a skill every field asks for stays out, unless the role's own list has it
  const generic = fieldSkills("Software", []).map((s) => s.key);
  assert.ok(generic.length > 10 && !generic.includes("Excel") && !generic.includes("Project management"), "everyone's skills tell nothing about the field");
  const own = fieldSkills("Software", [{ key: "Excel", find: /Excel/, weight: 30 }, { key: "Python", find: skillFind("Python"), weight: 58 }]);
  assert.equal(own.find((s) => s.key === "Excel").weight, 30);
  assert.equal(own.find((s) => s.key === "Python").weight, 58);
  assert.deepEqual(fieldSkills("Nonsense", []), []);

  // a backend engineer is relevant to the software role even though the role's own list names none of Go, Kubernetes or Docker
  const backend = resume(school, job("Backend Engineer Jun. 2023 Present", "Rebuilt the tracking service in Go, cutting response time 60%", "Moved 14 scheduled jobs to Kubernetes", "Wrote the on-call runbook the team uses"),
    project("Trailcast Python, PostgreSQL, Docker", "Combined weather feeds to forecast trail conditions"));
  const cashier = resume(school, job("Cashier Jun. 2025 Aug. 2025", "Handled cash and helped customers", "Opened and closed the store", "Trained two new hires"));
  const software = (layout) => relevance(layout, { ...roleTitles({ name: "Software engineer", group: "Software" }), skills: fieldSkills("Software", [{ key: "Python", find: skillFind("Python"), weight: 58 }]), min: 25 });
  assert.ok(software(backend).score > 0.6, `${software(backend).score}`);
  const sw = software(backend);
  assert.ok(sw.low <= sw.score && sw.score <= sw.high);
  const partly = software(resume(school, job("Cashier Jun. 2025", "Handled cash", "Opened the store", "Used Python at home", "Closed up")));
  assert.ok(partly.low < partly.score && partly.score < partly.high, "the cutoff for full marks is a judgement, so a score it decides comes with the results under a stricter and a looser one");
  // a job titled in the field is about it even if its bullets name no tool
  assert.ok(sw.entries[0].title && sw.entries[0].score >= 0.7, `${sw.entries[0].score}`);
  assert.ok(software(cashier).score < 0.05, `${software(cashier).score}`);
  // a company name that looks like a field's word is not a job in the field
  const freight = resume(school, ["experience", "Experience", [["role", "Barista Jun. 2025"], ["role", "Northline Freight Cafe"], ["text", "Made drinks"]]]);
  assert.equal(relevance(freight, { field: fieldTitles("Business") }).entries[0].title, false, "only the first title line is read for the field's jobs");
  assert.equal(relevance(resume(school, ["experience", "Experience", [["role", "Freight Planner Jun. 2025"], ["role", "Acme"], ["text", "Made plans"]]]), { field: fieldTitles("Business") }).entries[0].title, true);
}

// ---- resume quality
{
  const good = resume(["contact", "Kaleb Kim", [["contact", "kaleb@example.com 979-555-0123 github.com/kalebtkim"]]], ["education", "Education", [...school[2], ["text", "GPA: 3.7 / 4.0"]]],
    job("Firmware Intern May 2026 Aug. 2026", "Cut boot time 30% by rewriting the C driver for an RTOS on an STM32", "Debugged 12 SPI faults with a logic analyzer and Python scripts", "Shipped a Linux flasher used by 5 teammates"),
    ["skills", "Skills", [["text", "C, Python, RTOS"]]]);
  const poor = resume(["education", "Education", [["role", "Texas A&M"]]], job("Cashier", "Responsible for cash", "Worked on the till", "Helped customers"));
  const g = quality(good), p = quality(poor);
  assert.ok(g.score > 0.85 && p.score < 0.55, `${g.score} and ${p.score}`);
  assert.ok(g.low <= g.score && g.score <= g.high && p.low <= p.score && p.score <= p.high);
  assert.deepEqual(g.checks.filter((c) => !c.ok).map((c) => c.id), []);
  assert.deepEqual(p.checks.filter((c) => !c.ok).map((c) => c.id), ["impact", "voice", "tools", "complete", "gpa"]);
  assert.equal(p.score, quality(resume(["education", "Education", [["role", "Texas A&M"], ["text", "GPA 3.9"]]], job("Cashier", "Responsible for cash", "Worked on the till", "Helped customers"))).score, "the GPA check is advice: it does not move the score");
  for (const [text, found] of [["GPA: 3.6", true], ["3.85/4.0", true], ["3.2 GPA", true], ["Class of 2026", false], ["Python 3.11", false]]) assert.equal(quality(resume(["education", "Education", [["role", "State U"], ["text", text]]])).checks.find((c) => c.id === "gpa").ok, found, text);
  const lines = (q, id) => q.checks.find((c) => c.id === id).lines;
  assert.equal(lines(p, "voice").length, 3, "each weak opening is pointed at");
  assert.equal(lines(p, "impact").length, 3);
  // the same bullets, with and without what was done and how much
  const vague = quality(resume(school, job("Intern", "Helped with the project", "Worked on the website")));
  const clear = quality(resume(school, job("Intern", "Built the website in React, cutting load time 40%", "Fixed 9 bugs found in testing with Jest")));
  assert.ok(clear.parts.impact > vague.parts.impact && clear.parts.specificity > vague.parts.specificity);
  assert.equal(vague.parts.impact, 0);
  // length: pages and crowding
  const twoPages = { ...resume(school, job("Intern", "Built a site in React, 40% faster")), pages: [{ width: 612, height: 792, top: 0 }, { width: 612, height: 792, top: 792 }] };
  assert.ok(quality(twoPages).parts.length < 0.75 && quality(twoPages).checks.find((c) => c.id === "length").bad.startsWith("2 pages"));
  const crowded = resume(school, job("Intern", ...Array.from({ length: 80 }, () => "Built a React site, cutting load time 40% for every one of the many users of it")));
  assert.ok(quality(crowded).parts.length < 0.6, `${quality(crowded).parts.length}`);
  // nothing to judge in bullets: those parts are left out, not zero
  const bare = quality(resume(school));
  assert.deepEqual([bare.parts.impact, bare.parts.specificity], [null, null]);
  assert.ok(bare.score > 0);
}

// ---- a portfolio and a GitHub profile against a posting
{
  const rect = (x, y, w, h) => [x, y, x + w, y + h];
  const page = (over = {}) => ({
    title: "Kaleb Kim, firmware engineer", lang: "en", viewport: "width=device-width", description: "Embedded software projects", robots: "", words: 400, scripts: 2, height: 2400,
    text: "Rover firmware: I debugged the motor driver and ported an RTOS. Test scripts in Python.",
    headings: [{ level: 1, text: "Kaleb Kim", rect: rect(80, 120, 600, 80) }],
    links: [{ text: "Rover firmware", href: "https://github.com/kalebtkim/rover", rect: rect(80, 400, 300, 30) }],
    images: [], ...over,
  });
  const reviewSite = (p, opts) => assess([p], opts);
  const none = reviewSite(page());
  assert.equal(none.role, null); assert.equal(none.parts.role, null);
  const r = reviewSite(page(), { posting: POSTING });
  assert.deepEqual(r.role.found.map((s) => [s.name, s.hit]), [["RTOS", true], ["Debugging", true], ["Python", true], ["Linux", false]]);
  near(r.role.skills, 3.0 / 3.5, 1e-12, "required skills in full, the preferred one missing");
  assert.equal(r.role.field, true, "the title and description use the posting's words for its field");
  near(r.parts.role, 0.75 * (3 / 3.5) + 0.25, 1e-12, "three quarters skills, one quarter field");
  const off = reviewSite(page({ title: "Kaleb Kim", description: "", text: "I like gardening.", headings: [{ level: 1, text: "Kaleb Kim", rect: rect(80, 120, 600, 80) }], links: [] }), { posting: POSTING });
  assert.deepEqual([off.role.skills, off.role.field, off.parts.role], [0, false, 0]);
  // a posting only changes the score through Role fit
  assert.equal(none.parts.first, r.parts.first);
  // a posting that lists no skills has nothing to judge, so it adds nothing
  assert.equal(reviewSite(page(), { posting: { ...POSTING, required: [], preferred: [] } }).parts.role, null);

  const data = {
    profile: { name: "Kaleb", bio: "Embedded software student", followers: 0, created_at: "2022-01-01T00:00:00Z", public_repos: 2, blog: "", email: null },
    repos: [{ name: "rover-firmware", description: "RTOS motor driver", language: "C", topics: ["debugging"], fork: false, archived: false, stargazers_count: 0, pushed_at: "2026-12-01T00:00:00Z", html_url: "https://github.com/k/rover-firmware" },
      { name: "recipes", description: "Cooking", language: "Python", topics: [], fork: false, archived: false, stargazers_count: 0, pushed_at: "2026-11-01T00:00:00Z", html_url: "https://github.com/k/recipes" },
      { name: "linux", description: "Linux kernel fork", language: "C", topics: [], fork: true, archived: false, stargazers_count: 0, pushed_at: "2026-11-01T00:00:00Z", html_url: "https://github.com/k/linux" }],
    events: [], merged: 0, profileReadme: null, detail: [],
  };
  const now = new Date("2026-12-24T00:00:00Z");
  const base = reviewGithub(data, now);
  assert.equal(base.role, null); assert.equal(base.parts.role, null);
  const g = reviewGithub(data, now, POSTING);
  assert.deepEqual(g.role.found.map((s) => [s.name, s.hit]), [["RTOS", true], ["Debugging", true], ["Python", true], ["Linux", false]], "a fork's name does not count, a repo's description, topic and language do");
  assert.equal(g.role.field, true, "the bio says what field");
  near(g.parts.role, 0.75 * (3 / 3.5) + 0.25, 1e-12, "same weights as a portfolio");
  assert.ok(g.overall.low <= g.overall.score && g.overall.score <= g.overall.high);
  assert.equal(base.parts.activity, g.parts.activity);
}

// ---- a few pairs of skills and fields for roleScore
assert.equal(roleScore({ skills: null, field: true }), null);
assert.equal(roleScore({ skills: 0.5, field: null }), 0.5);
assert.equal(textFit("Rust and C++", { ...POSTING, required: [], preferred: [] }).skills, null);
// ---- a resume whose headings the reader could not tell from the text
{
  // no experience or projects section was found: everything outside education, skills and contact is the resume's work
  const flat = resume(["summary", "Headline", [["role", "Embedded Software Engineer"], ["role", "Wrote the motor driver for an RTOS in C"], ["text", "Debugged SPI faults with an oscilloscope"]]],
    ["education", "Education", [["role", "Texas A&M University"]]], ["skills", "Skills", [["text", "Python, RTOS"]]]);
  const work = workLines(flat);
  assert.equal(work.real, false);
  assert.deepEqual(work.ids.map((i) => flat.lines[i].text), ["Embedded Software Engineer", "Wrote the motor driver for an RTOS in C", "Debugged SPI faults with an oscilloscope"]);
  const found = check(flat, { needs: postingNeeds(POSTING) });
  assert.equal(found.find((f) => f.say === "RTOS").parts[0].state, "shown", "a bullet counts as a bullet even when no heading said it was work");
  assert.equal(found.find((f) => f.say === "Python").parts[0].state, "listed", "the skills list is still a list");
  const [only] = entries(flat);
  assert.deepEqual([only.head.map((i) => flat.lines[i].text), only.body.length], [["Embedded Software Engineer"], 2], "one entry, titled by its first line");
  assert.ok(relevance(flat, { titles: titleFind(["embedded"]), skills: [{ find: skillFind("RTOS"), weight: 50 }] }).score > 0.9);
  // with a real section, the lines outside it are not work
  assert.equal(workLines(resume(school, job("Intern", "Built a thing"), ["summary", "Summary", [["text", "Loves C"]]])).real, true);
  assert.equal(workLines(resume(school)).ids.length, 0);
}

// ---- an entry that says nothing about its field is not counted against the resume
{
  const titles = titleFind(["embedded"]), skills = [{ find: /\bRTOS\b/, weight: 50 }], others = fieldTitles("Office and service");
  const intern = job("Embedded Intern May 2026", "Ported an RTOS to a board", "Answered phones");
  const both = relevance(resume(intern, project("Study Planner", "Made a planner for finals week")), { titles, skills, others });
  assert.equal(both.entries[1].known, false, "no field in its title, none of the skills in its lines");
  near(both.score, relevance(resume(intern), { titles, skills, others }).score, 1e-12, "so it does not change the average");
  assert.equal(relevance(resume(project("Study Planner", "Made a planner")), { titles, skills, others }), null, "all unknown: nothing to judge");
  const till = relevance(resume(intern, job("Cashier Jun. 2025", "Handled cash")), { titles, skills, others });
  assert.equal(till.entries[1].known, true, "a cashier is a kind of job in another field");
  assert.ok(till.score < both.score, "and counts against it");
  assert.equal(relevance(resume(job("Cashier", "Handled cash")), { titles: null, skills, others }).entries[0].known, true);
}

// ---- where a skill sits, and what is counted
{
  near(gate(GATE.low), 0, 1e-12, "as unrelated as resumes get"); near(gate(GATE.high), 1, 1e-12, "what a resume plainly about the role scores");
  near(gate((GATE.low + GATE.high) / 2), 0.5, 1e-12, "in proportion between"); assert.equal(gate(0), 0); assert.equal(gate(1), 1);
  assert.ok(GATE.low > 0 && GATE.low < GATE.high && GATE.high <= 1, "the ends come from real resumes and must stay in order");
  // fields are scaled so they are comparable: every scale is inside its bounds, and a field that was not measured is left alone
  for (const [field, s] of Object.entries(CALIBRATION.requirements.scale)) assert.ok(s >= 0.6 && s <= 2.5, `${field} ${s}`);
  assert.equal(requirementsScale("A field nobody measured"), 1);
  // the share of real resumes a score beats, from 21 percentile points
  const q = Array.from({ length: 21 }, (_, i) => i / 20);
  assert.equal(beats(q, 0), "0%"); assert.equal(beats(q, 0.5), "50%"); assert.equal(beats(q, 0.52), "55%"); assert.equal(beats(q, 5), "over 95%");
  // how many skills only listed count: as many as the work shows, and never fewer than TUNE.FREE
  {
    const mk = (state, share) => ({ share, parts: [{ state, lines: state === "shown" ? [3] : [] }] });
    const found = [mk("shown", 50), ...Array.from({ length: 10 }, (_, i) => mk("listed", 40 - i))];
    credit(found, { score: 1, entries: [{ head: [2], body: [3], score: 1 }] }, 0.5);
    assert.equal(found.filter((r) => r.credit > 0).length, 1 + 2, "one skill shown: the free two more from the list count");
    assert.deepEqual(found.slice(1, 3).map((r) => r.credit > 0), [true, true], "the ones worth most");
    const many = [...Array.from({ length: 6 }, () => mk("shown", 30)), ...Array.from({ length: 10 }, (_, i) => mk("listed", 20 - i))];
    credit(many, { score: 1, entries: [{ head: [2], body: [3], score: 1 }] }, 0.5);
    assert.equal(many.filter((r) => r.credit > 0).length, 6 + 6, "six shown: six listed count");
  }
  const found = [{ parts: [{ state: "shown", lines: [3] }] }, { parts: [{ state: "listed", lines: [] }] }, { parts: [{ state: "missing", lines: [] }] },
    { any: true, parts: [{ state: "missing", lines: [] }, { state: "shown", lines: [3] }] }, { parts: [{ state: "shown", lines: [3] }, { state: "missing", lines: [] }] }];
  const rel = { score: 0.5, entries: [{ head: [2], body: [3], score: 0.5 }] };
  credit(found, rel, 0.5);
  assert.deepEqual(found.map((r) => r.credit), [0.2 + 0.8 * 0.5, 0.5 * (0.3 + 0.7 * 0.5), 0, 0.2 + 0.8 * 0.5, (0.2 + 0.8 * 0.5) / 2].map((v) => v), "bullet under a job half about the role; list scaled by how much of the work is about the role; any-of takes the best, a bundle the mean");
  credit(found, rel, 0);
  assert.equal(found[1].credit, 0, "where lists do not count");
  credit(found, null);
  assert.equal(found[0].credit, 1, "without a view of the work, a bullet counts in full");
  // only the best few skills count, so many skills worth little do not add up to a few that are shown
  // shares 60, 40, 30 and the rest 5 each add to 235: a typical posting names 2 of them, and the two named by most are worth 100
  const list = (credits) => credits.map((c, i) => ({ scored: true, share: [60, 40, 30][i] ?? 5, credit: c, covered: 0, present: 1, seen: 0, parts: [{ lines: [] }] }));
  const spread = totals(list(Array(24).fill(0.1)), []), few = totals(list([1, 1, 1, ...Array(21).fill(0)]), []);
  assert.ok(spread.credited < 0.2, `${spread.credited}`);
  assert.ok(few.credited > 0.9, `${few.credited}`);
  assert.ok(spread.typical >= 1);
  // visibility is of what counts: missing skills are not held against it a second time
  const seenAll = [Array.from({ length: 30 }, (_, line) => ({ line }))];
  const some = list([1, 1, 0, 0]).map((r) => ({ ...r, parts: [{ lines: [0] }] }));
  assert.equal(totals(some, seenAll).visible, 1);
  assert.equal(totals(list([0, 0]), seenAll).visible, 0);
}
console.log("target ok");
