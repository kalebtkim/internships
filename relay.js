// A relay for the pipeline's Workday reads (pipeline/fresh.py).
//
// Workday sits behind Cloudflare's bot protection, which answers 429 to most requests from GitHub's runners (a probe from a runner got 429 to 47 of 56 requests, even one every
// four seconds, and nothing to ask for a pause), so the 10-minute refresh could not read the biggest source of listings, 28% of them. A Worker's own requests are not turned away,
// so the job sends its Workday requests here and this makes them from Cloudflare.
//
// Only the runner of this repository may use it: it must present the OpenID token GitHub gives each Actions run (workflow permission `id-token: write`), which is checked
// against GitHub's published keys, for this site as audience and this repository as the source. There is no secret to set anywhere. And only Workday's own job-board API
// addresses may be asked, so it cannot be used to fetch anything else.

const ISSUER = "https://token.actions.githubusercontent.com";
export const REPO = "kalebtkim/internships";
export const AUDIENCE = "https://intern.kalebkim.dev";
const JWKS = `${ISSUER}/.well-known/jwks`;
const TARGET = /^https:\/\/[a-z0-9-]+\.wd\d+\.(?:myworkdayjobs|myworkdaysite)\.com\/wday\/cxs\/[\w.%-]+\/[\w.%-]+\/(?:jobs|job\/[^?#\s]*)$/;
// The sites that put a bot wall in front of their public listings (research/sources/WALLED.md): they answer a polite request from a GitHub runner with 403 or 429, and a
// Worker's own request with 200. Only list pages and the detail pages that hold a posting are allowed, so the relay cannot be used to fetch anything else.
export const TARGETS = [
  TARGET,
  /^https:\/\/(?:www\.)?indeed\.com\/(?:jobs\?[^#\s]*|viewjob\?jk=[a-f0-9]+)$/,
  /^https:\/\/(?:www\.)?glassdoor\.com\/(?:Job\/[^?#\s]+\.htm(?:\?page=\d+)?|job-listing\/[^?#\s]+\.htm(?:\?jl=\d+)?)$/,
  /^https:\/\/jobs\.(?:ieee|acm)\.org\/(?:jobs\/[^?#\s]+\/?(?:\?[^#\s]*)?|job\/[\w-]+\/?(?:[^?#\s]*\/)?)$/,
  /^https:\/\/careers\.swe\.org\/(?:jobs\/(?:\d+\/)?(?:\?[^#\s]*)?|job\/\d+\/[^?#\s]+)$/,
  /^https:\/\/(?:www\.)?citadel(?:securities)?\.com\/careers\/(?:open-opportunities\/?(?:\?[^#\s]*)?|details\/[^?#\s]+)$/,
  /^https:\/\/(?:www\.)?metacareers\.com\/(?:jobsearch\/sitemap\.xml|profile\/job_details\/\d+\/?|jobs\/?[^#\s]*)$/,
  /^https:\/\/(?:www\.)?linkedin\.com\/jobs-guest\/jobs\/api\/seeMoreJobPostings\/search\?[^#\s]*$/,
  /^https:\/\/job-search-ui\.efinancialcareers\.com\/v1\/efc\/jobs\/search\?[^#\s]*$/,
  /^https:\/\/hiringcafe\.com\/$/,
];
const MAX_REQUESTS = 24, MAX_BODY = 1_500_000, PARALLEL = 6;
const AGENT = { "User-Agent": "internship-index/1.0 (+https://github.com/kalebtkim/internships)" };

export const allowed = (u) => typeof u === "string" && u.length < 600 && TARGETS.some((re) => re.test(u));

const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

let keys = { at: 0, list: [] };
/** GitHub's signing keys, kept an hour. */
async function jwks(fetcher = fetch) {
  if (Date.now() - keys.at < 3600_000 && keys.list.length) return keys.list;
  const r = await fetcher(JWKS, { headers: AGENT, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`jwks ${r.status}`);
  keys = { at: Date.now(), list: (await r.json()).keys };
  return keys.list;
}

/**
 * The claims of a GitHub Actions OpenID token if it is genuine, current and from a workflow of this repository for this site, else null.
 * keyList: the signing keys (JWK); now: seconds since the epoch. Both can be given for a test.
 */
export async function verify(token, keyList, now = Math.floor(Date.now() / 1000)) {
  try {
    const [h, p, s] = String(token).split(".");
    if (!s) return null;
    const head = JSON.parse(new TextDecoder().decode(b64(h)));
    if (head.alg !== "RS256") return null;
    const jwk = keyList.find((k) => k.kid === head.kid && k.kty === "RSA");
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    if (!(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64(s), new TextEncoder().encode(`${h}.${p}`)))) return null;
    const c = JSON.parse(new TextDecoder().decode(b64(p)));
    const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
    if (c.iss !== ISSUER || !aud.includes(AUDIENCE) || !(c.exp > now) || c.nbf > now + 60) return null;
    if (c.repository !== REPO || !String(c.job_workflow_ref || "").startsWith(`${REPO}/.github/workflows/`)) return null;
    return c;
  } catch { return null; }
}

/**
 * POST { requests: [{ u, body? }] } with the token as a bearer. Each is asked from here (a POST with the JSON body when there is one, else a GET) and the answers come back in
 * order: { status, body } or { status: 0, error }. deps: { fetcher, keyList, now, allow, pause } for a test. allow() says whether the day's budget has room (see Watcher.fetch in
 * worker.js: on the free plan, every Worker request counts towards 100,000 a day for the whole site, and this relay must not use it up).
 */
export async function relay(request, deps = {}) {
  if (request.method !== "POST") return json({ error: "use POST" }, 405);
  const token = (request.headers.get("Authorization") || "").replace(/^Bearer /i, "");
  let claims;
  try { claims = await verify(token, deps.keyList ?? (await jwks(deps.fetcher)), deps.now); } catch { return json({ error: "could not check the token" }, 503); }
  if (!claims) return json({ error: "not allowed" }, 403);
  const { requests } = await request.json().catch(() => ({}));
  if (!Array.isArray(requests) || !requests.length || requests.length > MAX_REQUESTS) return json({ error: `send 1 to ${MAX_REQUESTS} requests` }, 400);
  if (deps.allow && !(await deps.allow())) return json({ error: "over today's budget" }, 429);
  const fetcher = deps.fetcher ?? fetch, out = new Array(requests.length);
  let next = 0;
  const ask = async (i) => {
    const { u, body } = requests[i] || {};
    if (!allowed(u) || (body != null && typeof body !== "object")) return (out[i] = { status: 0, error: "address not allowed" });
    try {
      // Workday's 429 here is chance more than a penalty (a probe: 83% of requests got through one a second), so a refused request is asked again after a short random pause,
      // up to twice, before the answer goes back.
      let r, text;
      for (let attempt = 0; attempt < 3; attempt++) {
        r = await fetcher(u, { method: body ? "POST" : "GET", headers: { ...AGENT, Accept: "application/json", ...(body && { "Content-Type": "application/json" }) }, ...(body && { body: JSON.stringify(body) }), redirect: "manual", signal: AbortSignal.timeout(25_000) });
        text = await r.text();
        if (r.status !== 429 || attempt === 2) break;
        await new Promise((done) => setTimeout(done, deps.pause ?? 400 + Math.random() * 600));
      }
      out[i] = text.length > MAX_BODY ? { status: 0, error: "answer too large" } : { status: r.status, body: text, retryAfter: r.headers.get("Retry-After") };
    } catch (e) { out[i] = { status: 0, error: String(e?.message || e).slice(0, 100) }; }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, requests.length) }, async () => { while (next < requests.length) await ask(next++); }));
  return json({ results: out });
}
