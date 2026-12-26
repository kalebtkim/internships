// Serves the site behind a password, and watches employers' job boards every 10 seconds.
//
// The password is a Cloudflare secret named SITE_PASSWORD. It is never in this repo.
// Changing it signs everyone out.
//
//   /data/*      the listings, from this repo's "data" release
//   /logo/*      company logos, by web address
//   /api/relay   Workday requests for the refresh job, made from here because Workday turns GitHub's runners away (relay.js); not behind the password, but only GitHub's token for this repository opens it
//   /api/live    postings found since the listings were last built
//   /api/status  what the watcher has been doing, for /status (counters in status.js)
//   /api/check   is this one posting still open?
//   /api/page    one web page's HTML, for the portfolio reviewer (pagefetch.js)
//   /api/snapshot, /api/screenshot  a real browser opens one page and photographs all of it (screenshot.js), only if the BROWSER binding is there
//   /api/links   whether up to 25 links of a portfolio open (links.js)
//   /api/vitals  load speed from PageSpeed Insights, only if the secret PSI_KEY is set (vitals.js)
//   /api/posting a pasted job posting, read into the skills it asks for by Workers AI (posting.js)
//   /resume/     moved to /reviewer/
//   /auth/*, /api/me   optional Google sign-in and email alerts, in accounts.js

import { DurableObject } from "cloudflare:workers";
import { accounts, privacy, unsubscribe } from "./accounts.js";
import { fetchPage } from "./pagefetch.js";
import { picture, snapshot } from "./screenshot.js";
import { checkLinks } from "./links.js";
import { readPosting } from "./posting.js";
import { countryOf } from "./site/places.js";
import { fetchVitals } from "./vitals.js";
import { relay } from "./relay.js";
import { FROM } from "./accounts.js";
import { Stats, outcome, ALERT_GAP } from "./status.js";
export { Accounts } from "./accounts.js";

const DATA = "https://github.com/kalebtkim/internships/releases/download/data/";
const AGENT = { "User-Agent": "internship-index/1.0 (+https://github.com/kalebtkim/internships)" };
const COOKIE = "in_session";
const DAYS = 90;

// ------------------------------------------------------------ password

