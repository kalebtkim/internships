// Search, filters and live updates for intern.kalebkim.dev. No framework, no build step.
//
// The listings arrive as columns (one array per fact), are filtered here in the browser, and
// drawn fifty rows at a time. /api/live is asked every 10 seconds for postings found since.

import { addNames, heads, joined, matcher, roleText, splitNames, wanted } from "./alerts.js";
import { countryOf } from "./places.js";
import { ROLES, rolesOf } from "./roles.js";

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const DAY = 86400, HOUR = 3600, PAGE = 50;
const now = () => Date.now() / 1000;
const num = (n) => n.toLocaleString("en-US");

// ---------------------------------------------------------------- state

const FRESH = { q: "", posted: 0, role: [], lv: [], lvOnly: false, cat: [], pay: 0, paid: false, dl: "", term: [], st: [], wp: [], cc: "US", sk: [], mj: [], el: [], gpa: 0, ty: [], co: [], sort: "new" };
let f = structuredClone(FRESH);
let meta, rows = [], all = [], shown = 0, openId = null;
const loaded = new Set();
const opened = new Map();       // details already fetched
let live = { jobs: [], closed: new Set(), asked: 0, boards: 0 };
let waiting = [];            // live postings held back until asked for, so the list does not jump

let hidden = {};
try { hidden = JSON.parse(localStorage.getItem("hidden")) || {}; } catch { /* nothing hidden yet */ }
const lastVisit = Number(localStorage.getItem("visit")) || 0;
localStorage.setItem("visit", Math.floor(now()));

