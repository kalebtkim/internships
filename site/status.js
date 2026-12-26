// The /status page. /api/status is the watcher's own counters (every few seconds); /data/stats.json is what the refresh job saw on its last run;
// /data/coverage.json is the daily comparison with SimplifyJobs' list. Nothing here is computed from anything but those three.

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const MIN = 60_000, HOUR = 3_600_000;
const num = (n) => (n == null ? "–" : n >= 1e9 ? (n / 1e9).toFixed(n >= 1e10 ? 0 : 1) + "B" : n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : n >= 1e4 ? Math.round(n / 1e3) + "k" : Math.round(n).toLocaleString("en-US"));
const pc = (x, d = 0) => (x == null || Number.isNaN(x) ? "–" : (x * 100).toFixed(d) + "%");
const dur = (ms) => (ms == null ? "–" : ms < 1000 ? Math.round(ms) + " ms" : ms < MIN ? (ms / 1000).toFixed(1) + " s" : ms < HOUR ? Math.round(ms / MIN) + " min" : ms < 48 * HOUR ? (ms / HOUR).toFixed(1) + " h" : Math.round(ms / (24 * HOUR)) + " d");
const ago = (t, now) => (t ? dur(Math.max(0, now - t)) + " ago" : "never");
const LABEL = { greenhouse: "Greenhouse", ashby: "Ashby", lever: "Lever", "lever-eu": "Lever (EU)", smartrecruiters: "SmartRecruiters", bamboohr: "BambooHR", workday: "Workday", oracle: "Oracle HCM", workable: "Workable", paylocity: "Paylocity", icims: "iCIMS" };
const label = (k) => LABEL[k] || k.charAt(0).toUpperCase() + k.slice(1);
const NOTE = {
  workday: "Workday's bot protection refuses a share of requests from any cloud host. Two slow lanes ask it, and a refused board is asked again a minute later.",
  lever: "Lever's robots.txt asks for one request a second across all its boards, so a single lane serves them.",
  smartrecruiters: "Reads only the newest 100 US postings that mention an intern, so it never closes a posting by silence.",
};
const SRC_NAME = { greenhouse: "Greenhouse", ashby: "Ashby", lever: "Lever", smartrecruiters: "SmartRecruiters", bamboohr: "BambooHR", workday: "Workday" };

let S = null, RUN = null, COV = null, lastOk = 0, failures = 0;
const painted = new Map();
function paint(id, html) { if (painted.get(id) !== html) { painted.set(id, html); $("#" + id).innerHTML = html; } }

