// Sign-in and alerts, run against real SQLite with Google and the mail service faked.
// node tests/test_accounts.mjs
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";

registerHooks({
  resolve: (s, c, next) => s === "cloudflare:workers" ? { url: "data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }", shortCircuit: true } : next(s, c),
});
const { accounts, unsubscribe, Accounts, facts, wants } = await import("../accounts.js");
const { addNames, splitNames } = await import("../site/alerts.js");
const { rolesOf } = await import("../site/roles.js");
const { countryOf } = await import("../site/places.js");

let clock = Date.parse("2026-12-22T12:00:00Z");
Date.now = () => clock;
console.error = () => {};

const db = new DatabaseSync(":memory:");
let alarm = null;
const storage = {
  sql: { exec(q, ...v) { if (!v.length && q.includes(";")) { db.exec(q); return; } const rows = db.prepare(q).all(...v); return { toArray: () => rows }; } },
  getAlarm: async () => alarm, setAlarm: async (t) => { alarm = t; },
};
const env = { GOOGLE_ID: "client", GOOGLE_SECRET: "s", RESEND_KEY: "r" };
const box = new Accounts({ storage }, env);
env.ACCOUNTS = { getByName: () => box };

let claims, mailStatus = 200;
const mail = [];
globalThis.fetch = async (url, init) => {
  if (String(url).includes("googleapis")) return Response.json({ id_token: `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.x` });
  if (String(url).includes("resend")) { if (mailStatus === 200) mail.push(JSON.parse(init.body)); return new Response("{}", { status: mailStatus }); }
  return Response.json({ content: "&lt;p&gt;Pay is $45 - $55 per hour.&lt;/p&gt;&lt;p&gt;Currently pursuing a BS degree in EE.&lt;/p&gt;" });
};
const call = (path, { method = "GET", body, cookie = "", type = "application/json" } = {}) => {
  const url = new URL(path, "https://intern.kalebkim.dev");
  return accounts(new Request(url, { method, body: body && JSON.stringify(body), headers: { Cookie: cookie, ...(method !== "GET" && { "Content-Type": type }) } }), env, url);
};
const fire = async () => { alarm = null; await box.alarm(); };
async function signIn(sub, over = {}) {
  claims = { aud: "client", iss: "https://accounts.google.com", exp: clock / 1000 + 60, sub, email: `${sub}@gmail.com`, email_verified: true, name: "Zoë", ...over };
  const state = (await call("/auth/google")).headers.getSetCookie()[0].match(/in_state=(\w+)/)[1];
  const r = await call(`/auth/callback?code=1&state=${state}`, { cookie: `in_state=${state}` });
  return r.headers.getSetCookie().find((c) => c.startsWith("in_user="))?.split(";")[0] || "";
}

// sign-in refuses a bad state, another app's token, and an unverified address
assert.equal((await call("/auth/callback?code=1&state=a", { cookie: "in_state=b" })).headers.get("Location"), "/#signin=failed");
assert.equal(await signIn("x", { aud: "other" }), "");
assert.equal(await signIn("x", { email_verified: false }), "");
const ann = await signIn("ann"), bob = await signIn("bob");
assert.equal((await (await call("/api/me", { cookie: ann })).json()).user.name, "Zoë");
assert.equal((await (await call("/api/me", { cookie: "in_user=made-up" })).json()).user, null);
assert.equal((await call("/api/me", { method: "PUT", body: {}, cookie: "in_user=made-up" })).status, 403);
assert.equal((await call("/api/me", { method: "PUT", body: {}, cookie: ann, type: "text/plain" })).status, 400);