// The same hash as build.py, so a live posting and its built row share an id.
function idOf(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const ch of new TextEncoder().encode(s)) { a = Math.imul(a ^ ch, 2654435761); b = Math.imul(b ^ ch, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

// ---------------------------------------------------------------- loading

async function getJSON(url, init) {
  const r = await fetch(url, { credentials: "same-origin", ...init });
  if (r.status === 401) { location.reload(); throw new Error("signed out"); }
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

// A posting dated only by day gets the hour we first saw it, when that was the same day (which ends at 8:00 UTC on the west coast).
const when = (post, seen) => !post ? seen : post % DAY === 0 && seen > post && seen < post + DAY + 8 * HOUR ? seen : post;

const UNDERGRAD = 0b11110;
const ALIAS = { swe: "software engineer", sde: "software", ee: "electrical", hw: "hardware", sw: "software", ml: "machine learning", ai: "artificial intelligence", ds: "data scien", pm: "product manag", ux: "design ux", cs: "computer science", ce: "computer engineering", ece: "computer engineering", me: "mechanical", aero: "aerospace", nyc: "new york", sf: "san francisco", la: "los angeles", dc: "district of columbia", ib: "investment bank", hr: "human resources", dv: "verification", embedded: "embedded", fw: "firmware" };

function finish(r) {
  r.at = when(r.post, r.seen);
  r.role = rolesOf(r.t);
  r.heads = heads(r.co);
  const places = r.st.map((i) => `${meta.stateCodes[i]} ${meta.states[meta.stateCodes[i]]}`).join(" ");
  r.hay = [` ${r.t} `, ` ${r.co} `, ` ${r.loc} ${places} ${["", "on-site onsite", "hybrid", "remote"][r.wp]} `, ` ${meta.cats[r.cat]} ${r.sk.map((i) => meta.skills[i]).join(" ")} ${r.mj.map((i) => meta.majors[i]).join(" ")} ${r.term.join(" ")} `]
    .map((s) => s.toLowerCase().replace(/[^\p{L}\p{N}+#.]+/gu, " "));
  return r;
}

async function loadSet(part) {
  if (loaded.has(part) || !meta.sets[part]) return;
  loaded.add(part);
  const { file, details } = meta.sets[part];
  const c = await getJSON(`/data/${file}`);
  const v = meta.vocab, out = [];
  let from = 0;
  for (let i = 0; i < c.id.length; i++) {
    out.push(finish({
      id: c.id[i], t: c.t[i], co: v.co[c.co[i]], site: meta.sites?.[c.co[i]] || "", loc: c.loc[i], st: c.st[i], cc: v.cc[c.cc[i]] || "US", wp: c.wp[i], hr: c.hr[i], post: c.post[i], seen: c.seen[i], ok: c.ok[i], dl: c.dl[i],
      lv: c.lv[i], ug: c.ug[i], cat: c.cat[i], term: c.term[i].map((x) => v.term[x]), wk: c.wk[i], gpa: c.gpa[i], fl: c.fl[i], sk: c.sk[i], mj: c.mj[i], src: v.src[c.src[i]], url: c.url[i], n: c.n[i],
      file: details, from, to: from + c.len[i] - 1,
    }));
    from += c.len[i];
  }
  rows = rows.concat(out);
}

async function details(r) {
  if (!r.file) return null;
  if (!opened.has(r.id)) opened.set(r.id, getJSON(`/data/${r.file}`, { headers: { Range: `bytes=${r.from}-${r.to}` } }).catch((e) => { opened.delete(r.id); throw e; }));
  const [snip, why, pay, places] = await opened.get(r.id);
  return { snip, why, pay, places };
}

// ---------------------------------------------------------------- words

const LV_ORDER = ["High school", "Freshman", "Sophomore", "Junior", "Senior"];
function levelText(r) {
  const ug = (r.lv & UNDERGRAD) >> 1, out = [];
  if (r.lv & 1) out.push("High school");
  if (ug === 15) out.push("Any undergrad year");
  else if (ug === 14) out.push("Sophomore and up");
  else if (ug === 12) out.push("Junior and up");
  else for (let i = 1; i <= 4; i++) if (r.lv >> i & 1) out.push(LV_ORDER[i]);
  if (!ug && r.ug) out.push("Undergrad");
  for (let i = 5; i < meta.levels.length; i++) if (r.lv >> i & 1) out.push(meta.levels[i]);
  return out.length > 4 ? `${out.slice(0, 3).join(", ")} and more` : out.join(", ");
}
const money = (n) => n >= 1000 ? `$${num(Math.round(n))}` : `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
const payText = (hr) => !hr ? "" : hr[0] === hr[1] ? `${money(hr[0])}/hr` : `${money(hr[0])} to ${money(hr[1])}/hr`;
function ago(t) {
  const s = Math.max(0, now() - t);
  if (s < 90) return "just now";
  if (s < HOUR) return `${Math.round(s / 60)} min ago`;
  if (s < DAY) return `${Math.round(s / HOUR)} hr ago`;
  if (s < 60 * DAY) { const d = Math.round(s / DAY); return d === 1 ? "yesterday" : `${d} days ago`; }
  return `${Math.round(s / (30 * DAY))} months ago`;
}
// Without a date from the employer, all that is known is a day it was already open. It may be much older.
function postedText(r) {
  if (!r.post) return `found ${ago(r.seen)}`;
  if (r.at !== r.post || r.post % DAY) return ago(r.at);
  const days = Math.floor((now() - new Date().getTimezoneOffset() * 60) / DAY) - r.post / DAY;
  return days < 1 ? "today" : ago(now() - days * DAY);
}
const dayMs = (iso) => Date.parse(`${iso}T23:59:59`) / 1000;
const dateText = (t, opts = { month: "short", day: "numeric" }) => new Date(t * 1000).toLocaleDateString("en-US", new Date(t * 1000).getFullYear() === new Date().getFullYear() ? opts : { ...opts, year: "numeric" });
function closes(r) {
  if (!r.dl) return "";
  const days = Math.floor((dayMs(r.dl) - now()) / DAY);
  return days < 0 ? "deadline passed" : days === 0 ? "closes today" : days === 1 ? "closes tomorrow" : `closes ${dateText(dayMs(r.dl))}`;
}
const has = (r, name) => r.fl >> meta.flags.indexOf(name) & 1;
const country = (() => { const n = new Intl.DisplayNames("en", { type: "region" }); return (c) => { try { return n.of(c) || c; } catch { return c; } }; })();

// ---------------------------------------------------------------- search

function parseQuery(q) {
  const terms = [];
  for (const m of q.toLowerCase().matchAll(/(-?)(?:"([^"]+)"|(\S+))/g)) {
    const text = (m[2] || m[3]).replace(/[^\p{L}\p{N}+#.]+/gu, " ").trim();
    if (text) terms.push({ not: !!m[1], any: [text, ...(m[2] ? [] : [ALIAS[text]].filter(Boolean))], exact: !!m[2] || text.length <= 2 });
  }
  return terms;
}
const WEIGHT = [10, 7, 3, 2];
function score(r, terms) {
  let total = 0;
  for (const t of terms) {
    let best = 0;
    for (let i = 0; i < 4; i++) for (const w of t.any) {
      const at = r.hay[i].indexOf(` ${w}`);
      if (at < 0) continue;
      const whole = r.hay[i][at + w.length + 1] === " ";
      if (t.exact && !whole) continue;
      best = Math.max(best, WEIGHT[i] * (whole ? 1.3 : 1) * (i === 0 && at === 0 ? 1.2 : 1));
    }
    if (t.not ? best : !best) return 0;
    total += best;
  }
  return total || 1;
}

// ---------------------------------------------------------------- filters

const DL = { week: ["In the next 7 days", 7], two: ["In the next 14 days", 14], month: ["In the next 30 days", 30], has: ["States a deadline", 0], rolling: ["Rolling, no deadline", 0] };
const POSTED = [[0, "Any time"], [HOUR, "1 hour"], [6 * HOUR, "6 hours"], [DAY, "24 hours"], [3 * DAY, "3 days"], [7 * DAY, "7 days"], [30 * DAY, "30 days"]];
const PLACE = { 3: "Remote", 2: "Hybrid", 1: "On-site" };
const RULES = {
  visa: ["Hide jobs that won't sponsor a visa", (r) => !has(r, "visa_no")],
  sponsor: ["Only jobs that say they sponsor", (r) => has(r, "visa_yes")],
  citizen: ["Hide jobs for US citizens only", (r) => !has(r, "citizen")],
  person: ["Hide jobs limited to citizens and green cards (ITAR)", (r) => !has(r, "citizen") && !has(r, "us_person")],
  clear: ["Hide jobs that need a security clearance", (r) => !has(r, "clearance")],
};
const TYPES = {
  part: ["Part-time", (r) => has(r, "part_time")], full: ["Full-time hours", (r) => has(r, "full_time")],
  housing: ["Housing or relocation help", (r) => has(r, "housing")], ret: ["Mentions a full-time offer after", (r) => has(r, "return_offer")],
  cc: ["Open to community college", (r) => has(r, "community_college")], short: ["12 weeks or less", (r) => r.wk && r.wk <= 12], long: ["Longer than 12 weeks", (r) => r.wk > 12],
  unpaid: ["Unpaid or for credit", (r) => has(r, "unpaid")],
};
const any = (list, test) => !list.length || list.some(test);

// Every test but the search. A row that fails exactly one still counts toward that filter's numbers,
// which is what lets each option say how many jobs picking it would show.
function tests() {
  const t = now(), mask = f.lv.reduce((m, i) => m | 1 << i, 0), wantsUg = mask & UNDERGRAD;
  return {
    posted: (r) => !f.posted || !!r.post && t - r.at <= f.posted,
    lv: (r) => !mask || !!(r.lv & mask) || (!f.lvOnly && ((wantsUg && r.ug) || (!r.lv && !r.ug))),
    cat: (r) => any(f.cat, (c) => r.cat === c),
    role: (r) => any(f.role, (x) => r.role.includes(x)),
    pay: (r) => (!f.pay || (r.hr && r.hr[1] >= f.pay)) && (!f.paid || !!r.hr),
    dl: (r) => !f.dl || (f.dl === "has" ? !!r.dl : f.dl === "rolling" ? !!has(r, "rolling") : r.dl && dayMs(r.dl) >= t && dayMs(r.dl) - t < DL[f.dl][1] * DAY),
    term: (r) => any(f.term, (x) => r.term.includes(x)),
    st: (r) => any(f.st, (x) => r.st.includes(x)),
    wp: (r) => any(f.wp, (x) => r.wp === x),
    cc: (r) => f.cc === "all" || r.cc === f.cc,
    sk: (r) => any(f.sk, (x) => r.sk.includes(x)),
    mj: (r) => any(f.mj, (x) => r.mj.includes(x)),
    el: (r) => f.el.every((x) => RULES[x][1](r)) && (!f.gpa || !r.gpa || r.gpa <= f.gpa),
    ty: (r) => any(f.ty, (x) => TYPES[x][1](r)),
    co: (r) => any(f.co, (x) => r.co === x),
  };
}

const FACETS = { role: (r) => r.role, cat: (r) => [r.cat], lv: (r) => meta.levels.map((_, i) => i).filter((i) => r.lv >> i & 1), term: (r) => r.term, st: (r) => r.st, wp: (r) => [r.wp], sk: (r) => r.sk, mj: (r) => r.mj, ty: (r) => Object.keys(TYPES).filter((k) => TYPES[k][1](r)), co: (r) => [r.co] };
let counts = {};

function run() {
  const terms = parseQuery(f.q), T = Object.entries(tests());
  counts = Object.fromEntries(Object.keys(FACETS).map((k) => [k, new Map()]));
  all = [];
  const add = (k, r) => { for (const v of FACETS[k](r)) counts[k].set(v, (counts[k].get(v) || 0) + 1); };
  for (const r of rows) {
    if (hidden[r.id] || live.closed.has(r.id)) continue;
    r.s = terms.length ? score(r, terms) : 1;
    if (!r.s) continue;
    let failed = null, bad = 0;
    for (const [k, test] of T) if (!test(r)) { failed = k; if (++bad > 1) break; }
    if (bad > 1) continue;
    if (bad) { if (FACETS[failed]) add(failed, r); continue; }
    all.push(r);
    for (const k in FACETS) add(k, r);
  }
  const by = { new: (a, b) => b.at - a.at, match: (a, b) => b.s - a.s || b.at - a.at, pay: (a, b) => (b.hr ? b.hr[1] : -1) - (a.hr ? a.hr[1] : -1) || b.at - a.at, company: (a, b) => a.co.localeCompare(b.co) || b.at - a.at,
    deadline: (a, b) => (a.dl && dayMs(a.dl) > now() ? dayMs(a.dl) : Infinity) - (b.dl && dayMs(b.dl) > now() ? dayMs(b.dl) : Infinity) || b.at - a.at };
  all.sort(by[f.sort]);
}

// ---------------------------------------------------------------- the filter rail

// One color per option. The dropdown, the chips and the tags on every row all take it from here.
const C = { hw: "#f5a15b", low: "#74b6f5", algo: "#b9a0f7", sec: "#5fd1c1", good: "#7fd08c", mid: "#e9d160", bad: "#f47d79", pink: "#ef93c3", none: "#9c9a94", plain: "#cfccc2" };
const CAT_COLOR = [["hw", /Hardware|Robotics|Mechanical|Aerospace|Other engineering/], ["low", /Software|IT &/], ["algo", /AI,|Quant|Science/], ["bad", /Security|Legal/], ["good", /Finance|Consulting|Real estate|Agriculture|Energy/], ["mid", /Civil|Supply|Product/], ["pink", /Marketing|Media|Design|Sales|People|Hospitality/], ["sec", /Health|Education|Policy/]];
const LV_COLOR = ["mid", "good", "sec", "low", "algo", "pink", "bad", "hw", "plain", "good"];
const COLOR = {
  posted: () => C.bad, role: (k) => C[ROLES[k][2]], lv: (i) => C[LV_COLOR[i]], cat: (i) => C[CAT_COLOR.find(([, re]) => re.test(meta.cats[i]))?.[0] || "none"], pay: () => C.good, dl: () => C.mid,
  term: (t) => ({ Summer: C.mid, Fall: C.hw, Winter: C.low, Spring: C.good })[t.split(" ")[0]] || C.none, wp: (v) => ({ 3: C.sec, 2: C.algo, 1: C.none })[v], st: () => C.plain, cc: () => C.plain,
  sk: () => C.low, mj: () => C.algo, el: () => C.bad, ty: (v) => v === "unpaid" ? C.bad : C.pink, co: () => C.plain, sort: () => C.plain,
};
const color = (k, v) => COLOR[k](v);

const lookFor = {};  // text typed into a menu's own search box
const more = new Set();

const line = (k, v, name, n, on, one) => `<label class="opt${n === 0 && !on ? " zero" : ""}" style="--c:${color(k, v)}"><input type="${one ? "radio" : "checkbox"}"${one ? ` name="r-${k}"` : ""} data-k="${k}" value="${esc(v)}"${on ? " checked" : ""}><i class="mark"></i><span class="opt-t">${esc(name)}</span>${n === undefined ? "" : `<span class="opt-n">${num(n)}</span>`}</label>`;
const findBox = (k, find) => find ? `<input class="mini" type="search" data-find="${k}" value="${esc(lookFor[k] || "")}" placeholder="${find}" aria-label="${find}">` : "";
function options(k, list, { limit = 9, find = "", one = false } = {}) {
  const c = counts[k], want = (lookFor[k] || "").toLowerCase();
  let every = list.map(([v, name]) => ({ v, name, n: c ? c.get(v) || 0 : undefined, on: one ? f[k] === v : f[k].includes(v) }));
  if (want) every = every.filter((o) => o.name.toLowerCase().includes(want));
  const cut = !want && !more.has(k) && every.length > limit + 2 ? every.filter((o, i) => i < limit || o.on) : every.slice(0, 200);
  return findBox(k, find) + (cut.map((o) => line(k, o.v, o.name, o.n, o.on, one)).join("") || `<p class="hint">Nothing matches.</p>`) +
    (cut.length < every.length && !want && !more.has(k) ? `<button type="button" class="link" data-more="${k}">Show all ${num(every.length)}</button>` : "");
}
const byCount = (k) => (a, b) => (counts[k].get(b[0]) || 0) - (counts[k].get(a[0]) || 0);
const sorted = (k, names) => names.map((n, i) => [i, n]).sort(byCount(k));
const flip = (k, name) => `<label class="opt" style="--c:${C.plain}"><input type="checkbox" data-bool="${k}"${f[k] ? " checked" : ""}><span class="opt-t">${name}</span></label>`;

const SORTS = [["new", "Newest"], ["match", "Best match"], ["deadline", "Closing soonest"], ["pay", "Highest pay"], ["company", "Company A to Z"]];
const MENUS = [
  ["posted", "Posted", "Posted in the last", ["posted"], () => options("posted", POSTED, { limit: 20, one: true })],
  ["role", "Role", "Role", ["role"], () => options("role", Object.entries(ROLES).map(([k, [n]]) => [k, n]), { limit: 11, find: "Find a role" })],
  ["lv", "Year", "Your year right now", ["lv", "lvOnly"], () => options("lv", meta.levels.map((n, i) => [i, n]), { limit: 20 }) + flip("lvOnly", "Hide jobs that don't name a year")],
  ["cat", "Field", "Field", ["cat"], () => options("cat", sorted("cat", meta.cats), { limit: 10, find: "Find a field" })],
  ["pay", "Pay", "Pay", ["pay", "paid"], () => `<div class="field"><label for="pay">At least $</label><input id="pay" type="number" min="0" max="200" step="1" inputmode="numeric" data-num="pay" value="${f.pay || ""}" placeholder="0"><span>an hour</span></div>` + flip("paid", "Only jobs that state their pay")],
  ["dl", "Deadline", "Application deadline", ["dl"], () => options("dl", [["", "Any"], ...Object.entries(DL).map(([v, [n]]) => [v, n])], { limit: 20, one: true })],
  ["term", "Season", "Season", ["term"], () => options("term", termList(), { limit: 8 })],
  ["st", "Place", "Place", ["wp", "st", "cc"], () => options("wp", [[3, "Remote"], [2, "Hybrid"], [1, "On-site"]]) + (f.cc === "US" || f.cc === "all" ? `<p class="part">State</p>` + options("st", sorted("st", meta.stateCodes.map((c) => meta.states[c])), { limit: 6, find: "Find a state" }) : "") + `<p class="part">Country</p>` + options("cc", countryList(), { limit: 4, find: "Find a country", one: true })],
  ["sk", "Skills", "Skills", ["sk"], () => options("sk", sorted("sk", meta.skills), { limit: 9, find: "Find a skill" })],
  ["mj", "Major", "Major", ["mj"], () => options("mj", sorted("mj", meta.majors), { limit: 9, find: "Find a major" })],
  ["el", "Requirements", "Leave out jobs you can't take", ["el", "gpa"], () => Object.entries(RULES).map(([v, [n]]) => line("el", v, n, undefined, f.el.includes(v))).join("") + `<div class="field"><label for="gpa">My GPA</label><input id="gpa" type="number" min="0" max="4" step="0.1" inputmode="decimal" data-num="gpa" value="${f.gpa || ""}" placeholder="any"></div><p class="hint">Hides jobs that ask for a higher GPA.</p>`],
  ["ty", "Extras", "Hours and extras", ["ty"], () => options("ty", Object.entries(TYPES).map(([v, [n]]) => [v, n]), { limit: 20 })],
  ["co", "Company", "Company", ["co"], () => options("co", [...new Set([...f.co, ...counts.co.keys()])].map((c) => [c, c]).sort(byCount("co")), { limit: 8, find: "Find a company" })],
  ["sort", "Sort", "Sort by", [], () => options("sort", SORTS, { limit: 20, one: true })],
];
const SEASONS = ["Winter", "Spring", "Summer", "Fall"];
const termKey = (t) => { const [s, y] = t.split(" "); return +y * 4 + SEASONS.indexOf(s); };
const termList = () => [...new Set([...counts.term.keys(), ...f.term])].sort((a, b) => termKey(a) - termKey(b)).map((t) => [t, t]);
const countryList = () => [["US", "United States"], ["all", "Everywhere"], ...meta.vocab.cc.filter((c) => c && c !== "US").map((c) => [c, country(c)]).sort((a, b) => a[1].localeCompare(b[1]))];
const changedPart = (p) => JSON.stringify(f[p]) !== JSON.stringify(FRESH[p]);

function makeMenus() {
  for (const [k, label, title] of MENUS) {
    $("#filters").insertAdjacentHTML("beforeend", `<button type="button" class="pick" id="b-${k}" popovertarget="m-${k}"><span>${label}</span><span class="pick-marks"></span></button><div class="menu" id="m-${k}" popover role="group" aria-label="${title}"></div>`);
    const b = $(`#b-${k}`), m = $(`#m-${k}`);
    const place = () => { const r = b.getBoundingClientRect(); m.style.setProperty("--x", `${Math.max(12, Math.min(r.left, document.documentElement.clientWidth - 312))}px`); m.style.setProperty("--y", `${r.bottom + 6}px`); m.style.setProperty("--h", `${innerHeight - r.bottom - 18}px`); };
    m.addEventListener("beforetoggle", (e) => {
      if (e.newState === "open") { drawMenu(k); place(); }
      window[e.newState === "open" ? "addEventListener" : "removeEventListener"]("scroll", place, { passive: true });
      window[e.newState === "open" ? "addEventListener" : "removeEventListener"]("resize", place);
    });
    m.addEventListener("toggle", (e) => { if (e.newState === "open" && matchMedia("(hover: hover)").matches) $("input", m)?.focus({ preventScroll: true }); });
    m.addEventListener("keydown", (e) => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (!step || e.target.type === "number") return;
      e.preventDefault();
      const all = [...m.querySelectorAll("input")];
      all[(all.indexOf(document.activeElement) + step + all.length) % all.length]?.focus();
    });
  }
}
function drawMenu(k) {
  const [, , title, parts, body] = MENUS.find((x) => x[0] === k), m = $(`#m-${k}`), a = document.activeElement, top = m.scrollTop;
  const back = !m.contains(a) ? "" : a.id ? `#${a.id}` : a.dataset.find ? `[data-find="${a.dataset.find}"]` : a.dataset.k ? `[data-k="${a.dataset.k}"][value="${CSS.escape(a.value)}"]` : a.dataset.bool ? `[data-bool="${a.dataset.bool}"]` : ".opt input";
  const at = a?.dataset?.find ? a.selectionStart : null;
  m.innerHTML = `<div class="menu-h"><span>${title}</span>${parts.some(changedPart) ? `<button type="button" data-none="${k}">Clear</button>` : ""}</div>${body()}`;
  m.scrollTop = top;
  if (back) { const el = $(back, m); el?.focus({ preventScroll: true }); if (at !== null) el?.setSelectionRange(at, at); }
}
function drawFilters() {
  for (const [k, label, title, parts] of MENUS) {
    const b = $(`#b-${k}`), used = parts.filter(changedPart);
    if (k === "sort") b.firstChild.textContent = `Sort: ${SORTS.find((x) => x[0] === f.sort)[1]}`;
    b.classList.toggle("on", used.length > 0);
    b.lastChild.innerHTML = used.flatMap((p) => Array.isArray(f[p]) ? f[p].slice(0, 4).map((v) => color(p, v)) : [COLOR[p] ? color(p, f[p]) : C.plain]).slice(0, 4).map((c) => `<i class="mark" style="--c:${c}"></i>`).join("");
    b.setAttribute("aria-label", k === "sort" ? b.firstChild.textContent : `${title}${used.length ? ", in use" : ""}`);
    if ($(`#m-${k}`).matches(":popover-open")) drawMenu(k);
  }
  $("#list").dataset.on = MENUS.flatMap((m) => m[3]).filter(changedPart).join(" ");
}

// ---------------------------------------------------------------- chips and address bar

function chipList() {
  const c = [], drop = (k, v) => ({ k, v });
  if (f.posted) c.push([`Last ${POSTED.find((p) => p[0] === f.posted)?.[1]}`, drop("posted")]);
  f.role.forEach((k) => c.push([ROLES[k][0], drop("role", k)]));
  f.lv.forEach((i) => c.push([meta.levels[i], drop("lv", i)]));
  if (f.lvOnly) c.push(["Names a year", drop("lvOnly")]);
  f.cat.forEach((i) => c.push([meta.cats[i], drop("cat", i)]));
  if (f.pay) c.push([`$${f.pay}/hr or more`, drop("pay")]);
  if (f.paid) c.push(["States pay", drop("paid")]);
  if (f.dl) c.push([`Deadline: ${DL[f.dl][0].toLowerCase()}`, drop("dl")]);
  f.term.forEach((t) => c.push([t, drop("term", t)]));
  if (f.cc !== "US") c.push([f.cc === "all" ? "Everywhere" : country(f.cc), drop("cc")]);
  f.wp.forEach((v) => c.push([PLACE[v], drop("wp", v)]));
  f.st.forEach((i) => c.push([meta.states[meta.stateCodes[i]], drop("st", i)]));
  f.sk.forEach((i) => c.push([meta.skills[i], drop("sk", i)]));
  f.mj.forEach((i) => c.push([meta.majors[i], drop("mj", i)]));
  f.el.forEach((v) => c.push([RULES[v][0], drop("el", v)]));
  if (f.gpa) c.push([`GPA ${f.gpa}`, drop("gpa")]);
  f.ty.forEach((v) => c.push([TYPES[v][0], drop("ty", v)]));
  f.co.forEach((v) => c.push([v, drop("co", v)]));
  return c;
}

// Names, not positions, go in the address, so a saved link survives a change to the lists.
const NAMES = { lv: () => meta.levels, cat: () => meta.cats, st: () => meta.stateCodes, sk: () => meta.skills, mj: () => meta.majors };
function toHash() {
  const p = new URLSearchParams();
  for (const k in FRESH) {
    const v = f[k];
    if (JSON.stringify(v) === JSON.stringify(FRESH[k])) continue;
    if (Array.isArray(v)) v.forEach((x) => p.append(k, NAMES[k] ? NAMES[k]()[x] : x)); else p.set(k, v === true ? 1 : v);
  }
  const h = p.toString();
  history.replaceState(null, "", h ? `#${h}` : location.pathname);
}
function fromHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  f = structuredClone(FRESH);
  for (const k in FRESH) {
    if (!p.has(k)) continue;
    const d = FRESH[k], all = p.getAll(k);
    if (Array.isArray(d)) f[k] = all.map((x) => NAMES[k] ? NAMES[k]().indexOf(x) : k === "wp" ? +x : x).filter((x) => x !== -1 && (k !== "el" || RULES[x]) && (k !== "role" || ROLES[x]) && (k !== "ty" || TYPES[x]) && (k !== "wp" || PLACE[x]));
    else if (typeof d === "boolean") f[k] = true;
    else if (typeof d === "number") f[k] = Math.max(0, Number(all[0]) || 0);
    else f[k] = all[0];
  }
  if (!DL[f.dl]) f.dl = "";
  if (!["new", "match", "deadline", "pay", "company"].includes(f.sort)) f.sort = "new";
  if (!POSTED.some((x) => x[0] === f.posted)) f.posted = 0;
}

// ---------------------------------------------------------------- rows

function lit(text, terms) {
  let s = esc(text);
  for (const t of terms) if (!t.not) for (const w of t.any) if (w.length > 1) {
    const re = new RegExp(`(^|[^\\p{L}\\p{N}&;])(${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "[^\\p{L}\\p{N}<]+")})(?![^<]*>)`, "iu");
    s = s.replace(re, "$1<mark>$2</mark>");
  }
  return s;
}

// "Austin, TX, US, 78701" says no more than "Austin, TX" on a list that is about the US unless told otherwise.
const placeText = (loc) => loc.replace(/,\s*\d{5}(?:-\d{4})?$/, "").replace(/(?:,\s*|\s+-\s+)(?:USA?|United States(?: of America)?)$/, "") || loc;

const letterOf = (name) => esc((name.match(/[\p{L}\p{N}]/u)?.[0] || "?").toUpperCase());
const logo = (r) => `<span class="logo" aria-hidden="true">${letterOf(r.co)}${r.site ? `<img src="/logo/${esc(r.site)}" alt="" loading="lazy" decoding="async">` : ""}</span>`;
// Icons come as they are: tiny, or white on nothing. Each is looked at once and gets a tile that suits it.
const tiles = new Map();
function tileFor(img) {
  const c = Object.assign(document.createElement("canvas"), { width: 16, height: 16 }), g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0, 16, 16);
  const d = g.getImageData(0, 0, 16, 16).data;
  let light = 0, solid = 0, least = 255, most = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; solid++; if (l > 200) light++; least = Math.min(least, l); most = Math.max(most, l); }
  if (solid < 6 || (solid > 235 && most - least < 12)) return "";   // an empty picture
  return `ok${img.naturalWidth < 24 ? " tiny" : ""}${solid > 235 ? " full" : light > solid * 0.8 ? " dark" : ""}`;
}
$("#list").addEventListener("load", (e) => {
  const img = e.target;
  if (!img.closest?.(".logo")) return;
  if (!tiles.has(img.src)) tiles.set(img.src, tileFor(img));
  if (tiles.get(img.src)) img.className = tiles.get(img.src); else img.remove();
}, true);
$("#list").addEventListener("error", (e) => { if (e.target.closest?.(".logo")) e.target.remove(); }, true);  // the letter behind it shows

