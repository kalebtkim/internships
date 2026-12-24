// The resume check: what counts as shown, what is only listed, and the layout habits.
import assert from "node:assert/strict";
import { check, habits, totals } from "../site/resume/check.js";
import { NEEDS } from "../site/resume/needs.js";
import { ROLES } from "../site/roles.js";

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
const job = (...bullets) => ["experience", "Experience", [["role", "Firmware Intern May 2026 Aug. 2026"], ...bullets.map((t) => ["text", t])]];
const get = (layout, role, say) => check(layout, NEEDS[role]).find((r) => r.say.startsWith(say));
const state = (layout, role, say, part) => get(layout, role, say).parts.find((p) => p.name === part).state;

// a skill counts in a bullet, not in a skills list or beside a project's title
{
  const r = resume(school, ["skills", "Skills", [["text", "Languages: Python, SQL"]]], ["projects", "Projects", [["role", "Rover Linux, C++ Jan. 2026"], ["text", "Wrote the motor driver in C for an RTOS"]]]);
  assert.equal(state(r, "embedded", "Python, C", "Python"), "listed");
  assert.equal(state(r, "embedded", "Python, C", "C"), "shown");
  assert.equal(state(r, "embedded", "Python, C", "C++"), "listed");
  assert.equal(state(r, "embedded", "Linux", "Linux"), "listed");
  assert.equal(state(r, "embedded", "Linux", "RTOS"), "shown");
  assert.equal(state(r, "embedded", "Linux", "Shell scripting"), "missing");
  assert.equal(get(r, "embedded", "Python, C").covered, 1);
  assert.equal(get(r, "embedded", "Linux").covered, 1 / 3);
}

// look-alikes do not count
{
  const r = resume(["education", "Education", [["role", "Boston Latin School Boston, MA"]]], job("Javascript and C++ only, in Washington, D.C.", "Handled R&D orders to go"));
  assert.equal(state(r, "software", "One of", "Java"), "missing");
  assert.equal(state(r, "software", "One of", "JavaScript"), "shown");
  assert.equal(state(r, "software", "One of", "Go"), "missing");
  assert.equal(state(r, "embedded", "Python, C", "C"), "missing");
  assert.equal(state(r, "analyst", "Analysis", "R"), "missing");
  assert.equal(get(r, "software", "Degree").covered, 0);
}

// working with people, and being led
{
  const covered = (say, text) => get(resume(school, job(text)), "software", say).covered;
  for (const t of ["Built the arm with two other engineers", "Worked closely with the test group", "Served on a five-person design team", "Set up the simulator while teammates built the bridge"]) assert.equal(covered("Ability", t), 1, t);
  for (const t of ["Allocated 600 tasks across seven avionics teams", "Wrote the guide the team of six now uses", "Built it with the best tools"]) assert.equal(covered("Ability", t), 0, t);
  for (const t of ["Took direction from the lead professor", "Made changes from weekly code reviews", "Revised the mount after feedback from my manager"]) assert.equal(covered("Takes", t), 1, t);
  for (const t of ["Wrote the procedure for flight safety review", "Led a team of nine", "Designed a task manager"]) assert.equal(covered("Takes", t), 0, t);
}

// a phrase that wraps onto the next line is found, on both lines
{
  const r = resume(school, job("Trained a model using machine", "learning on sensor data"));
  assert.deepEqual(get(r, "scientist", "SQL").parts.find((p) => p.name === "Machine learning").lines.map((i) => r.lines[i].text), ["Trained a model using machine", "learning on sensor data"]);
}

// hardware words, and the ordinary words that look like them
{
  const covered = (role, say, text) => get(resume(school, job(text)), role, say).covered;
  assert.equal(covered("jSilicon", "RTL", "Wrote RTL for an ASIC and its clock circuit"), 1);
  assert.equal(covered("jSilicon", "CDC", "Closed static timing, clock domain crossing and RDC checks with UPF"), 1);
  assert.equal(covered("jSilicon", "CDC", "Read a CDC report on STAs"), 1 / 4);
  assert.equal(covered("jHardware", "Microcontrollers", "Read an IMU over I²C on an STM32"), 1);
  assert.equal(covered("jHardware", "PCB", "Laid out a four-layer board in KiCad"), 1);
  assert.equal(covered("jFpga", "FPGA", "Built a VHDL filter on an FPGA"), 1);
  assert.equal(covered("jControls", "Acceptance", "Sat with staff who track body fat"), 0);
  assert.equal(covered("jPower", "ETAP", "Washington, D.C. office"), 0);
  assert.equal(covered("mechatronics", "C++", "Drove a rover with ROS 2 in C++ and Python"), 1);
  assert.equal(covered("mechatronics", "C++", "Studied rosters in Python"), 1 / 3);
  // one-word traps found by running real resumes
  assert.equal(covered("jCloud", "Nice", "Modeled a plate with four clearance holes"), 0);
  assert.equal(covered("jNetwork", "Networking", "Cut parts on the CNC router"), 0);
  assert.equal(covered("jAnalog", "Analog", "Wrote a complementary filter"), 0);
  assert.equal(covered("jProduct", "Presenting", "Used three communication protocols"), 0);
  assert.equal(covered("jBattery", "Master", "Built it"), 0);
  assert.equal(covered("jFpga", "Works", "Ran a cross-functional review"), 1);
}