// ---------------------------------------------------------------- charts
function spark(vals, { w = 150, h = 26 } = {}) {
  const max = Math.max(1, ...vals.map((v) => v[0])), bw = w / vals.length;
  return `<svg class="ch spark" viewBox="0 0 ${w} ${h}" role="img" aria-label="Asks per minute over the last hour, failures in red">${vals.map(([a, e], i) => {
    const ha = (a / max) * (h - 2), he = (e / max) * (h - 2);
    return `${a ? `<rect x="${(i * bw).toFixed(1)}" y="${(h - ha).toFixed(1)}" width="${Math.max(1, bw - 0.6).toFixed(1)}" height="${ha.toFixed(1)}" fill="#5c5b66"/>` : ""}${e ? `<rect x="${(i * bw).toFixed(1)}" y="${(h - he).toFixed(1)}" width="${Math.max(1, bw - 0.6).toFixed(1)}" height="${he.toFixed(1)}" fill="#ef6b73"/>` : ""}`;
  }).join("")}</svg>`;
}
// stacked columns: series = [{ name, color, values }], labels = x labels under some columns
function columns(series, labels, { h = 150, unit = "" } = {}) {
  const W = 720, n = series[0].values.length, bw = W / n;
  const totals = Array.from({ length: n }, (_, i) => series.reduce((s, x) => s + (x.values[i] || 0), 0)), max = Math.max(1, ...totals);
  const y = (v) => ((v / max) * (h - 16)).toFixed(1);
  let out = `<svg class="ch" viewBox="0 0 ${W} ${h + 14}" role="img"><line class="gl" x1="0" x2="${W}" y1="${h}" y2="${h}"/><text x="0" y="9">${num(max)}${unit}</text>`;
  for (let i = 0; i < n; i++) {
    let base = h;
    for (const s of series) {
      const v = s.values[i] || 0;
      if (!v) continue;
      base -= +y(v);
      out += `<rect x="${(i * bw + 1).toFixed(1)}" y="${base.toFixed(1)}" width="${Math.max(1, bw - 2).toFixed(1)}" height="${y(v)}" fill="${s.color}"><title>${esc(labels[i])}: ${num(v)} ${esc(s.name)}</title></rect>`;
    }
    if (labels[i] && labels[i + "x"]) out += `<text x="${i * bw}" y="${h + 11}">${esc(labels[i + "x"])}</text>`;
  }
  return out + "</svg>";
}
function line(vals, { h = 120, ref = null, refLabel = "", axis = true, floor = false } = {}) {
  // floor: scale between the smallest and largest value (for a trend of percentages), not from zero
  const lo = floor ? Math.min(...vals) - 1 : 0, W = 720, max = Math.max(1, ...vals, ref || 0) * (floor ? 1 : 1.1) - lo, x = (i) => (i / Math.max(1, vals.length - 1)) * W, y = (v) => h - ((v - lo) / max) * (h - 14);
  const pts = vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return `<svg class="ch" viewBox="0 0 ${W} ${h + 4}" role="img"><line class="gl" x1="0" x2="${W}" y1="${h}" y2="${h}"/>${axis ? `<text x="0" y="9">${dur(max)}</text>` : ""}${ref ? `<line class="rf" x1="0" x2="${W}" y1="${y(ref).toFixed(1)}" y2="${y(ref).toFixed(1)}"/><text x="${W}" y="${(y(ref) - 4).toFixed(1)}" text-anchor="end">${esc(refLabel)}</text>` : ""}<polyline points="${pts}" fill="none" stroke="#9a6bff" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
}
const hbar = (rows, { cls = "", fmt = num, of = null } = {}) => {
  const max = of ?? Math.max(1, ...rows.map((r) => r[1]));
  return `<div class="hb">${rows.map(([name, v, c, shown]) => `<span class="lb" title="${esc(name)}">${esc(name)}</span><span class="tr"><span class="fl ${c || cls}" style="width:${Math.min(100, (v / max) * 100).toFixed(1)}%"></span></span><span class="vl">${shown ?? fmt(v)}</span>`).join("")}</div>`;
};
const legend = (items) => `<div class="legend">${items.map(([c, t]) => `<span><i style="background:${c}"></i>${esc(t)}</span>`).join("")}</div>`;

const health = (p) => (!p.asked ? "idle" : (p.asked - p.ok - p.unchanged) / p.asked < 0.15 ? "ok" : (p.asked - p.ok - p.unchanged) / p.asked < 0.5 ? "warn" : "bad");
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };

// ---------------------------------------------------------------- sections
function overview() {
  const now = S.now, w = S.watch, f = S.freshness, total = w.total;
  const fresh15 = f.counts.slice(0, 3).reduce((n, c) => n + c.n, 0), rounds = S.rounds, med = median(rounds.map((r) => r.ms));
  const topKinds = Object.entries(w.byKind).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${num(n)} ${label(k)}`).join(" · ");
  const errRate = S.day.asks ? S.day.errors / S.day.asks : null;
  const cov = COV?.overall, idx = RUN?.index;
  const bill = S.cost ? 5 + S.cost.extraDollars : null;
  const kpi = (cls, title, v, sub) => `<div class="card kpi ${cls}"><h3>${title}</h3><div class="v">${v}</div><div class="s">${sub}</div></div>`;
  return `<div class="grid g4">
    ${kpi("", "Boards watched", num(total), esc(topKinds))}
    ${kpi(total && fresh15 / total > 0.9 ? "ok" : total && fresh15 / total > 0.5 ? "warn" : "", "Checked in the last 15 min", pc(total ? fresh15 / total : null), `${num(f.never)} not yet since the last restart`)}
    ${kpi(errRate > 0.5 ? "bad" : errRate > 0.25 ? "warn" : "", "Asks in 24 h", num(S.day.asks), `${pc(errRate, 1)} answered with an error`)}
    ${kpi("", "New finds, 24 h", num(S.day.finds), `${num(S.day.closed)} closed or removed`)}
    ${kpi(med > 8000 ? "warn" : "", "Round time", dur(med), `a round every ${dur(S.plan.every)}; ${num(rounds.at(-1)?.q)} boards in the last`)}
    ${kpi("", "Postings indexed", num(idx?.rows ?? null), idx ? `${num(idx.postings)} read, ${num(idx.merged)} merged as duplicates` : "refresh job has not published its numbers yet")}
    ${kpi(!cov ? "" : cov.pct >= 80 ? "ok" : cov.pct >= 65 ? "warn" : "bad", "Found vs SimplifyJobs", cov ? `${cov.pct.toFixed(0)}<small>%</small>` : "–", cov ? `${num(cov.found)} of ${num(cov.n)} active US listings · ${esc(COV.date)}` : "the daily check has not published yet")}
    ${kpi(bill > 6 ? "warn" : "", "Projected Cloudflare bill", bill == null ? "–" : `$${bill.toFixed(2)}`, bill == null ? "needs an hour of data" : `$5 plan + $${S.cost.extraDollars.toFixed(2)} over what it includes <span class="tag est">estimate</span>`)}
  </div>`;
}

