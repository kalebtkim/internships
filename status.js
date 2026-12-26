// What the watcher has been doing, for the /status page and for the alert emails.
//
// Kept in memory by the Watcher, written to its storage once a minute, and read back after a restart. Nothing here makes a request or reads the database,
// so the watcher's own cost does not grow with it: every number is a counter bumped when something happens.
//
//   per platform   one-minute buckets of asks, answers by kind, and how long they took (a histogram, so p50 and p95 cost no list of samples)
//   per lane       the board in flight, the last few answers, how many it has done
//   per round      how long a round took, how many boards it asked, whether the platform refused the paid size
//   per hour       asks, errors, finds and closings, kept 72 hours, for the charts and the cost estimate
//   per board      when it last answered, so the page can say how stale the slowest boards are

const MIN = 60_000, HOUR = 3_600_000;
const EDGES = [100, 250, 500, 1000, 2000, 5000];          // ms; a seventh bucket holds everything slower
const KEEP_MIN = 120, KEEP_HOURS = 72, KEEP_ROUNDS = 360, KEEP_INCIDENTS = 60, RING = 12;
export const ALERT_GAP = 6 * HOUR;                         // the same problem is mailed at most this often
export const DAILY_MAILS = 5;

// A Durable Object bills 128 MB of memory for the time it is awake, whatever it uses.
export const GB = 0.128;
// What a Workers Standard plan includes each month (Cloudflare pricing, December 2026) and what more costs.
export const PLAN = {
  doGbSeconds: { included: 400_000, per: 12.5, unit: 1_000_000, label: "Durable Object duration (GB-s)" },
  doRequests: { included: 1_000_000, per: 0.15, unit: 1_000_000, label: "Durable Object requests" },
  rowsWritten: { included: 50_000_000, per: 1.0, unit: 1_000_000, label: "SQLite rows written" },
  rowsRead: { included: 25_000_000_000, per: 0.001, unit: 1_000_000, label: "SQLite rows read" },
};

const bucket = (ms) => { let i = 0; while (i < EDGES.length && ms >= EDGES[i]) i++; return i; };
const quantile = (h, q) => {
  const n = h.reduce((a, b) => a + b, 0);
  if (!n) return null;
  let need = n * q, i = 0;
  while (i < h.length - 1 && (need -= h[i]) > 0) i++;
  return i < EDGES.length ? EDGES[i] : EDGES[EDGES.length - 1] * 2;   // an upper bound, which is what a histogram knows
};

// How an answer is told apart: "ok" new list, "nm" nothing changed (304), then what went wrong.
export function outcome(error) {
  if (!error) return "ok";
  const m = String(error?.message ?? error);
  if (m === "429") return "e429";
  if (/^5\d\d$/.test(m)) return "e5xx";
  if (/^4\d\d$/.test(m)) return "e4xx";
  return "eo";    // timeouts, DNS, bad JSON
}
const empty = () => ({ a: 0, ok: 0, nm: 0, e429: 0, e5xx: 0, e4xx: 0, eo: 0, ms: 0, h: Array(EDGES.length + 1).fill(0) });
const add = (into, from) => { for (const k of ["a", "ok", "nm", "e429", "e5xx", "e4xx", "eo", "ms"]) into[k] += from[k]; from.h.forEach((n, i) => (into.h[i] += n)); return into; };

export class Stats {
  constructor(now = Date.now()) {
    this.boot = now;
    this.kinds = new Map();      // kind -> { min: Map(minute -> bucket), lastOk, lastErr, lastErrText, life }
    this.lanes = new Map();      // name -> { name, group, board, since, total, ring }
    this.rounds = [];            // newest last
    this.hours = [];             // newest last: { h, rounds, ms, a, ok, nm, err, e429, finds, closed, wr, rr, dor }
    this.boards = new Map();     // "kind:ident" -> { at, ok }
    this.incidents = [];         // { at, key, text, mailed }
    this.sent = {};              // alert key -> when last mailed
    this.mails = [];             // when each alert mail went, for the daily limit
    this.firing = new Set();     // alerts whose problem is still there, so one outage is one mail
    this.life = { rounds: 0, lastRound: 0, asks: 0 };
  }

