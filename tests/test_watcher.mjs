// What the watcher makes of each platform's board, with the boards faked and the database real SQLite.
// node tests/test_watcher.mjs
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";

registerHooks({
  resolve: (s, c, next) => s === "cloudflare:workers" ? { url: "data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }", shortCircuit: true } : next(s, c),
});
const { Watcher } = await import("../worker.js");

const db = new DatabaseSync(":memory:");
const sql = { exec(q, ...v) { if (!v.length && q.includes(";")) { db.exec(q); return; } const rows = db.prepare(q).all(...v); return { toArray: () => rows }; } };
const watcher = new Watcher({ storage: { sql } }, {});

const board = {};   // url -> JSON the fake board answers with
const asked = [];
globalThis.fetch = async (url, init = {}) => {
  asked.push(String(url));
  const body = board[String(url)];
  if (body === undefined) return new Response("", { status: 404 });
  const etag = `"${JSON.stringify(body).length}-${JSON.stringify(body).split("").reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)}"`;
  if (init.headers?.["If-None-Match"] === etag) return new Response(null, { status: 304 });
  return Response.json(body, { headers: { ETag: etag } });
};
const found = () => db.prepare("SELECT k, row FROM found ORDER BY k").all().map((r) => ({ k: r.k, ...JSON.parse(r.row) }));
const round = async (...boards) => { for (const b of boards) { watcher.seen = null; await watcher.look(b); } };
const now = Date.now();

// Lever: whole board, closes by silence, abroad and non-interns ignored
const LV = ["lever", "acme", "Acme"], lv = "https://api.lever.co/v0/postings/acme?mode=json";
const lever = (id, text, o = {}) => ({ id, text, hostedUrl: `https://jobs.lever.co/acme/${id}`, createdAt: now, categories: { location: "Austin, TX", allLocations: ["Austin, TX"], commitment: "Full-time" }, country: "US", ...o });
board[lv] = [lever("a", "Software Intern")];
await round(LV);
assert.deepEqual(found(), []);   // the first visit only learns
board[lv] = [lever("a", "Software Intern"), lever("b", "Hardware Intern"), lever("c", "Sales Manager"), lever("d", "Intern", { country: "DE", categories: { location: "Berlin" } }), lever("e", "Analyst", { categories: { commitment: "Internship", location: "Remote" } }),
  lever("f", "PhD Research Intern")];
await watcher.look(LV);
assert.deepEqual(found().map((j) => j.k), ["lever:b", "lever:e"], found());
assert.equal(found()[0].co, "Acme");
board[lv] = [lever("b", "Hardware Intern")];
await watcher.look(LV);
const closed = db.prepare("SELECT k FROM closed").all().map((r) => r.k);
assert.ok(closed.includes("lever:a") && closed.includes("lever:e") && !closed.includes("lever:b"), closed);
assert.deepEqual(found().map((j) => j.k), ["lever:b"]);

// SmartRecruiters: asks for US postings that mention intern, never closes anything
const SR = ["smartrecruiters", "Acme", "Acme"], sr = "https://api.smartrecruiters.com/v1/companies/Acme/postings?limit=100&country=us&q=intern";
const post = (id, name, type = "permanent", o = {}) => ({ id, name, company: { identifier: "Acme" }, releasedDate: new Date(now).toISOString(), typeOfEmployment: { id: type }, location: { country: "us", fullLocation: "Plymouth, MI, United States" }, ...o });
board[sr] = { content: [post("1", "Software Engineering Intern")] };
await round(SR);
board[sr] = { content: [post("2", "AI/ML Foundation Models", "intern"), post("3", "Staff Engineer"), post("4", "Intern Program Manager", "intern"), post("5", "Data Intern", "permanent", { location: { country: "de", fullLocation: "Berlin" } })] };
await watcher.look(SR);
const sr1 = found().filter((j) => j.k.startsWith("smartrecruiters"));
assert.deepEqual(sr1.map((j) => j.k), ["smartrecruiters:2"]);
assert.equal(sr1[0].url, "https://jobs.smartrecruiters.com/Acme/2");
assert.equal(db.prepare("SELECT COUNT(*) n FROM closed WHERE k LIKE 'smartrecruiters%'").get().n, 0);
assert.ok(asked.includes(sr));

// BambooHR: the list has no date, so what was not in it a round ago is found today
const BH = ["bamboohr", "acme", "Acme"], bh = "https://acme.bamboohr.com/careers/list";
const opening = (id, name, status = "Full-Time", o = {}) => ({ id, jobOpeningName: name, employmentStatusLabel: status, location: { city: "Austin", state: "Texas" }, atsLocation: { country: null }, ...o });
board[bh] = { result: [opening("1", "Summer Internship")] };
await round(BH);
board[bh] = { result: [opening("1", "Summer Internship"), opening("2", "Cashier", "Intern"), opening("3", "Manager"), opening("4", "Data Intern", "Part-Time", { location: { city: "Toronto", state: "Ontario" }, atsLocation: { country: "Canada" } })] };
await watcher.look(BH);
const bamboo = found().filter((j) => j.k.startsWith("bamboohr"));
assert.deepEqual(bamboo.map((j) => j.k), ["bamboohr:acme.bamboohr.com:2"]);
assert.equal(bamboo[0].url, "https://acme.bamboohr.com/careers/2");

// an unchanged board answers 304 and costs nothing to read
const before = db.prepare("SELECT COUNT(*) n FROM found").get().n;
assert.equal(await watcher.look(BH), undefined);
assert.equal(db.prepare("SELECT COUNT(*) n FROM found").get().n, before);
console.log("all pass");