function banner() {
  const msgs = [];
  if (!S.life.lastRound) msgs.push(["", "The watcher has not finished a round since it last started."]);
  else if (S.now - S.life.lastRound > 3 * MIN) msgs.push(["bad", `The watcher has not finished a round for ${dur(S.now - S.life.lastRound)}. The cron trigger restarts it every 10 minutes.`]);
  if (S.plan.capped) msgs.push(["", `Cloudflare refused the paid request size, so the watcher is using the free one until ${new Date(S.plan.cappedUntil).toLocaleTimeString()}.`]);
  else if (!S.plan.paid && S.life.lastRound) msgs.push(["", "The paid request size has not completed a round yet (it is tried again every round)."]);
  if (S.dataUpdated && S.now - S.dataUpdated > 2 * HOUR) msgs.push(["bad", `The listings were last rebuilt ${ago(S.dataUpdated, S.now)}; the refresh job should run every 7 minutes.`]);
  const b = $("#banner");
  b.hidden = !msgs.length;
  b.className = "banner" + (msgs.some((m) => m[0] === "bad") ? " bad" : "");
  b.innerHTML = msgs.map((m) => esc(m[1])).join("<br>");
}

function laneCard(l) {
  const lab = S.labels || {}, now = S.now;
  const cls = (r) => (r === "ok" ? "" : r === "nm" ? "nm" : r === "e429" ? "e429" : "err");
  const ticks = l.ring.map((t) => `<i class="${cls(t.r)}" style="height:${Math.round(25 + 75 * Math.min(1, t.ms / 2000))}%" title="${esc(lab[t.b] || t.b)} · ${t.ms} ms · ${esc({ ok: "new list read", nm: "unchanged", e429: "refused as too fast", e5xx: "server error", e4xx: "rejected", eo: "timeout or other" }[t.r] || t.r)}"></i>`).join("") || `<span class="muted">nothing asked yet</span>`;
  const busy = l.board;
  const last = l.ring.at(-1);
  const state = busy ? "ok" : last && now - last.at < 30_000 ? "ok" : "idle";
  return `<div class="lane"><div class="hd"><span class="dot ${state}"></span><b>${esc(l.name)}</b><span class="tag">${num(l.total)} asks</span></div>
    <div class="now">${busy ? `now: <em>${esc(lab[busy] || busy)}</em><br><span class="muted">${esc(busy.split(":")[0])} · ${dur(l.busyFor)}</span>` : last ? `waiting for the next round<br><span class="muted">last: ${esc(lab[last.b] || last.b)}, ${ago(last.at, now)}</span>` : "waiting for the next round"}</div>
    <div class="ticks" aria-label="Last answers, taller means slower">${ticks}</div></div>`;
}
function workers() {
  const a = S.assigned, by = { fast: [], lever: [], workday: [] };
  for (const l of S.lanes) (by[l.group] ||= []).push(l);
  const names = { fast: "Fast pool", lever: "Lever lane", workday: "Workday lanes" };
  const mixText = (g) => {
    const m = a?.[g];
    if (!m) return "no round yet";
    return `${num(m.n)} boards this round (${Object.entries(m.kinds).map(([k, n]) => `${num(n)} ${label(k)}`).join(", ") || "none"})${m.next?.length ? `. Next up: ${esc(m.next.join(", "))}` : ""}`;
  };
  const pools = ["fast", "lever", "workday"].map((g) => `<div class="pool"><h3>${names[g]}</h3><p class="meta">${mixText(g)}</p><div class="grid g4">${(by[g] || []).map(laneCard).join("") || `<span class="muted">no lanes yet</span>`}</div></div>`).join("");
  const now = S.now, run = RUN, relay = S.relay;
  const last = S.rounds.at(-1);
  const svc = `<div class="grid g3">
    <div class="card"><h3>Watcher (Cloudflare)</h3><div class="svc">
      <div class="row"><span>Last round</span><span class="num">${ago(S.life.lastRound, now)}</span></div>
      <div class="row"><span>Rounds since restart</span><span class="num">${num(S.rounds.length)} of ${num(S.life.rounds)} total</span></div>
      <div class="row"><span>Hot boards every round</span><span class="num">${num(a?.hot)}</span></div>
      <div class="row"><span>Others, rotating</span><span class="num">${num(a?.rest)} + ${num(a?.workdayBoards)} Workday</span></div>
      <div class="row"><span>Requests in the last round</span><span class="num">${num(last?.subs)} (${last?.size ?? "–"} size)</span></div>
      <div class="row"><span>Up since</span><span class="num">${ago(S.boot, now)}</span></div></div></div>
    <div class="card"><h3>Refresh job (GitHub Actions)</h3><div class="svc">
      ${run ? `<div class="row"><span>Last published</span><span class="num">${ago(run.at * 1000, now)}</span></div>
      <div class="row"><span>Mode</span><span class="num">${esc(run.mode)}</span></div>
      <div class="row"><span>Took</span><span class="num">${dur(run.seconds * 1000)}</span></div>
      <div class="row"><span>Boards read</span><span class="num">${num(Object.values(run.poll?.kinds || {}).reduce((n, k) => n + k.ok, 0))} of ${num(Object.values(run.poll?.kinds || {}).reduce((n, k) => n + k.polled, 0))} asked</span></div>
      <div class="row"><span>New / closed in the run</span><span class="num">+${num(Object.values(run.poll?.kinds || {}).reduce((n, k) => n + k.new, 0))} / −${num(Object.values(run.poll?.kinds || {}).reduce((n, k) => n + k.closed, 0))}</span></div>` : `<div class="row"><span>Not published yet</span><span class="muted">appears after the next run</span></div>`}</div></div>
    <div class="card"><h3>Relay and email</h3><div class="svc">
      <div class="row"><span>Workday relay today</span><span class="num">${num(relay.today)} requests${S.plan.paid ? " (no cap)" : ` of ${num(relay.free)}`}</span></div>
      <div class="row"><span>People with alerts on</span><span class="num">${S.mail ? num(S.mail.people) : "–"}</span></div>
      <div class="row"><span>Alert emails waiting</span><span class="num">${S.mail ? num(S.mail.queued) : "–"}</span></div>
      <div class="row"><span>Email sending</span><span class="num">${S.mail?.mail ? "on" : "off"}</span></div>
      <div class="row"><span>Alerts to you</span><span class="num">${S.alerting?.enabled ? esc(S.alerting.to) : "off"}</span></div></div></div>
  </div>`;
  return `<h2 id="h-workers">Workers</h2><p class="lede">Each box is one lane of the watcher on Cloudflare: what it is asking right now, and its last dozen answers (green read a new list, blue unchanged, amber refused as too fast, red failed; taller means slower). Fast boards share a pool, Lever has one lane because of its rate rule, and Workday has two slow ones.</p>${pools}${svc}`;
}