// alerts: only the chosen roles, only people who turned them on, never twice
const choose = (cookie, body) => call("/api/me", { method: "PUT", cookie, body });
const kept = await choose(ann, { alerts: [{ role: "embedded", cos: [] }, { role: "embedded" }, { role: "nonsense" }, { role: "constructor" }, { role: "", cos: [" . "] }, { role: "hardware", cos: ["..."] }, { role: "", cos: ["Nvidia", "AMD"] }, { role: "", cos: ["nvidia ", "Apple"] }, { role: "marketing", cos: ["Boeing"] }], us: true, live: true });
assert.deepEqual((await kept.json()).user.alerts, [{ role: "embedded", cos: [] }, { role: "", cos: ["Nvidia", "AMD", "Apple"] }, { role: "marketing", cos: ["Boeing"] }]);
const long = await choose(ann, { alerts: [{ role: "", cos: Array.from({ length: 500 }, (_, i) => `Company ${i}`) }], us: true, live: true });
assert.equal((await long.json()).user.alerts[0].cos.length, 200);
await choose(ann, { alerts: [{ role: "embedded", cos: [] }, { role: "", cos: ["AMD", "Nvidia"] }], us: true, live: true });
await choose(bob, { alerts: [{ role: "embedded", cos: [] }], us: true, live: false });
const job = (k, t, o = {}) => ({ k, t, co: "Acme <b>", loc: "Austin, TX", url: `https://boards.greenhouse.io/acme/jobs/${k.replace(/\D/g, "") || 1}`, post: clock / 1000, ...o });
await box.found([job("1", "Embedded Software Intern"), job("2", "Marketing Intern"), job("3", "Firmware Intern", { loc: "Paris, France" }), job("4", "Embedded Software Intern", { loc: "Boston, MA" })]);
await fire();
assert.equal(mail.length, 1);
assert.deepEqual(mail[0].to, ["ann@gmail.com"]);
assert.match(mail[0].subject, /^Embedded Software Intern at Acme/);
assert.match(mail[0].text, /Pay: \$45 - \$55 per hour/);
assert.match(mail[0].text, /Who can apply: Currently pursuing a BS degree/);
assert.match(mail[0].text, /Austin, TX; Boston, MA|Boston, MA; Austin, TX/);
assert.match(mail[0].text, /boards\.greenhouse\.io\/acme\/jobs\/1/);
assert.ok(mail[0].html.includes("Acme &lt;b&gt;") && !mail[0].html.includes("Acme <b>"));
await box.found([job("1", "Embedded Software Intern")]);
await fire();
assert.equal(mail.length, 1);

// the next find waits its turn, a refused email is retried, then sent once
await box.found([job("5", "Systems Intern", { co: "NVIDIA Corporation", post: null })]);
await fire();
assert.equal(mail.length, 1);
assert.ok(alarm > clock);
clock = alarm; mailStatus = 429; await fire();
assert.ok(alarm > clock);
clock = alarm; mailStatus = 200; await fire();
assert.equal(mail.length, 2);
assert.match(mail[1].text, /Matched: Any role at NVIDIA Corporation/);
assert.match(mail[1].text, /Posted: Date not given/);

// opening the unsubscribe link changes nothing; pressing the button does, for that person alone
const link = new URL(mail[1].headers["List-Unsubscribe"].slice(1, -1));
await unsubscribe(new Request(link), env, link);
assert.equal((await (await call("/api/me", { cookie: ann })).json()).user.live, true);
await unsubscribe(new Request(link, { method: "POST" }), env, link);
assert.equal((await (await call("/api/me", { cookie: ann })).json()).user.live, false);
clock += 3600_000;
await box.found([job("6", "Firmware Intern")]);
assert.equal(alarm, null);

// the privacy page is open to anyone; the list is not
{
  const { default: worker } = await import("../worker.js"), site = { ...env, SITE_PASSWORD: "x" };
  const get = (path) => worker.fetch(new Request(`https://intern.kalebkim.dev${path}`), site, {});
  const r = await get("/privacy");
  assert.equal(r.status, 200); assert.match(await r.text(), /never uploaded/);
  assert.equal((await get("/")).status, 401); assert.equal((await get("/api/me")).status, 401);
}

// signing out and deleting
await call("/auth/signout", { method: "POST", cookie: bob, body: {} });
assert.equal((await (await call("/api/me", { cookie: bob })).json()).user, null);
await call("/api/me", { method: "DELETE", cookie: ann, body: {} });
for (const t of ["people", "sessions", "queue"]) assert.equal(db.prepare(`SELECT count(*) AS n FROM ${t} WHERE sub = 'ann'`).get().n, 0);

// the build's finds at companies nobody watches: news once, and never what was there on the first look
{
  const { Watcher } = await import("../worker.js"), kept = new Map(), real = globalThis.fetch;
  const w = new Watcher({ storage: { sql: storage.sql, get: async (k) => kept.get(k), put: async (k, v) => { kept.set(k, v); } } }, env);
  let built = [{ k: "a", seen: clock / 1000 - 60 }];
  globalThis.fetch = async () => Response.json(built);
  await w.readBuilt(); assert.deepEqual(w.news, []);
  built = [...built, { k: "b", seen: clock / 1000 + 600 }];
  await w.readBuilt(); await w.readBuilt(); assert.deepEqual(w.news.map((j) => j.k), ["b"]);
  built = []; await w.readBuilt(); assert.equal(w.news.length, 1);
  globalThis.fetch = real;
}

