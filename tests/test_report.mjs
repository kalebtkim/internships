import assert from "node:assert/strict";
import { boxesOf, clusters, grouped, locate, portfolioHTML, quote, reportHTML } from "../site/reviewer/report.js";

// two Letter pages (612 x 792 points) stacked: page 2 starts at y = 792
const pages = [{ top: 0, width: 612, height: 792 }, { top: 792, width: 612, height: 792 }];
const line = (page, y, text, x = 50, w = 400, h = 11) => ({ page, x, y: pages[page].top + y, w, h, text });
const lines = [
  line(0, 40, "Kaleb Kim"), line(0, 60, "Computer Engineering student"),                              // 0 1
  line(0, 120, "Software Engineer Intern, Acme"), line(0, 134, "Built a thing with Python"), line(0, 148, "Responsible for the website"), // 2 3 4
  line(0, 400, "Skills: Python, C, Git", 50, 300),                                                    // 5
  line(0, 780, "last line of page one"), line(1, 20, "first line of page two"),                       // 6 7
];
const layout = { lines, pages };

// ---- boxes
{
  const b = boxesOf(layout, [3, 4, 2]);
  assert.equal(b.length, 1, "lines that follow each other share a box, whatever order they are asked in");
  assert.deepEqual(b[0], { page: 0, x: 50, y: 120, right: 450, bottom: 159 });
  assert.equal(boxesOf(layout, [0, 2]).length, 2, "lines with a gap do not");
  assert.equal(boxesOf(layout, [6, 7]).length, 2, "and a box never runs over the end of a page");
  assert.deepEqual(boxesOf(layout, [99, 5]).map((x) => x.y), [400], "a line that is not there is skipped");
  assert.deepEqual(boxesOf(layout, []), []);
  assert.equal(boxesOf(layout, [5, 5, 5]).length, 1, "a line asked for twice is one box");
  const l = locate(layout, [7]);
  assert.deepEqual(l, [{ page: 1, x: 50, y: 20, w: 400, h: 11 }], "y is from the top of its own page");
}

// ---- close-ups
{
  const boxes = [{ page: 0, x: 50, y: 100, w: 300, h: 12 }, { page: 0, x: 50, y: 160, w: 300, h: 12 }, { page: 0, x: 50, y: 500, w: 300, h: 12 }, { page: 1, x: 50, y: 30, w: 300, h: 12 }];
  const c = clusters(boxes, () => 792);
  assert.equal(c.length, 3, "two near boxes share a close-up; a far one and one on another page have their own");
  assert.deepEqual([c[0].page, c[0].y0, c[0].y1, c[0].boxes.length], [0, 66, 206, 2]);
  assert.deepEqual([c[2].page, c[2].y0 >= 0], [1, true]);
  const top = clusters([{ page: 0, x: 0, y: 2, w: 10, h: 10 }], () => 792)[0];
  assert.equal(top.y0, 0); assert.ok(top.y1 - top.y0 >= 110, "never shorter than the least, and never above the page");
  const bottom = clusters([{ page: 0, x: 0, y: 785, w: 10, h: 5 }], () => 792)[0];
  assert.ok(bottom.y1 <= 792 && bottom.y1 - bottom.y0 >= 110, "nor below it");
  assert.equal(quote("short"), "short"); assert.equal(quote("x".repeat(200)).length, 96); assert.ok(quote("x".repeat(200)).endsWith("…"));
}

