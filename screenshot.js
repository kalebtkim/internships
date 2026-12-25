// A real browser opens one page for the reviewer and photographs all of it, so the heat map is drawn over what a visitor actually sees, including
// pages that only fill themselves in with scripts and sites (GitHub) that refuse to be shown inside other pages.
//
// This uses Cloudflare Browser Run through the Worker binding BROWSER (no key, no secret): `quickAction("snapshot")` returns the rendered HTML and a
// full-page screenshot in one request, `quickAction("screenshot")` just the picture. Which addresses may be opened is decided by pagefetch.js, the same
// rule as for fetching a page: http or https on the usual ports and a real public host name. The page's own scripts run in Cloudflare's browser, not
// here and not in the visitor's. Nothing is stored. `browser` is the binding, or a stand-in with the same quickAction method.
//
// Limits: a 1920 px wide window (the screen Nielsen Norman Group measured on), 25 s to load, a picture of at most 6 MB and HTML of at most 2 MB. A page too
// tall to send whole (a long article is 60,000 px) is photographed again as just its first CUT px, and the answer says so.

import { allowed } from "./pagefetch.js";

const VIEW = { width: 1920, height: 1080, deviceScaleFactor: 1 };
const OPTIONS = { viewport: VIEW, gotoOptions: { waitUntil: "networkidle2", timeout: 25_000 }, screenshotOptions: { fullPage: true, type: "jpeg", quality: 75 } };
export const MAX_HTML = 2_000_000, MAX_PICTURE = 6_000_000, CUT = 12_000;
const TOP = { ...OPTIONS, screenshotOptions: { type: "jpeg", quality: 60, captureBeyondViewport: true, clip: { x: 0, y: 0, width: VIEW.width, height: CUT } } };

/** Base64 of some bytes, a slice at a time so a large picture does not overflow the call stack. */
export function base64(bytes) {
  const a = new Uint8Array(bytes);
  let s = "";
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000));
  return btoa(s);
}

/** The height in px of a JPEG given as base64, from its first bytes, or null if they do not say. */
export function jpegHeight(b64) {
  let b;
  try { b = Uint8Array.from(atob(b64.slice(0, 8192)), (c) => c.charCodeAt(0)); } catch { return null; }
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return (b[i + 5] << 8) | b[i + 6];
    i += 2 + ((b[i + 2] << 8) | b[i + 3]);
  }
  return null;
}

/** The address as a URL if this may open it, else null. A bare host name gets https. */
export const target = (href) => allowed(/^[a-z][a-z\d+.-]*:\/\//i.test(href) ? href : `https://${href}`);

/** Calls a quick action; a failure comes back as { error } in words fit to show the visitor. */
async function ask(browser, action, args) {
  let r;
  try { r = await browser.quickAction(action, args); } catch { return { error: "The screenshot service did not answer." }; }
  if (r.status === 429) return { error: "The screenshot service is busy, or out of time for today. Try again later, or add a screenshot yourself.", busy: true };
  if (!r.ok) return { error: r.status >= 500 ? "The screenshot service failed on that page." : "The screenshot service could not open that page." };
  return { r };
}

/** { url, html, screenshot, cut } (the screenshot a base64 JPEG; cut is the px it is cut to when the page was too tall, else 0) or { error }. */
export async function snapshot(href, browser) {
  const u = target(href);
  if (!u) return { error: "That does not look like a web address this can open." };
  const got = await ask(browser, "snapshot", { url: u.href, ...OPTIONS });
  if (got.error) return got;
  let body;
  try { body = await got.r.json(); } catch { return { error: "The screenshot service sent something unreadable." }; }
  const result = body?.result;
  if (!body?.success || typeof result?.content !== "string") return { error: "The screenshot service could not read that page." };
  const status = body.meta?.status;
  if (status >= 400) return { error: `The site answered ${status}.` };
  if (result.content.length > MAX_HTML) return { error: "That page is too large to read." };
  // A photograph is sent whole unless it is heavy or very tall (a browser decodes every pixel of it): then only the top CUT px.
  const whole = typeof result.screenshot === "string" && result.screenshot.length <= MAX_PICTURE && (jpegHeight(result.screenshot) ?? 0) <= CUT;
  let shot = whole ? result.screenshot : null, cut = 0;
  if (!shot && result.screenshot) {
    const top = await ask(browser, "screenshot", { url: u.href, ...TOP });
    if (top.r && /^image\//.test(top.r.headers.get("content-type") ?? "")) {
      const b64 = base64(await top.r.arrayBuffer());
      if (b64.length <= MAX_PICTURE) { shot = b64; cut = CUT; }
    }
  }
  return { url: u.href, html: result.content, screenshot: shot, cut, tooTall: !!result.screenshot && !shot };
}

/** { bytes, type } or { error }: just the full-page picture, as sent by the browser. */
export async function picture(href, browser) {
  const u = target(href);
  if (!u) return { error: "That does not look like a web address this can open." };
  const got = await ask(browser, "screenshot", { url: u.href, ...OPTIONS });
  if (got.error) return got;
  const type = got.r.headers.get("content-type") ?? "";
  if (!/^image\//.test(type)) return { error: "The screenshot service sent something that is not a picture." };
  const bytes = await got.r.arrayBuffer();
  if (bytes.byteLength > MAX_PICTURE * 0.75) return { error: "That page is too tall to photograph all of it." };
  return { bytes, type };
}
