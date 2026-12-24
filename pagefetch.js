// Fetches one web page for the reviewer, which cannot read other sites from the browser. Only the address the visitor typed is
// fetched: no cookies are sent, nothing is stored, and the answer is the page's HTML as text.
//
// Limits: http and https on their usual ports, a real host name (no addresses, no localhost or local network names), 4 redirects
// each checked again, 8 seconds, 2 MB, and HTML only.

const MAX = 2_000_000, TIMEOUT = 8000, REDIRECTS = 4;
const AGENT = { "User-Agent": "internship-index-reviewer/1.0 (+https://github.com/kalebtkim/internships)", Accept: "text/html,application/xhtml+xml" };
const LOCAL = /(?:^|\.)(?:localhost|local|internal|lan|home|corp|intranet|test|invalid|example)$/i;

/** The address as a URL if it is one this may fetch, else null. */
export function allowed(href) {
  let u;
  try { u = new URL(href); } catch { return null; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (u.username || u.password || (u.port && u.port !== "80" && u.port !== "443")) return null;
  const host = u.hostname.toLowerCase();
  if (!host.includes(".") || host.startsWith("[") || /^[\d.]+$/.test(host) || host.endsWith(".") || LOCAL.test(host)) return null;
  return u;
}

async function read(response) {
  const reader = response.body.getReader(), chunks = [];
  let size = 0, truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX) { chunks.push(value.slice(0, value.length - (size - MAX))); truncated = true; await reader.cancel(); break; }
    chunks.push(value);
  }
  const bytes = new Uint8Array(chunks.reduce((a, c) => a + c.length, 0));
  let at = 0;
  for (const c of chunks) { bytes.set(c, at); at += c.length; }
  const charset = /charset=([\w-]+)/i.exec(response.headers.get("content-type") ?? "")?.[1] ?? "utf-8";
  let html;
  try { html = new TextDecoder(charset).decode(bytes); } catch { html = new TextDecoder().decode(bytes); }
  return { html, truncated };
}

/** { url, status, html, truncated } or { error } with words fit to show the visitor. `get` is fetch, or a stand-in. */
export async function fetchPage(href, get = fetch) {
  let u = allowed(/^[a-z][a-z\d+.-]*:\/\//i.test(href) ? href : `https://${href}`);
  if (!u) return { error: "That does not look like a web address this can open." };
  for (let hops = 0; hops <= REDIRECTS; hops++) {
    let r;
    try { r = await get(u.href, { redirect: "manual", headers: AGENT, signal: AbortSignal.timeout(TIMEOUT) }); } catch { return { error: "The site did not answer in time." }; }
    if ([301, 302, 303, 307, 308].includes(r.status)) {
      const next = allowed(new URL(r.headers.get("location") ?? "", u).href);
      if (!next) return { error: "The page sends you somewhere this cannot open." };
      u = next;
      continue;
    }
    if (r.status >= 520 && r.status <= 530) return { error: "That address does not lead to a working site." };
    if (!r.ok) return { error: `The site answered ${r.status}.` };
    if (!/html/i.test(r.headers.get("content-type") ?? "")) return { error: "That address is not a web page." };
    return { url: u.href, status: r.status, ...(await read(r)) };
  }
  return { error: "The page redirects too many times." };
}
