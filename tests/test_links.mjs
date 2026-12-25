import assert from "node:assert/strict";
import { checkLink, checkLinks, MAX_LINKS } from "../links.js";
import { pickPages } from "../site/reviewer/crawl.js";

// A stand-in for fetch: answers by address and method, and records what it was asked.
const server = (table) => { const calls = []; const get = async (url, init = {}) => { calls.push([init.method, url]); const r = table[`${init.method} ${url}`] ?? table[url]; if (r instanceof Error) throw r; return new Response(null, { status: r.status ?? r, headers: r.headers ?? {} }); }; get.calls = calls; return get; };

// what counts as broken: only an answer that says the page is gone
const get = server({
  "https://a.dev/ok": 200, "https://a.dev/gone": 404, "https://a.dev/removed": 410, "https://a.dev/error": 500, "https://a.dev/down": 503,
  "https://a.dev/wall": 403, "https://a.dev/limit": 429, "https://www.linkedin.com/in/x": 999, "https://a.dev/net": new Error("boom"),
  "https://a.dev/old": { status: 301, headers: { location: "/new" } }, "https://a.dev/new": 200, "https://a.dev/oldgone": { status: 301, headers: { location: "/vanished" } }, "https://a.dev/vanished": 404,
  "https://a.dev/nohead": 405, "GET https://a.dev/nohead": 206, "https://a.dev/loop": { status: 302, headers: { location: "/loop" } }, "https://a.dev/local": { status: 302, headers: { location: "http://localhost/x" } },
});
const expect = { "https://a.dev/ok": "ok", "https://a.dev/gone": "broken", "https://a.dev/removed": "broken", "https://a.dev/error": "broken", "https://a.dev/down": "unknown", "https://a.dev/wall": "unknown", "https://a.dev/limit": "unknown",
  "https://www.linkedin.com/in/x": "unknown", "https://a.dev/net": "unknown", "https://a.dev/old": "ok", "https://a.dev/oldgone": "broken", "https://a.dev/nohead": "ok", "https://a.dev/loop": "unknown", "https://a.dev/local": "unknown" };
for (const [u, want] of Object.entries(expect)) assert.equal(await checkLink(u, get), want, u);
assert.deepEqual(get.calls.filter(([, u]) => u === "https://a.dev/nohead").map(([m]) => m), ["HEAD", "GET"], "a server that refuses HEAD is asked with GET");
// an address that may not be asked is never asked
const none = server({});
for (const bad of ["http://localhost/", "http://10.0.0.1/", "file:///etc/passwd", "https://u:p@a.dev/", "not a url"]) assert.equal(await checkLink(bad, none), "unknown", bad);
assert.equal(none.calls.length, 0);
// many links: distinct, capped, and all answered
{
  const many = Array.from({ length: 40 }, (_, i) => `https://a.dev/ok?${i}`), table = Object.fromEntries(many.map((u) => [u, 200]));
  const r = await checkLinks([...many, many[0], 5, null], server(table));
  assert.equal(Object.keys(r).length, MAX_LINKS); assert.ok(Object.values(r).every((v) => v === "ok"));
  assert.deepEqual(await checkLinks("nope", none), {});
}

// the other pages of a site worth opening
const L = (text, href, y = 40) => ({ text, href, rect: [0, y, 100, y + 20] });
const home = "https://kalebkim.dev/";
const nav = [L("Home", "/"), L("About", "/about"), L("Projects", "/projects/"), L("Resume", "/resume.pdf"), L("Contact", "/contact#form"), L("Blog", "https://kalebkim.dev/blog"), L("Notes", "/notes"),
  L("GitHub", "https://github.com/k"), L("Email", "mailto:k@x.com"), L("Docs", "https://docs.other.org/"), L("Top", "#top"), L("Press kit", "/press", 2500)];
const picked = pickPages(home, nav);
assert.deepEqual(picked.map((p) => [p.kind, new URL(p.url).pathname]), [["projects", "/projects"], ["about", "/about"], ["contact", "/contact"], ["writing", "/blog"]], "one of each kind, likeliest first; files, other sites, mail and fragments left out");
assert.equal(picked.length, 4);
assert.ok(pickPages(home, nav, 2).length === 2);
assert.deepEqual(pickPages(home, [L("Home", "/"), L("Home", "https://www.kalebkim.dev/#x")]), [], "the home page is not picked again, with or without www");
assert.equal(pickPages("https://www.kalebkim.dev/", [L("Projects", "https://kalebkim.dev/work")]).length, 1, "www is the same site");
assert.equal(pickPages(home, [L("Misc", "/zzz", 2000)]).length, 0, "an unlabelled link far down the page is not a page worth reading");
assert.equal(pickPages(home, [L("Tour", "/tour", 60)]).length, 1, "but one in the navigation is");
assert.deepEqual(pickPages("not a url", nav), []);
console.log("links ok");