// ---- the document
const data = {
  title: "Resume feedback - <Software engineer>", role: "Resume feedback for Software engineer", date: "December 26, 2026",
  scores: { fit: { pct: "34%", low: "29%", high: "38%", note: "Likely range 29% to 38%." }, parts: [{ label: "Requirements", pct: "26%", note: "of what postings ask for is on your resume" }, { label: "Relevance", pct: "–", note: "" }], extra: [{ label: "Skim score", pct: "10%", note: "quick look" }] },
  layout, pages: [{ url: "blob:p1", w: 612, h: 792 }, { url: "blob:p2", w: 612, h: 792 }], heat: { url: "blob:heat", w: 1224, h: 3168, note: "Drawn for 20 seconds." },
  findings: [
    { n: 1, cat: "Layout and wording", priority: true, title: "Start bullets with what you did", why: "“Responsible for” names the job, not your part in it.", lines: [4], video: "https://www.youtube.com/watch?v=x&t=1s" },
    { n: 2, cat: "Skills", priority: true, title: "Move these skills from your skills list into bullets", why: "Recruiters skip skills lists.", lines: [5], skills: [{ say: "Python", note: "62%" }, { say: "Git" }] },
    { n: 3, cat: "Skills", priority: false, title: "Show these skills in bullets", why: "Nowhere on your resume.", lines: [], add: [3], skills: [{ say: "Docker", note: "31%" }] },
    { n: 4, cat: "Degree", priority: false, title: "Add your degree", why: "No education section was found.", lines: [], nowhere: "Your education section is part of the resume as a whole." },
    { n: 5, cat: "Your work", priority: false, title: "Spread over three places", why: "Several spots.", lines: [0, 2, 5, 7], notes: ["One more note."] },
  ],
  strengths: [{ say: "Python", seen: "92%", lines: [3] }], hisGaps: ["Docker"], closing: [],
};
const html = reportHTML(data); if (process.env.DUMP) { (await import("node:fs")).writeFileSync("/tmp/report.html", html); }
{
  assert.ok(html.startsWith("<!doctype html>"));
  assert.ok(html.includes("<title>Resume feedback - &lt;Software engineer&gt;</title>"), "the title is escaped");
  assert.ok(!html.includes("<Software") && !html.includes("undefined") && !html.includes("[object"), "nothing leaks");
  // the marked pages: one box per box per page, numbered, in percent of the page
  const sheet1 = html.split('<section class="sheet">')[1];
  assert.ok(sheet1.includes('alt="Your resume, page 1"') && sheet1.includes('class="box priority"') && sheet1.includes("<b>1</b>") && sheet1.includes("<b>2</b>"), "problems 1 and 2 are on page one");
  assert.ok(sheet1.includes(`left:${(50 - 5) / 612 * 100}%;top:${(148 - 2) / 792 * 100}%`), "problem 1 sits at its line, in percent of the page");
  assert.ok(sheet1.includes('class="box good"'), "what works is outlined in green");
  assert.ok(sheet1.includes('class="box add"') && sheet1.includes("<b>3</b>"), "a skill that is nowhere is pointed at where to put it, on the page that line is on");
  assert.ok(sheet1.includes('class="box other"'), "a problem that is not a first thing is the other colour");
  const sheet2 = html.split('<section class="sheet">')[2];
  assert.ok(sheet2.includes("page 2") && sheet2.includes("<b>5</b>"), "the line on page two is boxed on page two");
  // the cover
  const cover = html.split('<section class="cover">')[1].split("</section>")[0];
  assert.ok(cover.includes("34%") && cover.includes("Likely range 29% to 38%.") && cover.includes("Skim score") && cover.includes("10%"));
  assert.ok(cover.includes("Do these first") && cover.includes("Start bullets with what you did") && !cover.includes("Add your degree"), "only the first things are on the cover");
  // the cards
  const card = (n) => html.split('<article class="card').slice(1).find((c) => c.includes(`<span class="num">${n}</span>`));
  assert.ok(card(1).includes("Do first") && card(1).includes("Responsible for the website") && card(1).includes('<div class="shot"') && card(1).includes("Source: <a"), "a card quotes the line, shows it close up, and cites the video");
  assert.ok(card(2).includes("<li>Python <small>62%</small></li>") && card(2).includes("<li>Git</li>") && card(2).includes("Skills: Python, C, Git"));
  assert.ok(card(3).includes("add here") && card(3).includes("where a recruiter reads most closely") && !card(3).includes("Responsible"), "missing skills: a dashed spot, and no quoted lines");
  assert.ok(card(4).includes("part of the resume as a whole") && !card(4).includes('class="shot"'));
  assert.ok(card(5).includes("One more note.") && (card(5).match(/class="shot"/g) || []).length === 2 && card(5).includes("and 1 more place:"), "at most two close-ups, and the rest is said");
  // close-up geometry: the image is shifted up by the crop's top and scaled to the crop
  assert.ok(/aspect-ratio:612 \/ 1\d\d(?:\.\d+)?"/.test(card(1)), "the close-up's shape is the page's width by the crop's height");
  assert.ok(html.includes("blob:heat") && html.includes("Where recruiters look") && html.includes("Drawn for 20 seconds."));
  assert.ok(html.includes("<h2>Already working</h2>") && html.includes("Python <small>92%</small>") && html.includes("On his list and not fully shown"));
  assert.ok(html.includes("never uploaded"), "the footer says it stayed on the device");
  // by category: a table on the cover, then a section for each, its problems in order
  const table = cover.split('<table class="sum">')[1].split("</table>")[0];
  assert.ok(table.indexOf("Layout and wording") < table.indexOf("Skills") && table.includes('href="#f2"') && table.includes('href="#f3"'), "the cover lists each category with links to its problems");
  const sections = html.split('<section class="catsec">').slice(1);
  assert.deepEqual(sections.map((x) => x.match(/<h2>([^<]+)</)[1]), ["Layout and wording", "Skills", "Degree", "Your work"], "a section for each category that has problems, in the order they come");
  assert.ok(sections[1].indexOf('id="f2"') < sections[1].indexOf('id="f3"'), "and each section's problems by number");
  assert.ok(cover.includes('href="#f1"') && html.includes('id="f1"'), "a number on the cover goes to its card");
}
{
  // a resume with no problems, no heat picture, no skills groups
  const clean = reportHTML({ ...data, findings: [], heat: null, strengths: [], hisGaps: [] });
  assert.ok(clean.includes("Nothing stands out to fix") && !clean.includes("Where recruiters look") && !clean.includes("<h2>Already working</h2>"));
  // HTML in a resume line is quoted, not run
  const evil = reportHTML({ ...data, layout: { ...layout, lines: lines.map((l, i) => (i === 4 ? { ...l, text: '<img src=x onerror=alert(1)>' } : l)) } });
  assert.ok(evil.includes("&lt;img src=x onerror=alert(1)&gt;") && !evil.includes("<img src=x onerror"));
}

// ---- categories
{
  const f = [{ n: 1, cat: "B", priority: true }, { n: 2, cat: "A", kind: "advice" }, { n: 3, cat: "B" }, { n: 4, cat: "C" }];
  const g = grouped(f, ["A", "B", "Z"], { B: "about b" }, { C: "7 to fix" });
  assert.deepEqual(g.map((x) => [x.name, x.items.map((i) => i.n), x.count, x.blurb, x.tag]), [["A", [2], 0, "", undefined], ["B", [1, 3], 2, "about b", undefined], ["Z", [], 0, "", undefined], ["C", [4], 1, "", "7 to fix"]], "ordered as asked, others after, advice is not a thing to fix, and a category with nothing is still there");
}

// ---- a portfolio
{
  const photo = { url: "blob:photo", w: 1920, h: 4000 };
  const site = {
    kicker: "Portfolio feedback", title: "Portfolio feedback - <Kaleb>", heading: "Kaleb <Kim>", sub: "https://k.example/", date: "December 26, 2026",
    scores: { fit: { pct: "79%", label: "Overall", note: "Likely range 59% to 87%." }, parts: [{ label: "First seconds", pct: "54%", note: "placed" }, { label: "Projects", pct: "83%", note: "" }], extra: [{ label: "Skim score", pct: "100%", note: "seven things" }] },
    order: ["First seconds", "Projects", "Role fit"], blurbs: { "First seconds": "Where eyes land." },
    findings: [
      { n: 1, cat: "First seconds", kind: "priority", title: "A way to reach you is not where a viewer looks", found: "2 on the page.", fix: "Put an email link near the top.", base: "Most pages do.", source: [{ name: "NN/g", url: "https://nng.example/" }], boxes: [{ x: 960, y: 3000, w: 400, h: 40 }, { x: 100, y: 120, w: 300, h: 30 }] },
      { n: 2, cat: "Projects", kind: "other", title: "No project has a live link", fix: "Add one.", where: "on /projects" },
      { n: 3, cat: "Role fit", kind: "advice", title: "3 of 5 skills are not on your site", fix: "Name them if true.", chips: [{ say: "Rust", note: "required", kind: "miss" }, { say: "C", note: "preferred" }] },
    ],
    goods: [{ x: 200, y: 300, w: 500, h: 60 }], working: [{ cat: "Projects", label: "3 projects shown" }], pages: [{ label: "Home", path: "/", note: "Photographed" }],
    sections: [{ title: "How far a viewer gets", html: "<p>already escaped <b>html</b></p>" }], closing: ["Judged against: Intern, Acme."], note: "A judgement.",
  };
  const pictures = { first: { url: "blob:first", w: 1920, h: 1080, note: "first note" }, whole: { url: "blob:whole", w: 1920, h: 4000, note: "whole note" }, photo, scale: 1, aligned: true };
  const html = portfolioHTML({ ...site, pictures });
  assert.ok(html.includes("<title>Portfolio feedback - &lt;Kaleb&gt;</title>") && html.includes("Kaleb &lt;Kim&gt;") && !html.includes("<Kim>") && !html.includes("undefined") && !html.includes("[object"), "escaped, nothing leaks");
  const cover = html.split('<section class="cover">')[1].split("</section>")[0];
  assert.ok(cover.includes("79%") && cover.includes("Skim score") && cover.includes("By category") && cover.includes("Do these first") && cover.includes("Put an email link near the top.") && !cover.includes("Add one."), "the cover: scores, the categories, and what to do first, with what to do");
  assert.ok(cover.includes("1 to fix") && cover.includes("All good") === false && cover.includes("Advice only"), "a category with only advice is not 'to fix', and one with problems is");
  // the first screen: a box at the home page's px, in percent of the picture; one that is below it is not drawn there
  const first = html.split('<section class="sheet">')[1].split("</section>")[0];
  assert.ok(first.includes('src="blob:first"') && first.includes('class="box priority"') && first.includes("<b>1</b>") && first.includes('class="box good"'));
  assert.equal((first.match(/class="box priority"/g) || []).length, 1, "the box at y=3000 is below the first screen");
  assert.ok(first.includes(`left:${(100 - 14) / 1920 * 100}%;top:${(120 - 8) / 1080 * 100}%`), "in percent of the first screen's px");
  const whole = html.split('<section class="sheet">')[2].split("</section>")[0];
  assert.ok(whole.includes("The whole page") && (whole.match(/class="box priority"/g) || []).length === 2, "the whole page has both");
  assert.ok(html.indexOf("How far a viewer gets") < html.indexOf("The whole page") && html.indexOf("The whole page") < html.indexOf("Each problem, by category"), "first screen, what it shows, the whole page, then the problems");
  // the cards
  const card = (n) => html.split('<article class="card').slice(1).find((c) => c.includes(`<span class="num">${n}</span>`));
  assert.ok(card(1).includes("<dt>What we found</dt><dd>2 on the page.</dd>") && card(1).includes('<dd class="do">Put an email link near the top.</dd>') && card(1).includes("<dt>How common</dt>") && card(1).includes('<a href="https://nng.example/">NN/g</a>'));
  assert.equal((card(1).match(/class="shot"/g) || []).length, 2, "a close-up for each of its two places, which are far apart");
  assert.ok(card(2).includes("Fix next · on /projects") && !card(2).includes("What we found") && !card(2).includes('class="shot"'));
  assert.ok(card(3).includes("Advice") && card(3).includes('<li class="miss">Rust <small>required</small></li>') && card(3).includes("<li class=\"\">C <small>preferred</small></li>"));
  // boxes only go on a photograph that is the page that was measured
  const loose = portfolioHTML({ ...site, pictures: { ...pictures, aligned: false } });
  assert.ok(!loose.includes('class="box') && loose.includes("no boxes are drawn") && !loose.includes('class="shot"'), "no boxes, and it says so");
  // a scaled photograph: boxes are in page px, the picture in its own
  const half = portfolioHTML({ ...site, pictures: { ...pictures, photo: { ...photo, w: 960, h: 2000 }, first: { ...pictures.first, w: 960, h: 540 }, whole: { ...pictures.whole, w: 960, h: 2000 }, scale: 0.5 } });
  assert.ok(half.split('<section class="sheet">')[1].includes(`left:${(50 - 7) / 960 * 100}%;top:${(60 - 4) / 540 * 100}%`), "the box is scaled with the photograph");
  // no photograph: the findings still stand
  const none = portfolioHTML({ ...site, pictures: null });
  assert.ok(none.includes("No photograph of the page was taken") && none.includes("Each problem, by category") && !none.includes('class="box') && none.includes("already escaped <b>html</b>"));
  assert.ok(html.includes("Already working") && html.includes("3 projects shown") && html.includes("<td>/</td>") && html.includes("Judged against: Intern, Acme."));
}
// ---- the short summary, what each fix is worth, and the score if they were done
{
  const base = { kicker: "Portfolio feedback", title: "t", heading: "H", date: "d", scores: { fit: { pct: "50%", label: "Overall", note: "n" }, parts: [], extra: [] },
    findings: [{ n: 1, cat: "A", kind: "priority", title: "Fix <one>", fix: "do it", points: 7.4 }, { n: 2, cat: "A", kind: "priority", title: "Fix two", fix: "do that", points: 0.2 }, { n: 3, cat: "A", kind: "other", title: "Fix three", fix: "x", points: 12 }],
    summary: ["Overall 50%, <likely> between 30% and 60%.", "The most valuable change: fix one."], projected: { count: 2, from: "50%", to: "58%" } };
  const html = portfolioHTML(base), cover = html.split('<section class="cover">')[1].split("Each problem, by category")[0];
  assert.ok(html.includes('<section class="brief"><h2>In short</h2><p>Overall 50%, &lt;likely&gt; between 30% and 60%.</p>'), "the summary under the score, escaped");
  assert.ok(cover.includes("+7 points") && !cover.includes("+0 point") && !cover.includes("+12"), "points in the first list; under half a point shows none; a fix that is not on the list stays off it");
  assert.ok(cover.includes("Doing both would take the overall score from 50% to about 58%."), "the score if the first fixes were done");
  assert.ok(html.includes('id="f3"') && html.split('id="f3"')[1].split("</article>")[0].includes("+12 points"), "every card has its points");
  const none = portfolioHTML({ ...base, summary: undefined, projected: null, findings: base.findings.map((f) => ({ ...f, points: undefined })) });
  assert.ok(!none.includes("In short") && !none.includes("Doing both") && !none.includes('class="worth"'), "without them, nothing is printed");
  // the resume's report carries the same
  const layoutless = reportHTML({ ...data, findings: [{ n: 1, cat: "Skills", priority: true, title: "Show these", why: "w", lines: [], points: 18 }], summary: ["Fit 40%."], projected: { lead: "Showing the top 2 skills in bullets (+18, +9 points)", count: 2, from: "20%", to: "47%", what: "Requirements" }, heat: null, strengths: [], hisGaps: [] });
  assert.ok(layoutless.includes("In short") && layoutless.includes("+18 points") && layoutless.includes("Showing the top 2 skills in bullets (+18, +9 points) would take the Requirements from 20% to about 47%"));
}
console.log("report ok");
