// The portfolio and GitHub reviewer: the attention model, the page and profile checks, and the fetcher's limits.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COLS, ROWS, bestShare, density, featuresFromPixels, mass, positionDensity, reach, reachError, scaleFor, visitShare } from "../site/reviewer/attention.js";
import { DATA } from "../site/reviewer/attention-data.js";
import { blend } from "../site/reviewer/blend.js";
import { kindOf, onScreen, overall, review } from "../site/reviewer/portfolio.js";
import { LimitError, load, parseTarget, review as reviewGithub } from "../site/reviewer/github.js";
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

// ---- a whole visit: Nielsen Norman Group's published shares
{
  const tall = 6000, full = (y0, y1) => visitShare([0, y0, 1920, y1], tall), across = (x0, x1) => visitShare([x0, 0, x1, tall], tall);
  near(full(0, 1080), 0.57, 1e-9, "above the fold"); near(full(1080, 2160), 0.17, 1e-9, "second screenful"); near(full(0, 2160), 0.74, 1e-9, "two screenfuls");
  near(full(0, 3240), 0.81, 1e-9, "three screenfuls"); near(full(0, tall), 1, 1e-9, "all of it");
  near(full(0, 540), 0.57 * 0.65, 1e-9, "top half of the first screen");
  near(across(0, 960), 0.80, 1e-9, "left half"); near(across(0, 192), 0.06, 1e-9, "leftmost 192 px"); near(across(0, 1920), 1, 1e-9, "all across");
  near(visitShare([0, 0, 1920, 2000], 2000), 1, 1e-9, "a short page is all there is to look at");
  assert.ok(visitShare([0, 0, 600, 300], 3000) > visitShare([1300, 0, 1900, 300], 3000), "left beats right");
  assert.equal(visitShare([2000, 0, 3000, 300], 3000), 0, "off the page to the right");
}