function rowHTML(r, terms) {
  const c = closes(r), days = r.dl ? (dayMs(r.dl) - now()) / DAY : 99, shut = r.shut || live.closed.has(r.id);
  const tagOf = (k, c, text) => text ? `<span class="tag t-${k}" style="--c:${c}"><i class="mark"></i>${esc(text)}</span>` : "";
  const top = [...Array(meta.levels.length).keys()].filter((i) => r.lv >> i & 1);
  const facts = [
    tagOf("cat", color("cat", r.cat), meta.cats[r.cat]),
    tagOf("lv", top.length ? color("lv", f.lv.find((i) => top.includes(i)) ?? top[0]) : C.none, levelText(r)),
    r.hr ? tagOf("pay", C.good, payText(r.hr)) : has(r, "unpaid") ? tagOf("pay", C.bad, "Unpaid") : "",
    ...r.term.slice(0, 2).map((t) => tagOf("term", color("term", t), t)),
    r.wp > 1 ? tagOf("wp", color("wp", r.wp), PLACE[r.wp]) : "",
    tagOf("el", C.bad, has(r, "citizen") ? "US citizens only" : has(r, "us_person") ? "US persons only" : ""),
    has(r, "visa_no") && !has(r, "citizen") ? tagOf("el", C.bad, "No visa sponsorship") : "",
    has(r, "clearance") ? tagOf("el", C.bad, "Clearance") : "",
    r.gpa ? tagOf("gpa", C.hw, `${r.gpa.toFixed(1)} GPA`) : "",
    ...f.sk.filter((i) => r.sk.includes(i)).map((i) => tagOf("sk", C.low, meta.skills[i])),
  ].filter(Boolean).join("");
  const note = shut ? `<span class="note bad">Closed</span>` : r.fresh ? `<span class="note">Just found</span>` : lastVisit && r.seen > lastVisit ? `<span class="note">New to you</span>` : "";
  const open = openId === r.id;
  return `<li class="job${shut ? " shut" : ""}" data-id="${r.id}">
<button type="button" class="row" aria-expanded="${open}">${logo(r)}<span class="ttl"><span>${lit(r.t, terms)}</span>${note}</span><span class="when${r.post && now() - r.at < DAY ? " new" : ""}">${postedText(r)}</span>
<span class="sub"><b>${lit(r.co, terms)}</b>${r.loc ? `<span class="place">${lit(placeText(r.loc), terms)}</span>` : ""}${r.n > 1 ? ` and ${num(r.n - 1)} more` : ""}</span><span class="end${days >= 0 && days < 7 ? " soon" : ""}">${c}</span>
${facts ? `<span class="facts">${facts}</span>` : ""}</button>${open ? `<div class="fold"><div class="body"></div></div>` : ""}</li>`;
}

