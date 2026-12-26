// Google sign-in, and an email when a role or company someone asked about has a new posting.
//
// Secrets, set in Cloudflare and never in this repo:
//   GOOGLE_ID, GOOGLE_SECRET   the Google sign-in client. Without them the site hides accounts.
//   RESEND_KEY                 sends the email. Without it nothing is queued.

import { DurableObject } from "cloudflare:workers";
import { addNames, matcher, roleText } from "./site/alerts.js";
import { countryOf } from "./site/places.js";
import { ROLES } from "./site/roles.js";

const SITE = "https://intern.kalebkim.dev";
export const FROM = "Internships <alerts@kalebkim.dev>";
const AGENT = { "User-Agent": "internship-index/1.0 (+https://github.com/kalebtkim/internships)" };
const DAY = 86400_000;
const SESSION = 90 * DAY;
const GAP = 15 * 60_000;     // after one email, a person's next finds are saved up this long. The free mail plan allows 100 a day.
const RETRY = 30 * 60_000;
const PER_EMAIL = 20;
const MOST = 40;             // alerts one person can have
const MOST_COS = 200;        // companies in one alert

const json = (value, status = 200, headers = {}) => new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers } });
const go = (to, cookies = []) => { const h = new Headers({ Location: to, "Cache-Control": "no-store" }); for (const c of cookies) h.append("Set-Cookie", c); return new Response(null, { status: 303, headers: h }); };
const cookie = (name, value, seconds) => `${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;
const readCookie = (request, name) => (request.headers.get("Cookie") || "").match(new RegExp(`(?:^|;\\s*)${name}=([\\w-]+)`))?.[1] || "";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const token = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
const hash = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

// ------------------------------------------------------------ routes

// These two work without the site password: one is opened from an inbox, the other by Google and by anyone deciding whether to connect.
const page = (title, body) => new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title>
<style>:root{color-scheme:dark}body{margin:0;min-height:100svh;display:grid;place-items:center;background:#16161a;color:#e7e4dd;font:300 15px/1.6 "Segoe UI",system-ui,sans-serif}main{width:min(340px,86vw)}main:has(h2){width:min(620px,88vw);padding:48px 0}h1{font-size:28px;font-weight:200}h2{margin:28px 0 4px;font-size:16px;font-weight:400}p{margin:0 0 10px}a{color:inherit}button{font:inherit;width:100%;min-height:46px;border:0;background:#e7e4dd;color:#16161a;cursor:pointer}</style><main>${body}</main></html>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

export const privacy = () => page("Privacy - Internships", `<h1>Privacy</h1>
<p>This site lists internships. Connecting a Google account is optional and is only used for email alerts.</p>
<h2>What is kept</h2><p>Your Google account's ID, name and email address, the alerts you add, and the postings found for you in the last 14 days. A cookie keeps you signed in for 90 days. The site cannot read your mail or anything else in your Google account.</p>
<h2>What it is used for</h2><p>Sending you the alerts you asked for, and nothing else. It is not sold, used for ads, or shared, except with the two services that run this: Cloudflare stores it, and Resend delivers the emails.</p>
<h2>Your resume</h2><p>The resume check reads your PDF inside your browser. It is never uploaded.</p>
<h2>Deleting it</h2><p>Open Alerts and choose Delete my alerts. Your account, alerts and queued emails are removed right away. Every email also has a link that stops them.</p>
<h2>Questions</h2><p>Contact Kaleb Kim through <a href="https://kalebkim.dev">kalebkim.dev</a>.</p>`);

export async function unsubscribe(request, env, url) {
  const key = url.searchParams.get("t") || "";
  // Mail scanners open links, so only the button (or the mail app's own unsubscribe) turns anything off.
  if (request.method !== "POST") return page("Email alerts", `<h1>Stop email alerts?</h1><form method="post"><button>Stop the emails</button></form>`);
  await env.ACCOUNTS.getByName("main").unsubscribe(key);
  return page("Email alerts", "<h1>Email alerts are off</h1><p>You can turn them back on from the site.</p>");
}

// Everything here is behind the site password. Returns null for paths that are not its own.
export async function accounts(request, env, url) {
  const path = url.pathname, on = !!(env.GOOGLE_ID && env.GOOGLE_SECRET);
  if (path !== "/api/me" && !path.startsWith("/auth/")) return null;
  if (!on) return path === "/api/me" ? json({ on: false, user: null }) : json({ error: "accounts are not set up" }, 503);
  const db = env.ACCOUNTS.getByName("main"), back = `${SITE}/auth/callback`;

  if (path === "/auth/google") {
    const state = token();
    const to = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    to.search = new URLSearchParams({ client_id: env.GOOGLE_ID, redirect_uri: back, response_type: "code", scope: "openid email profile", state, prompt: "select_account" });
    return go(to.href, [cookie("in_state", state, 600)]);
  }
  if (path === "/auth/callback") {
    const state = readCookie(request, "in_state"), clear = cookie("in_state", "", 0), code = url.searchParams.get("code");
    if (!code || !state || url.searchParams.get("state") !== state) return go("/#signin=failed", [clear]);
    const who = await whoIs(code, back, env);
    if (!who) return go("/#signin=failed", [clear]);
    const session = token();
    await db.signIn(who, await hash(session));
    return go("/#signin=ok", [clear, cookie("in_user", session, SESSION / 1000)]);
  }

  const session = readCookie(request, "in_user"), key = session && await hash(session);
  const user = key ? await db.user(key) : null;
  if (path === "/api/me" && request.method === "GET") return json({ on: true, mail: !!env.RESEND_KEY, user });
  // JSON only: another site's form cannot send that, so it cannot act for someone signed in here.
  if (request.method === "GET" || !(request.headers.get("Content-Type") || "").startsWith("application/json")) return json({ error: "bad request" }, 400);
  if (!user) return json({ error: "not signed in" }, 403);
  if (path === "/auth/signout") { await db.signOut(key); return json({ ok: true }, 200, { "Set-Cookie": cookie("in_user", "", 0) }); }
  if (path === "/api/me" && request.method === "DELETE") { await db.forget(user.sub); return json({ ok: true }, 200, { "Set-Cookie": cookie("in_user", "", 0) }); }

  let body;
  try { const text = await request.text(); if (text.length > 200_000) return json({ error: "too big" }, 413); body = JSON.parse(text); } catch { return json({ error: "bad request" }, 400); }
  if (path === "/api/me" && request.method === "PUT") return json({ user: await db.choose(user.sub, body) });
  return json({ error: "not found" }, 404);
}

async function whoIs(code, redirect, env) {
  try {
    const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ code, client_id: env.GOOGLE_ID, client_secret: env.GOOGLE_SECRET, redirect_uri: redirect, grant_type: "authorization_code" }), signal: AbortSignal.timeout(9000) });
    if (!r.ok) { console.error("Google sign-in", r.status, await r.text()); return null; }
    // The token comes straight from Google over TLS, so its claims are checked but its signature need not be.
    const part = (await r.json()).id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const c = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (x) => x.charCodeAt(0))));
    if (c.aud !== env.GOOGLE_ID || !/^(https:\/\/)?accounts\.google\.com$/.test(c.iss) || c.exp * 1000 < Date.now() || !c.email || !c.email_verified) return null;
    return { sub: c.sub, email: c.email, name: c.name || "" };
  } catch (e) { console.error("Google sign-in", e); return null; }
}

// ------------------------------------------------------------ what matches

// Given a person, tells why they want a job, or "" if they do not.
export function wants(user) {
  const alerts = user.alerts.map((a) => [a, matcher(a)]);
  return (job) => {
    const alert = alerts.find(([, fits]) => fits(job))?.[0];
    return alert && countryOf(job) === "US" ? `${roleText(alert.role)}${alert.cos.length ? ` at ${job.co}` : ""}` : "";
  };
}

// ------------------------------------------------------------ the email

const plain = (html) => html.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/<(?:br|\/p|\/li|\/div|\/h\d)[^>]*>/gi, ". ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&(?:quot|#34);/g, '"').replace(/&(?:#39|rsquo|#x27);/g, "'").replace(/&[mn]dash;/g, "-").replace(/\s+/g, " ");

async function postingText(url) {
  try {
    let m;
    const get = (u, init) => fetch(u, { signal: AbortSignal.timeout(8000), headers: { ...AGENT, Accept: "application/json" }, ...init });
    if ((m = url.match(/greenhouse\.io\/([\w-]+)\/jobs\/(\d+)/))) { const r = await get(`https://boards-api.greenhouse.io/v1/boards/${m[1]}/jobs/${m[2]}`); return r.ok ? plain((await r.json()).content || "") : ""; }
    if ((m = url.match(/^https:\/\/(([\w-]+)\.wd\d+\.myworkdayjobs\.com)\/([^/?#]+)(\/job\/[^?#]+)/))) { const r = await get(`https://${m[1]}/wday/cxs/${m[2]}/${m[3]}${m[4]}`); return r.ok ? plain((await r.json()).jobPostingInfo?.jobDescription || "") : ""; }
    if (/^https:\/\/jobs\.ashbyhq\.com\//.test(url)) {
      const r = await get(url, { headers: AGENT });
      const ld = r.ok && (await r.text()).match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
      return ld ? plain(JSON.parse(ld[1]).description || "") : "";
    }
  } catch { /* the email still has the title, company, place and link */ }
  return "";
}

// The posting's own words, never a guess. A line is left out when the posting does not say.
export function facts(text) {
  const say = (re) => { const s = text.split(/(?<=[.!?;])\s+(?=[A-Z$•])/).find((x) => re.test(x) && x.length > 8)?.replace(/^[\s.•*-]+/, "").trim(); return !s ? "" : s.length > 180 ? `${s.slice(0, 177).trimEnd()}...` : s; };
  const pay = text.match(/\$\s?\d[\d,.]*k?(?:\s*(?:USD)?\s*(?:-|–|—|to)\s*\$?\s?\d[\d,.]*k?)?\s*(?:USD\s*)?(?:\/|per|an|a|each)\s*(?:hour|hr|week|month|year|annum)\b/i)?.[0];
  return [
    ["Pay", pay || say(/\$\s?\d{2}[\d,.]*.{0,80}\b(?:hour|hourly|salary|stipend|compensation|pay)\b|\b(?:hourly|salary|stipend|compensation|pay)\b.{0,80}\$\s?\d{2}/i)],
    ["Who can apply", say(/\b(?:rising|current) (?:freshm[ae]n|sophomore|junior|senior)|\b(?:pursuing|enrolled|working towards?)\b.{0,90}\b(?:degree|bachelor|master|ph\.?d|b\.?s\b|university|program)|\bexpected (?:graduation|to graduate)|graduat(?:ing|ion date)/i)],
    ["Deadline", say(/application (?:deadline|window)|appl(?:y|ications?) .{0,30}\bby\b.{0,20}\d|deadline to apply/i)],
    ["Work authorization", say(/\bsponsor(?:ship)?\b.{0,60}\b(?:visa|work|employment|immigration)|\b(?:visa|immigration)\b.{0,60}\bsponsor|U\.?S\.? citizen|security clearance/i)],
  ].filter(([, v]) => v);
}

// Midnight UTC stands for a day without an hour.
const posted = (t) => !t ? "Date not given" : t % 86400 === 0 ? new Date(t * 1000).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" })
  : `${new Date(t * 1000).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} ET`;

export function letter(jobs, more, unsub) {
  const one = jobs[0], n = jobs.length + more;
  const subject = (n === 1 ? `${one.t} at ${one.co}` : `${n} new internships, including ${one.t} at ${one.co}`).replace(/\s+/g, " ").slice(0, 180);
  const lines = (j) => [["Company", j.co], ["Place", j.loc || "Not given"], ["Posted", posted(j.post)], ...j.facts, ["Matched", j.why]];
  const html = `<div style="max-width:600px;margin:0 auto;font:15px/1.55 'Segoe UI',system-ui,Arial,sans-serif;color:#1b1b20">${jobs.map((j) => `
<div style="padding:18px 0;border-bottom:1px solid #d9d6cf"><div style="font-size:19px"><a href="${esc(j.url)}" style="color:#1b1b20">${esc(j.t)}</a></div>
<table role="presentation" style="margin:8px 0 14px;border-collapse:collapse;font-size:14px">${lines(j).map(([k, v]) => `<tr><td style="padding:2px 14px 2px 0;color:#6b6964;vertical-align:top;white-space:nowrap">${k}</td><td style="padding:2px 0">${esc(v)}</td></tr>`).join("")}</table>
<a href="${esc(j.url)}" style="display:inline-block;padding:9px 18px;background:#7a4df0;background-image:linear-gradient(90deg,#3d74ff,#9a4df0,#ff3b4a);color:#fff;text-decoration:none">Open the posting</a></div>`).join("")}
${more ? `<p>${more} more on <a href="${SITE}" style="color:#1b1b20">the site</a>.</p>` : ""}
<p style="font-size:12.5px;color:#6b6964">You asked for these at <a href="${SITE}" style="color:#6b6964">intern.kalebkim.dev</a>. <a href="${unsub}" style="color:#6b6964">Stop the emails</a></p></div>`;
  const text = `${jobs.map((j) => `${j.t}\n${lines(j).map(([k, v]) => `${k}: ${v}`).join("\n")}\n${j.url}`).join("\n\n")}${more ? `\n\n${more} more: ${SITE}` : ""}\n\nStop the emails: ${unsub}`;
  return { subject, html, text };
}

// ------------------------------------------------------------ storage

export class Accounts extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    // `us` is no longer read: every alert is for US internships only. The column stays so saved tables keep their shape.
    this.sql.exec(`CREATE TABLE IF NOT EXISTS people (sub TEXT PRIMARY KEY, email TEXT, name TEXT, live INTEGER, us INTEGER, alerts TEXT, unsub TEXT UNIQUE, mailed INTEGER);
                   CREATE TABLE IF NOT EXISTS sessions (h TEXT PRIMARY KEY, sub TEXT, until INTEGER);
                   CREATE TABLE IF NOT EXISTS queue (sub TEXT, k TEXT, at INTEGER, row TEXT, sent INTEGER, PRIMARY KEY (sub, k));
                   DROP TABLE IF EXISTS users; DROP TABLE IF EXISTS lists;`);  // from before alerts could name a company, when no one could sign in yet
  }
  rows(q, ...v) { return this.sql.exec(q, ...v).toArray(); }

  signIn({ sub, email, name }, h) {
    this.sql.exec(`INSERT INTO people VALUES (?, ?, ?, 1, 1, '[]', ?, 0) ON CONFLICT (sub) DO UPDATE SET email = excluded.email, name = excluded.name`, sub, email, name, token());
    this.sql.exec("DELETE FROM sessions WHERE until < ?", Date.now());
    this.sql.exec("INSERT INTO sessions VALUES (?, ?, ?)", h, sub, Date.now() + SESSION);
  }
  signOut(h) { this.sql.exec("DELETE FROM sessions WHERE h = ?", h); }
  forget(sub) { for (const t of ["people", "sessions", "queue"]) this.sql.exec(`DELETE FROM ${t} WHERE sub = ?`, sub); }

  user(h) {
    const [s] = this.rows("SELECT sub FROM sessions WHERE h = ? AND until > ?", h, Date.now());
    return s ? this.view(s.sub) : null;
  }
  view(sub) {
    const [u] = this.rows("SELECT * FROM people WHERE sub = ?", sub);
    return u ? { sub, email: u.email, name: u.name, live: !!u.live, alerts: JSON.parse(u.alerts) } : null;
  }

  choose(sub, b) {
    // One entry per role for its companies, and one for the role anywhere
    const alerts = new Map();
    for (const a of Array.isArray(b.alerts) ? b.alerts : []) {
      const role = Object.hasOwn(ROLES, a?.role) ? a.role : "", key = `${role}|${!!a?.cos?.length}`;
      const names = (Array.isArray(a?.cos) ? a.cos : []).map((c) => String(c).replace(/\s+/g, " ").trim().slice(0, 80)).filter((c) => /[\p{L}\p{N}]/u.test(c));
      const cos = addNames(alerts.get(key)?.cos ?? [], names).slice(0, MOST_COS);
      // Companies that were all unreadable must not turn into "any company"
      if ((cos.length || role && !a.cos?.length) && (alerts.has(key) || alerts.size < MOST)) alerts.set(key, { role, cos });
    }
    this.sql.exec("UPDATE people SET alerts = ?, live = ? WHERE sub = ?", JSON.stringify([...alerts.values()]), b.live ? 1 : 0, sub);
    // What was waiting matched the old choices.
    this.sql.exec("DELETE FROM queue WHERE sub = ? AND sent = 0", sub);
    return this.view(sub);
  }

  unsubscribe(key) {
    const [u] = this.rows("SELECT sub FROM people WHERE unsub = ?", key);
    if (!u) return;
    this.sql.exec("UPDATE people SET live = 0 WHERE sub = ?", u.sub);
    this.sql.exec("DELETE FROM queue WHERE sub = ? AND sent = 0", u.sub);
  }

  // For the /status page: how many people have alerts on and how many finds are waiting to be mailed.
  status() {
    const n = (q) => this.rows(q)[0].n;
    return { people: n("SELECT COUNT(*) n FROM people WHERE live = 1"), queued: n("SELECT COUNT(*) n FROM queue WHERE sent = 0"), mail: !!this.env.RESEND_KEY };
  }

  // Called by the watcher with postings it has just seen for the first time.
  async found(jobs) {
    if (!this.env.RESEND_KEY) return;
    let any = false;
    for (const u of this.rows("SELECT sub, alerts FROM people WHERE live = 1")) {
      const why = wants({ alerts: JSON.parse(u.alerts) });
      for (const job of jobs) {
        const reason = why(job);
        if (reason) { this.sql.exec("INSERT OR IGNORE INTO queue VALUES (?, ?, ?, ?, 0)", u.sub, job.k, Date.now(), JSON.stringify({ ...job, why: reason })); any = true; }
      }
    }
    if (any) await this.wake(Date.now() + 1000);
  }
  async wake(at) {
    const set = await this.ctx.storage.getAlarm();
    if (set === null || set > at) await this.ctx.storage.setAlarm(at);
  }

  async alarm() {
    const now = Date.now();
    let next = Infinity, asks = 40;       // the free plan allows 50 requests each time this wakes
    this.sql.exec("DELETE FROM queue WHERE at < ?", now - 14 * DAY);
    // A posting that could not be mailed for a day is no longer news.
    this.sql.exec("UPDATE queue SET sent = 1 WHERE sent = 0 AND at < ?", now - DAY);
    const read = new Map();
    for (const u of this.rows("SELECT * FROM people WHERE live = 1 AND sub IN (SELECT sub FROM queue WHERE sent = 0) ORDER BY mailed")) {
      if (now - u.mailed < GAP) { next = Math.min(next, u.mailed + GAP); continue; }
      if (asks < 1) { next = now + 5000; break; }
      const waiting = this.rows("SELECT k, row FROM queue WHERE sub = ? AND sent = 0 ORDER BY at DESC, k", u.sub);
      // One job posted to several places is one entry.
      const seen = new Map();
      for (const w of waiting) {
        const j = JSON.parse(w.row), id = `${j.co}|${j.t}`.toLowerCase(), was = seen.get(id);
        if (!was) seen.set(id, j); else if (j.loc && !was.loc.includes(j.loc)) was.loc = was.loc ? `${was.loc}; ${j.loc}` : j.loc;
      }
      const all = [...seen.values()], jobs = all.slice(0, PER_EMAIL);
      asks--;                             // this person's email
      await Promise.all(jobs.map(async (j) => {
        if (!read.has(j.url) && asks > 0) { asks--; read.set(j.url, postingText(j.url).then(facts)); }
        j.facts = await read.get(j.url) || [];
      }));
      const unsub = `${SITE}/unsubscribe?t=${u.unsub}`, { subject, html, text } = letter(jobs, all.length - jobs.length, unsub);
      const key = await hash(`${u.sub}|${waiting.map((w) => w.k).join()}`);
      let r;
      try {
        r = await fetch("https://api.resend.com/emails", { method: "POST", signal: AbortSignal.timeout(10_000),
          headers: { Authorization: `Bearer ${this.env.RESEND_KEY}`, "Content-Type": "application/json", "Idempotency-Key": key },
          body: JSON.stringify({ from: this.env.MAIL_FROM || FROM, to: [u.email], subject, html, text, headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } }) });
      } catch (e) { console.error("email", e); }
      if (!r?.ok) { if (r) console.error("email", r.status, await r.text()); next = Math.min(next, now + RETRY); break; }  // out of quota or down: everyone else would fail too
      for (const w of waiting) this.sql.exec("UPDATE queue SET sent = 1 WHERE sub = ? AND k = ?", u.sub, w.k);
      this.sql.exec("UPDATE people SET mailed = ? WHERE sub = ?", now, u.sub);
    }
    if (next < Infinity) await this.wake(next);
  }
}