// without the secrets there are no accounts
assert.deepEqual(await (await accounts(new Request("https://x/api/me"), {}, new URL("https://x/api/me"))).json(), { on: false, user: null });

for (const p of ["Austin, TX", "Paris, TX", "Dublin, OH", "Vancouver, WA", "Santa Fe, New Mexico", "Jersey City, New Jersey", "Panama City, FL", "Atlanta, Georgia", "2 Locations", "Remote", "", "Ontario, CA", "London, United Kingdom; New York, United States"]) assert.equal(countryOf({ loc: p }), "US", p);
const abroad = { "Paris": "FR", "Toronto, ON": "CA", "Toronto, ON, CA": "CA", "Bengaluru, India": "IN", "Vancouver, BC": "CA", "Mexico City, Mexico": "MX", "Remote - Canada": "CA", "London": "GB", "North Sydney, Australia": "AU", "Seoul, Republic of Korea": "KR", "Amsterdam, Netherlands": "NL" };
for (const [loc, cc] of Object.entries(abroad)) assert.equal(countryOf({ loc }), cc, loc);
assert.equal(countryOf({ t: "Technical Sales Intern - Summer Internship - France", loc: "7 Locations" }), "FR");
assert.equal(countryOf({ t: "Jordan Brand Intern", loc: "Beaverton, Oregon" }), "US");
assert.equal(countryOf({ t: "Sales Intern - Germany", loc: "4 Locations" }), "DE");
assert.equal(countryOf({ t: "Stage Analyste Data H/F", loc: "Bois-Colombes" }), "FR");
assert.equal(wants({ us: true, alerts: [{ role: "hardware", cos: [] }] })({ t: "Electrical Intern", co: "X", loc: "2 Locations", url: "https://a.wd3.myworkdayjobs.com/x/job/France-ECHIROLLES/Y_1" }), "");
const at = (role, co, t, by, more = {}) => !!wants({ us: true, alerts: [{ role, cos: [co].flat() }] })({ t, co: by, loc: "Austin, TX", ...more });
assert.ok(at("hardware", "nvidia", "Hardware Intern", "NVIDIA Corporation"));
assert.ok(!at("hardware", "nvidia", "Marketing Intern", "NVIDIA"));      // the company but not the role
assert.ok(!at("hardware", "nvidia", "Hardware Intern", "AMD"));          // the role but not the company
assert.ok(at("hardware", ["AMD", "Nvidia", "Apple"], "Hardware Intern", "Apple"));
assert.ok(!at("hardware", ["AMD", "Nvidia", "Apple"], "Hardware Intern", "Intel"));
for (const [want, co] of [["JP Morgan", "JPMorgan Chase"], ["JPMorgan", "J.P. Morgan (Suisse) SA"], ["L3 Harris", "L3Harris Technologies, Inc."], ["Raytheon", "RTX"], ["Exxon", "ExxonMobil"], ["AT&T", "AT&T"]]) assert.ok(at("", want, "Intern", co), want);
for (const [want, co] of [["AMD", "Amdocs"], ["Apple", "Applebee's"], ["Intel", "Intelsat"], ["Arm", "Army"]]) assert.ok(!at("", want, "Intern", co), want);
assert.ok(!at("", "Meta", "Software Intern", "Metabase"));
assert.ok(at("", "Boeing", "Finance Intern", "The Boeing Company"));
assert.ok(!at("", "Siemens", "Intern", "Siemens", { cc: "DE" }));         // the build knows the country, whatever the place says
assert.deepEqual(splitNames("Nvidia, AMD;Apple\n- Texas Instruments\n2. Acme, Inc.\n\n• 3M\tAT&T"), ["Nvidia", "AMD", "Apple", "Texas Instruments", "Acme", "3M", "AT&T"]);
assert.deepEqual(addNames(["Nvidia"], ["AMD", "NVIDIA", "The AMD"]), ["Nvidia", "AMD"]);
const roles = { "Full-Stack Engineer Intern": ["software", "fullstack"], "Backend Developer Intern": ["software", "backend"], "FPGA Design Intern": ["hardware", "chip"], "Embedded Systems Co-op": ["embedded"], "Maintenance Intern": [], "Retail Intern": [] };
for (const [t, want] of Object.entries(roles)) assert.deepEqual(rolesOf(t), want, t);
assert.deepEqual(facts("We build things. Come join."), []);
console.log("all pass");