function draw(reset = true) {
  const terms = parseQuery(f.q);
  if (reset) { shown = 0; $("#list").innerHTML = ""; }
  const next = all.slice(shown, shown + PAGE);
  $("#list").insertAdjacentHTML("beforeend", next.map((r) => rowHTML(r, terms)).join(""));
  shown += next.length;
  if (openId && reset) { const li = $(`[data-id="${openId}"]`); if (li) fill(li, byId(openId)); else openId = null; }
}
const byId = (id) => all.find((r) => r.id === id) || rows.find((r) => r.id === id);

function show() {
  run();
  drawFilters();
  draw();
  const chips = chipList();
  $("#chips").innerHTML = chips.map(([n, d]) => `<button type="button" class="chip" data-drop="${d.k}" data-v="${esc(d.v ?? "")}" style="--c:${COLOR[d.k] ? color(d.k, d.v ?? f[d.k]) : C.plain}" aria-label="Remove ${esc(n)}"><i class="mark"></i>${esc(n)}</button>`).join("");
  $("#clear").hidden = !(chips.length || f.q);
  const places = all.reduce((n, r) => n + (r.n || 1), 0);
  $("#count").textContent = `${num(all.length)} internship${all.length === 1 ? "" : "s"}${places > all.length ? ` in ${num(places)} places` : ""}`;
  $("#more").innerHTML = all.length ? "" : `<div class="empty">No internships match all of that.<br><button type="button" class="btn" data-clear>Clear all filters</button></div>`;
  drawAlertList();
  toHash();
}
// ---------------------------------------------------------------- one posting, unfolded