  kind(k) {
    let s = this.kinds.get(k);
    if (!s) this.kinds.set(k, (s = { min: new Map(), lastOk: 0, lastErr: 0, lastErrText: "", life: empty() }));
    return s;
  }
  hour(now) {
    const h = Math.floor(now / HOUR) * HOUR;
    let b = this.hours[this.hours.length - 1];
    if (!b || b.h !== h) {
      b = { h, rounds: 0, ms: 0, a: 0, ok: 0, nm: 0, err: 0, e429: 0, finds: 0, closed: 0, wr: 0, rr: 0, dor: 0 };
      this.hours.push(b);
      if (this.hours.length > KEEP_HOURS) this.hours.shift();
    }
    return b;
  }

  // ---- recording
  ask(kind, id, lane, ms, result, text = "", now = Date.now()) {
    const s = this.kind(kind), m = Math.floor(now / MIN);
    let b = s.min.get(m);
    if (!b) {
      s.min.set(m, (b = empty()));
      for (const old of s.min.keys()) if (old < m - KEEP_MIN) s.min.delete(old);
    }
    for (const t of [b, s.life]) { t.a++; t[result]++; t.ms += ms; t.h[bucket(ms)]++; }
    const hr = this.hour(now);
    hr.a++;
    if (result === "ok") hr.ok++; else if (result === "nm") hr.nm++; else { hr.err++; if (result === "e429") hr.e429++; }
    if (result === "ok" || result === "nm") s.lastOk = now; else { s.lastErr = now; s.lastErrText = String(text).slice(0, 80); }
    this.boards.set(`${kind}:${id}`, { at: now, ok: result === "ok" || result === "nm" });
    const l = this.lanes.get(lane);
    if (l) {
      l.board = null; l.total++;
      l.ring.push({ b: `${kind}:${id}`, ms, r: result, at: now });
      if (l.ring.length > RING) l.ring.shift();
    }
    this.life.asks++;
  }
  start(lane, group, board, now = Date.now()) {
    let l = this.lanes.get(lane);
    if (!l) this.lanes.set(lane, (l = { name: lane, group, board: null, since: now, total: 0, ring: [] }));
    l.board = board; l.since = now;
  }
  round(r, now = Date.now()) {
    this.rounds.push({ at: now, ...r });
    if (this.rounds.length > KEEP_ROUNDS) this.rounds.shift();
    const hr = this.hour(now);
    hr.rounds++; hr.ms += r.ms;
    this.life.rounds++; this.life.lastRound = now;
  }
  find(n = 1, now = Date.now()) { this.hour(now).finds += n; }
  closed(n = 1, now = Date.now()) { this.hour(now).closed += n; }
  rows(read, written, now = Date.now()) { const h = this.hour(now); h.rr += read; h.wr += written; }
  request(now = Date.now()) { this.hour(now).dor++; }
  incident(key, text, mailed, now = Date.now()) {
    this.incidents.push({ at: now, key, text, mailed });
    if (this.incidents.length > KEEP_INCIDENTS) this.incidents.shift();
  }

