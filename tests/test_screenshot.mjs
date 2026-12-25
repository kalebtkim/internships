import assert from "node:assert/strict";
import { MAX_PICTURE, picture, snapshot, target } from "../screenshot.js";

// A stand-in for the browser binding: records what it was asked and answers as given.
const browser = (reply) => { const calls = []; return { calls, quickAction: async (action, args) => { calls.push({ action, args }); return typeof reply === "function" ? reply(action, args) : reply; } }; };
const ok = (result, meta = { status: 200 }) => new Response(JSON.stringify({ success: true, result, meta }), { headers: { "Content-Type": "application/json" } });

// which addresses may be opened: the same rule as for fetching a page
assert.equal(target("kalebkim.dev").href, "https://kalebkim.dev/");
assert.equal(target("github.com/kalebtkim").href, "https://github.com/kalebtkim");
for (const bad of ["http://localhost/", "http://192.168.0.1/", "http://10.0.0.1:8080/", "file:///etc/passwd", "https://user:pw@example.com/", "http://intranet", "ftp://example.org/", "https://metadata.internal/", ""]) assert.equal(target(bad), null, bad);

// a good page: the browser is asked once, for the whole page, in a 1920 px window, and never for an address that was refused
{
  const b = browser(ok({ content: "<html><h1>Kaleb</h1></html>", screenshot: "AAAA" }));
  const r = await snapshot("kalebkim.dev", b);
  assert.deepEqual(r, { url: "https://kalebkim.dev/", html: "<html><h1>Kaleb</h1></html>", screenshot: "AAAA", tooTall: false });
  assert.equal(b.calls.length, 1);
  assert.equal(b.calls[0].action, "snapshot");
  assert.equal(b.calls[0].args.url, "https://kalebkim.dev/");
  assert.equal(b.calls[0].args.viewport.width, 1920);
  assert.equal(b.calls[0].args.screenshotOptions.fullPage, true);
  assert.equal(b.calls[0].args.screenshotOptions.type, "jpeg", "quality is only allowed with a jpeg");
  const refused = browser(ok({ content: "x", screenshot: "y" }));
  assert.match((await snapshot("http://localhost:8787/", refused)).error, /web address/);
  assert.equal(refused.calls.length, 0, "an address that is not allowed never reaches the browser");
}
// a picture too big to send: the page is still read, without the picture, and the visitor is told why
{
  const r = await snapshot("kalebkim.dev", browser(ok({ content: "<p>hi</p>", screenshot: "A".repeat(MAX_PICTURE + 1) })));
  assert.equal(r.screenshot, null); assert.equal(r.tooTall, true); assert.equal(r.html, "<p>hi</p>");
}
// failures arrive as words, not as the service's own errors
assert.match((await snapshot("kalebkim.dev", browser(new Response("{}", { status: 429 })))).error, /busy|out of time/);
assert.equal((await snapshot("kalebkim.dev", browser(new Response("{}", { status: 429 })))).busy, true);
assert.match((await snapshot("kalebkim.dev", browser(new Response("{}", { status: 500 })))).error, /failed/);
assert.match((await snapshot("kalebkim.dev", browser(new Response("{}", { status: 400 })))).error, /could not open/);
assert.match((await snapshot("kalebkim.dev", { quickAction: async () => { throw new Error("boom"); } })).error, /did not answer/);
assert.match((await snapshot("kalebkim.dev", browser(new Response("not json")))).error, /unreadable/);
assert.match((await snapshot("kalebkim.dev", browser(ok({ screenshot: "AAAA" })))).error, /could not read/);
assert.equal((await snapshot("kalebkim.dev", browser(ok({ content: "<p>gone</p>", screenshot: "AAAA" }, { status: 404 })))).error, "The site answered 404.");
assert.match((await snapshot("kalebkim.dev", browser(ok({ content: "x".repeat(2_000_001), screenshot: "AAAA" })))).error, /too large/);

// just the picture: the bytes go through as they came, and only a picture is accepted
{
  const png = new Uint8Array([137, 80, 78, 71]);
  const r = await picture("github.com/kalebtkim", browser(new Response(png, { headers: { "Content-Type": "image/jpeg" } })));
  assert.equal(r.type, "image/jpeg"); assert.deepEqual([...new Uint8Array(r.bytes)], [...png]);
  assert.match((await picture("github.com/kalebtkim", browser(new Response("<html>", { headers: { "Content-Type": "text/html" } })))).error, /not a picture/);
  assert.match((await picture("http://127.0.0.1/", browser(new Response(png, { headers: { "Content-Type": "image/png" } })))).error, /web address/);
}
console.log("screenshot ok");
