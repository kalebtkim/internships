import assert from "node:assert/strict";
import { boxesOf, clusters, locate, quote, reportHTML } from "../site/reviewer/report.js";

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
  assert.ok(card(1).includes("do first") && card(1).includes("Responsible for the website") && card(1).includes('<div class="shot"') && card(1).includes("Source: <a"), "a card quotes the line, shows it close up, and cites the video");
  assert.ok(card(2).includes("<li>Python <small>62%</small></li>") && card(2).includes("<li>Git</li>") && card(2).includes("Skills: Python, C, Git"));
  assert.ok(card(3).includes("add here") && card(3).includes("where a recruiter reads most closely") && !card(3).includes("Responsible"), "missing skills: a dashed spot, and no quoted lines");
  assert.ok(card(4).includes("part of the resume as a whole") && !card(4).includes('class="shot"'));
  assert.ok(card(5).includes("One more note.") && (card(5).match(/class="shot"/g) || []).length === 2 && card(5).includes("and 1 more place:"), "at most two close-ups, and the rest is said");
  // close-up geometry: the image is shifted up by the crop's top and scaled to the crop
  assert.ok(/aspect-ratio:612 \/ 1\d\d(?:\.\d+)?"/.test(card(1)), "the close-up's shape is the page's width by the crop's height");
  assert.ok(html.includes("blob:heat") && html.includes("Where recruiters look") && html.includes("Drawn for 20 seconds."));
  assert.ok(html.includes("<h2>Already working</h2>") && html.includes("Python <small>92%</small>") && html.includes("On his list and not fully shown"));
  assert.ok(html.includes("never uploaded"), "the footer says it stayed on the device");
}
{
  // a resume with no problems, no heat picture, no skills groups
  const clean = reportHTML({ ...data, findings: [], heat: null, strengths: [], hisGaps: [] });
  assert.ok(clean.includes("Nothing stands out to fix") && !clean.includes("Where recruiters look") && !clean.includes("<h2>Already working</h2>"));
  // HTML in a resume line is quoted, not run
  const evil = reportHTML({ ...data, layout: { ...layout, lines: lines.map((l, i) => (i === 4 ? { ...l, text: '<img src=x onerror=alert(1)>' } : l)) } });
  assert.ok(evil.includes("&lt;img src=x onerror=alert(1)&gt;") && !evil.includes("<img src=x onerror"));
}
console.log("report ok");
