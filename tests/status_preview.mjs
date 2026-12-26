// Preview of /status: the real Watcher runs against a simulated network, and the page is served with its /api/status.
// Throwaway: the traffic is invented (the board list and the index numbers are real, from out/). node tests/status_preview.mjs [port]
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { extname, join, normalize } from "node:path";

registerHooks({ resolve: (s, c, next) => s === "cloudflare:workers" ? { url: "data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }", shortCircuit: true } : next(s, c) });
const { Watcher } = await import("../worker.js");
const root = new URL("..", import.meta.url).pathname, port = +process.argv[2] || 8932;

// ---- real inputs
const watch = JSON.parse(readFileSync(join(root, "out/watch.json"), "utf8"));
const meta = JSON.parse(readFileSync(join(root, "out/meta.json"), "utf8"));
const us = JSON.parse(readFileSync(join(root, `out/${meta.sets.us.file}`), "utf8"));
const count = (list, names) => Object.fromEntries(Object.entries(list.reduce((m, i) => ((m[names[i]] = (m[names[i]] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1]));
const srcNames = Object.keys(meta.vocab.src).length ? meta.vocab.src : [];
const NOW = Math.floor(Date.now() / 1000);
const co = count(us.co, meta.vocab.co);
const stat = (f) => us.id.reduce((n, _, i) => n + (f(i) ? 1 : 0), 0) / us.id.length;
const stats = {
  at: NOW - 140, mode: "fresh", seconds: 402,
  index: {
    postings: meta.postings, rows: us.id.length, merged: meta.merged, new_24h: us.seen.filter((s) => NOW - s < 86400).length,
    by_cat: count(us.cat, meta.cats), by_state: count(us.st.flat(), meta.stateCodes), by_src: count(us.src, srcNames), by_wp: {},
    stated: { pay: stat((i) => us.hr[i] > 0), deadline: stat((i) => us.dl[i] > 0), posted: stat((i) => us.post[i] > 0), term: stat((i) => us.term[i].length), visa: stat((i) => us.fl[i] & 6), gpa: stat((i) => us.gpa[i] > 0) },
    top_companies: Object.entries(co).slice(0, 25),
    confirmed: { greenhouse: { median_h: 0.4, p90_h: 3.1, n: 9000 }, ashby: { median_h: 0.3, p90_h: 2.2, n: 3000 }, workday: { median_h: 5.6, p90_h: 26, n: 6000 }, lever: { median_h: 0.5, p90_h: 4.4, n: 1500 } },
  },
  poll: { minutes: 6, kinds: {}, errors: { "workday HTTPError 429": 41, "bamboohr URLError timed out": 3 } },
  verify: { asked: 1500, closed: 37 },
  history: Array.from({ length: 40 }, (_, i) => ({ at: NOW - (40 - i) * 420, mode: "fresh", seconds: 330 + ((i * 37) % 140), new: 20 + ((i * 13) % 30), closed: 4 + (i % 7) })),
};
for (const [k, n] of Object.entries(watch.reduce((m, b) => ((m[b[0]] = (m[b[0]] || 0) + 1), m), {}))) stats.poll.kinds[k] = { boards: n, polled: Math.round(n * 0.8), ok: Math.round(n * (k === "workday" ? 0.5 : 0.78)), failed: Math.round(n * (k === "workday" ? 0.3 : 0.02)), late: Math.round(n * 0.05), new: Math.round(n / 30), closed: Math.round(n / 90) };
const coverage = { date: "2026-12-26", overall: { n: 3149, found: 2242, pct: 71.2 }, watched: { n: 1357, found: 1181, pct: 87 }, elsewhere: { n: 1792, found: 1057, pct: 59 },
  platforms: [["icims", 289, 20], ["other", 655, 537], ["oraclecloud", 197, 124], ["successfactors", 147, 119], ["metacareers", 91, 10], ["ultipro", 87, 62], ["adp", 45, 26], ["paylocity", 34, 29], ["workable", 33, 18], ["bytedance", 33, 28], ["amazon", 33, 20], ["applytojob", 32, 9], ["eightfold", 31, 16], ["dayforce", 29, 19]].map(([platform, n, found]) => ({ platform, n, found, pct: (100 * found) / n })).sort((a, b) => b.n - b.found - (a.n - a.found)),
  history: [["2026-12-20", 64.8], ["2026-12-21", 66.1], ["2026-12-22", 67.9], ["2026-12-23", 69.0], ["2026-12-24", 70.4], ["2026-12-25", 70.9], ["2026-12-26", 71.2]] };

// ---- a simulated network: every board answers, slowly or not at all, as its platform does
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let seq = 0;
const job = (n, extra = {}) => ({ id: `${n}`, title: "Software Engineering Intern", text: "Software Engineering Intern", absolute_url: `https://example.com/${n}`, jobUrl: `https://example.com/${n}`, hostedUrl: `https://example.com/${n}`, first_published: new Date().toISOString(), publishedAt: new Date().toISOString(), createdAt: Date.now(), location: { name: "Austin, TX" }, ...extra });
globalThis.fetch = async (input, init = {}) => {
  const url = String(input);
  if (url.startsWith("https://data.test/")) {
    const f = url.slice(18);
    const body = f === "watch.json" ? watch : f === "new.json" ? [] : f === "stats.json" ? stats : f === "coverage.json" ? coverage : null;
    return body ? Response.json(body) : new Response("", { status: 404 });
  }
  const workday = url.includes("myworkdayjobs");
  await sleep(workday ? 300 + Math.random() * 1400 : url.includes("lever") ? 120 + Math.random() * 250 : 50 + Math.random() * 350);
  const roll = Math.random();
  if (workday && roll < 0.38) return new Response("", { status: 429 });
  if (roll > 0.985) throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
  if (roll > 0.965) return new Response("", { status: 503 });
  if (init.headers?.["If-None-Match"] && Math.random() < 0.8) return new Response(null, { status: 304 });
  const fresh = Math.random() < 0.02 ? [job(`n${++seq}`, { id: `n${seq}` })] : [];
  const base = [job("a", { id: "a" })];
  const jobs = [...base, ...fresh];
  if (url.includes("greenhouse")) return Response.json({ jobs }, { headers: { ETag: `"${Math.random()}"` } });
  if (url.includes("ashby")) return Response.json({ jobs: jobs.map((j) => ({ ...j, isListed: true, location: "Austin, TX" })) }, { headers: { ETag: `"${Math.random()}"` } });
  if (url.includes("lever")) return Response.json(jobs.map((j) => ({ ...j, categories: { location: "Austin, TX", allLocations: ["Austin, TX"] }, country: "US" })), { headers: { ETag: `"${Math.random()}"` } });
  if (url.includes("smartrecruiters")) return Response.json({ content: jobs.map((j) => ({ ...j, name: j.title, company: { identifier: "x" }, releasedDate: new Date().toISOString(), typeOfEmployment: { id: "intern" }, location: { country: "us", fullLocation: "Austin, TX" } })) });
  if (url.includes("bamboohr")) return Response.json({ result: jobs.map((j) => ({ id: j.id, jobOpeningName: j.title, employmentStatusLabel: "Internship", location: { city: "Austin", state: "TX" }, atsLocation: { country: "United States" } })) });
  if (workday) return Response.json({ jobPostings: jobs.map((j) => ({ title: j.title, externalPath: `/job/${j.id}`, locationsText: "Austin, TX", postedOn: "Posted Today" })) });
  return new Response("", { status: 404 });
};

// ---- the watcher, with real SQLite
const db = new DatabaseSync(":memory:");
const sql = { exec(q, ...v) { if (!v.length && q.includes(";")) { db.exec(q); return; } const rows = db.prepare(q).all(...v); return { toArray: () => rows, rowsRead: rows.length, rowsWritten: /^\s*(insert|delete|update)/i.test(q) ? 1 : 0 }; } };
const kv = new Map();
const watcher = new Watcher({ storage: { sql, setAlarm: async () => {}, getAlarm: async () => 1, get: async (k) => kv.get(k), put: async (k, v) => kv.set(k, v) } },
  { DATA_URL: "https://data.test/", ACCOUNTS: { getByName: () => ({ found: async () => {} }) }, ALERT_EMAIL: "kaleb@example.com" });
await watcher.load();
// two days of history, so the charts have something to show (invented, like the traffic)
const H = 3_600_000, t0 = Math.floor(Date.now() / H) * H;
for (let i = 47; i >= 1; i--) {
  const busy = 0.6 + 0.4 * Math.sin(i / 4), a = Math.round(26000 * busy);
  watcher.stats.hours.push({ h: t0 - i * H, rounds: 330 + (i % 9), ms: Math.round(2_600_000 * busy), a, ok: Math.round(a * 0.25), nm: Math.round(a * 0.56), err: Math.round(a * 0.19), e429: Math.round(a * 0.17), finds: Math.round(3 + 14 * Math.max(0, Math.sin(i / 3))), closed: Math.round(2 + 8 * Math.abs(Math.cos(i / 5))), wr: 3000 + i * 11, rr: 80000 + i * 90, dor: 400 + i });
}
watcher.stats.life.rounds = 14000;

// ---- keep it running: a round now and then, as the alarm would
(async () => { for (;;) { try { await watcher.alarm(); } catch (e) { console.error("round", e); } await sleep(2500); } })();

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json" };
createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  const send = (body, type = "application/json", status = 200) => { res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" }); res.end(body); };
  if (u.pathname === "/api/status") return send(JSON.stringify({ ...watcher.status(), mail: { people: 3, queued: 0, mail: true }, alerting: { enabled: true, to: "k***@example.com" } }));
  if (u.pathname === "/data/stats.json") return send(JSON.stringify(stats));
  if (u.pathname === "/data/coverage.json") return send(JSON.stringify(coverage));
  let p = u.pathname === "/status" ? "/status.html" : u.pathname === "/" ? "/index.html" : u.pathname;
  const file = join(root, "site", normalize(p));
  if (!file.startsWith(join(root, "site")) || !existsSync(file)) return send("not found", "text/plain", 404);
  send(readFileSync(file), TYPES[extname(file)] || "application/octet-stream");
}).listen(port, () => console.log(`http://localhost:${port}/status`));
