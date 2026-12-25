import assert from "node:assert/strict";
import { CUT, MAX_PICTURE, base64, jpegHeight, picture, snapshot, target } from "../screenshot.js";

// the height of a JPEG from its header (SOI, then a frame header saying 1920 wide and 20000 tall)
const jpeg = (h) => base64(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, 1920 >> 8, 1920 & 255, 1, 1, 0x11, 0]));
assert.equal(jpegHeight(jpeg(20000)), 20000); assert.equal(jpegHeight(jpeg(1080)), 1080); assert.equal(jpegHeight("AAAA"), null); assert.equal(jpegHeight("not base64!"), null);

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
  assert.deepEqual(r, { url: "https://kalebkim.dev/", html: "<html><h1>Kaleb</h1></html>", screenshot: "AAAA", cut: 0, tooTall: false });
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
// a photograph taller than CUT is cut too, even when it is light
{
  const b = browser((action) => (action === "snapshot" ? ok({ content: "<p>hi</p>", screenshot: jpeg(20000) }) : new Response(new Uint8Array([9]), { headers: { "Content-Type": "image/jpeg" } })));
  assert.equal((await snapshot("kalebkim.dev", b)).cut, CUT);
  const short = browser(ok({ content: "<p>hi</p>", screenshot: jpeg(3000) }));
  assert.equal((await snapshot("kalebkim.dev", short)).cut, 0); assert.equal(short.calls.length, 1, "a short page is photographed once");
}
// a picture too big to send: the top of the page is photographed again, cut to CUT px, and the answer says so
{
  const png = new Uint8Array([1, 2, 3, 4]);
  const b = browser((action) => (action === "snapshot" ? ok({ content: "<p>hi</p>", screenshot: "A".repeat(MAX_PICTURE + 1) }) : new Response(png, { headers: { "Content-Type": "image/jpeg" } })));
  const r = await snapshot("kalebkim.dev", b);
  assert.equal(r.screenshot, base64(png)); assert.equal(r.cut, CUT); assert.equal(r.tooTall, false); assert.equal(r.html, "<p>hi</p>");
  assert.deepEqual(b.calls.map((c) => c.action), ["snapshot", "screenshot"]);
  assert.deepEqual(b.calls[1].args.screenshotOptions.clip, { x: 0, y: 0, width: 1920, height: CUT });
  // and if even that will not do, the page is still read, without the picture
  const none = await snapshot("kalebkim.dev", browser((action) => (action === "snapshot" ? ok({ content: "<p>hi</p>", screenshot: "A".repeat(MAX_PICTURE + 1) }) : new Response("no", { status: 500 }))));
  assert.equal(none.screenshot, null); assert.equal(none.tooTall, true); assert.equal(none.html, "<p>hi</p>"); assert.equal(none.cut, 0);
  assert.equal(base64(new Uint8Array(100000).fill(255)).length, Math.ceil(100000 / 3) * 4, "a large picture does not overflow the stack");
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