  // ---- reading
  window(kind, now, minutes) {
    const s = this.kinds.get(kind), t = empty();
    if (s) for (const [m, b] of s.min) if (m >= Math.floor(now / MIN) - minutes + 1) add(t, b);
    return t;
  }
  platform(kind, now) {
    const s = this.kinds.get(kind), w = this.window(kind, now, 10), w30 = this.window(kind, now, 30);
    const spark = [], base = Math.floor(now / MIN);
    for (let i = 59; i >= 0; i--) { const b = s?.min.get(base - i); spark.push(b ? [b.a, b.a - b.ok - b.nm] : [0, 0]); }
    return {
      kind, asked: w.a, ok: w.ok, unchanged: w.nm, e429: w.e429, e5xx: w.e5xx, e4xx: w.e4xx, other: w.eo,
      p50: quantile(w.h, 0.5), p95: quantile(w.h, 0.95), mean: w.a ? Math.round(w.ms / w.a) : null,
      asked30: w30.a, errors30: w30.a - w30.ok - w30.nm,
      lastOk: s?.lastOk || 0, lastErr: s?.lastErr || 0, lastErrText: s?.lastErrText || "", spark,
      life: s ? { asked: s.life.a, ok: s.life.ok, unchanged: s.life.nm, errors: s.life.a - s.life.ok - s.life.nm } : null,
      hist: w.h,
    };
  }
  freshness(now, known) {
    const edges = [["under 1 min", MIN], ["1 to 5 min", 5 * MIN], ["5 to 15 min", 15 * MIN], ["15 to 60 min", HOUR], ["over an hour", Infinity]];
    const counts = edges.map(([label]) => ({ label, n: 0 })), byKind = {};
    let never = 0, oldest = [];
    for (const [id, kind] of known) {
      const b = this.boards.get(id);
      const k = (byKind[kind] ||= { n: 0, fresh: 0 });
      k.n++;
      if (!b || !b.ok) { never++; continue; }
      const age = now - b.at;
      counts[edges.findIndex(([, e]) => age < e)].n++;
      if (age < 15 * MIN) k.fresh++;
      oldest.push([id, age]);
    }
    oldest.sort((a, b) => b[1] - a[1]);
    return { counts, never, oldest: oldest.slice(0, 8).map(([id, age]) => ({ id, age })), byKind };
  }
  snapshot(now, extra = {}) {
    const kinds = [...new Set([...this.kinds.keys(), ...(extra.kinds || [])])].sort();
    const day = this.hours.filter((h) => h.h + HOUR > now - 24 * HOUR), sum = (f) => day.reduce((n, h) => n + h[f], 0);
    return {
      now, boot: this.boot, life: this.life,
      platforms: kinds.map((k) => this.platform(k, now)),
      lanes: [...this.lanes.values()].map((l) => ({ ...l, busyFor: l.board ? now - l.since : 0 })),
      rounds: this.rounds.slice(-90),
      hours: this.hours,
      day: { asks: sum("a"), errors: sum("err"), finds: sum("finds"), closed: sum("closed"), rounds: sum("rounds"), activeMs: sum("ms") },
      incidents: this.incidents.slice(-20).reverse(),
      ...extra,
    };
  }
  // GB-s, requests and rows over the last full day, projected to 30 days, against what the plan includes
  cost(now) {
    const day = this.hours.filter((h) => h.h + HOUR > now - 24 * HOUR);   // every bucket that overlaps the last day
    const covered = day.length ? now - day[0].h : 0;
    if (covered < HOUR) return null;               // too little to project from
    const scale = (30 * 24 * HOUR) / covered, sum = (f) => day.reduce((n, h) => n + h[f], 0);
    const use = { doGbSeconds: (sum("ms") / 1000) * GB * scale, doRequests: sum("dor") * scale, rowsWritten: sum("wr") * scale, rowsRead: sum("rr") * scale };
    let extra = 0;
    const lines = Object.entries(PLAN).map(([k, p]) => {
      const over = Math.max(0, use[k] - p.included), dollars = (over / p.unit) * p.per;
      extra += dollars;
      return { key: k, label: p.label, used: Math.round(use[k]), included: p.included, share: use[k] / p.included, overDollars: dollars };
    });
    return { basedOnHours: Math.round(covered / HOUR), lines, extraDollars: extra };
  }