function platforms() {
  const rows = S.platforms.map((p) => {
    const h = health(p), boards = S.watch.byKind[p.kind] || 0, fails = p.asked - p.ok - p.unchanged;
    return `<tr><td><span class="nm"><span class="dot ${h}"></span>${esc(label(p.kind))}</span>${NOTE[p.kind] ? `<span class="note">${esc(NOTE[p.kind])}</span>` : ""}</td>
      <td>${num(boards)}</td><td>${num(p.asked)}</td><td>${pc(p.asked ? p.ok / p.asked : null)}</td><td>${pc(p.asked ? p.unchanged / p.asked : null)}</td>
      <td>${p.e429 ? num(p.e429) : "–"}</td><td>${p.e5xx + p.e4xx + p.other ? num(p.e5xx + p.e4xx + p.other) : "–"}</td>
      <td class="nw">${p.p50 ? "≤ " + dur(p.p50) : "–"}</td><td class="nw">${p.p95 ? "≤ " + dur(p.p95) : "–"}</td><td>${spark(p.spark)}</td>
      <td class="l muted">${p.lastErr ? `${ago(p.lastErr, S.now)}${p.lastErrText ? ` · ${esc(p.lastErrText)}` : ""}` : "none"}</td></tr>`;
  }).join("");
  return `<h2 id="h-platforms">Platforms</h2><p class="lede">Answers from each job-board platform over the last 10 minutes. <b>Answered</b> is a new list read; <b>unchanged</b> is a 304 that cost almost nothing. Latency is the upper bound of the histogram bucket the median and the 95th percentile fall in. The bars are asks per minute over the last hour, failures in red.</p>
    <div class="tblwrap"><table class="tbl"><thead><tr><th>Platform</th><th>Boards</th><th>Asked</th><th>Answered</th><th>Unchanged</th><th>Refused</th><th>Errors</th><th>p50</th><th>p95</th><th>Last hour</th><th class="l">Last error</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function freshness() {
  const f = S.freshness, total = S.watch.total;
  const bars = f.counts.map((c, i) => [c.label, c.n, i < 3 ? "ok" : i === 3 ? "warn" : "bad", `${num(c.n)}`]).concat([["not yet", f.never, "bad", num(f.never)]]);
  const kinds = Object.entries(f.byKind).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => [label(k), v.fresh, v.fresh / v.n > 0.9 ? "ok" : v.fresh / v.n > 0.5 ? "warn" : "bad", `${num(v.fresh)} of ${num(v.n)}`]);
  const maxK = Math.max(1, ...Object.values(f.byKind).map((v) => v.n));
  const failing = S.failing.length ? `<table class="tbl"><thead><tr><th>Employer and board</th><th>Retry in</th></tr></thead><tbody>${S.failing.slice(0, 8).map((x) => `<tr><td>${esc(x.co || x.id)}<span class="note">${esc(x.id)}</span></td><td class="nw">${dur(x.until - S.now)}</td></tr>`).join("")}</tbody></table>${S.failingCount > 8 ? `<p class="muted" style="margin:8px 0 0;font-size:12.5px">and ${num(S.failingCount - 8)} more</p>` : ""}` : `<p class="muted">No board is being held back.</p>`;
  return `<h2 id="h-freshness">How fresh the boards are</h2><p class="lede">Of ${num(total)} watched boards, how long ago each last answered. Counted from the watcher's last restart, so right after a deploy the old end fills in over a few minutes.</p>
    <div class="grid g2"><div class="card"><h3>Time since each board last answered</h3>${hbar(bars, { of: Math.max(1, total) })}</div>
    <div class="card"><h3>Answered within 15 minutes, by platform</h3>${hbar(kinds.map((k) => [k[0], k[1], k[2], k[3]]), { of: maxK })}</div></div>
    <div class="grid g2" style="margin-top:12px"><div class="card"><h3>Held back after an error (${num(S.failingCount)})</h3><div class="tblwrap">${failing}</div></div>
    <div class="card"><h3>Longest since an answer</h3>${f.oldest.length ? `<table class="tbl"><tbody>${f.oldest.map((o) => `<tr><td>${esc((S.labels || {})[o.id] || o.id)}</td><td>${dur(o.age)}</td></tr>`).join("")}</tbody></table>` : `<p class="muted">Nothing recorded yet.</p>`}</div></div>`;
}

function coverage() {
  if (!COV) return `<h2 id="h-coverage">Coverage</h2><p class="lede">The daily comparison with SimplifyJobs' list has not published yet. It runs after the daily full rebuild and reports how much of an independent list of active US internships this index contains, by platform.</p>`;
  const o = COV.overall, plat = COV.platforms || [], hist = (COV.history || []).map((h) => h[1]);
  const tone = (p) => (p >= 80 ? "ok" : p >= 60 ? "warn" : "bad");
  const lost = plat.reduce((n, p) => n + (p.n - p.found), 0);
  return `<h2 id="h-coverage">Coverage</h2><p class="lede">Against SimplifyJobs' active US internships open to bachelor's students (${esc(COV.date)}): <b>${o.pct.toFixed(0)}%</b> are in this index. This is a floor: Simplify keeps some closed postings, and the match is by text. The biggest gaps are listed by how many listings are missing.</p>
    <div class="grid g3"><div class="card"><h3>Found</h3>${hbar([["all listings", o.pct, tone(o.pct), `${o.pct.toFixed(0)}%`], ["watched live", COV.watched?.pct ?? 0, tone(COV.watched?.pct ?? 0), `${(COV.watched?.pct ?? 0).toFixed(0)}%`], ["elsewhere", COV.elsewhere?.pct ?? 0, tone(COV.elsewhere?.pct ?? 0), `${(COV.elsewhere?.pct ?? 0).toFixed(0)}%`]], { of: 100 })}
      <p class="muted" style="margin:12px 0 0;font-size:12.5px">${num(o.found)} of ${num(o.n)}. ${hist.length > 1 ? "Trend:" : ""}</p>${hist.length > 1 ? line(hist, { h: 70, axis: false, floor: true }) : ""}</div>
    <div class="card" style="grid-column: span 2"><h3>Platforms outside the live watch (${num(lost)} listings missing)</h3>
      <div class="tblwrap"><table class="tbl"><thead><tr><th>Platform</th><th>Listings</th><th>Found</th><th class="l">Share</th><th>Missing</th></tr></thead><tbody>${plat.slice(0, 14).map((p) => `<tr><td>${esc(p.platform)}</td><td>${num(p.n)}</td><td>${num(p.found)}</td><td class="l" style="min-width:150px"><span class="mini"><i class="${tone(p.pct)}" style="width:${p.pct.toFixed(0)}%"></i></span> <span class="num muted">${p.pct.toFixed(0)}%</span></td><td>${num(p.n - p.found)}</td></tr>`).join("")}</tbody></table></div></div></div>`;
}