function hide(r) {
  hidden[r.id] = 1;
  try { localStorage.setItem("hidden", JSON.stringify(hidden)); } catch { /* private window: hidden for this visit only */ }
}

async function fill(li, r) {
  const box = $(".body", li);
  if (!box || !r) return;
  const spec = (name, value, wide) => value ? `<div${wide ? ` class="wide"` : ""}><dt>${name}</dt><dd>${value}</dd></div>` : "";
  const paint = (d) => {
    const per = d?.pay ? `${money(d.pay[0])}${d.pay[1] !== d.pay[0] ? ` to ${money(d.pay[1])}` : ""} per ${d.pay[2]}${d.pay[3] === "USD" ? "" : ` (${esc(d.pay[3])})`}` : "";
    const visa = [has(r, "visa_no") && "Will not sponsor a visa", has(r, "visa_yes") && "Says it sponsors visas", has(r, "citizen") && "US citizens only", has(r, "us_person") && "US citizens and permanent residents only", has(r, "clearance") && "Mentions a security clearance"].filter(Boolean).join("<br>");
    const extras = [has(r, "part_time") && "Part-time", has(r, "full_time") && "Full-time hours", r.wk && `About ${r.wk} weeks`, has(r, "housing") && "Housing or relocation help", has(r, "return_offer") && "Mentions a full-time offer after", has(r, "community_college") && "Open to community college", has(r, "rolling") && "Reviewed on a rolling basis"].filter(Boolean).join("<br>");
    box.innerHTML = `${d?.snip ? `<p class="snip">${esc(d.snip)}</p>` : !r.file && !r.shut ? `<p class="snip">Found minutes ago. Pay, class year and deadline appear here once the posting has been read, usually within 20 minutes.</p>` : ""}
<div class="acts"><a class="btn go" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">Open the posting</a>
<button type="button" class="btn" data-act="alert">Email me about ${esc(r.co)}</button>
<button type="button" class="btn" data-act="hidden">Hide</button><span class="check" role="status"></span></div>
<dl class="spec">
${spec("Who can apply", `${esc(levelText(r)) || "The posting doesn't say"}${d?.why ? `<span class="quote">From the posting: ${esc(d.why)}</span>` : ""}`, !!d?.why)}
${spec("Pay", per || (has(r, "unpaid") ? "Unpaid or for credit" : "Not stated"))}
${spec("Deadline", r.dl ? dateText(dayMs(r.dl), { weekday: "short", month: "short", day: "numeric" }) : has(r, "rolling") ? "Rolling" : "Not stated")}
${spec("Posted", r.post ? (r.post % DAY ? new Date(r.post * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : dateText(r.post + DAY / 2)) : `The employer gives no date<span class="quote">It was already open ${dateText(r.seen)} and may be older</span>`)}
${spec("Last confirmed open", r.ok ? ago(r.ok) : "")}
${spec("Season", esc(r.term.join(", ")))}
${spec("Field", esc(meta.cats[r.cat]))}
${spec("Minimum GPA", r.gpa ? r.gpa.toFixed(1) : "")}
${spec("Work authorization", visa)}
${spec("Hours and extras", extras)}
${spec("Skills", esc(r.sk.map((i) => meta.skills[i]).join(", ")), r.sk.length > 6)}
${spec("Majors named", esc(r.mj.map((i) => meta.majors[i]).join(", ")), r.mj.length > 4)}
${d?.places ? spec(`Places (${num(r.n)})`, `<ul class="places">${d.places.map(([l, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(l || "Place not given")}</a></li>`).join("")}</ul>${r.n > d.places.length ? `<span class="quote">and ${num(r.n - d.places.length)} more</span>` : ""}`, true) : ""}
</dl>`;
  };
  paint(null);
  const asked = checkOpen(li, r);
  try { const d = await details(r); if (openId === r.id && d) { const note = $(".check", box), was = [note.className, note.textContent]; paint(d); [$(".check", box).className, $(".check", box).textContent] = was; } } catch { /* the row itself already shows the main facts */ }
  await asked;
}

const checked = new Map();
async function checkOpen(li, r) {
  const say = (cls, text) => { const el = $(".check", li); if (el && openId === r.id) { el.className = `check ${cls}`; el.textContent = text; } };
  if (r.shut) return say("no", "This posting has closed.");
  let open = checked.get(r.id);
  if (open === undefined) {
    say("", "Checking if it's still open");
    try { ({ open } = await getJSON(`/api/check?u=${encodeURIComponent(r.url)}`)); } catch { open = null; }
    checked.set(r.id, open);
  }
  if (open) say("yes", "Checked just now: still open");
  else if (open === false) { say("no", "Checked just now: this has closed"); r.shut = true; li.classList.add("shut"); }
  else say("", r.ok ? `Last confirmed open ${ago(r.ok)}` : "");
}

// ---------------------------------------------------------------- email alerts

let me = { on: false, mail: false, user: null };
const send = (method, url, body = {}) => getJSON(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const dialog = $("#alerts");
const WANTED = "alert-company";   // the company someone was asking about when they had to sign in first

async function account() {
  const at = location.hash.match(/^#(?:signin=(\w+)|alerts)$/);
  if (at) history.replaceState(null, "", location.pathname);
  try { me = await getJSON("/api/me"); } catch { /* the list works the same without it */ }
  if (at) openAlerts(sessionStorage.getItem(WANTED) || "", at[1] === "failed" ? "Google sign-in didn't finish. Try again." : "");
}

let picked = [];   // companies chosen for the alert being written
function openAlerts(co = "", message = "") {
  const u = me.user;
  picked = co ? [co] : [];
  sessionStorage.removeItem(WANTED);
  dialog.innerHTML = `<div class="dlg-h"><h2>Email alerts</h2><button type="button" class="link" data-do="close">Close</button></div>
${u ? `<p>Get an email when a role opens, at the companies you pick or anywhere. About 1,400 companies are checked every few minutes, and the rest once a day.</p>
<form class="add">
<label>Role<select name="role"><option value="">Any role</option>${Object.entries(ROLES).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join("")}</select></label>
<div><label for="co">Companies</label><div class="tokens"><span id="picked"></span><input id="co" name="co" list="companies" autocomplete="off" placeholder="Any company"></div></div><datalist id="companies"></datalist>
<button class="btn go">Add alert</button></form>
<p class="hint">Add as many companies as you like. You can paste a whole list.</p>
<p class="check" role="status">${esc(message)}</p>
<ul class="mine" id="mine"></ul>
<label class="opt" style="--c:${C.good}"><input type="checkbox" name="live"${u.live ? " checked" : ""}><span class="opt-t">Send emails to ${esc(u.email)}</span></label>
<label class="opt" style="--c:${C.good}"><input type="checkbox" name="us"${u.us ? " checked" : ""}><span class="opt-t">Only jobs in the US</span></label>
${me.mail ? "" : `<p class="hint">Email sending isn't switched on for this site yet. Your alerts are kept for when it is.</p>`}
<p class="dlg-f"><button type="button" class="link" data-do="out">Disconnect</button><button type="button" class="link" data-do="forget">Delete my alerts</button></p>`
    : `<p>Connect your Gmail and get an email when ${co ? `<b>${esc(co)}</b> posts an internship` : "a role you want opens, at the companies you pick or anywhere"}. The email has the link, place, pay, deadline and who can apply.</p>
${me.on ? `<div class="acts"><a class="btn go" href="/auth/google">Connect Gmail</a></div><p class="hint">The site sees your name and address. It can't read your mail. <a href="/privacy">Privacy</a></p>` : `<p class="hint">Alerts aren't switched on for this site yet.</p>`}
<p class="check no" role="status">${esc(message)}</p>`}`;
  if (!u && co) sessionStorage.setItem(WANTED, co);
  if (u) pick([]);
  if (!dialog.open) dialog.showModal();
  drawAlertList();
  $(co ? '[name="role"]' : "#co, .acts a", dialog)?.focus();
}

const openNow = (a) => { const fits = matcher(a); return rows.filter((r) => (!me.user.us || r.cc === "US") && fits(r)); };
const tag = (name, data) => `<button type="button" class="token${unknown(name) ? " odd" : ""}" ${data} aria-label="Remove ${esc(name)}">${esc(name)}</button>`;
const SOME = 12, unfolded = new Set();   // rows show this many companies until asked for the rest
function drawAlertList() {
  const list = $("#mine");
  if (!list || !dialog.open) return;
  list.innerHTML = me.user.alerts.map((a, i) => {
    const n = openNow(a).length, title = `${roleText(a.role)}${!a.cos.length ? " at any company" : a.cos.length > 1 ? ` at ${a.cos.length} companies` : ""}`, shown = unfolded.has(a.role) ? a.cos : a.cos.slice(0, SOME);
    return `<li><div><span>${esc(title)}</span>${n ? `<button type="button" class="link" data-see="${i}">${num(n)} open now</button>` : `<span class="none">${rows.length ? "None open now" : ""}</span>`}<button type="button" class="link" data-cut="${i}" aria-label="Remove ${esc(title)}">Remove</button></div>${a.cos.length ? `<p class="cos">${shown.map((c, k) => tag(c, `data-cut="${i}" data-co="${k}"`)).join("")}${shown.length < a.cos.length ? `<button type="button" class="link" data-rest="${esc(a.role)}">${a.cos.length - shown.length} more</button>` : ""}</p>` : ""}</li>`;
  }).join("") + (me.user.alerts.some((a) => a.cos.some(unknown)) ? `<li class="none">Yellow companies have no internships here right now. Check the spelling. If it's right, this site may not reach their job board.</li>` : "") || `<li class="none">No alerts yet. Try Hardware and electrical at Nvidia, AMD and Apple.</li>`;
}
function pick(names) {
  picked = addNames(picked, names);
  $("#picked").innerHTML = picked.map((c, i) => tag(c, `data-unpick="${i}"`)).join("");
  $("#co").value = "";
  $("#co").placeholder = picked.length ? "Add another" : "Any company";
  $("#companies").innerHTML = "";
}
let known;   // every company with a posting, as matcher() compares them
const unknown = (name) => { if (!meta) return false; known ??= new Set(meta.vocab.co.flatMap(heads)); return !known.has(wanted(name)); };

/** Every change is saved as it is made. */
async function keepAlerts(change, done) {
  const say = $(".check", dialog), { alerts, us, live } = me.user;
  try {
    me.user = (await send("PUT", "/api/me", { alerts, us, live, ...change })).user;
    say.className = "check yes"; say.textContent = done;
  } catch { say.className = "check no"; say.textContent = "That didn't save. Try again."; }
  for (const k of ["live", "us"]) $(`[name="${k}"]`, dialog).checked = me.user[k];
  drawAlertList();
}

$("#b-alerts").addEventListener("click", () => openAlerts());
dialog.addEventListener("input", (e) => {
  if (e.target.id !== "co" || !meta) return;
  const text = e.target.value;
  if ([...$("#companies").children].some((o) => o.value === text)) return pick([text]);   // chosen from the suggestions
  if (/[,;]/.test(text)) return pick(splitNames(text));
  const want = joined(text), jobs = new Map();
  if (want) for (const c of meta.vocab.co) if (joined(c).startsWith(want)) jobs.set(c, 0);
  for (const r of rows) if (jobs.has(r.co)) jobs.set(r.co, jobs.get(r.co) + 1);
  const best = new Map();   // one spelling of each name, the one with the most postings
  for (const [c] of [...jobs].sort((a, b) => b[1] - a[1])) if (!best.has(c.toLowerCase())) best.set(c.toLowerCase(), c);
  $("#companies").innerHTML = [...best.values()].slice(0, 12).map((c) => `<option value="${esc(c)}">`).join("");
});
dialog.addEventListener("paste", (e) => {
  const text = e.clipboardData.getData("text");
  if (e.target.id !== "co" || !/[,;\n\t|•]/.test(text.trim())) return;
  e.preventDefault();   // a one-line field would run the lines together
  pick(splitNames(text));
});
dialog.addEventListener("keydown", (e) => {
  if (e.target.id !== "co") return;
  if (e.key === "Enter" && e.target.value.trim()) { e.preventDefault(); pick(splitNames(e.target.value)); }
  if (e.key === "Backspace" && !e.target.value && picked.length) { picked.pop(); pick([]); }
});
dialog.addEventListener("change", (e) => {
  const { name, checked } = e.target;
  if (name === "live") keepAlerts({ live: checked }, checked ? "Emails are on." : "Emails are paused.");
  if (name === "us") keepAlerts({ us: checked }, "Saved.");
});
dialog.addEventListener("submit", async (e) => {
  e.preventDefault();
  const role = e.target.role.value, say = $(".check", dialog);
  pick(splitNames($("#co").value));
  if (!role && !picked.length) { say.className = "check no"; say.textContent = "Pick a role or type a company."; return; }
  // More companies for a role that has some already go into the same alert.
  const same = (x) => x.role === role && !x.cos.length === !picked.length, had = me.user.alerts.find(same), cos = addNames(had?.cos ?? [], picked);
  await keepAlerts({ alerts: [{ role, cos }, ...me.user.alerts.filter((x) => !same(x))] }, "Saved.");
  if (say.classList.contains("yes")) { picked = []; pick([]); e.target.role.value = ""; }
  $("#co").focus();
});
dialog.addEventListener("click", async (e) => {
  const { do: act, see, cut, co, rest, unpick } = e.target.closest("button")?.dataset ?? {};
  if (act === "close" || e.target === dialog) dialog.close();
  if (unpick) { picked.splice(unpick, 1); pick([]); $("#co").focus(); }
  if (rest !== undefined) { unfolded.add(rest); drawAlertList(); }
  if (cut) {
    // The last company takes its alert with it: an alert without companies would mean every company.
    const { role, cos } = me.user.alerts[cut], left = co ? cos.filter((_, k) => k !== +co) : [];
    keepAlerts({ alerts: me.user.alerts.flatMap((a, i) => i !== +cut ? [a] : left.length ? [{ role, cos: left }] : []) }, "Removed.");
  }
  if (see) {
    const a = me.user.alerts[see];
    f = { ...structuredClone(FRESH), role: a.role ? [a.role] : [], co: a.cos.length ? [...new Set(openNow(a).map((r) => r.co))] : [] };
    $("#q").value = ""; dialog.close(); change();
  }
  if (act === "out" || act === "forget") {
    if (act === "forget" && !confirm("Delete your alerts and your email address from this site?")) return;
    try { await (act === "out" ? send("POST", "/auth/signout") : send("DELETE", "/api/me")); } catch { $(".check", dialog).textContent = "That didn't work. Try again."; return; }
    me.user = null; openAlerts();
  }
});

// ---------------------------------------------------------------- live

const rules = [];
function fromLive(j) {
  if (!rules.length) for (const p of meta.catRules) try { rules.push(new RegExp(p, "i")); } catch { rules.push(/$^/); }
  const bare = j.t.replace(/\b(?:intern(?:ship)?s?|co-?ops?|summer|fall|spring|winter|20\d\d|student|program)\b/gi, " ");
  const at = rules.findIndex((re) => re.test(bare)), loc = j.loc || "";
  const st = meta.stateCodes.map((c, i) => [c, i]).filter(([c]) => new RegExp(`(?:^|[\\s,;|/(-])${c}(?=$|[\\s,;|/).-])`).test(loc) || loc.includes(meta.states[c])).map(([, i]) => i);
  const season = j.t.match(/\b(?<s>summer|fall|spring|winter)\b.{0,12}?\b(?<y>20\d\d)\b/i)?.groups || j.t.match(/\b(?<y>20\d\d)\b.{0,12}?\b(?<s>summer|fall|spring|winter)\b/i)?.groups;
  const cc = countryOf(j);
  return finish({ id: idOf(j.k), t: j.t, co: j.co, site: meta.sites?.[meta.vocab.co.indexOf(j.co)] || "", loc, st: cc === "US" ? st : [], cc, wp: /remote/i.test(loc) ? 3 : /hybrid/i.test(loc) ? 2 : 0, hr: 0, post: j.post, seen: Math.floor(j.at / 1000), ok: Math.floor(j.at / 1000), dl: 0, lv: 0, ug: 0, cat: at < 0 ? meta.cats.length - 1 : at,
    term: season ? [`${season.s[0].toUpperCase()}${season.s.slice(1).toLowerCase()} ${season.y}`] : [], wk: 0, gpa: 0, fl: 0, sk: [], mj: [], src: "live", url: j.url, n: 1, fresh: true });
}

async function poll(first) {
  try {
    const r = await getJSON("/api/live");
    live.asked = r.asked; live.boards = r.boards;
    live.closed = new Set(r.closed.map(idOf));
    const known = new Set(rows.map((x) => x.id)), same = new Set(rows.map((x) => `${x.co}|${x.t}`.toLowerCase()));
    const news = r.jobs.map(fromLive).filter((x) => !known.has(x.id) && !same.has(`${x.co}|${x.t}`.toLowerCase()) && !waiting.some((w) => w.id === x.id));
    if (news.length) {
      if (first) rows.push(...news);
      else {
        waiting.push(...news);
        const T = Object.values(tests()), terms = parseQuery(f.q);
        const mineNow = waiting.filter((x) => T.every((t) => t(x)) && (!terms.length || score(x, terms)));
        if (mineNow.length) {
          $("#fresh").hidden = false;
          $("#fresh").textContent = `Show ${mineNow.length} new internship${mineNow.length === 1 ? "" : "s"}`;
          document.title = `(${mineNow.length}) Internships - Kaleb Kim`;
        } else { rows.push(...waiting); waiting = []; }
      }
    }
  } catch { /* offline or signed out: the age shown next to the heading keeps growing, which says so */ }
  clock();
}
function clock() {
  const el = $("#live");
  if (!meta) return;
  el.innerHTML = live.asked ? `Watching <b>${num(live.boards)}</b> job boards, last checked <b>${ago(live.asked / 1000)}</b>` : `Updated <b>${ago(meta.updated)}</b>`;
}
async function refreshData() {
  try {
    const m = await getJSON("/data/meta.json", { cache: "no-store" });
    if (m.stamp === meta.stamp) return;
    const parts = [...loaded], old = [meta, rows];
    known = null;
    meta = m; rows = []; loaded.clear(); opened.clear();
    try { await Promise.all(parts.map(loadSet)); } catch { [meta, rows] = old; parts.forEach((p) => loaded.add(p)); return; }
    await poll(true);
    // Do not pull the list out from under someone reading it
    if (scrollY < 300 && !openId) show(); else run();
    totals();
  } catch { /* next time */ }
}
function totals() {
  $("#total").textContent = `${num(meta.sets.us.rows)} open in the US`;
  $("#foot").textContent = `Listings rebuilt ${ago(meta.updated)} from ${meta.vocab.src.length} kinds of job board. ${num(meta.merged)} duplicate postings merged.`;
}

// ---------------------------------------------------------------- events

async function change() {
  openId = null;
  if (f.cc !== "US" && !loaded.has("intl")) { $("#count").textContent = "Loading other countries"; try { await loadSet("intl"); } catch { $("#count").textContent = "Couldn't load other countries. Try again in a moment."; return; } }
  show();
}
function drop(k, v) {
  if (Array.isArray(FRESH[k])) f[k] = f[k].filter((x) => String(x) !== v); else f[k] = FRESH[k];
}
let typing;
$("#q").addEventListener("input", (e) => {
  clearTimeout(typing);
  typing = setTimeout(() => {
    const was = f.q; f.q = e.target.value.trim();
    if (f.q && !was && f.sort === "new") f.sort = "match"; else if (!f.q && f.sort === "match") f.sort = "new";
    change();
  }, 140);
});
$("#find").addEventListener("submit", (e) => { e.preventDefault(); $("#q").blur(); });
$("#clear").addEventListener("click", clearAll);
function clearAll() { f = { ...structuredClone(FRESH), sort: f.sort === "match" ? "new" : f.sort }; $("#q").value = ""; change(); }

{
  const box = $("#filters");
  box.addEventListener("change", (e) => {
    const d = e.target.dataset, raw = e.target.value;
    if (d.k) {
      const v = ["role", "el", "ty", "term", "co", "dl", "cc", "sort"].includes(d.k) ? raw : +raw;
      if (Array.isArray(f[d.k])) f[d.k] = e.target.checked ? [...f[d.k], v] : f[d.k].filter((x) => x !== v); else f[d.k] = v;
      if (d.k === "cc" && v !== "US" && v !== "all") f.st = [];
      if (d.k === "sort") $("#m-sort").hidePopover();
    } else if (d.bool) f[d.bool] = e.target.checked;
    else if (d.num) f[d.num] = Math.max(0, Number(raw) || 0);
    else return;
    change();
  });
  box.addEventListener("input", (e) => { const k = e.target.dataset.find; if (k) { lookFor[k] = e.target.value; drawMenu(e.target.closest(".menu").id.slice(2)); } });
  box.addEventListener("click", (e) => {
    const m = e.target.closest("[data-more]"), none = e.target.closest("[data-none]");
    if (m) { more.add(m.dataset.more); drawMenu(m.closest(".menu").id.slice(2)); }
    if (none) { for (const p of MENUS.find((x) => x[0] === none.dataset.none)[3]) f[p] = structuredClone(FRESH[p]); change(); }
  });
}
$("#chips").addEventListener("click", (e) => { const c = e.target.closest(".chip"); if (c) { drop(c.dataset.drop, c.dataset.v); change(); } });
$("#more").addEventListener("click", (e) => { if (e.target.closest("[data-clear]")) clearAll(); });
$("#fresh").addEventListener("click", () => { rows.push(...waiting); waiting = []; $("#fresh").hidden = true; document.title = "Internships - Kaleb Kim"; f.sort = "new"; change(); });

$("#list").addEventListener("click", (e) => {
  const li = e.target.closest(".job"), act = e.target.closest("[data-act]")?.dataset.act;
  if (!li) return;
  const r = byId(li.dataset.id) || all.find((x) => x.id === li.dataset.id);
  if (act === "alert") return openAlerts(r.co);
  if (act === "hidden") { hide(r); openId = null; run(); li.remove(); shown--; $("#count").textContent = `${num(all.length)} internships. Hidden: ${r.t}`; return; }
  if (!e.target.closest(".row")) return;
  const was = openId, y = li.getBoundingClientRect().top;
  if (was) { const o = $(`[data-id="${was}"]`); $(".fold", o)?.remove(); $(".row", o)?.setAttribute("aria-expanded", "false"); }
  openId = was === r.id ? null : r.id;
  if (openId) { li.insertAdjacentHTML("beforeend", `<div class="fold"><div class="body"></div></div>`); $(".row", li).setAttribute("aria-expanded", "true"); fill(li, r); }
  scrollBy(0, li.getBoundingClientRect().top - y);
});

addEventListener("keydown", (e) => {
  if (e.key === "/" && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); $("#q").focus(); }
});
new IntersectionObserver((es) => { if (es[0].isIntersecting && shown < all.length) draw(false); }, { rootMargin: "900px" }).observe($("#more"));
addEventListener("scroll", () => { const down = scrollY > 320 ? "1" : "0"; $(".totop").dataset.on = down; }, { passive: true });
document.querySelectorAll(".totop, .home").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }));
addEventListener("hashchange", () => {
  if (location.hash === "#alerts") { toHash(); return openAlerts(); }
  fromHash();
  $("#q").value = f.q;
  change();
});

// ---------------------------------------------------------------- start

try {
  const signedIn = account();
  meta = await getJSON("/data/meta.json");
  await signedIn;
  fromHash();
  $("#q").value = f.q;
  makeMenus();
  clock(); totals();
  await Promise.all([loadSet("us"), f.cc !== "US" && loadSet("intl")]);
  show();
  await poll(true);
  if (rows.some((r) => r.fresh) || live.closed.size) { if (!openId && scrollY < 300) show(); }
} catch (e) {
  console.error(e);
  $("#count").textContent = "";
  $("#more").innerHTML = `<div class="empty">The list didn't load. Check your connection and reload the page.</div>`;
}
setInterval(() => { if (!document.hidden && meta) poll(); }, 10_000);
setInterval(() => { if (!document.hidden && meta) refreshData(); }, 4 * 60_000);
setInterval(clock, 10_000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && meta && Date.now() - live.asked > 60_000) { poll(); refreshData(); } });
