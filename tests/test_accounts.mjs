// Sign-in, favorites and alerts, run against real SQLite with Google and the mail service faked.
// node tests/test_accounts.mjs
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";

registerHooks({
  resolve: (s, c, next) => s === "cloudflare:workers" ? { url: "data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }", shortCircuit: true } : next(s, c),
});
const { accounts, unsubscribe, Accounts, facts, wants } = await import("../accounts.js");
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

// favorites belong to one account
await call("/api/mark", { method: "POST", cookie: ann, body: { add: { saved: { j1: { on: 5, r: { t: "A" } }, j2: { on: 6, r: { t: "B" } } } } } });
await call("/api/mark", { method: "POST", cookie: ann, body: { drop: { saved: ["j2"] } } });
assert.deepEqual((await (await call("/api/me", { cookie: ann })).json()).user.lists.saved, { j1: { on: 5, r: { t: "A" } } });
assert.deepEqual((await (await call("/api/me", { cookie: bob })).json()).user.lists.saved, {});

// alerts: only the chosen roles, only people who turned them on, never twice
const choose = (cookie, body) => call("/api/me", { method: "PUT", cookie, body });
await choose(ann, { roles: ["embedded", "nonsense", "constructor"], words: ["NVIDIA"], us: true, alerts: true });
await choose(bob, { roles: ["embedded"], words: [], us: true, alerts: false });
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
await box.found([job("5", "Systems Intern", { co: "Nvidia" })]);
await fire();
assert.equal(mail.length, 1);
assert.ok(alarm > clock);
clock = alarm; mailStatus = 429; await fire();
assert.ok(alarm > clock);
clock = alarm; mailStatus = 200; await fire();
assert.equal(mail.length, 2);
assert.match(mail[1].text, /Matched: nvidia/);

// opening the unsubscribe link changes nothing; pressing the button does, for that person alone
const link = new URL(mail[1].headers["List-Unsubscribe"].slice(1, -1));
await unsubscribe(new Request(link), env, link);
assert.equal((await (await call("/api/me", { cookie: ann })).json()).user.alerts, true);
await unsubscribe(new Request(link, { method: "POST" }), env, link);
assert.equal((await (await call("/api/me", { cookie: ann })).json()).user.alerts, false);
clock += 3600_000;
await box.found([job("6", "Firmware Intern")]);
assert.equal(alarm, null);

// signing out and deleting
await call("/auth/signout", { method: "POST", cookie: bob, body: {} });
assert.equal((await (await call("/api/me", { cookie: bob })).json()).user, null);
await call("/api/me", { method: "DELETE", cookie: ann, body: {} });
for (const t of ["users", "sessions", "lists", "queue"]) assert.equal(db.prepare(`SELECT count(*) AS n FROM ${t} WHERE sub = 'ann'`).get().n, 0);

// without the secrets there are no accounts
assert.deepEqual(await (await accounts(new Request("https://x/api/me"), {}, new URL("https://x/api/me"))).json(), { on: false, user: null });

for (const p of ["Austin, TX", "Paris, TX", "Dublin, OH", "Vancouver, WA", "Santa Fe, New Mexico", "Jersey City, New Jersey", "Panama City, FL", "Atlanta, Georgia", "2 Locations", "Remote", "", "Ontario, CA", "London, United Kingdom; New York, United States"]) assert.equal(countryOf({ loc: p }), "US", p);
const abroad = { "Paris": "FR", "Toronto, ON": "CA", "Toronto, ON, CA": "CA", "Bengaluru, India": "IN", "Vancouver, BC": "CA", "Mexico City, Mexico": "MX", "Remote - Canada": "CA", "London": "GB", "North Sydney, Australia": "AU", "Seoul, Republic of Korea": "KR", "Amsterdam, Netherlands": "NL" };
for (const [loc, cc] of Object.entries(abroad)) assert.equal(countryOf({ loc }), cc, loc);
assert.equal(countryOf({ t: "Technical Sales Intern - Summer Internship - France", loc: "7 Locations" }), "FR");
assert.equal(countryOf({ t: "Jordan Brand Intern", loc: "Beaverton, Oregon" }), "US");
assert.equal(countryOf({ t: "Sales Intern - Germany", loc: "4 Locations" }), "DE");
assert.equal(countryOf({ t: "Stage Analyste Data H/F", loc: "Bois-Colombes" }), "FR");
assert.equal(wants({ us: true, roles: ["hardware"], words: [] }, { t: "Electrical Intern", co: "X", loc: "2 Locations", url: "https://a.wd3.myworkdayjobs.com/x/job/France-ECHIROLLES/Y_1" }), "");
const roles = { "Full-Stack Engineer Intern": ["software", "fullstack"], "Backend Developer Intern": ["software", "backend"], "FPGA Design Intern": ["hardware", "chip"], "Embedded Systems Co-op": ["embedded"], "Maintenance Intern": [], "Retail Intern": [] };
for (const [t, want] of Object.entries(roles)) assert.deepEqual(rolesOf(t), want, t);
assert.deepEqual(facts("We build things. Come join."), []);
console.log("all pass");