async function sign(password, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function same(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function readCookie(request) {
  const match = (request.headers.get("Cookie") || "").match(new RegExp("(?:^|;\\s*)" + COOKIE + "=([0-9a-f]+)"));
  return match ? match[1] : "";
}

function loginPage(message, status) {
  const body = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#16161a">
<title>Internships - Kaleb Kim</title>
<style>
:root { color-scheme: dark; }
* { box-sizing: border-box; }
body { margin: 0; min-height: 100svh; display: grid; place-items: center; padding: 24px; background: #16161a; color: #e7e4dd; font: 300 15px/1.6 "Segoe UI", "Segoe UI Variable Text", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif; }
form { width: min(340px, 100%); }
h1 { font-size: 30px; font-weight: 200; margin: 0 0 22px; }
label { display: block; margin-bottom: 6px; font-size: 13px; color: #9c9a94; }
input, button { font: inherit; width: 100%; min-height: 46px; padding: 8px 14px; border-radius: 0; }
input { color: inherit; font-size: 16px; background: #24242b; border: 0; }
button { margin-top: 12px; border: 0; background: #e7e4dd; color: #16161a; font-weight: 400; cursor: pointer; }
:focus-visible { outline: 2px solid #9a6bff; outline-offset: 3px; }
input:focus { outline: 0; background: #30303a; }
p { margin: 12px 0 0; color: #f08d86; }
</style>
</head>
<body>
<form method="post" action="/login">
<h1>Internships</h1>
<label for="p">Password</label>
<input id="p" name="password" type="password" autocomplete="current-password" autocapitalize="none" required autofocus>
<button>Open</button>
${message ? `<p role="alert">${message}</p>` : ""}
</form>
<script>document.forms[0].action += location.hash;</script>
</body>
</html>`;
  return new Response(body, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "X-Frame-Options": "DENY" },
  });
}

async function login(request, env, url, token) {
  if (request.method !== "POST") return Response.redirect(new URL("/", url), 303);
  const { success } = await env.LOGIN_LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") || "unknown" });
  if (!success) return loginPage("Too many tries. Wait a minute and try again.", 429);
  let typed = "";
  try { typed = String((await request.formData()).get("password") || ""); } catch { /* not a form: treated as a wrong password */ }
  if (!typed || !same(await sign(typed, "session"), token)) return loginPage("That password is not right.", 401);
  return new Response(null, {
    status: 303,
    headers: { Location: "/", "Cache-Control": "no-store", "Set-Cookie": `${COOKIE}=${token}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax` },
  });
}

// ------------------------------------------------------------ routes

const json = (value, status = 200, cache = "no-store") => new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json", "Cache-Control": cache } });

export default {
  async fetch(request, env, ctx) {
    if (!env.SITE_PASSWORD) return loginPage("This site is locked until its password is set.", 503);
    const token = await sign(env.SITE_PASSWORD, "session");
    const url = new URL(request.url);
    if (url.pathname === "/api/relay") return relay(request, { allow: async () => (await (await env.WATCHER.getByName("main").fetch("https://watcher/relay")).json()).ok });
    if (url.pathname === "/login") return login(request, env, url, token);
    if (url.pathname === "/privacy") return privacy();
    if (url.pathname === "/unsubscribe") return unsubscribe(request, env, url);
    if (!same(readCookie(request), token)) return url.pathname.startsWith("/api/") || url.pathname.startsWith("/data/") ? json({ error: "signed out" }, 401) : loginPage("", 401);
    const account = await accounts(request, env, url);
    if (account) return account;

    if (url.pathname.startsWith("/data/")) return data(url.pathname.slice(6), request, env, ctx);
    if (url.pathname.startsWith("/logo/")) return logo(url.pathname.slice(6), ctx);
    if (url.pathname === "/api/live") return env.WATCHER.getByName("main").fetch("https://watcher/live");
    if (url.pathname === "/api/status") {
      const [watcher, mail] = await Promise.all([env.WATCHER.getByName("main").fetch("https://watcher/status").then((r) => r.json()), env.ACCOUNTS.getByName("main").status().catch(() => null)]);
      const to = env.ALERT_EMAIL || "";
      return json({ ...watcher, mail, alerting: { enabled: !!(env.RESEND_KEY && to), to: to.replace(/^(.).*(@.*)$/, "$1***$2") } });
    }
    if (url.pathname === "/api/page") {
      const { success } = await env.CHECK_LIMIT.limit({ key: `page ${request.headers.get("CF-Connecting-IP") || "unknown"}` });
      return success ? json(await fetchPage(url.searchParams.get("u") || "")) : json({ error: "That is too many in a minute. Wait a bit." }, 429);
    }
    if (url.pathname === "/api/links") {
      if (request.method !== "POST") return json({ error: "use POST" }, 405);
      if (+request.headers.get("Content-Length") > 60_000) return json({ error: "That is too many links." }, 413);
      const { success } = await env.CHECK_LIMIT.limit({ key: `links ${request.headers.get("CF-Connecting-IP") || "unknown"}` });
      if (!success) return json({ error: "That is too many in a minute. Wait a bit." }, 429);
      return json({ links: await checkLinks((await request.json().catch(() => ({}))).urls) });
    }
    if (url.pathname === "/api/snapshot" || url.pathname === "/api/screenshot") {
      if (!env.BROWSER) return json({ error: "not set up" }, 501);
      // A browser run costs real time (the free plan allows 10 minutes a day), so fewer than the rest.
      const { success } = await env.SNAPSHOT_LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") || "unknown" });
      if (!success) return json({ error: "That is too many photographs in a minute. Wait a bit.", busy: true }, 429);
      const u = url.searchParams.get("u") || "";
      if (url.pathname === "/api/snapshot") return json(await snapshot(u, env.BROWSER));
      const shot = await picture(u, env.BROWSER);
      return shot.error ? json(shot) : new Response(shot.bytes, { headers: { "Content-Type": shot.type, "Cache-Control": "no-store" } });
    }
    if (url.pathname === "/api/posting") {
      if (!env.AI) return json({ error: "not set up" }, 501);
      if (request.method !== "POST") return json({ error: "use POST" }, 405);
      if (+request.headers.get("Content-Length") > 200_000) return json({ error: "That is too long to be a job posting." }, 413);
      const { success } = await env.POSTING_LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") || "unknown" });
      if (!success) return json({ error: "That is too many in a minute. Wait a bit." }, 429);
      return json(await readPosting(await request.json().catch(() => ({})), env.AI));
    }
    if (url.pathname === "/api/vitals") {
      if (!env.PSI_KEY) return json({ error: "not set up" }, 501);
      const { success } = await env.CHECK_LIMIT.limit({ key: `vitals ${request.headers.get("CF-Connecting-IP") || "unknown"}` });
      return success ? json(await fetchVitals(url.searchParams.get("u") || "", env.PSI_KEY)) : json({ error: "That is too many in a minute. Wait a bit." }, 429);
    }
    if (url.pathname === "/resume" || url.pathname === "/resume/") return Response.redirect(new URL(`/reviewer/${url.search}`, url), 301);
    if (url.pathname === "/api/check") {
      const { success } = await env.CHECK_LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") || "unknown" });
      return success ? json({ open: await isOpen(url.searchParams.get("u") || "") }) : json({ open: null }, 429);
    }
    const page = await env.ASSETS.fetch(request);
    const response = new Response(page.body, page);
    response.headers.set("Cache-Control", "private, no-cache");
    response.headers.set("X-Robots-Tag", "noindex");
    return response;
  },

  // The watcher keeps its own alarm. This only wakes it if that ever stops.
  async scheduled(event, env) {
    await env.WATCHER.getByName("main").fetch("https://watcher/wake");
  },
};

// Every file but these has the build's stamp in its name, so it never changes and can be kept.
// These are asked for afresh, with the last good copy as the fallback while a new one is being swapped in.
const MUTABLE = new Set(["meta.json", "stats.json", "coverage.json"]);
async function data(path, request, env, ctx) {
  if (!/^[\w.-]+\.jsonl?$/.test(path)) return json({ error: "not found" }, 404);
  const fixed = !MUTABLE.has(path), source = (env.DATA_URL || DATA) + path;
  const key = new Request(`https://cache.internal/${path}`), range = request.headers.get("Range");
  const send = (r, status = r.status) => new Response(r.body, { status, headers: { "Content-Type": "application/json", "Cache-Control": fixed ? "private, max-age=86400, immutable" : "no-store", ...(r.headers.get("Content-Range") && { "Content-Range": r.headers.get("Content-Range") }) } });
  const keep = (r, seconds) => caches.default.put(key, new Response(r.body, { headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${seconds}`, ...(r.headers.get("Content-Length") && { "Content-Length": r.headers.get("Content-Length") }) } }));

  if (!fixed) {
    const r = await fetch(source, { headers: AGENT, signal: AbortSignal.timeout(8000) }).catch(() => null);
    if (!r?.ok) { const old = await caches.default.match(key); return old ? send(old) : json({ error: "not ready" }, 503); }
    ctx.waitUntil(keep(r.clone(), 86400));
    return send(r);
  }
  const hit = await caches.default.match(range ? new Request(key, { headers: { Range: range } }) : key);
  if (hit) return send(hit);
  const r = await fetch(source, { headers: { ...AGENT, ...(range && { Range: range }) } });
  if (!r.ok) return json({ error: "not found" }, r.status === 404 ? 404 : 502);
  if (!range) ctx.waitUntil(keep(r.clone(), 7 * 86400));
  return send(r);
}

// Fetched here rather than by the page, so nobody else learns which companies a visitor looks at.
async function logo(host, ctx) {
  const none = () => new Response(null, { status: 404, headers: { "Cache-Control": "private, max-age=86400" } });
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return none();
  const key = new Request(`https://cache.internal/logo/${host}`), hit = await caches.default.match(key);
  const send = (r) => new Response(r.body, { headers: { "Content-Type": r.headers.get("Content-Type"), "Cache-Control": "private, max-age=2592000", "X-Content-Type-Options": "nosniff" } });
  if (hit) return send(hit);
  const r = await fetch(`https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://${host}&size=128`, { headers: AGENT, signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!r?.ok || !/^image\/(png|jpeg|gif|webp|x-icon|vnd\.microsoft\.icon)/.test(r.headers.get("Content-Type") || "")) return none();
  ctx.waitUntil(caches.default.put(key, new Response(r.clone().body, { headers: { "Content-Type": r.headers.get("Content-Type"), "Cache-Control": "public, max-age=2592000" } })));
  return send(r);
}

// ------------------------------------------------------------ is it open?
// The same rules as pipeline/check.py. Only these job hosts are ever asked, so this cannot be used to fetch anything else.

const GONE = /(?:job|position|posting|opening|requisition|vacancy|role)\b[^.<]{0,40}(?:no longer (?:available|accepting|active|open)|been (?:filled|closed|removed)|expired)|no longer accepting applications/i;

let SUBS = 0;   // requests this Worker has made to other hosts, read by the watcher to count a round's
async function ask(url, init = {}) {
  SUBS++;
  return fetch(url, { redirect: "manual", signal: AbortSignal.timeout(9000), ...init, headers: { ...AGENT, ...init.headers } });
}

async function isOpen(target) {
  let m;
  const byStatus = async (url) => { const r = await ask(url); r.body?.cancel(); return r.status === 200 ? true : r.status === 404 || r.status === 410 ? false : null; };
  try {
    if ((m = target.match(/greenhouse\.io\/([\w-]+)\/jobs\/(\d+)/))) return await byStatus(`https://boards-api.greenhouse.io/v1/boards/${m[1]}/jobs/${m[2]}`);
    if ((m = target.match(/jobs\.(eu\.)?lever\.co\/([\w.%-]+)\/([0-9a-f-]{36})/))) return await byStatus(`https://api.${m[1] || ""}lever.co/v0/postings/${m[2]}/${m[3]}`);
    if ((m = target.match(/jobs\.ashbyhq\.com\/([\w.%-]+)\/([0-9a-f-]{36})/))) return await byStatus(`https://jobs.ashbyhq.com/${m[1]}/${m[2]}`);
    if ((m = target.match(/^https:\/\/(([\w-]+)\.wd\d+\.myworkdayjobs\.com)\/(?:[a-z]{2}-[A-Z]{2}\/)?([^/?#]+)(\/job\/[^?#]+)/))) {
      const r = await ask(`https://${m[1]}/wday/cxs/${m[2]}/${m[3]}${m[4].replace(/\/apply.*$/, "")}`, { headers: { Accept: "application/json" } });
      const text = await r.text();
      if (r.status === 200) { const i = JSON.parse(text).jobPostingInfo || {}; return !(i.canApply === false || i.posted === false); }
      return r.status === 404 || (r.status === 403 && text.includes('"S22"')) ? false : null;
    }
    if ((m = target.match(/^https:\/\/([\w.-]+\.oraclecloud\.com)\/.*?\/sites\/([^/?#]+)\/(?:job|requisitions\/preview)\/(\w+)/))) {
      const r = await ask(`https://${m[1]}/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails?onlyData=true&finder=ById;Id=%22${m[3]}%22,siteNumber=${m[2]}`);
      return r.status === 200 ? (await r.json()).items.length > 0 : null;
    }
    if ((m = target.match(/^https:\/\/apply\.workable\.com\//))) {
      const r = await ask(target); r.body?.cancel();
      return r.status === 404 || (r.headers.get("Location") || "").includes("not_found=true") ? false : r.status === 200 ? true : null;
    }
    if (/^https:\/\/recruiting\.paylocity\.com\//.test(target)) {
      const r = await ask(target); r.body?.cancel();
      return (r.headers.get("Location") || "").includes("JobNotFound") ? false : r.status === 200 ? true : null;
    }
    if (/^https:\/\/(?:recruiting\d?\.ultipro\.com|[\w-]+\.rec\.pro\.ukg\.net)\//.test(target)) {
      const r = await ask(target);
      return r.status === 200 ? (await r.text()).includes("CandidateOpportunityDetail(") : r.status === 404 ? false : null;
    }
    if (/^https:\/\/[\w-]+\.(?:icims\.com|bamboohr\.com|applytojob\.com|breezy\.hr|recruitee\.com|teamtailor\.com|pinpointhq\.com|avature\.net)\//.test(target)) {
      const r = await ask(target);
      if (r.status === 404 || r.status === 410) return false;
      if (r.status !== 200) return null;
      const text = await r.text();
      return text.includes("JobPosting") ? true : GONE.test(text) ? false : null;
    }
  } catch { /* slow or broken site: we do not know */ }
  return null;
}

// ------------------------------------------------------------ the watcher

const EVERY = 10_000;
// How many boards a round asks, and how the list is split. The free plan allows 50 requests each time the watcher wakes (44 boards and a few reads of its own); the paid plan
// 10,000, so there the limit is how fast the boards answer: 6 connections at a time, about 20 a second. The watcher tries the paid size, and if the platform refuses it
// ("Too many subrequests") it uses the free one for an hour and tries again, so upgrading the plan needs no change here.
//   hot: the first boards on the list, asked every (hot / hotTick) rounds; everything else takes turns with what is left.
const FREE = { perTick: 38, hot: 100, hotTick: 25, wdTick: 6 };      // hot boards every 40 s, the rest and Workday about every 15 minutes
const PAID = { perTick: 270, hot: 100, hotTick: 100, wdTick: 30 };    // hot boards every round, the rest about every 3 minutes, Workday about every 4
// Workday's bot protection answers 429 to a share of requests that grows with how many are made at once (a probe through this Worker: 83% got through one at a time a
// second apart, 62% two at a time, 33% six at a time), so its boards go through two lanes of their own, a pause apart, and its boards are counted apart (wdTick).
const WORKDAY_LANES = 2, WORKDAY_PAUSE = 400;
const CAP_RETRY = 3600_000;
const RELAY_FREE_DAILY = 25_000;   // of the free plan's 100,000 requests a day
const KEEP = 36 * 3600_000;
const PURGE = 3600_000; // how often postings older than KEEP are dropped
const INTERN = /\b(interns?|internships?|co-?ops?|externs?|externships?|summer (?:analyst|associate)|student (?:engineer|researcher|trainee))\b/i;
const NOT_INTERN = /\bintern(?:ship)?s?\s*(?:&|and|\/)?\s*(?:program|recruit\w*|early careers?|talent)?\s*(?:manager|coordinator|director|recruiter|supervisor|specialist|advisor|lead)\b|\b(?:manager|director|coordinator|head|recruiter)\b\s*(?:of|for|,)\s*(?:\w+\s){0,2}(?:interns|internships|intern(?:ship)? program\w*)\b/i;
const wanted = (title) => INTERN.test(title) && !NOT_INTERN.test(title);
// Only what a US college undergraduate could take. The build applies the full rules (pipeline/extract.py) to what it reads; here only title and place are known.
const GRADUATE = /\b(?:ph\.?d\.?|doctoral|master'?s|mba|graduate (?:intern|student|co-?op|researcher)|grad intern|high school)\b/i;
// A reader that is told the country by the board passes it as cc
const fits = (j) => (!GRADUATE.test(j.t) || /undergrad/i.test(j.t)) && (j.cc ? j.cc === "US" : countryOf(j) === "US");
const internish = (title, ...labels) => !NOT_INTERN.test(title || "") && (INTERN.test(title || "") || labels.some((x) => /\bintern/i.test(x || "")));
const cond = (etag) => (etag ? { headers: { "If-None-Match": etag } } : {});
// Lever's robots.txt asks for a second between requests, whichever of its boards they are for
let leverAt = 0;
async function leverTurn() {
  const at = Math.max(Date.now(), leverAt);
  leverAt = at + 1000;
  if (at > Date.now()) await new Promise((done) => setTimeout(done, at - Date.now()));
}
async function lever(slug, etag, host) {
  await leverTurn();
  const r = await ask(`https://${host}/v0/postings/${slug}?mode=json`, cond(etag));
  if (r.status === 304) return null;
  if (!r.ok) throw new Error(r.status);
  const jobs = await r.json();
  return {
    etag: r.headers.get("ETag"), whole: true,
    jobs: jobs.filter((j) => internish(j.text, j.categories?.commitment)).map((j) => ({ k: `lever:${j.id}`, t: j.text, loc: (j.categories?.allLocations?.length ? j.categories.allLocations : [j.categories?.location]).filter(Boolean).join("; "), url: j.hostedUrl, post: j.createdAt, cc: j.country })),
  };
}

// Each reader returns { etag, jobs: [{ k, t, loc, url, post }] } or null when nothing changed.
const READERS = {
  async greenhouse([, slug], etag) {
    const r = await ask(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`, etag ? { headers: { "If-None-Match": etag } } : {});
    if (r.status === 304) return null;
    if (!r.ok) throw new Error(r.status);
    const { jobs } = await r.json();
    return { etag: r.headers.get("ETag"), whole: true, jobs: jobs.filter((j) => wanted(j.title)).map((j) => ({ k: `greenhouse:${j.id}`, t: j.title, loc: j.location?.name, url: j.absolute_url, post: Date.parse(j.first_published) })) };
  },
  async ashby([, slug], etag) {
    const r = await ask(`https://api.ashbyhq.com/posting-api/job-board/${slug}`, etag ? { headers: { "If-None-Match": etag } } : {});
    if (r.status === 304) return null;
    if (!r.ok) throw new Error(r.status);
    const { jobs } = await r.json();
    return { etag: r.headers.get("ETag"), whole: true, jobs: jobs.filter((j) => j.isListed !== false && (wanted(j.title) || j.employmentType === "Intern")).map((j) => ({ k: `ashby:${j.id}`, t: j.title, loc: j.location, url: j.jobUrl, post: Date.parse(j.publishedAt) })) };
  },
  lever: ([, slug], etag) => lever(slug, etag, "api.lever.co"),
  "lever-eu": ([, slug], etag) => lever(slug, etag, "api.eu.lever.co"),
  // The newest 100 US postings that mention an intern. A big employer lists far more, so this board never closes anything by silence: only the build does.
  async smartrecruiters([, company], etag) {
    const r = await ask(`https://api.smartrecruiters.com/v1/companies/${company}/postings?limit=100&country=us&q=intern`, cond(etag));
    if (r.status === 304) return null;
    if (!r.ok) throw new Error(r.status);
    const { content } = await r.json();
    return {
      etag: r.headers.get("ETag"), whole: false,
      jobs: content.filter((p) => p.typeOfEmployment?.id === "intern" ? !NOT_INTERN.test(p.name) : wanted(p.name)).map((p) => ({ k: `smartrecruiters:${p.id}`, t: p.name, loc: p.location?.fullLocation, url: `https://jobs.smartrecruiters.com/${p.company?.identifier || company}/${p.id}`, post: Date.parse(p.releasedDate), cc: p.location?.country?.toUpperCase() })),
    };
  },
  // The list has no date. A posting that was not in it a round ago is new, so it counts as found today.
  async bamboohr([, slug], etag) {
    const host = `${slug}.bamboohr.com`;
    const r = await ask(`https://${host}/careers/list`, cond(etag));
    if (r.status === 304) return null;
    if (!r.ok) throw new Error(r.status);
    const { result } = await r.json();
    return {
      etag: r.headers.get("ETag"), whole: true,
      jobs: result.filter((j) => internish(j.jobOpeningName, j.employmentStatusLabel)).map((j) => ({ k: `bamboohr:${host}:${j.id}`, t: j.jobOpeningName, loc: [j.location?.city, j.location?.state, j.atsLocation?.country].filter(Boolean).join(", "), url: `https://${host}/careers/${j.id}`, today: true })),
    };
  },
  async workday([, board, , parameter, id]) {
    const cut = board.indexOf("/"), host = board.slice(0, cut), site = board.slice(cut + 1);
    const r = await ask(`https://${host}/wday/cxs/${host.split(".")[0]}/${site}/jobs`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ appliedFacets: { [parameter]: [id] }, limit: 20, offset: 0, searchText: "" }) });
    if (!r.ok) throw new Error(r.status);
    const { jobPostings } = await r.json();
    // The list is newest first, so page one is enough to see anything new. It carries no exact time.
    // Never whole: a posting can lose its intern tag and stay open, so only pipeline/build.py closes these.
    return { whole: false, jobs: jobPostings.filter((j) => j.externalPath && !NOT_INTERN.test(j.title)).map((j) => ({ k: `workday:${host}${j.externalPath}`, t: j.title, loc: j.locationsText, url: `https://${host}/${site}${j.externalPath}`, today: /today/i.test(j.postedOn || "") })) };
  },
};

export class Watcher extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS boards (id TEXT PRIMARY KEY, etag TEXT, keys TEXT);
                   CREATE TABLE IF NOT EXISTS found (k TEXT PRIMARY KEY, at INTEGER, row TEXT);
                   CREATE TABLE IF NOT EXISTS closed (k TEXT PRIMARY KEY, at INTEGER);
                   CREATE INDEX IF NOT EXISTS found_at ON found (at);
                   CREATE INDEX IF NOT EXISTS closed_at ON closed (at);`);
    // The free plan counts every row a query reads, 5 million a day. So nothing here may scan a table each round:
    // boards are read once and kept in memory, the purge runs hourly on an index, and /live is rebuilt only after a change.
    this.seen = null;         // board id -> { etag, keys }, loaded on first use
    this.purgedAt = 0;
    this.live = null;         // { jobs, closed } as of the last change to found/closed
    this.armed = false;       // an alarm is known to be booked
    this.boards = null;       // [reader, ident, company, ...]
    this.listed = 0;          // when the board list was read
    this.builtAt = 0;         // when the build's new postings were read
    this.hotAt = 0;
    this.restAt = 0;
    this.wdAt = 0;
    this.paid = false;        // a round of the paid size ran without the platform refusing it
    this.relayDay = 0; this.relayCount = 0;
    this.cappedUntil = 0;     // until then the free plan's sizes are used, because the platform refused the paid ones
    this.asked = 0;
    this.failed = new Map();  // board -> do not ask again before
    this.news = [];           // found this round, for the email alerts
    this.stats = new Stats(); // counters for /status and the alert emails (status.js)
    this.loaded = false;      // the counters saved before the last restart have been read back
    this.savedAt = 0;
    this.dataUpdated = 0;     // when the build last published, from stats.json
    this.run = null;          // the build's own numbers (stats.json)
    this.coverage = null;     // coverage.json: how much of an independent list is found
    this.assigned = null;     // what each group of lanes was given this round
  }

  // Every statement that touches the database goes through here so the page can show rows read and written against the plan's allowance.
  q(text, ...values) {
    const c = this.sql.exec(text, ...values);
    this.stats.rows(c?.rowsRead || 0, c?.rowsWritten || 0);
    return c;
  }

  async load() {
    if (this.loaded) return;
    this.loaded = true;
    this.stats.restore(await this.ctx.storage.get?.("stats"));
  }

  liveView() {
    if (!this.live) {
      const rows = (text) => this.q(text).toArray();
      this.live = {
        jobs: rows("SELECT k, at, row FROM found ORDER BY at DESC LIMIT 300").map((r) => ({ k: r.k, at: r.at, ...JSON.parse(r.row) })),
        closed: rows("SELECT k FROM closed ORDER BY at DESC LIMIT 2000").map((r) => r.k),
      };
    }
    return this.live;
  }

  // Everything the /status page draws that comes from here
  status() {
    const now = Date.now(), boards = this.boards || [], byKind = {}, names = new Map();
    for (const b of boards) { byKind[b[0]] = (byKind[b[0]] || 0) + 1; names.set(`${b[0]}:${b[1]}`, b[2]); }
    const size = now < this.cappedUntil ? FREE : PAID;
    const snap = this.stats.snapshot(now, {
      kinds: Object.keys(byKind),
      watch: { total: boards.length, byKind, listedAt: this.listed, builtAt: this.builtAt },
      plan: { paid: this.paid, capped: now < this.cappedUntil, cappedUntil: this.cappedUntil, perTick: size.perTick, hot: size.hot, every: EVERY, lanes: { workday: WORKDAY_LANES, lever: 1, fast: 3 } },
      assigned: this.assigned,
      freshness: this.stats.freshness(now, boards.map((b) => [`${b[0]}:${b[1]}`, b[0]])),
      failing: [...this.failed].filter(([, until]) => until > now).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([id, until]) => ({ id, co: names.get(id) || "", until })),
      failingCount: [...this.failed.values()].filter((until) => until > now).length,
      recent: this.liveView().jobs.slice(0, 20),
      relay: { today: this.relayCount, day: this.relayDay, free: RELAY_FREE_DAILY },
      cost: this.stats.cost(now),
      run: this.run, coverage: this.coverage, dataUpdated: this.dataUpdated,
    });
    // Employer names for the boards the page mentions by id
    const labels = {};
    for (const id of [...snap.lanes.flatMap((l) => [l.board, ...l.ring.map((t) => t.b)]), ...snap.freshness.oldest.map((o) => o.id)]) if (id && names.has(id)) labels[id] = names.get(id);
    return { ...snap, labels };
  }

  async save() {
    this.savedAt = Date.now();
    await this.ctx.storage.put("stats", this.stats.save());
  }

  async alerts() {
    const now = Date.now();
    const due = this.stats.check(now, { lastRoundAt: this.stats.life.lastRound, dataUpdated: this.dataUpdated, coverage: this.coverage, cost: this.stats.cost(now) });
    for (const a of due) this.stats.sentMail(a, now, await this.mail(a));
    if (due.length) await this.save();
  }

  // A problem the owner has to know about. Needs RESEND_KEY and ALERT_EMAIL; without them it is only listed on the page.
  async mail(a) {
    if (!this.env.RESEND_KEY || !this.env.ALERT_EMAIL) return false;
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST", signal: AbortSignal.timeout(10_000),
        headers: { Authorization: `Bearer ${this.env.RESEND_KEY}`, "Content-Type": "application/json", "Idempotency-Key": `${a.key}-${Math.floor(Date.now() / ALERT_GAP)}` },
        body: JSON.stringify({ from: this.env.MAIL_FROM || FROM, to: [this.env.ALERT_EMAIL], subject: `[intern] ${a.subject}`, text: `${a.text}\n\nhttps://intern.kalebkim.dev/status\n` }),
      });
      if (!r.ok) console.error("alert mail", r.status, await r.text());
      return r.ok;
    } catch (e) { console.error("alert mail", e); return false; }
  }

  async fetch(request) {
    await this.load();
    this.stats.request();
    if (!this.armed && (await this.ctx.storage.getAlarm()) === null) { await this.ctx.storage.setAlarm(Date.now() + 1000); this.armed = true; }
    if (request.url.endsWith("/status")) return json(this.status());
    // The cron trigger: if the alarm chain had died, this is what restarts it, and the owner hears of it
    if (request.url.endsWith("/wake")) await this.alerts();
    if (request.url.endsWith("/relay")) {
      // The relay's budget. A Workers Free account may serve 100,000 requests a day in all, and the refresh job makes a few hundred per run, so on the free plan it gets
      // RELAY_FREE_DAILY and then is turned away (the job asks Workday directly, as before). Once a full paid-size round has run, there is no limit.
      const day = Math.floor(Date.now() / 86400_000);
      if (this.relayDay !== day) { this.relayDay = day; this.relayCount = 0; }
      return json({ ok: this.paid || ++this.relayCount <= RELAY_FREE_DAILY, paid: this.paid });
    }
    if (!request.url.endsWith("/live")) return new Response("ok");
    return json({ now: Date.now(), every: EVERY, asked: this.asked, boards: this.boards?.length || 0, ...this.liveView() });
  }

  async alarm() {
    // Booked first: whatever happens below, the next round is on.
    await this.ctx.storage.setAlarm(Date.now() + EVERY);
    this.armed = true;
    await this.load();
    this.stats.request();
    const began = Date.now(), subs0 = SUBS;
    // One of these a round, to stay inside the free plan's limit
    if (Date.now() - this.listed > 15 * 60_000) await this.readBoards();
    else if (Date.now() - this.builtAt > 10 * 60_000) await this.readBuilt();
    if (!this.boards?.length) return;
    const now = Date.now(), size = now < this.cappedUntil ? FREE : PAID;
    const isWorkday = (b) => b[0] === "workday";
    const others = this.boards.filter((b) => !isWorkday(b)), workday = this.boards.filter(isWorkday);
    const hot = others.slice(0, size.hot), rest = others.slice(size.hot);
    const turn = [];
    const take = (list, from, n) => { for (let i = 0; i < Math.min(n, list.length); i++) turn.push(list[(from + i) % list.length]); return list.length ? (from + n) % list.length : 0; };
    this.hotAt = take(hot, this.hotAt, size.hotTick);
    this.restAt = take(rest, this.restAt, size.perTick - size.hotTick);
    this.wdAt = take(workday, this.wdAt, size.wdTick);
    const queue = turn.filter((b) => !(this.failed.get(`${b[0]}:${b[1]}`) > now));
    // Lever asks for a second between requests and Workday turns away anyone who asks fast, so each has lanes of its own and cannot hold up the rest.
    const slow = queue.filter((b) => b[0].startsWith("lever")), wd = queue.filter(isWorkday), fast = queue.filter((b) => !b[0].startsWith("lever") && !isWorkday(b));
    let refused = false;   // the platform said "Too many subrequests": stop this round and use the free sizes for an hour
    const tally = { ok: 0, nm: 0, err: 0 };
    const mix = (list) => ({ n: list.length, kinds: list.reduce((m, b) => ((m[b[0]] = (m[b[0]] || 0) + 1), m), {}), next: list.slice(0, 6).map((b) => b[2]) });
    this.assigned = { at: now, fast: mix(fast), lever: mix(slow), workday: mix(wd), hot: Math.min(hot.length, size.hot), rest: rest.length, workdayBoards: workday.length };
    // `name` is what the /status page calls this worker, `group` which kind of work it does
    const lane = async (name, group, list, pause = 0) => {
      while (list.length && !refused) {
        const board = list.shift(), id = `${board[0]}:${board[1]}`, t0 = Date.now();
        this.stats.start(name, group, id, t0);
        let result = "ok", text = "";
        try { result = (await this.look(board)) || "ok"; this.failed.delete(id); }
        catch (e) {
          text = String(e?.message);
          // Not the board's fault, so it is not put off
          if (/subrequest/i.test(text)) { result = null; if (size === PAID) { refused = true; this.paid = false; this.cappedUntil = Date.now() + CAP_RETRY; } }
          else {
            result = outcome(e);
            // Asked too fast: again in a minute, not in a quarter of an hour
            this.failed.set(id, now + (text === "429" ? 60_000 : 15 * 60_000));
          }
        }
        if (result) { this.stats.ask(board[0], board[1], name, Date.now() - t0, result, text); tally[result === "ok" ? "ok" : result === "nm" ? "nm" : "err"]++; }
        else this.stats.start(name, group, null);
        if (pause && list.length) await new Promise((done) => setTimeout(done, pause));
      }
      this.stats.start(name, group, null);
    };
    const total = queue.length;
    await Promise.all([lane("lever", "lever", slow), ...Array.from({ length: WORKDAY_LANES }, (_, i) => lane(`workday-${i + 1}`, "workday", wd, WORKDAY_PAUSE)), ...Array.from({ length: 3 }, (_, i) => lane(`fast-${i + 1}`, "fast", fast))]);
    if (size === PAID && !refused && total > 60) this.paid = true;   // more than the free plan's 50 requests went through
    this.asked = Date.now();
    this.stats.round({ ms: this.asked - began, q: total, ...tally, size: size === PAID ? "paid" : "free", refused, subs: SUBS - subs0 });
    if (this.news.length) {
      try { await this.env.ACCOUNTS.getByName("main").found(this.news); this.news = []; }
      catch (e) { console.error("alerts", e); }  // kept, and handed over next round
    }
    if (now - this.purgedAt > PURGE) {
      this.purgedAt = now;
      this.q("DELETE FROM found WHERE at < ?", now - KEEP);
      this.q("DELETE FROM closed WHERE at < ?", now - KEEP);
      this.live = null;
    }
    if (Date.now() - this.savedAt > 60_000) { await this.save(); await this.alerts(); }
  }

  async readBoards() {
    try {
      const r = await fetch((this.env.DATA_URL || DATA) + "watch.json", { headers: AGENT, signal: AbortSignal.timeout(9000) });
      if (r.ok) this.boards = await r.json();
      this.listed = Date.now();
    } catch { this.listed = Date.now() - 14 * 60_000; }  // try again in a minute
  }

  // Companies this does not ask itself: the build lists their new postings, and the ones added since last time are news.
  async readBuilt() {
    this.builtAt = Date.now();
    try {
      const r = await fetch((this.env.DATA_URL || DATA) + "new.json", { headers: AGENT, signal: AbortSignal.timeout(9000) });
      if (!r.ok) return;
      const jobs = await r.json(), last = await this.ctx.storage.get("built");
      if (last) this.news.push(...jobs.filter((j) => j.seen > last));
      await this.ctx.storage.put("built", Math.max(last || Math.floor(Date.now() / 1000), ...jobs.map((j) => j.seen)));
    } catch { /* asked again in ten minutes */ }
    // The build's own numbers and the coverage check, for the /status page and the alerts. Both are small, and neither is there until the pipeline publishes it.
    const small = async (name) => { const r = await fetch((this.env.DATA_URL || DATA) + name, { headers: AGENT, signal: AbortSignal.timeout(9000) }).catch(() => null); return r?.ok ? r.json().catch(() => null) : null; };
    const run = await small("stats.json");
    if (run) { this.run = run; this.dataUpdated = (run.at || 0) * 1000; }
    const cov = await small("coverage.json");
    if (cov?.overall) {
      const h = cov.history || [];
      this.coverage = { now: cov.overall.pct, was: h.length > 1 ? h[h.length - 2][1] : null, date: cov.date, detail: cov };
    }
  }

  async look(board) {
    const id = `${board[0]}:${board[1]}`;
    if (!this.seen) this.seen = new Map(this.q("SELECT id, etag, keys FROM boards").toArray().map((r) => [r.id, r]));
    const was = this.seen.get(id);
    const got = await READERS[board[0]](board, was?.etag);
    if (!got) return "nm";     // not changed since the last ask
    const now = Date.now(), keys = got.jobs.map((j) => j.k);
    const before = was ? JSON.parse(was.keys) : null, known = new Set(before);
    if (before) {
      // The first visit only learns what is already there.
      for (const j of got.jobs) {
        if (known.has(j.k) || !fits(j)) continue;
        const row = { t: j.t, co: board[2], loc: j.loc || "", url: j.url, post: Math.floor((j.post || now) / 1000) };
        // An old posting that comes back is not news
        if (j.post ? now - j.post < 3 * 86400_000 : j.today) {
          this.q("INSERT OR IGNORE INTO found VALUES (?, ?, ?)", j.k, now, JSON.stringify(row));
          this.stats.find();
          this.news.push({ k: j.k, ...row });
        }
        this.q("DELETE FROM closed WHERE k = ?", j.k);
        this.live = null;
      }
      if (got.whole) {
        const live = new Set(keys);
        for (const k of before) if (!live.has(k)) { this.q("DELETE FROM found WHERE k = ?", k); this.q("INSERT OR REPLACE INTO closed VALUES (?, ?)", k, now); this.stats.closed(); this.live = null; }
      }
    }
    const next = got.whole ? keys : [...new Set([...keys, ...(before || [])])].slice(0, 400);
    const text = JSON.stringify(next);
    if (!was || was.keys !== text || (got.etag || null) !== was.etag) {
      this.q("INSERT OR REPLACE INTO boards VALUES (?, ?, ?)", id, got.etag || null, text);
      this.seen.set(id, { id, etag: got.etag || null, keys: text });
    }
    return "ok";
  }
}