function activity() {
  const hrs = S.hours.slice(-48), now = S.now;
  const lab = hrs.map((h) => new Date(h.h).toLocaleString("en-US", { weekday: "short", hour: "numeric" }));
  hrs.forEach((h, i) => { if (i % 8 === 0) lab[i + "x"] = new Date(h.h).toLocaleTimeString("en-US", { hour: "numeric" }); });
  const finds = columns([{ name: "new postings", color: "#9a6bff", values: hrs.map((h) => h.finds) }, { name: "closed", color: "#5c5b66", values: hrs.map((h) => h.closed) }], lab, { h: 120 });
  const asks = columns([{ name: "answered", color: "#5fcf8a", values: hrs.map((h) => h.ok) }, { name: "unchanged", color: "#3d74ff", values: hrs.map((h) => h.nm) }, { name: "errors", color: "#ef6b73", values: hrs.map((h) => h.err) }], lab, { h: 120 });
  const rounds = S.rounds, rt = line(rounds.map((r) => r.ms), { h: 110, ref: S.plan.every, refLabel: `round interval ${dur(S.plan.every)}` });
  const feed = S.recent.length ? `<ul class="feed">${S.recent.map((j) => `<li><time>${ago(j.at, now)}</time><span><a href="${esc(j.url)}" target="_blank" rel="noopener noreferrer">${esc(j.t)}</a> <span class="co">· ${esc(j.co)}${j.loc ? " · " + esc(j.loc) : ""}</span></span></li>`).join("")}</ul>` : `<p class="muted">Nothing found since the last restart.</p>`;
  return `<h2 id="h-activity">Activity</h2><p class="lede">What the watcher has been doing, hour by hour (kept 72 hours), and the newest postings it spotted before the daily build did. The first visit to a board only learns what is already there, so a restart is followed by a quiet hour.</p>
    <div class="grid g2"><div class="card"><h3>New postings found and closed, per hour</h3>${finds}${legend([["#9a6bff", "new"], ["#5c5b66", "closed"]])}</div>
    <div class="card"><h3>Asks per hour</h3>${asks}${legend([["#5fcf8a", "answered"], ["#3d74ff", "unchanged"], ["#ef6b73", "errors"]])}</div></div>
    <div class="grid g2" style="margin-top:12px"><div class="card"><h3>Round duration, last ${rounds.length}</h3>${rt}<p class="muted" style="margin:6px 0 0;font-size:12.5px">median ${dur(median(rounds.map((r) => r.ms)))}, longest ${dur(Math.max(0, ...rounds.map((r) => r.ms)))}. A round longer than the interval delays the next one.</p></div>
    <div class="card"><h3>Newest finds</h3>${feed}</div></div>`;
}