  // ---- alerts: [{ key, subject, text }] for problems that are new or have gone unmailed for ALERT_GAP
  check(now, ctx) {
    const found = [], live = new Set();
    const raise = (key, subject, text) => { live.add(key); found.push({ key, subject, text }); };
    for (const [kind] of this.kinds) {
      const w = this.window(kind, now, 30);
      const s = this.kinds.get(kind);
      // Nearly every ask failing for half an hour, after the platform has answered before
      if (w.a >= 20 && (w.a - w.ok - w.nm) / w.a >= 0.8 && s.life.ok + s.life.nm > 0) {
        raise(`platform:${kind}`, `${kind} has stopped answering`, `${w.a - w.ok - w.nm} of the last ${w.a} asks to ${kind} boards failed in 30 minutes (${w.e429} refused as too fast, ${w.e5xx} server errors, ${w.eo} timeouts or other). Last error: ${s.lastErrText || "none"}.`);
      }
    }
    if (ctx.lastRoundAt && now - ctx.lastRoundAt > 3 * MIN) {
      raise("stall", "The watcher has stopped", `No round of asking the job boards has finished for ${Math.round((now - ctx.lastRoundAt) / MIN)} minutes. The cron trigger has restarted its alarm; if this repeats, look at the Worker's logs.`);
    }
    if (ctx.dataUpdated && now - ctx.dataUpdated > 2 * HOUR) {
      raise("stale", "The listings have not refreshed", `The published listings were last rebuilt ${Math.round((now - ctx.dataUpdated) / MIN)} minutes ago, and the refresh job runs every 7. The GitHub Actions chain has probably stopped: start "Refresh listings" from the Actions tab.`);
    }
    const cov = ctx.coverage;
    if (cov?.was != null && cov.now != null && cov.was - cov.now >= 5) {
      raise("coverage", "Coverage fell", `Against SimplifyJobs' list the index found ${cov.now.toFixed(0)}% on ${cov.date}, down from ${cov.was.toFixed(0)}%.`);
    }
    const cost = ctx.cost;
    if (cost?.extraDollars >= 1) {
      raise("cost", `On track to cost about $${(5 + cost.extraDollars).toFixed(2)} this month`, `At the last day's pace the plan's included usage runs out: ${cost.lines.filter((l) => l.overDollars > 0).map((l) => `${l.label} ${Math.round(l.share * 100)}%`).join(", ")}.`);
    }
    // A problem that has gone away can be mailed again if it returns
    for (const key of [...this.firing]) if (!live.has(key)) this.firing.delete(key);
    this.mails = this.mails.filter((t) => now - t < 24 * HOUR);
    const due = [];
    for (const a of found) {
      const isNew = !this.firing.has(a.key);
      this.firing.add(a.key);
      const quiet = now - (this.sent[a.key] || 0) >= ALERT_GAP, room = this.mails.length + due.length < DAILY_MAILS;
      if (quiet && room) due.push(a);
      else if (isNew) this.incident(a.key, `${a.subject} (not mailed: ${quiet ? "daily limit reached" : "mailed in the last 6 hours"})`, false, now);
    }
    return due;
  }
  sentMail(a, now, ok) {
    this.sent[a.key] = now; this.mails.push(now);
    this.incident(a.key, a.subject, ok, now);
  }

  // ---- storage: what must outlive a restart. The minute buckets, lanes and boards refill within minutes.
  save() { return { hours: this.hours, incidents: this.incidents, sent: this.sent, mails: this.mails, life: this.life, firing: [...this.firing], kinds: Object.fromEntries([...this.kinds].map(([k, s]) => [k, s.life])) }; }
  restore(d) {
    if (!d) return;
    this.hours = d.hours || []; this.incidents = d.incidents || []; this.sent = d.sent || {}; this.mails = d.mails || [];
    this.life = { ...this.life, ...(d.life || {}) }; this.firing = new Set(d.firing || []);
    for (const [k, life] of Object.entries(d.kinds || {})) this.kind(k).life = { ...empty(), ...life };
  }
}
