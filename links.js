// Checks whether the links on a portfolio open, for the reviewer, which cannot ask other sites from the browser. Three in four reviewers said they stop at
// a broken link (UXfolio 2026, for design portfolios), so a portfolio's links are worth checking.
//
// Which addresses may be asked is decided by pagefetch.js, as for fetching a page: http or https on the usual ports and a real public host name, and
// every redirect is checked again. No cookies are sent and nothing is stored. A HEAD request first, then a GET for the first byte where a server refuses HEAD.
//
// Only an answer that says the page is gone counts as broken: 404, 410 and 5xx errors. A refusal (401, 403, 405, 429, LinkedIn's 999) or a failed request
// proves nothing (many sites turn away anything that is not a browser), so those are "unknown" and left out of the score rather than counted against the page.
// Limits: 25 links, 6 at a time, 6 seconds and 3 redirects each.

import { allowed } from "./pagefetch.js";

export const MAX_LINKS = 25;
const TIMEOUT = 6000, HOPS = 3, PARALLEL = 6;
const AGENT = { "User-Agent": "internship-index-reviewer/1.0 (+https://github.com/kalebtkim/internships)", Accept: "text/html,*/*;q=0.8" };

/** "ok", "broken" or "unknown" for one address. `get` is fetch, or a stand-in. */
export async function checkLink(href, get = fetch) {
  let u = allowed(href);
  if (!u) return "unknown";
  for (let hop = 0, method = "HEAD"; hop <= HOPS;) {
    let r;
    try { r = await get(u.href, { method, redirect: "manual", headers: method === "GET" ? { ...AGENT, Range: "bytes=0-0" } : AGENT, signal: AbortSignal.timeout(TIMEOUT) }); } catch { return "unknown"; }
    if (method === "GET") r.body?.cancel().catch(() => {});
    if ([301, 302, 303, 307, 308].includes(r.status)) {
      const next = allowed(new URL(r.headers.get("location") ?? "", u).href);
      if (!next) return "unknown";
      u = next; hop++;
      continue;
    }
    if (method === "HEAD" && [400, 403, 405, 501].includes(r.status)) { method = "GET"; continue; }
    if (r.status === 404 || r.status === 410 || (r.status >= 500 && r.status < 600 && r.status !== 503)) return "broken";
    return r.status < 400 ? "ok" : "unknown";
  }
  return "unknown";
}

/** { [address]: "ok" | "broken" | "unknown" } for up to MAX_LINKS distinct addresses. */
export async function checkLinks(list, get = fetch) {
  const urls = [...new Set((Array.isArray(list) ? list : []).filter((u) => typeof u === "string" && u.length <= 2000))].slice(0, MAX_LINKS);
  const out = {};
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(PARALLEL, urls.length) }, async () => {
    while (next < urls.length) { const u = urls[next++]; out[u] = await checkLink(u, get); }
  }));
  return out;
}