// ---- a portfolio page
const rect = (x, y, w, h) => [x, y, x + w, y + h];
const page = (over = {}) => ({
  title: "Kaleb Kim", lang: "en", viewport: "width=device-width, initial-scale=1", description: "Computer engineering student", robots: "", words: 400, scripts: 2, height: 2400,
  headings: [{ level: 1, text: "Kaleb Kim", rect: rect(80, 120, 600, 80) }],
  links: [{ text: "Rover firmware", href: "https://github.com/kalebtkim/rover", rect: rect(80, 400, 300, 30) }, { text: "Email me", href: "mailto:k@example.com", rect: rect(80, 1800, 200, 30) }],
  images: [{ alt: "Rover on a table", rect: rect(900, 300, 400, 300) }], ...over,
});
{
  assert.equal(kindOf("https://github.com/kalebtkim/rover"), "repo"); assert.equal(kindOf("https://github.com/kalebtkim"), "profile"); assert.equal(kindOf("https://github.com/"), "other");
  assert.equal(kindOf("mailto:a@b.co"), "contact"); assert.equal(kindOf("https://www.linkedin.com/in/someone"), "contact"); assert.equal(kindOf("https://www.linkedin.com/company/x"), "other");
  assert.equal(kindOf("https://example.com/projects"), "other"); assert.equal(kindOf("not a url"), "other");
  assert.deepEqual(onScreen(rect(0, 2000, 100, 100)), null); assert.deepEqual(onScreen(rect(1800, 1000, 400, 200)), [1800 / 1920, 1000 / 1080, 1, 1]);

  const good = review(page());
  assert.ok(good.groups.who.reach > good.groups.contact.reach, "a heading at the top is more likely seen than an email link below the fold");
  assert.equal(good.groups.contact.reach, 0, "below the fold has no chance in a glance");
  assert.equal(good.groups.code.found, 1);
  assert.ok(good.standards.every((c) => c.ok) && good.evidence.every((c) => c.ok));
  assert.equal(good.parts.standards, 1); assert.equal(good.parts.evidence, 1);
  near(good.parts.visibility, (good.groups.who.placement + good.groups.code.placement + good.groups.contact.placement) / 3, 1e-12, "visibility is the mean placement of the three");
  for (const g of Object.values(good.groups)) assert.ok(g.placement >= 0 && g.placement <= 1 && g.low <= g.placement + 1e-9 && g.placement <= g.high + 1e-9, "placement is a share with a range around it");
  assert.equal(good.groups.contact.placement, 0, "below the fold is as badly placed as it gets");
  // the same heading is better placed at the top left than in the middle of the screen, judged against what its size allows
  const at = (x, y) => review(page({ headings: [{ level: 1, text: "Kaleb Kim", rect: rect(x, y, 600, 80) }] })).groups.who;
  assert.ok(at(80, 100).placement > at(900, 600).placement && at(80, 100).placement > 0.5);
  assert.ok(at(80, 100).best === at(900, 600).best, "the best spot depends on size, not on where it is");
  // a longer look reaches more
  assert.ok(review(page(), { seconds: 7 }).groups.code.reach > review(page(), { seconds: 1 }).groups.code.reach);
  // moving the email link up raises its chance; leaving it out is not the same as hiding it, but scores the same: nothing to see
  const moved = review(page({ links: [...page().links.slice(0, 1), { text: "Email me", href: "mailto:k@example.com", rect: rect(80, 200, 200, 30) }] }));
  assert.ok(moved.groups.contact.reach > 0 && moved.parts.visibility > good.parts.visibility);
  const none = review(page({ links: [] }));
  assert.equal(none.groups.contact.found, 0); assert.equal(none.groups.code.reach, 0); assert.equal(none.parts.evidence, 0);
  // standards
  const bad = review(page({ title: " ", lang: "", viewport: "", description: "", robots: "noindex, nofollow", images: [{ alt: null, rect: rect(0, 0, 10, 10) }, { alt: "", rect: rect(0, 0, 10, 10) }],
    links: [{ text: "Click here", href: "https://example.com", rect: rect(0, 0, 10, 10) }, { text: "more…", href: "https://example.com/a", rect: rect(0, 0, 10, 10) }, { text: "My resume", href: "https://example.com/cv.pdf", rect: rect(0, 0, 10, 10) }] }));
  assert.deepEqual(bad.standards.filter((c) => !c.ok).map((c) => c.id), ["title", "description", "lang", "viewport", "alt", "links", "crawl"]);
  assert.equal(bad.standards.find((c) => c.id === "alt").n, 1, "alt=\"\" marks decoration and is fine; a missing alt is not");
  assert.equal(bad.standards.find((c) => c.id === "links").n, 2);
  assert.equal(review(page({ images: [] })).standards.some((c) => c.id === "alt"), false, "no images, no image check");
  assert.equal(review(page({ words: 10, scripts: 5 })).nojs, true); assert.equal(review(page()).nojs, false);
  const o = overall(good.parts);
  assert.ok(o.low <= o.score && o.score <= o.high && o.high - o.low > 0.005);
  assert.ok(o.score <= (0.6 * good.parts.visibility + 0.4 * good.parts.evidence) + 1e-9, "failing standards can only hold the score back");
  // fit is a weighted mean; polish only holds it back, by at most its swing
  near(blend({ a: 0.8, b: 0.4, c: 1 }, { x: { fit: { a: 1, b: 1 }, polish: { c: 0.5 } } }).score, 0.6, 1e-12, "perfect polish changes nothing");
  near(blend({ a: 0.8, b: 0.4, c: 0 }, { x: { fit: { a: 1, b: 1 }, polish: { c: 0.5 } } }).score, 0.3, 1e-12, "no polish takes the swing off");
  near(blend({ a: 0, b: 0, c: 1 }, { x: { fit: { a: 1, b: 1 }, polish: { c: 0.5 } } }).score, 0, 1e-12, "polish cannot make up for a poor fit");
  assert.deepEqual(blend({ a: 0.5, b: null }, { x: { fit: { a: 1, b: 1 } }, y: { fit: { a: 0.3, b: 0.7 } } }), { score: 0.5, low: 0.5, high: 0.5 }, "a part that does not apply is left out");
  assert.deepEqual(blend({ a: 0.5, b: 0.5 }, { x: { fit: { a: 1, b: 1 } } }, { a: 0.2 }), { score: 0.5, low: 0.4, high: 0.6 }, "an estimate's error widens the range");
  assert.deepEqual(blend({ a: 0.95 }, { x: { fit: { a: 1 } } }, { a: 0.2 }), { score: 0.95, low: 0.75, high: 1 }, "and stays within 0..1");
  const wide = overall(good.parts, { visibility: good.margin + 0.1 }), narrow = overall(good.parts);
  assert.ok(wide.low < narrow.low || wide.high > narrow.high, "the portfolio range covers the visibility error");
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
console.log("reviewer ok");