// totals: extra credit and questions are left out, and nothing is noticed that is not there
{
  const r = resume(school, job("Wrote C for an RTOS on Linux with bash, an LLM and an FPGA with two engineers", "Took direction from my mentor"));
  const found = check(r, NEEDS.embedded), all = [r.lines.map((_, line) => ({ line }))];
  assert.deepEqual(totals(found, all), { covered: 1, noticed: 1 });
  assert.deepEqual(totals(found, [[{ line: 0 }]]), { covered: 1, noticed: 0 });
  assert.equal(found.filter((x) => !x.scored).length, 1);
}

// habits
{
  const bad = (r) => habits(r).filter((h) => !h.ok).map((h) => h.bad.split(" ").slice(0, 3).join(" "));
  assert.deepEqual(bad(resume(school, job("Built a thing"))), []);
  assert.deepEqual(bad(resume(["summary", "Summary", [["text", "Hard worker"]]], ["experience", "Experience", [["role", "Intern 2024 2025"]]], ["education", "Education", [["role", "Bachelor of Science 2026"], ["text", "Relevant coursework: Circuits"]]])),
    ["Move education to", "Add the month", "Cut the summary", "Cut the coursework"]);
  assert.deepEqual(bad(resume(school, job("Cut cost 10%", "Raised yield 12%", "Saved 9% of time"))), ["Cut some percentages"]);
  assert.deepEqual(bad(resume(school, ["experience", "Experience", [["text", "a", 40, 200], ["text", "b", 40, 214], ["text", "c", 40, 228]]], ["skills", "Skills", [["text", "d", 300, 200], ["text", "e", 300, 214], ["text", "f", 300, 228]]])), ["Use one column"]);
}

// habits that come from no video: numbers in bullets, and openers that name the job instead of the work
{
  const bad = (r) => habits(r).filter((h) => !h.ok).map((h) => h.bad.split(" ").slice(0, 3).join(" "));
  assert.deepEqual(bad(resume(school, job("Built a thing", "Fixed a thing", "Wrote a thing"))), []);   // too few bullets to say
  assert.deepEqual(bad(resume(school, job("Built a thing", "Fixed a thing", "Wrote a thing", "Led a thing", "Cut build time 40%"))), ["Put a number"]);
  assert.deepEqual(bad(resume(school, job("Cut cost 3x", "Cut time 2x", "Wrote 4 tools", "Led 5 people"))), []);
  assert.deepEqual(bad(resume(school, job("Responsible for the test bench 2x", "Worked on firmware 3x", "Wrote a driver", "Led 2 people"))), ["Start bullets with"]);
  assert.deepEqual(bad(resume(school, job("Responsible for the test bench 2x", "Built a driver 4x", "Wrote a tool 3x", "Led 2 people"))), []);
}

// the requirement lists mined from postings, the skills they name, and the O*NET panels
{
  const { LISTS, NAMES, POSTINGS } = await import("../site/resume/asked.js");
  const { skillFind } = await import("../site/resume/skills.js");
  const ONET = await import("../site/resume/onet.js");
  assert.ok(POSTINGS > 100000);
  for (const key of Object.keys(NEEDS)) assert.ok(LISTS[key], `no postings list for ${key}`);
  for (const [key, l] of Object.entries(LISTS)) {
    assert.ok(NEEDS[key] || l[5], key);                                // a role of its own says what it is
    assert.ok(l[0] >= 8 && l[1] >= 8, key);                            // enough postings and employers to say anything (his own roles need fewer than new ones)
    assert.ok(l[2].length >= 8, key);                                  // at least four skills
    for (let i = 0; i < l[2].length; i += 2) { assert.ok(skillFind(NAMES[l[2][i]]) instanceof RegExp, NAMES[l[2][i]]); assert.ok(l[2][i + 1] > 0 && l[2][i + 1] <= 100, key); }
    if (l[5]) { assert.ok(["intern", "job"].includes(l[5][0]), key); assert.ok(!l[5][3] || ROLES[l[5][3]], key); }
    if (ONET.ID[key]) assert.ok(!ONET.ROLES[ONET.ID[key]] || ONET.ROLES[ONET.ID[key]][3].length > 0, key);
  }
  // a skill is not credited for the word it hides in
  assert.equal(skillFind("Energy modeling").test("Please request a quote"), false);
  assert.equal(skillFind("Energy modeling").test("ran an energy model of the plant"), true);
  assert.equal(skillFind("Presentations").test("food presentation on the line"), false);
  assert.equal(skillFind("Presentations").test("gave weekly presentations to the board"), true);
  // the degree patterns line up with the names stored beside the counts
  const { MAJORS, DEGREES } = await import("../site/resume/majors.js");
  assert.ok(MAJORS["Computer science"].test("B.S. in Computer Science") && DEGREES.bachelor.test("B.S. in Computer Science"));
  assert.equal(MAJORS.Biology.test("Bachelor of Science in Accounting"), false);
  assert.equal(MAJORS["Communications or journalism"].test("degree in telecommunications engineering"), false);
  assert.equal(MAJORS["Communications or journalism"].test("degree in communications, marketing or a related field"), true);
}

// every role has a real list, and a search to link to if it names one
for (const [key, r] of Object.entries(NEEDS)) {
  assert.ok(!r.search || ROLES[r.search], key);
  assert.ok(r.level === "intern" || r.level === "job", key);
  assert.ok(r.needs.every((n) => n.ask || n.parts.length && n.parts.every((p) => p.find instanceof RegExp)), key);
}
console.log("resume check ok");
