// The portfolio and GitHub reviewer: the attention model, the page and profile checks, and the fetcher's limits.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COLS, ROWS, bestShare, density, forReader, meanLuma, presenceGrid, printedIn, strongMap, taskRatio, featuresFromPixels, mass, positionDensity, reach, reachError, SPEEDS, pageDensity, reachedDepth, scaleFor, scrolled, secondsToReach, visitShare } from "../site/reviewer/attention.js";
import { DATA } from "../site/reviewer/attention-data.js";
import { scanPath } from "../site/reviewer/scan.js";
import { blend } from "../site/reviewer/blend.js";
import { assess, kindOf, onScreen, overall, pointsOf, projectsOf, review, scoreIfFixed, skim, summary, topFixes } from "../site/reviewer/portfolio.js";
import { LimitError, load, parseTarget, pointsOf as githubPoints, review as reviewGithub, scoreIfFixed as githubIfFixed, summary as githubSummary } from "../site/reviewer/github.js";
import { allowed, fetchPage } from "../pagefetch.js";
import { fetchVitals, summarize } from "../vitals.js";

const near = (a, b, eps, what) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} is not within ${eps} of ${b}`);

// ---- the glance: measured from UEyes
{
  for (const s of [1, 3, 7]) { const g = positionDensity(s); near(g.flat().reduce((a, b) => a + b, 0), 1, 1e-9, `density sums to 1 at ${s} s`); assert.equal(g.length, ROWS); assert.equal(g[0].length, COLS); }
  // what the analysis printed, to the precision it can claim: left half 63.5%, top half 67.0% at 7 s; 77.4% and 81.4% at 1 s
  const half = (g) => [mass(g, [0, 0, 0.5, 1]), mass(g, [0, 0, 1, 0.5])];
  const [l7, t7] = half(positionDensity(7)), [l1, t1] = half(positionDensity(1));
  near(l7, 0.635, 0.03, "left half at 7 s"); near(t7, 0.67, 0.03, "top half at 7 s");
  near(l1, 0.774, 0.03, "left half at 1 s"); near(t1, 0.814, 0.03, "top half at 1 s");
  assert.ok(l1 > l7 && t1 > t7, "looking spreads out as time passes");
  assert.throws(() => positionDensity(5));
  near(mass(positionDensity(3), [0, 0, 1, 1]), 1, 1e-9, "the whole page");
  near(mass(positionDensity(3), [0, 0, 0.5, 1]) + mass(positionDensity(3), [0.5, 0, 1, 1]), 1, 1e-9, "halves add up");
  // reach: more of the attention, more seconds, more chance; none or all stays in range
  assert.equal(reach(0, 7), 0); assert.equal(reach(1, 3), 1);
  assert.ok(reach(0.05, 7) > reach(0.05, 3) && reach(0.05, 3) > reach(0.05, 1));
  assert.ok(reach(0.1, 3) > reach(0.05, 3));
  near(reach(0.1, 3), 1 - 0.9 ** DATA.reachK["3"], 1e-12, "the formula");
  // regions that hold something are looked at more than blank ones of the same share, and the data says by how much
  for (const s of [1, 3, 7]) assert.ok(reach(0.05, s, true) > reach(0.05, s), `content at ${s} s`);
  assert.ok(reachError(7, true) >= reachError(3, true) && reachError(3, true) >= reachError(1, true));
  // the best spot for a region is at least as good as any spot, and a bigger region has more to gain
  const g7 = positionDensity(7), spot = bestShare(g7, 0.3, 0.1);
  assert.ok(spot >= mass(g7, [0, 0, 0.3, 0.1]) - 1e-9 && spot >= mass(g7, [0.35, 0.5, 0.65, 0.6]));
  assert.ok(bestShare(g7, 0.5, 0.2) > bestShare(g7, 0.3, 0.1));
  // the model was checked on pages it had not seen, and says how well
  const cv = (s, model) => DATA.cv.find((r) => r.seconds === s && r.model === model);
  for (const s of [1, 3, 7]) assert.ok(cv(s, "UEyes position prior").cc > cv(s, "NN/g left+top").cc && cv(s, "NN/g left+top").cc > cv(s, "Uniform").cc, `the prior beats simpler maps at ${s} s`);
  assert.ok(DATA.contentCv["7"].gain > 0.03 && DATA.contentCv["3"].gain > 0.015 && DATA.contentCv["1"].gain < 0.01);
}

// ---- features: the browser must read the same numbers Python fitted the model on
{
  const fx = JSON.parse(readFileSync(new URL("./fixtures/reviewer-features.json", import.meta.url), "utf8"));
  const raw = Buffer.from(fx.rgb, "base64"), rgba = new Uint8ClampedArray(fx.width * fx.height * 4);
  for (let i = 0; i < fx.width * fx.height; i++) { rgba[i * 4] = raw[i * 3]; rgba[i * 4 + 1] = raw[i * 3 + 1]; rgba[i * 4 + 2] = raw[i * 3 + 2]; rgba[i * 4 + 3] = 255; }
  const got = featuresFromPixels(rgba, fx.width, fx.height);
  let worst = 0, total = 0, n = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) for (let k = 0; k < 4; k++) { const d = Math.abs(got[r][c][k] - fx.features[r][c][k]); worst = Math.max(worst, d); total += d; n++; }
  assert.ok(worst < 1e-3 && total / n < 1e-4, `features differ from Python by up to ${worst}`);
  const withFeatures = density(7, got), without = density(7);
  near(withFeatures.flat().reduce((a, b) => a + b, 0), 1, 1e-9, "density with features sums to 1");
  assert.ok(withFeatures.flat().some((v, i) => Math.abs(v - without.flat()[i]) > 1e-4), "a screenshot's own contrast and edges move the map");
  assert.deepEqual(density(1, got), positionDensity(1), "at 1 second features add nothing, so they are not used");
  assert.deepEqual(scaleFor(1920, 1080), { k: 3, width: 640, height: 360 });
  assert.deepEqual(scaleFor(1024, 768), { k: 1, width: 1024, height: 768 });
}

// ---- a whole visit: Nielsen Norman Group's published shares by depth, and how 89 students' fixations spread across the screen
{
  const tall = 6000, full = (y0, y1) => visitShare([0, y0, 1920, y1], tall), across = (x0, x1) => visitShare([x0, 0, x1, tall], tall);
  near(full(0, 1080), 0.57, 1e-9, "above the fold"); near(full(1080, 2160), 0.17, 1e-9, "second screenful"); near(full(0, 2160), 0.74, 1e-9, "two screenfuls");
  near(full(0, 3240), 0.81, 1e-9, "three screenfuls"); near(full(0, tall), 1, 1e-9, "all of it");
  near(full(0, 540), 0.57 * 0.65, 1e-9, "top half of the first screen");
  near(across(0, 960), 0.67, 1e-9, "left half"); near(across(0, 192), 0.03, 1e-9, "leftmost 192 px"); near(across(576, 960), 0.37, 1e-9, "the content column, tenths 4 and 5"); near(across(0, 1920), 1, 1e-9, "all across");
  near(visitShare([0, 0, 1920, 2000], 2000), 1, 1e-9, "a short page is all there is to look at");
  assert.ok(visitShare([0, 0, 600, 300], 3000) > visitShare([1300, 0, 1900, 300], 3000), "left beats right");
  assert.equal(visitShare([2000, 0, 3000, 300], 3000), 0, "off the page to the right");
}

// ---- a portfolio page
const rect = (x, y, w, h) => [x, y, x + w, y + h];
const NOW = new Date("2026-12-24T12:00:00Z");
const page = (over = {}) => ({
  url: "https://kalebkim.dev/", title: "Kaleb Kim", lang: "en", viewport: "width=device-width, initial-scale=1", description: "Computer engineering student", robots: "", words: 400, scripts: 2, height: 2400,
  headings: [{ level: 1, text: "Kaleb Kim", rect: rect(80, 120, 600, 80) }],
  links: [{ text: "Rover firmware", href: "https://github.com/kalebtkim/rover", rect: rect(80, 400, 300, 30) }, { text: "Email me", href: "mailto:k@example.com", rect: rect(80, 1800, 200, 30) }],
  images: [{ alt: "Rover on a table", rect: rect(900, 300, 400, 300) }], ...over,
});
// a portfolio that does everything the checks ask, over two pages
const full = () => [
  page({ text: "Computer engineering student building firmware. 2026", description: "Firmware projects",
    headings: [{ level: 1, text: "Kaleb Kim", rect: rect(80, 120, 600, 80) }, { level: 2, text: "Projects", rect: rect(80, 500, 300, 40) }, { level: 3, text: "Rover", rect: rect(80, 560, 300, 30) }, { level: 3, text: "RTOS port", rect: rect(80, 700, 300, 30) }, { level: 3, text: "Boot bench", rect: rect(80, 840, 300, 30) }],
    links: [{ text: "Rover on GitHub", href: "https://github.com/kalebtkim/rover", rect: rect(500, 560, 300, 30) }, { text: "Live demo", href: "https://rover.example.org/", rect: rect(500, 600, 200, 30) }, { text: "Email me", href: "mailto:k@example.com", rect: rect(80, 300, 200, 30) },
      { text: "Resume", href: "https://kalebkim.dev/resume.pdf", rect: rect(80, 340, 200, 30) }, { text: "LinkedIn", href: "https://www.linkedin.com/in/kaleb", rect: rect(300, 340, 200, 30) }, { text: "GitHub", href: "https://github.com/kalebtkim", rect: rect(520, 340, 200, 30) }] }),
  page({ url: "https://kalebkim.dev/about", text: "I wrote the motor driver in C for a FreeRTOS board and debugged SPI with Python scripts. It cut boot time 30%.", links: [], images: [] }),
];
{
  assert.equal(kindOf("https://github.com/kalebtkim/rover"), "repo"); assert.equal(kindOf("https://github.com/kalebtkim"), "profile"); assert.equal(kindOf("https://github.com/"), "other");
  assert.equal(kindOf("mailto:a@b.co"), "contact"); assert.equal(kindOf("https://www.linkedin.com/in/someone"), "contact"); assert.equal(kindOf("https://www.linkedin.com/company/x"), "other");
  assert.equal(kindOf("https://example.com/projects"), "other"); assert.equal(kindOf("not a url"), "other");
  assert.deepEqual(onScreen(rect(0, 2000, 100, 100)), null); assert.deepEqual(onScreen(rect(1800, 1000, 400, 200)), [1800 / 1920, 1000 / 1080, 1, 1]);

  // the first seconds: where the eye lands on what a viewer should get
  const good = review(page());
  assert.ok(good.groups.who.reach > good.groups.contact.reach, "a heading at the top is more likely seen than an email link below the fold");
  assert.equal(good.groups.contact.reach, 0, "below the fold has no chance in a glance");
  assert.equal(good.groups.work.found, 1);
  assert.ok(good.standards.every((c) => c.ok));
  near(good.visibility, (good.groups.who.placement + good.groups.work.placement + good.groups.contact.placement) / 3, 1e-12, "the first seconds are the mean placement of the three");
  for (const g of Object.values(good.groups)) assert.ok(g.placement >= 0 && g.placement <= 1 && g.low <= g.placement + 1e-9 && g.placement <= g.high + 1e-9, "placement is a share with a range around it");
  assert.equal(good.groups.contact.placement, 0, "below the fold is as badly placed as it gets");
  // the same heading is better placed at the top left than in the middle of the screen, judged against what its size allows
  const at = (x, y) => review(page({ headings: [{ level: 1, text: "Kaleb Kim", rect: rect(x, y, 600, 80) }] })).groups.who;
  assert.ok(at(80, 100).placement > at(900, 600).placement && at(80, 100).placement > 0.5);
  assert.ok(at(80, 100).best === at(900, 600).best, "the best spot depends on size, not on where it is");
  assert.ok(review(page(), { seconds: 7 }).groups.work.reach > review(page(), { seconds: 1 }).groups.work.reach, "a longer look reaches more");
  const moved = review(page({ links: [...page().links.slice(0, 1), { text: "Email me", href: "mailto:k@example.com", rect: rect(80, 200, 200, 30) }] }));
  assert.ok(moved.groups.contact.reach > 0 && moved.visibility > good.visibility, "moving the email link up raises its chance");
  // a project card on the first screen counts as work there
  assert.ok(review(page({ links: [], headings: [{ level: 1, text: "K", rect: rect(80, 100, 300, 60) }, { level: 2, text: "Projects", rect: rect(80, 300, 200, 30) }, { level: 3, text: "Rover", rect: rect(80, 360, 300, 30) }] })).groups.work.found === 1);
  // standards
  const bad = review(page({ title: " ", lang: "", description: "", robots: "noindex, nofollow", images: [{ alt: null, rect: rect(0, 0, 10, 10) }, { alt: "", rect: rect(0, 0, 10, 10) }],
    links: [{ text: "Click here", href: "https://example.com", rect: rect(0, 0, 10, 10) }, { text: "more…", href: "https://example.com/a", rect: rect(0, 0, 10, 10) }, { text: "My resume", href: "https://example.com/cv.pdf", rect: rect(0, 0, 10, 10) }] }));
  assert.deepEqual(bad.standards.filter((c) => !c.ok).map((c) => c.id), ["title", "description", "lang", "alt", "links", "crawl"]);
  assert.equal(bad.standards.find((c) => c.id === "alt").n, 1, "alt=\"\" marks decoration and is fine; a missing alt is not");
  assert.equal(bad.standards.find((c) => c.id === "links").n, 2);
  assert.equal(review(page({ images: [] })).standards.some((c) => c.id === "alt"), false, "no images, no image check");
  assert.equal(review(page({ viewport: "" })).viewport, false);
  assert.equal(review(page({ words: 10, scripts: 5 })).nojs, true); assert.equal(review(page()).nojs, false);
  assert.equal(review(page({ words: null, scripts: 5 })).rawKnown, false, "words the HTML said before scripts ran may be unknown");

  // what a page states
  const f = (over) => review(page(over), { now: NOW }).facts;
  assert.equal(f({ text: "Embedded software engineer" }).says, true); assert.equal(f({ text: "Welcome to my corner of the internet", description: "", headings: [{ level: 1, text: "Hi", rect: rect(0, 0, 1, 1) }] }).says, false);
  assert.equal(f({ text: "I cut load time by 40%" }).result, true); assert.equal(f({ text: "Built a thing" }).result, false); assert.equal(f({ text: "1,200 users signed up" }).result, true);
  assert.equal(f({ text: "I built the whole backend" }).mine, true); assert.equal(f({ text: "The backend is built on Go" }).mine, false);
  assert.equal(f({ text: "Reach me at kaleb@example.com" }).email, true); assert.equal(f({ text: "Get in touch", links: [] }).email, false);
  assert.equal(f({ text: "I am open to internships this summer" }).open, true); assert.equal(f({ text: "Open source fan" }).open, false);
  assert.equal(f({ links: [{ text: "My CV", href: "https://kalebkim.dev/kb.pdf", rect: rect(0, 0, 1, 1) }] }).resume, true);
  assert.equal(f({ links: [{ text: "Download", href: "https://kalebkim.dev/Kaleb-resume.pdf", rect: rect(0, 0, 1, 1) }] }).resume, true);
  assert.equal(f({ text: "© 2023 Kaleb. Updated 2024." }).latest, 2024); assert.equal(f({ text: "Founded in 2099" }).latest, null, "a year far ahead is not a date the site shows");
  assert.equal(f({ text: "Wrote it in C, Python and FreeRTOS on an STM32" }).tools.size >= 3, true);
  // projects: the headings under a Projects heading, or failing that the distinct repositories
  const heads = (hs) => hs.map(([level, text], i) => ({ level, text, rect: rect(0, i * 50, 100, 30) }));
  assert.equal(f({ headings: heads([[1, "Kaleb"], [2, "Projects"], [3, "Rover"], [3, "RTOS port"], [2, "About"], [3, "School"]]), links: [] }).projects.count, 2, "only what is under the projects heading");
  assert.equal(f({ headings: heads([[1, "Kaleb"], [2, "Selected work"], [3, "A"], [4, "B"], [3, "C"]]), links: [] }).projects.count, 3);
  assert.equal(f({ links: [{ text: "a", href: "https://github.com/k/a", rect: rect(0, 0, 1, 1) }, { text: "a again", href: "https://github.com/k/a/", rect: rect(0, 0, 1, 1) }, { text: "b", href: "https://github.com/k/b", rect: rect(0, 0, 1, 1) }] }).projects.count, 2, "the same repository twice is one project");
  assert.equal(f({ headings: heads([[1, "Kaleb"], [2, "My thoughts on work and how it feels to do a lot of it"], [3, "x"]]), links: [] }).projects.count, 0, "a long heading is a sentence, not a Projects heading");

  // the four scores, for a site that does everything and for one that does none of it
  const site = assess(full(), { now: NOW });
  assert.deepEqual(Object.keys(site.parts).sort(), ["first", "projects", "reach", "reliability", "role"]);
  assert.equal(site.parts.projects, 1, JSON.stringify(site.categories.projects.filter((c) => !c.ok).map((c) => c.id)));
  assert.equal(site.parts.reach, 1, JSON.stringify(site.categories.reach.filter((c) => !c.ok).map((c) => c.id)));
  assert.equal(site.parts.reliability, 1, JSON.stringify(site.categories.reliability.filter((c) => !c.ok).map((c) => c.id)));
  assert.equal(site.parts.role, null); assert.ok(site.parts.first > 0.3);
  const empty = assess([page({ headings: [{ level: 1, text: "Welcome", rect: rect(80, 120, 600, 80) }], links: [], images: [], description: "" })], { now: NOW });
  assert.equal(empty.parts.projects, 0); assert.ok(empty.parts.reach < 0.2, `${empty.parts.reach}`);
  assert.ok(empty.parts.first < site.parts.first);
  // the work and the contact details may be on another page: they count for the site, the first seconds count the home page only
  const split = assess([page({ headings: [{ level: 1, text: "Kaleb Kim, firmware engineer", rect: rect(80, 100, 800, 80) }], links: [], images: [] }), page({ url: "https://kalebkim.dev/contact", links: [{ text: "Email", href: "mailto:k@x.com", rect: rect(0, 0, 1, 1) }], images: [] })], { now: NOW });
  assert.equal(split.categories.reach.find((c) => c.id === "email").ok, true); assert.equal(split.reviews[0].groups.contact.found, 0);
  // three projects is the target; fewer is partial credit, and the count is shown as it is
  const withCount = (n) => assess([page({ headings: [{ level: 1, text: "K", rect: rect(80, 100, 300, 60) }, { level: 2, text: "Projects", rect: rect(80, 300, 200, 30) }, ...Array.from({ length: n }, (_, i) => ({ level: 3, text: `P${i}`, rect: rect(80, 360 + 50 * i, 300, 30) }))], links: [], images: [] })], { now: NOW }).categories.projects.find((c) => c.id === "count");
  assert.deepEqual([withCount(0).partial, withCount(1).partial.toFixed(2), withCount(2).partial.toFixed(2), withCount(3).partial, withCount(9).partial], [0, "0.33", "0.67", 1, 1]); assert.equal(withCount(3).ok, true); assert.equal(withCount(2).ok, false);
  // a site that looks abandoned; saying you are open to work is advice and is not scored
  assert.equal(assess([page({ text: "© 2022" })], { now: NOW }).categories.reach.find((c) => c.id === "fresh").ok, false);
  assert.equal(assess([page({ text: "© 2026" })], { now: NOW }).categories.reach.find((c) => c.id === "fresh").ok, true);
  assert.equal(assess([page()], { now: NOW }).categories.reach.some((c) => c.id === "fresh"), false, "no year shown, nothing to judge");
  assert.equal(assess([page()], { now: NOW }).categories.advice[0].advisory, true);
  assert.equal(assess([page({ text: "I am open to work" })], { now: NOW }).parts.reach, assess([page({ text: "Nothing" })], { now: NOW }).parts.reach - 0, "open to work does not move the score");
  // links: checked ones count, unknown ones are left out, and an unchecked site has no such check
  const checked = (links) => assess(full(), { now: NOW, links }).categories.reliability.find((c) => c.id === "linksWork");
  assert.equal(assess(full(), { now: NOW }).categories.reliability.some((c) => c.id === "linksWork"), false, "links not checked: no check");
  assert.equal(checked({ "https://a.dev/1": "ok", "https://a.dev/2": "ok" }).ok, true);
  assert.equal(checked({ "https://a.dev/1": "ok", "https://a.dev/2": "broken" }).n, 1);
  assert.match(checked({ "https://a.dev/1": "ok", "https://a.dev/2": "broken" }).label, /1 of 2 checked links are broken/);
  assert.equal(checked({ "https://a.dev/1": "unknown" }), undefined, "only unknown answers: nothing was checked, so nothing is held against the page");
  // standards on several pages: a failure on one page is partial credit and says where
  const two = assess([page(), page({ url: "https://kalebkim.dev/about", title: "" })], { now: NOW }).categories.reliability.find((c) => c.id === "title");
  assert.equal(two.ok, false); assert.equal(two.partial, 0.5); assert.match(two.where, /\/about/);
  // the page is empty until its scripts run
  assert.equal(assess([page({ words: 10, scripts: 5 })], { now: NOW }).categories.reliability.find((c) => c.id === "noscript").ok, false);
  assert.equal(assess([page({ words: null })], { now: NOW }).categories.reliability.some((c) => c.id === "noscript"), false, "unknown raw words: no check");

  // what to fix first: the most valuable failing checks, none when everything passes, and a badly placed first screen is one of them
  assert.deepEqual(topFixes(site), [], "nothing to fix when every check passes and the first seconds are well placed");
  {
    const fixes = topFixes(empty, 4);
    assert.equal(fixes.length, 4); assert.equal(new Set(fixes.map((x) => x.id)).size, 4);
    assert.ok(fixes.every((x) => x.label && x.fix && ["projects", "reach", "reliability", "first"].includes(x.cat)));
    assert.ok(topFixes(empty, 40).some((x) => x.id === "first-work"), "no work on the first screen is a fix");
    assert.ok(topFixes(empty, 40).every((x) => !x.advisory), "advice that is not scored is not listed as a fix");
    const bare = topFixes(assess([page({ viewport: "", headings: [{ level: 1, text: "Welcome", rect: rect(80, 120, 600, 80) }], links: [], images: [], description: "" })], { now: NOW }), 40).map((x) => x.id);
    assert.ok(bare.includes("viewport") && bare.indexOf("count") < bare.indexOf("viewport"), "projects before a missing viewport tag");
  }
  // what each fix is worth: points of the overall score, the biggest first, and putting several right adds up to less than their sum
  {
    const fixes = topFixes(empty, 40), base = overall(empty.parts, { first: empty.margin }).score;
    assert.ok(fixes.every((x) => x.points > 0), "every fix adds something");
    assert.deepEqual(fixes.map((x) => x.points), [...fixes.map((x) => x.points)].sort((a, b) => b - a), "most valuable first");
    const one = fixes[0], after = scoreIfFixed(empty, [one]);
    near((after - base) * 100, one.points, 1e-9, "one fix: the same points both ways");
    const four = fixes.slice(0, 4), both = (scoreIfFixed(empty, four) - base) * 100;
    assert.ok(both > Math.max(...four.map((x) => x.points)) && both <= four.reduce((t, x) => t + x.points, 0) + 1e-9, "several fixes: more than the best one, no more than the sum");
    assert.ok(pointsOf(site, { id: "count", cat: "projects" }) === 0, "a check that already passes adds nothing");
  }
  // the plain sentences: the score, what the first screen gives, and the one change worth most
  {
    const lines = summary(empty, skim(empty), topFixes(empty, 4));
    assert.ok(lines.length >= 2 && lines.every((t) => typeof t === "string" && t.length > 10));
    assert.match(lines[0], /^Overall \d+%, likely between \d+% and \d+%/);
    assert.ok(lines.some((t) => /most valuable change/.test(t)) && lines.some((t) => /home page/.test(t)));
  }
  const o = overall(site.parts);
  assert.ok(o.low <= o.score && o.score <= o.high && o.high - o.low > 0.005);
  assert.ok(overall({ ...site.parts, reliability: 0 }).score < overall(site.parts).score, "an unreliable site is held back");
  assert.ok(overall({ first: 0, projects: 0, reach: 0, reliability: 1, role: null }).score === 0, "a reliable site with nothing on it scores nothing");
  // fit is a weighted mean; polish only holds it back, by at most its swing
  near(blend({ a: 0.8, b: 0.4, c: 1 }, { x: { fit: { a: 1, b: 1 }, polish: { c: 0.5 } } }).score, 0.6, 1e-12, "perfect polish changes nothing");
  near(blend({ a: 0.8, b: 0.4, c: 0 }, { x: { fit: { a: 1, b: 1 }, polish: { c: 0.5 } } }).score, 0.3, 1e-12, "no polish takes the swing off");
  near(blend({ a: 0, b: 0, c: 1 }, { x: { fit: { a: 1, b: 1 }, polish: { c: 0.5 } } }).score, 0, 1e-12, "polish cannot make up for a poor fit");
  assert.deepEqual(blend({ a: 0.5, b: null }, { x: { fit: { a: 1, b: 1 } }, y: { fit: { a: 0.3, b: 0.7 } } }), { score: 0.5, low: 0.5, high: 0.5 }, "a part that does not apply is left out");
  assert.deepEqual(blend({ a: 0.5, b: 0.5 }, { x: { fit: { a: 1, b: 1 } } }, { a: 0.2 }), { score: 0.5, low: 0.4, high: 0.6 }, "an estimate's error widens the range");
  assert.deepEqual(blend({ a: 0.95 }, { x: { fit: { a: 1 } } }, { a: 0.2 }), { score: 0.95, low: 0.75, high: 1 }, "and stays within 0..1");
  const wide = overall(site.parts, { first: site.margin + 0.1 }), narrow = overall(site.parts);
  assert.ok(wide.low < narrow.low || wide.high > narrow.high, "the portfolio range covers the first-seconds error");
}

// ---- a GitHub profile
{
  assert.deepEqual(parseTarget("torvalds"), { kind: "github", user: "torvalds" }); assert.deepEqual(parseTarget("@torvalds"), { kind: "github", user: "torvalds" });
  assert.deepEqual(parseTarget("github.com/torvalds/linux"), { kind: "github", user: "torvalds" }); assert.deepEqual(parseTarget("https://www.github.com/a-b"), { kind: "github", user: "a-b" });
  assert.deepEqual(parseTarget("https://kalebkim.dev/"), { kind: "site", url: "https://kalebkim.dev/" }); assert.deepEqual(parseTarget("kalebkim.dev"), { kind: "site", url: "https://kalebkim.dev/" });
  assert.equal(parseTarget("github.com/"), null); assert.equal(parseTarget(""), null); assert.equal(parseTarget("-bad"), null); assert.equal(parseTarget("javascript:alert(1)"), null); assert.equal(parseTarget("ftp://x.dev"), null);

  const NOW = new Date("2026-12-23T12:00:00Z"), days = (n) => new Date(NOW - n * 86400000).toISOString();
  const answers = {
    "/users/kaleb": { login: "kaleb", followers: 3, public_repos: 5, created_at: "2023-01-01T00:00:00Z", bio: "CE student", blog: "https://kaleb.dev", email: null },
    "/users/kaleb/repos": [
      { name: "rover", fork: false, archived: false, html_url: "https://github.com/kaleb/rover", description: "Rover firmware", language: "C", stargazers_count: 2, pushed_at: days(3), homepage: null },
      { name: "dotfiles", fork: false, archived: false, html_url: "https://github.com/kaleb/dotfiles", description: null, language: "Shell", stargazers_count: 0, pushed_at: days(40), homepage: null },
      { name: "linux", fork: true, archived: false, html_url: "https://github.com/kaleb/linux", description: "fork", language: "C", stargazers_count: 0, pushed_at: days(9) },
      { name: "old", fork: false, archived: true, html_url: "https://github.com/kaleb/old", description: "old", language: "C", stargazers_count: 0, pushed_at: days(900) },
    ],
    "/users/kaleb/events/public": [{ type: "PushEvent", created_at: days(2) }, { type: "WatchEvent", created_at: days(1) }, { type: "PullRequestEvent", created_at: days(45) }],
    "/search/issues": { total_count: 2 },
    "/repos/kaleb/rover/community/profile": { health_percentage: 71, files: { readme: { url: "https://api.github.com/repos/kaleb/rover/contents/README.md" }, license: { key: "mit" } } },
    "/repos/kaleb/dotfiles/community/profile": { health_percentage: 14, files: {} },
  };
  const raw = { "/kaleb/kaleb/HEAD/README.md": "# Hi\nI build rovers.", "/kaleb/rover/HEAD/README.md": "# Rover\n\nFirmware for a four wheel rover. [![ci](https://x/y.svg)](https://x)\n\n## Build\nRun make." };
  const asked = [];
  const get = async (url) => {
    const u = new URL(url); asked.push(u.pathname);
    const body = u.hostname === "raw.githubusercontent.com" ? raw[u.pathname] : answers[u.pathname];
    if (body === undefined) return new Response("", { status: 404 });
    return typeof body === "string" ? new Response(body) : new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
  };
  const data = await load("kaleb", get);
  assert.equal(data.repos.length, 4); assert.equal(data.merged, 2); assert.equal(data.detail.length, 2, "the archived repo and the fork are not reviewed");
  assert.ok(asked.length <= 11, `${asked.length} requests`);
  assert.equal(await load("nobody", async () => new Response("", { status: 404 })), null);
  await assert.rejects(load("kaleb", async () => new Response("", { status: 403, headers: { "x-ratelimit-reset": "1800000000" } })), (e) => e instanceof LimitError && e.reset === 1800000000000);

  const r = reviewGithub(data, NOW);
  assert.deepEqual(r.signals.map((s) => [s.id, s.ok]), [["own", true], ["recent", true], ["merged", true]]);
  assert.equal(r.glance.own, 3); assert.equal(r.glance.forks, 1); assert.equal(r.glance.stars, 2); assert.equal(r.glance.profileReadme, true);
  assert.deepEqual(r.languages[0], ["C", 2]);
  near(r.parts.activity, 1, 1e-12, "activity"); near(r.parts.repos, (0.71 + 0.14) / 2, 1e-12, "repo health is GitHub's own number, averaged");
  near(r.overall.score, 1 * (1 - 0.4 * (1 - 0.425)), 1e-12, "work, held back by repositories that lack what GitHub's checklist asks for");
  assert.deepEqual(r.repoCards[1].missing, ["a description", "a README", "a license"]); assert.ok(r.repoCards[0].readmeWords > 8 && r.repoCards[0].readmeWords < 14, `${r.repoCards[0].readmeWords} words`);
  assert.ok(r.overall.low <= r.overall.score && r.overall.score <= r.overall.high);
  // nothing recent, nothing merged, forks only
  const quiet = reviewGithub({ ...data, events: [{ type: "PullRequestEvent", created_at: days(45) }], merged: 0, repos: [data.repos[2]], detail: [] }, NOW);
  assert.deepEqual(quiet.signals.map((s) => s.ok), [false, false, false]); assert.equal(quiet.parts.repos, null); near(quiet.overall.score, 0, 1e-12, "no signals");
  assert.equal(reviewGithub({ ...data, profile: { ...data.profile, public_repos: 250 } }, NOW).capped, true);
  // what each fix is worth, and the plain sentences
  const half = reviewGithub({ ...data, events: [{ type: "PullRequestEvent", created_at: days(45) }], merged: 0 }, NOW);
  assert.deepEqual(half.signals.map((s) => s.ok), [true, false, false]);
  assert.equal(githubPoints(half, "own"), 0, "a signal that passes adds nothing");
  assert.ok(githubPoints(half, "recent") > 0 && githubPoints(half, "recent") < 100);
  near(githubIfFixed(half, ["recent", "merged"]), reviewGithub(data, NOW).overall.score, 1e-12, "everything put right is the full score");
  near((githubIfFixed(half, ["recent"]) - half.overall.score) * 100, githubPoints(half, "recent"), 1e-9, "one fix: the same points both ways");
  const lines = githubSummary(half);
  assert.match(lines[0], /^Overall \d+%, likely between \d+% and \d+%\./); assert.ok(lines.some((t) => /^The most valuable change: no pushes/.test(t)) && lines.some((t) => /latest repositories, \d lacks? a/.test(t) || /latest repositories.*lack/.test(t)), lines.join(" | "));
  assert.ok(!lines.some((t) => /\b1 lack\b/.test(t)), "one of three lacks, not lack");
}

// ---- the fetcher's limits
{
  for (const bad of ["http://localhost/", "https://127.0.0.1/", "https://10.0.0.5/x", "https://[::1]/", "ftp://example.org", "https://user:pw@kalebkim.dev/", "https://kalebkim.dev:8080/", "https://printer.local/", "https://intranet/", "file:///etc/passwd", "https://metadata.internal/"])
    assert.equal(allowed(bad), null, bad);
  for (const ok of ["https://kalebkim.dev/", "http://portfolio.example.org/me?x=1", "https://sub.domain.co.uk:443/"]) assert.ok(allowed(ok), ok);

  const html = (body, headers = {}) => new Response(body, { headers: { "content-type": "text/html; charset=utf-8", ...headers } });
  assert.deepEqual(await fetchPage("kalebkim.dev", async (u) => { assert.equal(u, "https://kalebkim.dev/"); return html("<h1>hi</h1>"); }), { url: "https://kalebkim.dev/", status: 200, html: "<h1>hi</h1>", truncated: false });
  assert.match((await fetchPage("http://localhost:3000/")).error, /web address/);
  // redirects are followed and every hop is checked again
  const hop = async (u) => (u.includes("a.dev") ? new Response("", { status: 302, headers: { location: "https://b.dev/home" } }) : html("ok"));
  assert.equal((await fetchPage("https://a.dev/", hop)).url, "https://b.dev/home");
  assert.match((await fetchPage("https://a.dev/", async () => new Response("", { status: 302, headers: { location: "http://169.254.169.254/latest/meta-data" } }))).error, /somewhere/);
  assert.match((await fetchPage("https://a.dev/", async () => new Response("", { status: 302, headers: { location: "/again" } }))).error, /too many/);
  assert.match((await fetchPage("https://a.dev/", async () => new Response("{}", { headers: { "content-type": "application/json" } }))).error, /not a web page/);
  assert.match((await fetchPage("https://a.dev/", async () => new Response("", { status: 404 }))).error, /404/);
  assert.match((await fetchPage("https://a.dev/", async () => new Response("", { status: 530 }))).error, /working site/);
  assert.match((await fetchPage("https://a.dev/", async () => { throw new Error("timeout"); })).error, /did not answer/);
  const big = await fetchPage("https://a.dev/", async () => html("x".repeat(2_500_000)));
  assert.equal(big.truncated, true); assert.equal(big.html.length, 2_000_000);
  assert.equal((await fetchPage("https://a.dev/", async () => new Response(new Uint8Array([0xe9]), { headers: { "content-type": "text/html; charset=iso-8859-1" } }))).html, "é", "the page's own character set is used");
}
// ---- load speed: the shape of Google's PageSpeed Insights answer, as its documentation shows it
{
  const answer = { loadingExperience: { metrics: { LARGEST_CONTENTFUL_PAINT_MS: { percentile: 3482, category: "SLOW" }, INTERACTION_TO_NEXT_PAINT: { percentile: 180, category: "FAST" }, CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 8, category: "FAST" } } },
    lighthouseResult: { audits: { "largest-contentful-paint": { numericValue: 1800 }, "cumulative-layout-shift": { numericValue: 0.3 }, "total-blocking-time": { numericValue: 120 } }, categories: { performance: { score: 0.91 } } } };
  const v = summarize(answer);
  assert.deepEqual([v.field.lcp.value, v.field.inp.value, v.field.cls.value], [3482, 180, 0.08], "CLS arrives times 100");
  assert.equal(v.field.passes, false, "one slow metric fails the page");
  assert.deepEqual([v.lab.lcpGood, v.lab.clsGood, v.score], [true, false, 0.91]);
  assert.equal(summarize({ lighthouseResult: { audits: {} } }).field, null, "pages too quiet for real-visitor data have none");
  assert.equal(summarize({ loadingExperience: { metrics: { LARGEST_CONTENTFUL_PAINT_MS: { percentile: 2000 }, INTERACTION_TO_NEXT_PAINT: { percentile: 150 }, CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 5 } } } }).field.passes, true);
  assert.deepEqual(await fetchVitals("kalebkim.dev", undefined), { error: "not set up" });
  assert.match((await fetchVitals("http://localhost/", "k")).error, /web address/);
  let asked;
  const ok = await fetchVitals("kalebkim.dev", "KEY", async (u) => { asked = new URL(u); return new Response(JSON.stringify(answer)); });
  assert.equal(ok.score, 0.91); assert.equal(asked.searchParams.get("url"), "https://kalebkim.dev/"); assert.equal(asked.searchParams.get("strategy"), "mobile"); assert.equal(asked.searchParams.get("key"), "KEY");
  assert.match((await fetchVitals("kalebkim.dev", "KEY", async () => new Response("", { status: 429 }))).error, /busy/);
}

// ---- looking for longer than 7 seconds: the screen moves down the page at the speeds AdSERP viewers scrolled
{
  // the measured points, exactly, at each percentile of viewers
  for (const [q, at] of [[0.1, [0, 0, 0, 0, 0, 300, 500.1]], [0.5, [0, 0, 200, 500.1, 700.1, 1100.2, 1300.2]], [0.9, [0, 400.1, 950.1, 1312, 1573.5, 1796.3, 1900.3]]])
    [0, 5, 10, 15, 20, 30, 45].forEach((t, i) => near(scrolled(t, q), at[i], 1e-9, `percentile ${q} at ${t} s`));
  near(scrolled(7.5), 100, 1e-6, "between the measured points it is a straight line"); near(scrolled(25), 900.15, 1e-6);
  near(scrolled(60) - scrolled(45), 15 * 11.72, 0.1, "past 45 s the five lines' average rate over 30 to 45 s is carried on"); near(scrolled(60, 0.1) - scrolled(45, 0.1), scrolled(60, 0.9) - scrolled(45, 0.9), 1e-9, "the same for all, so the order holds");
  assert.ok(scrolled(-3) === 0 && scrolled(0) === 0 && scrolled(0.0001) < 0.01);
  for (const q of SPEEDS) for (const t of [2, 5, 10, 20, 30, 60, 120]) assert.ok(scrolled(t, q) <= scrolled(t + 1, q), `a viewer never scrolls back: ${q} at ${t} s`);
  for (const t of [10, 20, 30, 60]) for (let i = 1; i < SPEEDS.length; i++) assert.ok(scrolled(t, SPEEDS[i - 1]) <= scrolled(t, SPEEDS[i]), `a higher percentile has scrolled at least as far at ${t} s`);
  assert.throws(() => scrolled(5, 0.42), /no scroll line/);
  assert.equal(reachedDepth(15, 800), 800, "a page shorter than the screen is seen whole"); assert.equal(reachedDepth(0, 10000), 1080);
  assert.ok(reachedDepth(15, 10000) < reachedDepth(30, 10000) && reachedDepth(30, 10000) < reachedDepth(120, 10000) && reachedDepth(120, 1500) === 1500);
  assert.equal(reachedDepth(30, 9000, 0.5), 2180.2, "the median viewer still looking at 30 s has seen down to 1080 + 1100 px");
  const total = (g) => g.reduce((a, r) => a + r.reduce((b, v) => b + v, 0), 0), rowsIn = (g, from, to) => g.slice(from, to).reduce((a, r) => a + r.reduce((b, v) => b + v, 0), 0);
  const tall = (s) => pageDensity(s, 8000), row = 1080 / ROWS;
  for (const s of [8, 15, 30, 60, 120]) { const g = tall(s); near(total(g), 1, 1e-9, `${s} s sums to one`); assert.equal(g.length, Math.ceil(8000 / row)); assert.ok(g.every((r) => r.length === COLS)); }
  assert.ok(rowsIn(tall(15), 0, ROWS) > rowsIn(tall(60), 0, ROWS) && rowsIn(tall(60), 0, ROWS) > rowsIn(tall(120), 0, ROWS), "the longer the look, the smaller the share on the first screen");
  const fast15 = pageDensity(15, 8000, undefined, { speeds: [0.9] }), seen = Math.ceil((reachedDepth(15, 8000, 0.9) + row) / row);
  near(rowsIn(fast15, seen, fast15.length), 0, 1e-12, "nothing below where the fastest viewer's screen has got to");
  assert.ok(rowsIn(pageDensity(15, 8000, undefined, { speeds: [0.1] }), ROWS, 200) < rowsIn(fast15, ROWS, 200), "the slowest viewer looks lower on the page less than the fastest");
  const spread = pageDensity(30, 8000), one = pageDensity(30, 8000, undefined, { speeds: [0.5] });
  assert.ok(rowsIn(spread, 0, ROWS) > rowsIn(one, 0, ROWS) * 0.9 && total(spread) > 0.999, "the heat is the average over the five speeds");
  assert.ok(rowsIn(tall(120), ROWS * 2, 200) > 0.2, "two minutes reach well down a tall page");
  // when something comes into view: at once on the first screen, later the further down it is, never on a page nobody reaches in four minutes
  assert.equal(secondsToReach(500), 0); assert.equal(secondsToReach(1080), 0); assert.equal(secondsToReach(1e6), null);
  near(scrolled(secondsToReach(3000)) + 1080, 3000, 0.01, "the time it takes to reach 3000 px"); assert.ok(secondsToReach(2000) < secondsToReach(3000) && secondsToReach(3000) < secondsToReach(4000) && secondsToReach(8000) === null, "an 8,000 px page is not reached in four minutes at the measured pace");
  assert.ok(secondsToReach(3000, 0.1) > secondsToReach(3000, 0.5) && secondsToReach(3000, 0.5) > secondsToReach(3000, 0.9), "the faster the viewer, the sooner");
  // a page one screen tall keeps all of the looking on it, a page that ends stops the scrolling
  const single = pageDensity(60, 1080); assert.equal(single.length, ROWS); near(total(single), 1, 1e-9, "one screen");
  const short = pageDensity(120, 2500); near(total(short), 1, 1e-9, "a short page"); assert.ok(rowsIn(short, Math.ceil(2500 / row), short.length) === 0);
  // a screenful that is more interesting draws more of the looking: the map is asked for at each place the screen has got to, for each of the five speeds, from the top down
  const asked = []; pageDensity(30, 8000, (off) => { asked.push(off); return positionDensity(7); }, { speeds: [0.5], home: 0 });
  assert.equal(asked[0], 0); assert.ok(asked.length >= 24 && asked.every((o, i) => i === 0 || o >= asked[i - 1]), "asked from the top down");
}
// the picture the heat is drawn on: dark or light, and where it has something in it
{
  const px = (w, h, f) => { const a = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a.set(f(x, y), (y * w + x) * 4); return a; };
  assert.ok(meanLuma(px(40, 40, () => [13, 17, 23, 255])) < 0.1, "a dark page");
  assert.ok(meanLuma(px(40, 40, () => [255, 255, 255, 255])) > 0.99, "a white page");
  // text on the right half only: lines every 4 px
  const w = 64, h = 64, map = strongMap(px(w, h, (x, y) => (x >= 32 && y % 4 < 2 ? [0, 0, 0, 255] : [255, 255, 255, 255])), w, h);
  assert.ok(printedIn(map, 0.6, 0.2, 0.9, 0.8) > 0.4, "where the text is"); assert.ok(printedIn(map, 0.05, 0.2, 0.4, 0.8) < 0.05, "the blank margin");
  const blank = strongMap(px(32, 32, () => [255, 255, 255, 255]), 32, 32);
  assert.equal(printedIn(blank, 0, 0, 1, 1), 0, "a blank picture has nothing printed, and does not divide by zero");
  // a reader with a task: a printed cell gains and a blank one loses, nothing is created, and a page with no print is left alone in shape
  const flat = Array.from({ length: 4 }, () => new Array(4).fill(1 / 16)), half = forReader(flat, map);
  near(half.flat().reduce((a, v) => a + v, 0), 1, 1e-9, "still sums to one");
  assert.ok(half[1][3] > flat[1][3] && half[1][0] < flat[1][0], "more where it is printed, less where it is blank");
  near(forReader(flat, blank).flat()[0], 1 / 16, 1e-9, "no print anywhere: every cell is cut alike, so the shape is as it was");
  assert.ok(taskRatio(0) < 1 && taskRatio(0.5) > 1 && taskRatio(0.05) <= taskRatio(0.2) && taskRatio(0.02) > taskRatio(0), "the ratio rises with how printed a cell is");
  assert.equal(presenceGrid(map, 2, 2).length, 2);
}
// watching a scan: fixations are drawn from the map, in time, on the part of the page the viewer is on
{
  const corner = [[0, 0], [0, 5]];
  const p = scanPath({ seconds: 7, at: () => ({ grid: corner, y0: 0, y1: 0.5 }) });
  assert.ok(p.length >= 15 && p.length <= 40, `a seven second look is about 3 fixations a second: ${p.length}`);
  assert.ok(p.every((f) => f.x >= 0.5 && f.x < 1 && f.y >= 0.25 && f.y < 0.5), "only the cell with any looking in it");
  assert.ok(p.every((f) => f.dur >= 0.1 && f.dur <= 1) && p.every((f, i) => i === 0 || f.t > p[i - 1].t + p[i - 1].dur), "in order, never overlapping");
  assert.ok(p.at(-1).t < 7, "no fixation starts after the look ends");
  // the screen moves: a later fixation is placed in the part of the page the viewer has scrolled to
  const moving = scanPath({ seconds: 30, at: (t) => ({ grid: [[1]], y0: t < 15 ? 0 : 0.5, y1: t < 15 ? 0.5 : 1 }) });
  assert.ok(moving.filter((f) => f.t < 15).every((f) => f.y < 0.5) && moving.filter((f) => f.t >= 15).every((f) => f.y >= 0.5));
  // a map with no looking in it still answers
  assert.ok(scanPath({ seconds: 2, at: () => ({ grid: [[0, 0]], y0: 0, y1: 1 }) }).length > 0);
}

// ---- the skim score
{
  // the page() fixture has a heading at the top, a repository link near it and an email far down, and no projects or resume
  const lone = assess([page()]), s = skim(lone);
  assert.equal(s.items.length, 7); assert.equal(s.seconds, 55);
  const by = Object.fromEntries(s.items.map((i) => [i.id, i]));
  assert.equal(by.who.typical, 0); assert.equal(by.code.slow, 0);
  assert.equal(by.resume.y, null); assert.equal(by.project1.typical, null); assert.equal(by.project1.fast, null);
  assert.ok(by.contact.fast < by.contact.typical && by.contact.typical < by.contact.slow, "an email 1,830 px down comes into view first for the fast scroller");
  assert.ok(by.contact.typical > 14 && by.contact.typical < 22, `about 18 s for the median: ${by.contact.typical}`);
  near(s.score, 3 / 7, 1e-12, "name, email and the repository link are in view within 55 s; the resume and three projects are not on the page"); near(s.low, 2 / 7, 1e-12, "the slowest tenth, with 750 px to go at 45 s and 12 px a second after, is not there until about 66 s"); near(s.high, 3 / 7, 1e-12);
  const quick = skim(lone, { seconds: 10 });
  near(quick.score, 2 / 7, 1e-12, "in 10 s only the fast scroller has reached the email"); near(quick.high, 3 / 7, 1e-12); near(quick.low, 2 / 7, 1e-12);
  assert.ok(quick.low <= quick.score && quick.score <= quick.high, "slow never sees more than the median, the median never more than fast");
  // everything near the top: all seven are in view at once
  const top = skim(assess(full())); assert.equal(top.items.length, 7);
  for (const it of top.items) assert.ok(it.y != null && it.y < 1080 ? it.typical === 0 : true);
  assert.ok(top.score >= 5 / 7, "the full fixture puts most of what a visitor needs on the first screen");
  // the same site with its projects pushed down the page: they come into view later, and the skim score drops
  const pushed = full(); pushed[0].headings = pushed[0].headings.map((h) => (h.level === 3 ? { ...h, rect: [h.rect[0], h.rect[1] + 6000, h.rect[2], h.rect[3] + 6000] } : h));
  const low = skim(assess(pushed)); assert.ok(low.score < top.score && low.high <= top.high, "projects far down the page are not seen in a skim");
  assert.ok(low.items.filter((i) => i.id.startsWith("project") && i.y > 6000).every((i) => i.slow === null || i.slow > 55), "6,000 px down is beyond the slow scroller's 55 s");
  // projects on another page are noted as a click away and still not counted
  const two = assess([page(), page({ url: "https://kalebkim.dev/work", links: [], headings: [{ level: 1, text: "Kaleb Kim", rect: rect(80, 100, 300, 60) }, { level: 2, text: "Projects", rect: rect(80, 300, 300, 40) }, { level: 3, text: "Rover", rect: rect(80, 360, 300, 30) }, { level: 3, text: "Bench", rect: rect(80, 420, 300, 30) }] })]);
  const away = skim(two), proj = Object.fromEntries(away.items.map((i) => [i.id, i]));
  assert.equal(proj.project1.elsewhere, "/work"); assert.equal(proj.project2.elsewhere, "/work"); assert.equal(proj.project3.elsewhere, null, "only two projects on that page");
  assert.equal(proj.who.elsewhere, null, "a thing on the home page is not elsewhere"); near(away.score, 3 / 7, 1e-12, "a click away does not count");
}
// finding the projects: under a Projects heading, in the section the menu calls Projects (heading hidden), or as links under the heading; a curly apostrophe is an apostrophe
{
  const h = (text, level, y, x0 = 0, x1 = 1900) => ({ level, text, rect: [x0, y, x1, y + 30] }), l = (text, href, y, x0 = 100) => ({ text, href, rect: [x0, y, x0 + 200, y + 20] });
  const items = (page) => projectsOf({ links: [], sections: [], headings: [], height: 3000, ...page }).items.map((x) => x.text);
  assert.deepEqual(items({ headings: [h("Some Things I’ve Built", 2, 100), h("Alpha", 3, 150), h("Beta", 3, 250)] }), ["Alpha", "Beta"], "a curly apostrophe still reads as one");
  assert.deepEqual(items({ headings: [h("Work Experience", 2, 100), h("Acme", 3, 150)] }), [], "work history is not a list of projects");
  assert.deepEqual(items({ headings: [h("Alpha", 3, 1000), h("Beta", 3, 1100)], sections: [{ id: "projects", label: "Projects", rect: [0, 900, 1900, 920] }, { id: "contact", label: "Contact", rect: [0, 1500, 1900, 1520] }] }), ["Alpha", "Beta"], "the menu's Projects section, whose own heading is hidden");
  assert.deepEqual(items({ headings: [h("Alpha", 3, 1700)], sections: [{ id: "projects", label: "Projects", rect: [0, 900, 1900, 920] }, { id: "contact", label: "Contact", rect: [0, 1500, 1900, 1520] }] }), [], "a heading after the next section is not in it");
  // projects listed as links under the heading, in its column only, without "article", "demo" or the footer
  const links = [l("Writer", "https://x.dev/writer", 200), l("Themes", "https://x.dev/themes", 240), l("Article", "https://x.dev/a", 260), l("Craft", "https://x.dev/craft", 200, 1000), l("Email signup", "https://x.dev/mail", 2900)];
  assert.deepEqual(items({ headings: [h("Projects", 2, 150, 0, 600), h("Building", 2, 150, 900, 1500)], links: links.map((x) => ({ ...x, kind: "other" })) }), ["Writer", "Themes"]);
}
console.log("reviewer ok");
