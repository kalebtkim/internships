// Checks a resume's text against one role's list and a few habits he repeats. No page code here, so it can be tested.
//
// His rule: a skill only counts inside a bullet under a job or project. Skill lists and title lines do not count.

const WORK = new Set(["experience", "projects"]);
const CLUBS = /leadership|activit|extracurricular|involvement|organi[sz]ation|volunteer|member|club|service/i;
const MONTH = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b\.?|\b\d{1,2}\/(?:19|20)?\d{2}\b/i;
const YEAR = /\b(?:19|20)\d{2}\b/;

const isWork = (s) => WORK.has(s.type) || (s.type === "activities" && CLUBS.test(s.title));

// Lines joined into one text, so a phrase that wraps is still found, with the way back to the line numbers.
function joined(layout, ids) {
  let text = "";
  const starts = [];
  for (const id of ids) { starts.push([text.length, id]); text += layout.lines[id].text + " "; }
  return { text, starts };
}
function linesOf({ text, starts }, pattern) {
  const out = new Set();
  for (const m of text.matchAll(new RegExp(pattern.source, pattern.flags.replace("g", "") + "g"))) {
    const end = m.index + Math.max(m[0].length, 1);
    starts.forEach(([from, id], i) => { if (from < end && (starts[i + 1]?.[0] ?? Infinity) > m.index) out.add(id); });
  }
  return [...out];
}

/** state: "shown" in a bullet, "listed" only where he ignores it, or "missing". lines: where it is shown. */
export function check(layout, role) {
  const ids = layout.lines.map((_, i) => i), section = (i) => layout.sections[layout.lines[i].section];
  const body = (i) => layout.lines[i].kind === "lead" || layout.lines[i].kind === "text";
  const bullets = joined(layout, ids.filter((i) => isWork(section(i)) && body(i)));
  const everything = joined(layout, ids);
  const education = joined(layout, ids.filter((i) => section(i).type === "education"));
  return role.needs.map((need) => {
    const found = need.parts.map(({ name, find }) => {
      const where = need.where === "education" ? education : need.where === "anywhere" ? everything : bullets;
      const lines = linesOf(where, find);
      return { name, lines, state: lines.length ? "shown" : linesOf(everything, find).length ? "listed" : "missing" };
    });
    const shown = found.filter((p) => p.state === "shown").length;
    return { ...need, parts: found, scored: !need.extra && !need.ask, covered: need.any ? Math.min(shown, 1) : shown / (found.length || 1) };
  });
}

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** Share of his list that is there, and the share a recruiter's eyes land on in the simulated scans. */
export function totals(results, scans) {
  const looks = scans.map((s) => new Set(s.map((f) => f.line)));
  const seen = (lines) => (looks.length && lines.length ? looks.filter((l) => lines.some((i) => l.has(i))).length / looks.length : 0);
  for (const r of results) {
    r.seen = r.any ? seen(r.parts.flatMap((p) => p.lines)) : mean(r.parts.map((p) => seen(p.lines)));
  }
  const scored = results.filter((r) => r.scored);
  return { covered: mean(scored.map((r) => r.covered)), noticed: mean(scored.map((r) => r.seen)) };
}

/** Layout and wording habits he brings up in video after video. lines: what to look at, when something is off. */
export function habits(layout) {
  const { lines, sections } = layout, ids = lines.map((_, i) => i);
  const type = (i) => sections[lines[i].section].type;
  const first = (...types) => sections.findIndex((s) => types.includes(s.type));

  const summary = ids.filter((i) => type(i) === "summary" && lines[i].kind === "text");
  const undated = ids.filter((i) => type(i) === "experience" && lines[i].kind === "role" && YEAR.test(lines[i].text) && !MONTH.test(lines[i].text));
  const beside = ids.filter((i) => ids.some((j) => lines[j].page === lines[i].page && lines[j].section !== lines[i].section
    && lines[i].x + lines[i].w < lines[j].x && Math.min(lines[i].y + lines[i].h, lines[j].y + lines[j].h) - Math.max(lines[i].y, lines[j].y) > lines[i].h * 0.4));
  const courses = ids.filter((i) => /\bcourse ?work\b|\brelevant courses\b/i.test(lines[i].text));
  const percents = ids.filter((i) => isWork(sections[lines[i].section]) && lines[i].kind !== "role" && /\d ?%/.test(lines[i].text));
  const school = first("education"), work = first("experience", "projects");
  // Bullets: the lines under a job or project that are not its title line.
  const bullets = ids.filter((i) => isWork(sections[lines[i].section]) && (lines[i].kind === "text" || lines[i].kind === "lead"));
  const plain = bullets.filter((i) => !/\d/.test(lines[i].text));
  const weak = bullets.filter((i) => /^[•◦▪●○‣∙·*–—-]?\s*(?:was |were )?(?:responsible for|worked on|worked with|helped(?: to)?|assisted (?:with|in|on)|participated in|involved in|duties included|tasked with|in charge of)\b/i.test(lines[i].text));

  return [
    { ok: school >= 0 && (work < 0 || school < work), good: "Education is above your work", bad: school < 0 ? "No education section found" : "Move education to the top", why: "He wants it up top for students, so he does not have to go looking for the degree.", video: "ChVzhx5307o", at: 1070, lines: school < 0 ? [] : sections[school].lines },
    { ok: !undated.length, good: "Job dates have months", bad: "Add the month to every job date", why: "2024 to 2025 could be two years or two weeks, and he assumes the worst.", video: "7Wx7Ykxz3pA", at: 930, lines: undated },
    { ok: beside.length < 3, good: "One column", bad: "Use one column", why: "He says no resume should have two.", video: "6mRw4DP_Sgw", at: 783, lines: [] },
    { ok: !summary.length, good: "No summary", bad: "Cut the summary", why: "He skips it unless you are changing careers.", video: "hkE9gYZdoCo", at: 951, lines: summary },
    { ok: !courses.length, good: "No coursework list", bad: "Cut the coursework", why: "“Relevant coursework is never relevant.”", video: "2CL1UZK34Rs", at: 805, lines: courses },
    // The two below are common resume advice, not from his videos, so they carry no link.
    { ok: bullets.length < 4 || plain.length / bullets.length <= 0.75, good: "Numbers in your bullets", bad: `Put a number in more bullets (${bullets.length - plain.length} of ${bullets.length} have one)`, why: "The heatmap score counts a result with a number as one of the five things a recruiter takes in. How many, how fast, how much or how often.", lines: plain.slice(0, 8) },
    { ok: weak.length < 2, good: "Bullets say what you did", bad: "Start bullets with what you did", why: "“Responsible for” and “worked on” name the job, not your part in it. Say what you built, fixed or changed.", lines: weak },
    { ok: percents.length < 3, good: "Few percentages", bad: `Cut some percentages (${percents.length} lines have one)`, why: "He says they mean little outside sales and management. Other advice disagrees.", video: "otsVp-6_YCs", at: 963, lines: percents },
  ];
}