function indexSection() {
  const i = RUN?.index;
  if (!i) return `<h2 id="h-index">What is in the index</h2><p class="lede">The refresh job has not published its numbers yet.</p>`;
  const top = (o, n) => Object.entries(o || {}).sort((a, b) => b[1] - a[1]).slice(0, n);
  const focus = Object.entries(i.by_cat || {}).filter(([k]) => /quant|hardware|electrical|software|embedded/i.test(k));
  const conf = Object.entries(i.confirmed || {}).sort((a, b) => b[1].n - a[1].n);
  return `<h2 id="h-index">What is in the index</h2><p class="lede"><b>${num(i.rows)}</b> internships after merging ${num(i.merged)} duplicates of the ${num(i.postings)} postings read. ${num(i.new_24h)} were first seen in the last day.</p>
    <div class="grid g3">
      <div class="card"><h3>By field</h3>${hbar([...top(i.by_cat, 12), ...focus.filter(([k]) => !top(i.by_cat, 12).some((t) => t[0] === k))].map(([k, v]) => [k, v, focus.some((f) => f[0] === k) ? "" : "b"]))}${legend([["#9a6bff", "quant, hardware, software (always shown)"]])}</div>
      ${i.by_industry ? `<div class="card"><h3>By employer's industry</h3>${hbar(top(i.by_industry, 14))}</div>` : `<div class="card"><h3>By state</h3>${hbar(top(i.by_state, 14))}</div>`}
      <div class="card"><h3>Which platform it came from</h3>${hbar(top(i.by_src, 14))}</div>
      <div class="card"><h3>Facts the posting states</h3>${hbar(Object.entries(i.stated || {}).map(([k, v]) => [{ pay: "pay", deadline: "deadline", posted: "posted date", term: "term", visa: "visa rule", gpa: "GPA" }[k] || k, v * 100, "", pc(v)]), { of: 100 })}</div>
      <div class="card"><h3>Biggest employers</h3>${hbar((i.top_companies || []).slice(0, 14))}</div>
      <div class="card"><h3>How recently each platform's postings were confirmed open</h3>${conf.length ? `<table class="tbl"><thead><tr><th>Platform</th><th>Median</th><th>90th pct</th></tr></thead><tbody>${conf.map(([k, v]) => `<tr><td>${esc(SRC_NAME[k] || label(k))}</td><td>${dur(v.median_h * HOUR)}</td><td>${dur(v.p90_h * HOUR)}</td></tr>`).join("")}</tbody></table>` : `<p class="muted">Not published.</p>`}</div>
    </div>${i.by_industry ? `<div class="grid g3" style="margin-top:12px"><div class="card"><h3>By state</h3>${hbar(top(i.by_state, 14))}</div></div>` : ""}`;
}

function pipeline() {
  const r = RUN;
  if (!r?.poll) return `<h2 id="h-pipeline">Refresh job</h2><p class="lede">The refresh job has not published its numbers yet.</p>`;
  const rows = Object.entries(r.poll.kinds).sort((a, b) => b[1].boards - a[1].boards).map(([k, v]) => `<tr><td>${esc(label(k))}</td><td>${num(v.boards)}</td><td>${num(v.polled)}</td><td>${num(v.ok)}</td><td>${v.failed ? num(v.failed) : "–"}</td><td>${v.late ? num(v.late) : "–"}</td><td>+${num(v.new)}</td><td>−${num(v.closed)}</td></tr>`).join("");
  const errors = Object.entries(r.poll.errors || {}).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const hist = (r.history || []).slice(-48);
  const hl = hist.map((h) => new Date(h.at * 1000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }));
  return `<h2 id="h-pipeline">Refresh job</h2><p class="lede">A GitHub Actions run every 7 minutes reads boards the watcher cannot (the oversized ones, Oracle, Workable, Paylocity, iCIMS and the rest), re-checks a rotating slice of postings for closure and republishes the data. The last run was a <b>${esc(r.mode)}</b> run, ${ago(r.at * 1000, S.now)}.</p>
    <div class="grid g2"><div class="card"><h3>Last run by platform</h3><div class="tblwrap"><table class="tbl"><thead><tr><th>Platform</th><th>Boards</th><th>Asked</th><th>Read</th><th>Failed</th><th>Out of time</th><th>New</th><th>Closed</th></tr></thead><tbody>${rows}</tbody></table></div></div>
    <div class="card"><h3>Why boards failed</h3>${errors.length ? hbar(errors, { cls: "bad" }) : `<p class="muted">No failures.</p>`}
      <h3 style="margin-top:18px">Posting checks</h3><p class="soft" style="margin:0;font-size:13.5px">${num(r.verify?.asked)} postings asked about, ${num(r.verify?.closed)} found closed.</p></div></div>
    ${hist.length > 1 ? `<div class="card" style="margin-top:12px"><h3>Run time, last ${hist.length} runs</h3>${columns([{ name: "seconds", color: "#3d74ff", values: hist.map((h) => h.seconds) }], hl, { h: 80, unit: " s" })}</div>` : ""}`;
}

function cost() {
  const c = S.cost;
  const worst = S.platforms.filter((p) => p.asked >= 20 && health(p) !== "ok" && health(p) !== "idle");
  const verdict = !c ? "Not enough data yet: a projection needs about an hour of measurements."
    : c.extraDollars < 0.01 ? `At this pace nothing exceeds what the $5 plan includes (the largest is ${esc(c.lines.slice().sort((a, b) => b.share - a.share)[0].label)} at ${pc(c.lines.slice().sort((a, b) => b.share - a.share)[0].share)}). A bigger plan would not buy anything this watcher is short of.`
      : `Projected to run $${c.extraDollars.toFixed(2)} over what the plan includes. The lines in red are the ones that cross it.`;
  const SHORT = { doGbSeconds: "DO duration (GB-s)", doRequests: "DO requests", rowsWritten: "Rows written", rowsRead: "Rows read" };
  const bars = c ? c.lines.map((l) => [SHORT[l.key] || l.label, Math.min(l.share * 100, 100), l.share > 1 ? "bad" : l.share > 0.7 ? "warn" : "ok", `${pc(l.share, l.share < 0.1 ? 1 : 0)} of ${num(l.included)}`]) : [];
  return `<h2 id="h-cost">Cost and limits</h2><p class="lede"><span class="tag est">estimate</span> Measured use over the last ${c ? c.basedOnHours : "–"} hours, projected to a month, against what Workers Standard includes. Cloudflare's own usage page is the authority.</p>
    <div class="grid g2"><div class="card"><h3>Use against what the plan includes</h3>${bars.length ? hbar(bars, { of: 100 }) : `<p class="muted">Collecting.</p>`}
      <p class="muted" style="margin:12px 0 0;font-size:12.5px">A Durable Object is billed for 128 MB while it is awake, so one that never sleeps tops out at about ${num(0.128 * 30 * 86400)} GB-s a month. Time spent on the processor cannot be measured from inside a Worker and is not included here; it is billed separately by Cloudflare (30 million ms a month included).</p></div>
    <div class="card"><h3>Would a bigger plan help?</h3><p class="soft" style="margin:0 0 10px;font-size:14px">${verdict}</p>
      ${worst.length ? `<p class="soft" style="margin:0;font-size:14px">What limits freshness right now is on the platforms' side: ${worst.map((p) => `${esc(label(p.kind))} answers ${pc((p.ok + p.unchanged) / p.asked)} of asks`).join("; ")}. Paying Cloudflare more does not change what those sites allow.</p>` : `<p class="soft" style="margin:0;font-size:14px">No platform is refusing a large share of asks.</p>`}</div></div>`;
}

function incidents() {
  const rows = S.incidents.length ? S.incidents.map((x) => `<tr><td class="l">${new Date(x.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</td><td class="l">${esc(x.text)}</td><td>${x.mailed ? '<span class="tag ok">mailed</span>' : '<span class="tag">not mailed</span>'}</td></tr>`).join("") : "";
  return `<h2 id="h-incidents">Incidents</h2><p class="lede">${S.alerting?.enabled ? `Problems are emailed to <b>${esc(S.alerting.to)}</b>, at most once every 6 hours for the same problem and five a day.` : "Email alerts are off: they need the RESEND_KEY secret and ALERT_EMAIL."} Triggers: a platform failing 80% of its asks for 30 minutes, the watcher stopping for 3 minutes, no refresh for 2 hours, coverage falling 5 points, or the projected bill passing $6.</p>
    ${rows ? `<div class="card"><div class="tblwrap"><table class="tbl"><tbody>${rows}</tbody></table></div></div>` : `<div class="card"><p class="muted" style="margin:0">No incidents recorded.</p></div>`}`;
}

// ---------------------------------------------------------------- loop
function pulse() {
  const p = $("#pulse"), last = S.life.lastRound, age = S.now - last, r = S.rounds.at(-1);
  const cls = !last ? "" : age < 25_000 ? "ok" : age < 3 * MIN ? "warn" : "bad";
  p.innerHTML = `<span class="dot ${cls}"></span><span>${last ? `last round ${dur(age)} ago · ${num(r?.q)} boards in ${dur(r?.ms)}` : "starting"}</span>`;
  $("#sub").textContent = `${S.plan.paid ? "paid" : "free"} request size · refreshed ${new Date().toLocaleTimeString()}`;
}
function render() {
  banner(); pulse();
  paint("overview", overview());
  paint("workers", workers());
  paint("platforms", platforms());
  paint("freshness", freshness());
  paint("coverage", coverage());
  paint("activity", activity());
  paint("index", indexSection());
  paint("pipeline", pipeline());
  paint("cost", cost());
  paint("incidents", incidents());
}
async function tick() {
  try {
    const r = await fetch("/api/status", { cache: "no-store", credentials: "same-origin" });
    if (r.status === 401) { location.href = "/"; return; }
    if (!r.ok) throw new Error(r.status);
    const next = await r.json(), skew = Date.now() - next.now;
    next.now += skew;   // the browser's clock for ages, so a few seconds of drift never shows as "in the future"
    S = next; lastOk = Date.now(); failures = 0;
    render();
  } catch {
    if (++failures >= 2 && S) { $("#pulse").innerHTML = `<span class="dot bad"></span><span>cannot reach the server, showing ${dur(Date.now() - lastOk)} old numbers</span>`; }
  }
}
async function slow() {
  for (const [name, set] of [["stats.json", (v) => (RUN = v)], ["coverage.json", (v) => (COV = v)]]) {
    try { const r = await fetch(`/data/${name}`, { cache: "no-store" }); if (r.ok) set(await r.json()); } catch { /* shown as not published */ }
  }
  if (S) render();
}
let timer, slowTimer;
function run() { clearInterval(timer); clearInterval(slowTimer); tick(); slow(); timer = setInterval(tick, 4000); slowTimer = setInterval(slow, 60_000); }
document.addEventListener("visibilitychange", () => { if (document.hidden) { clearInterval(timer); clearInterval(slowTimer); } else run(); });
run();
