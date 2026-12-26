// The resume check: a heatmap of where recruiters look, next to one recruiter's list for the role.

import { Viewer, simulate } from "./heatmap.js";
import { timeSlider } from "./timeslider.js";
import { check, clarity, degreeFit, degreeScore, habits, mostRead, overall, totals, WEIGHTS, worth } from "./check.js";
import { LISTED_ROLES as LISTED, askedFound as foundOf, askedOf, beats, scoreRole } from "./score.js";
import { quality, WEIGHTS as QUALITY_WEIGHTS } from "./quality.js";
import { postingRole, roleField } from "./target.js";
import { onPosting, posting } from "./posting-panel.js";
import { CALIBRATION } from "./calibration.js";
import { distinct, mergeFixes, resumeBrief, topActions } from "./advice.js";
import { boxesOf, exportPdf } from "./report.js";
import { subgroup, subgroups } from "./rolegroups.js";
import { ghost, matches } from "./suggest.js";
import { HIS } from "./hisshare.js";
import { NEEDS } from "./needs.js";
import { BUILT, LISTS } from "./asked.js";

/** When the counts of what postings ask for were made, and how many months old that is once it passes five. */
const builtOn = () => new Date(`${BUILT}T12:00:00`).toLocaleDateString("en", { month: "long", year: "numeric" });
const stale = () => { const months = Math.floor((Date.now() - Date.parse(BUILT)) / (30.44 * 864e5)); return months >= 5 ? months : 0; };
import * as ONET from "./onet.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const pct = (v) => `${Math.round(v * 100)}%`;
const watch = (id, at) => `https://www.youtube.com/watch?v=${id}&t=${at}s`;
/** The share of his list he says he has to find. */
const PASS = 0.75;
/** Below this share, most recruiters miss something that is on the page. */
const FEW = 0.25;

let pdfDoc = null;   // the open resume as pdf.js has it, kept so the printed report can draw its pages again on white
const viewer = new Viewer($("#sheet"), async (data) => {
  const pdf = await import("./pdf.min.mjs");
  pdf.GlobalWorkerOptions.workerSrc = new URL("pdf.worker.min.mjs", import.meta.url).href;
  return (pdfDoc = await pdf.getDocument({ data }).promise);
});
// A job posting, once read, is the first role in the list (key "posting") and the one judged.
let ROLES = LISTED;
let seconds = 20, role = "software", level;
try { const last = localStorage.getItem("resume-role"); if (ROLES[last]) role = last; } catch { /* private window */ }

/** What the postings behind a role ask for, and check() over it. */
const asked = (key) => askedOf(key, posting());
const askedFound = (key) => foundOf(viewer.layout, asked(key));
/** The education section against what the postings name. */
function educationHTML(a, fit) {
  const stat = a.degrees[0] ? `${a.degrees[0]}% of the postings that name a degree ask for a bachelor's.` : "";
  if (fit.state === "none") return `<li class="half"><h3>No education section found</h3><p>${a.degrees[0] ? `${a.degrees[0]}% of the postings that name a degree ask for a bachelor's. ` : ""}Add the degree, the school and the month you finish.</p></li>`;
  if (fit.state === null) return "";
  const named = a.majors.slice(0, 4).map(([n, p]) => (a.posting ? n : `${n} ${p}%`)).join(", "), most = a.posting ? "The posting names" : "Most named";
  if (fit.state === "match") return `<li><h3>Your degree is one the ${a.posting ? "posting names" : "postings name"}</h3><p>${esc(fit.hit.join(", "))}. ${most}: ${esc(named)}. ${stat}</p></li>`;
  return `<li class="half"><h3>${fit.mine.length ? `Your degree (${esc(fit.mine.join(", "))}) is not one they name most` : "Your degree is not one they name most"}</h3><p>${most}: ${esc(named)}. A different degree can still fit. Show the match in a bullet or project that does the same work.${fit.level.length ? "" : " Also say the kind of degree, such as Bachelor of Science."}</p></li>`;
}

/** O*NET: the occupations behind a role, the usual education, and what workers say the job is. */
function onetHTML(key) {
  const o = ONET.ROLES[ONET.ID[key]];
  if (!o) return "";
  const [names, , edu, tasks] = o;
  return `<h3 class="sub-h">What the work involves, from O*NET</h3><p class="quiet">Closest occupations: ${esc(names.join(", "))}.${edu ? ` Usual education: ${esc(edu[0].toLowerCase())} (${edu[1]}% of workers), ${edu[2]}% say a bachelor's or more.` : ""}</p>
    <ul class="plain">${tasks.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
    <p class="quiet">The tasks workers rate most important. This page includes information from the <a href="https://www.onetcenter.org/database.html">O*NET 31.1 Database</a> by the U.S. Department of Labor, Employment and Training Administration (USDOL/ETA). Used under the <a href="https://www.onetcenter.org/license_db.html">CC BY 4.0</a> license. O*NET® is a trademark of USDOL/ETA. Kaleb Kim has modified all or some of this information: the occupations are matched to this role by job title and only the most important tasks are shown (<a href="https://github.com/kalebtkim/internships/blob/main/research/requirements/onet.mjs">how</a>). USDOL/ETA has not approved, endorsed, or tested these modifications.</p>`;
}

// ---------------------------------------------------------------- choosing a role

const scores = new Map();   // role -> its four parts and the overall, for this resume at this scan length
// The score is read from simulated recruiters who look for SCORED seconds whatever the buttons say (the buttons only change the picture), because that is the time the
// percentiles were worked out at (research/resumes/bench.mjs) and the median in the one open study of recruiters reading resumes: 19.8 s over 2,043 views by 196 recruiters
// (Pina et al. 2023). SKIM is a quick first look: 7.4 s, Ladders' figure for the first screen (press reports of a company study, not checked against the original).
const SCORED = 20, SKIM = 7.4, LONG = 60;
const fixed = new Map();    // seconds -> the scans of simulated recruiters for this resume at that length, kept while the resume is open
const scansAt = (s) => { if (!fixed.has(s)) fixed.set(s, simulate(viewer.layout, { seconds: s, prominence: viewer.prominence })); return fixed.get(s); };
let neat = null;            // clarity does not depend on the role
let built = null;           // nor does how well the resume is built
const strength = () => (built ??= quality(viewer.layout));
/** The parts of the overall score for one role. Requirements and visibility are the postings' list where there is one. */
function partsOf(key, found) {
  neat ??= clarity(habits(viewer.layout));
  return scoreRole(viewer.layout, scansAt(SCORED), ROLES, key, { posting: posting(), clarity: neat, found });
}
const scoreOf = (key) => {
  if (!scores.has(key)) { const parts = partsOf(key); scores.set(key, { parts, ...overall(parts, { relevanceGate: parts.relMargin }) }); }
  return scores.get(key).score;
};

/** How many best matches the menu lists before the fields, and how many suggestions a typed name gets. */
const BEST = 5, SUGGESTIONS = 8;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const find = $("#find-role"), list = $("#role-list"), ghostEl = $("#role-ghost");
const optHTML = (k, r, inner = esc(r.name), where = "") => `<button type="button" class="opt" data-role="${k}" aria-current="${k === role}"><span class="opt-t">${inner}${where}</span><span class="opt-n">${pct(scoreOf(k))}</span></button>`;
const best = (entries, fits) => Math.max(...entries.map(([k]) => fits.get(k)));
const folder = (cls, name, summary, open, body) => `<details class="${cls}" name="${name}"${open ? " open" : ""}><summary>${summary}</summary>${body}</details>`;
const fieldRow = (label, n, fit) => `<span class="opt-t">${esc(label)}</span><small>${plural(n, "role")}</small><span class="opt-n">${pct(fit)}</span>`;

/**
 * Nothing typed: the best matches for this resume, then one collapsed row per field. A field opens to its sub-categories and those to their roles,
 * one open at a time at each step, so no list is longer than about ten rows. The selected role's field and sub-category start open.
 */
function browseHTML() {
  const shown = Object.entries(ROLES).filter(([, r]) => r.level === level), fits = new Map(shown.map(([k]) => [k, scoreOf(k)]));
  const top = shown.filter(([k]) => fits.get(k) > 0).sort(([a], [b]) => fits.get(b) - fits.get(a)).slice(0, BEST);
  const fields = [...Map.groupBy(shown, ([, r]) => r.group)].map(([group, roles], i) => {
    const subs = [...Map.groupBy(roles, ([, r]) => subgroup(r))].sort(([a], [b]) => subgroups(group).indexOf(a) - subgroups(group).indexOf(b));
    const body = subs.length === 1 ? roles.map(([k, r]) => optHTML(k, r)).join("")
      : subs.map(([label, rs]) => folder("kind", `role-sub-${i}`, fieldRow(label, rs.length, best(rs, fits)), rs.some(([k]) => k === role), rs.map(([k, r]) => optHTML(k, r)).join(""))).join("");
    return folder("group", "role-field", fieldRow(group, roles.length, best(roles, fits)), roles.some(([k]) => k === role), body);
  });
  return (top.length ? `<p class="part">Best matches for your resume</p>${top.map(([k, r]) => optHTML(k, r)).join("")}` : "") + `<p class="part">Browse by field</p>${fields.join("")}`;
}

let shown = [], active = 0;
/** The typed part of a name in bold. */
const marked = (name, m) => m.len ? `${esc(name.slice(0, m.at))}<b>${esc(name.slice(m.at, m.at + m.len))}</b>${esc(name.slice(m.at + m.len))}` : esc(name);
/** Something typed: up to eight suggestions, best first, in the kind of job chosen above, with the rest of the top name in grey after the cursor. */
function drawRoles() {
  const typed = find.value, want = typed.trim(), all = want ? matches(want, ROLES, level) : [];
  shown = all.slice(0, SUGGESTIONS); active = 0;
  list.innerHTML = !want ? browseHTML() : shown.length ? shown.map((m, i) => {
    const r = m.role, where = `<small class="where">${esc(r.group)}${subgroup(r) === "Other" ? "" : ` · ${esc(subgroup(r))}`}</small>`;
    return optHTML(m.key, r, marked(r.name, m), where).replace('class="opt"', `class="opt" role="option" id="sug-${i}"`);
  }).join("") + (all.length > shown.length ? `<p class="hint">${all.length - shown.length} more. Keep typing to narrow it down.</p>` : "") : `<p class="hint">No role by that name. Browse by field instead.</p>${browseHTML()}`;
  const listbox = shown.length > 0;
  if (listbox) { list.setAttribute("role", "listbox"); list.setAttribute("aria-label", "Suggested roles"); } else list.removeAttribute("aria-label");
  find.setAttribute("aria-expanded", listbox);
  const rest = ghost(typed, shown[0]);
  ghostEl.innerHTML = rest ? `<i>${esc(typed)}</i>${esc(rest)}` : "";
  markActive();
  document.querySelectorAll("#level button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.level === level));
}
/** Shows which suggestion Enter would pick. */
function markActive() {
  list.querySelectorAll("[role=option]").forEach((o, i) => { o.setAttribute("aria-selected", i === active); if (i === active) o.scrollIntoView({ block: "nearest" }); });
  if (shown.length) find.setAttribute("aria-activedescendant", `sug-${active}`); else find.removeAttribute("aria-activedescendant");
}
const menu = $("#roles");
menu.addEventListener("beforetoggle", (e) => {
  if (e.target !== menu || e.newState !== "open") return;
  const r = $("#role").getBoundingClientRect();
  menu.style.setProperty("--x", `${Math.max(12, Math.min(r.left, innerWidth - 352))}px`);
  menu.style.setProperty("--y", `${r.bottom + 6}px`);
  menu.style.setProperty("--h", `${innerHeight - r.bottom - 18}px`);
  level = ROLES[role].level;
  find.value = "";
  drawRoles();
});
menu.addEventListener("toggle", (e) => {
  if (e.target !== menu || e.newState !== "open") return;
  menu.scrollTop = 0;
  list.querySelector("details [aria-current=true]")?.scrollIntoView({ block: "nearest" });
  if (matchMedia("(hover: hover)").matches) find.focus({ preventScroll: true });
});
find.addEventListener("input", drawRoles);
menu.addEventListener("keydown", (e) => {
  if (e.target === find) {
    const atEnd = find.selectionStart === find.value.length && find.selectionEnd === find.value.length;
    if (shown.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); active = (active + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length; return markActive(); }
    if (e.key === "Enter") { e.preventDefault(); return list.querySelector(`#sug-${active}`)?.click(); }
    if ((e.key === "Tab" && !e.shiftKey || e.key === "ArrowRight") && atEnd && ghost(find.value, shown[0])) { e.preventDefault(); find.value = shown[0].role.name; return drawRoles(); }
    if (e.key === "Escape" && find.value) { e.preventDefault(); e.stopPropagation(); find.value = ""; return drawRoles(); }
  }
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key], all = [...menu.querySelectorAll("[data-role], summary")].filter((b) => b.checkVisibility());
  if (!step) return;
  e.preventDefault();
  const at = all.indexOf(document.activeElement) + step;
  (at < 0 ? find : all[at])?.focus();
});
// An opened field or sub-category scrolls to the top of the menu so its rows are in view.
menu.addEventListener("click", (e) => { const s = e.target.closest("summary"); if (s) requestAnimationFrame(() => s.scrollIntoView({ block: "start" })); });
menu.addEventListener("click", (e) => {
  const { role: key, level: kind } = e.target.closest("button")?.dataset ?? {};
  if (kind) { level = kind; drawRoles(); menu.scrollTop = 0; }
  if (!key) return;
  role = key;
  if (role !== "posting") try { localStorage.setItem("resume-role", role); } catch { /* private window: kept for this visit only */ }
  menu.hidePopover();
  results();
});

// ---------------------------------------------------------------- results

const spot = (p) => `<button type="button" class="bit yes" data-lines="${p.lines}">${esc(p.name)}</button>`;
const bit = (p) => p.state === "shown" ? spot(p) : `<span class="bit ${p.state}">${esc(p.name)}</span>`;
const cards = (items) => items.length ? `<ul class="cardlist">${items.join("")}</ul>` : "";
const show_me = (lines, text = "Show me where") => lines?.length ? `<div class="bits"><button type="button" class="bit listed" data-lines="${lines}">${text}</button></div>` : "";
/** A line that opens to say more, so a long list stays short until something is wanted. */
const row = (head, body, cls = "") => `<li><details class="peek ${cls}"><summary>${head}</summary>${body}</details></li>`;
const rows = (items) => items.length ? `<ul class="rows">${items.join("")}</ul>` : "";
const fixRow = (h) => row(esc(h.bad), `<p>${esc(h.why)}${h.video ? ` <a href="${watch(h.video, h.at)}">Hear him say it</a>` : ""}</p>${show_me(h.lines)}`);

/** What to say about a skill that is not fully there: what is missing first, then what only sits in a skills list, then what he would find. */
function gapNotes(r) {
  const order = ["missing", "listed", "shown"], parts = [...r.parts].sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
  const alone = parts.length === 1, listed = parts.filter((p) => p.state === "listed");
  // His items are often bundles ("SQL, APIs, cloud and AI") that no one posting names whole, so a bundle shows each skill's share instead.
  const one = r.parts.length === 1 || r.any, rare = r.named != null && one && r.named < 10;
  const spread = r.label ? `The posting lists it as ${r.label}.` : r.share != null ? `${r.share}% of the postings name it.` : r.named == null ? null : one ? `${r.named}% of the postings name ${r.parts.length === 1 ? "it" : "one of these"}.` : `Postings name: ${r.parts.map((p, i) => `${p.name} ${r.partShares[i]}%`).join(", ")}.`;
  return [spread, rare && "Few postings ask for it, so it matters less than his list suggests.", r.any && !alone && "One of these is enough.", listed.length && `${alone ? "It is" : listed.length === 1 ? `${listed[0].name} is` : "The yellow ones are"} only in a skills list or a title, which recruiters skip. Use ${listed.length === 1 ? "it" : "them"} in a bullet.`, r.tip].filter(Boolean);
}
function gapBody(r) {
  const alone = r.parts.length === 1, notes = gapNotes(r), order = ["missing", "listed", "shown"], parts = [...r.parts].sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
  return `${alone ? "" : `<div class="bits">${parts.map(bit).join("")}</div>`}${notes.map((n) => `<p>${esc(n)}</p>`).join("")}`;
}
/** A skill not fully there as a chip with its share: grey when missing, yellow when only listed. It opens to the how-to. */
const skillChip = (r) => `<details class="skl ${r.parts.some((p) => p.state === "missing") ? "missing" : "listed"}"><summary>${esc(r.say)}${r.label || r.share != null ? ` <small>${r.label ?? `${r.share}%`}</small>` : ""}</summary><div>${gapBody(r)}</div></details>`;
/** A skill already there, muted; it marks its lines on the resume. */
const haveChip = (r) => `<button type="button" class="skl have" data-lines="${[...new Set(r.parts.flatMap((p) => p.lines))]}" title="${pct(r.seen)} of recruiters notice it">${esc(r.say)} <small${r.seen < FEW ? ` class="low"` : ""}>${pct(r.seen)}</small></button>`;
/** The most asked for come first and the rest fold away. */
function chips(items, make, shown = 12, quiet = "") {
  const more = items.slice(shown);
  return `<div class="chiplist">${items.slice(0, shown).map(make).join("")}</div>${more.length ? `<details class="more"><summary>${more.length} more${quiet}</summary><div class="chiplist">${more.map(make).join("")}</div></details>` : ""}`;
}

/** How much of the resume's work is about the role: each job or project, newest first, with what made its score. */
const aboutRole = (e) => e.known && e.score >= 0.67;
function relevanceHTML(rel) {
  if (!rel) return "";
  const text = (ids) => ids.map((i) => viewer.layout.lines[i].text).join(" ");
  const items = rel.entries.map((e) => {
    const name = e.head.length ? text(e.head) : "Bullets with no title line", verdict = !e.known ? "Not counted" : e.score >= 0.67 ? "About this role" : e.score >= 0.34 ? "Partly about this role" : "Not much about this role";
    const why = !e.known ? "Nothing in it says what field it is in: its title is not a kind of job and its lines name none of the role's skills. Name the tools or the field and it will count." : [e.title === true && "Its title is in the field.", e.title === false && "Its title is not in the field.", `${pct(e.lines)} of its lines name a skill of the role's field.`].filter(Boolean).join(" ");
    return row(`<span class="what-t">${esc(name.length > 80 ? `${name.slice(0, 79)}…` : name)}</span><small class="${aboutRole(e) ? "good" : "warn"}">${verdict}</small>`, `<p>${esc(why)}</p>${show_me(e.hits, "Show those lines")}`, aboutRole(e) ? "" : "half");
  });
  return `<p class="fine">Naming the right skills does not help much if the jobs and projects they sit in are about something else. Each is judged on its title and on its bullets, and the newest count most.${rel.score < 0.4 ? " Most of your work here is about something else, which holds the overall score down. If a job or project does involve this field, say so in its title line and bullets." : ""}</p>${rows(items)}`;
}

// ---- the categories under the first actions

/** Which categories he opened or closed, kept while he switches roles. A category he has not touched is open when it has something to fix. */
const catOpen = new Map();
const CATEGORY = { skill: "skills", work: "work", habit: "layout", check: "layout", gpa: "layout", degree: "degree" };
const catOf = (id) => document.getElementById(`cat-${id}`);
/** Every category is on the page, open or shut, with how many things in it need fixing. */
function catsHTML(panels) {
  const open = (p) => catOpen.get(p.id) ?? p.count > 0;
  return `<div class="cats-bar"><h2>Everything, by category</h2><button type="button" class="btn" id="cats-toggle">${panels.every(open) ? "Collapse all" : "Expand all"}</button></div>`
    + panels.map((p) => `<details class="cat" id="cat-${p.id}"${open(p) ? " open" : ""}><summary><span class="cat-t">${p.title}</span><span class="n${p.count ? "" : " ok"}">${p.count ? `${p.count} to fix` : "all good"}</span></summary><div class="cat-body">${p.html || `<p class="fine">Nothing here for this role.</p>`}</div></details>`).join("");
}
const allCats = () => [...document.querySelectorAll("#found details.cat")];
const cats = (on) => { allCats().forEach((d) => { d.open = on; catOpen.set(d.id.slice(4), on); }); syncToggle(); };
const syncToggle = () => { const t = $("#cats-toggle"); if (t) t.textContent = allCats().every((d) => d.open) ? "Collapse all" : "Expand all"; };

/** A few plain sentences about the whole resume, under the scores. */
const briefHTML = ({ lines }) => `<section class="brief"><h2>In short</h2>${lines.map((t) => `<p>${esc(t)}</p>`).join("")}</section>`;

/** The first few actions, one line each; the reason opens under it, with a way to the same thing in its category. */
function firstHTML(actions, projected = null) {
  if (!actions.length) return `<section class="first"><h2>Do these first</h2><p class="fine">Nothing stands out to fix for this role. The categories below have the detail.</p></section>`;
  return `<section class="first"><h2>Do these first</h2><ol class="todo">${actions.map((x) => `<li><details class="peek"><summary><span>${esc(x.title)}</span>${x.points ? `<small class="pts">+${x.points} points</small>` : ""}</summary><p>${esc(x.why)}</p><div class="bits">${x.lines?.length ? `<button type="button" class="bit listed" data-lines="${x.lines}">Show me where</button>` : ""}<button type="button" class="bit" data-cat="${CATEGORY[x.kind]}">See it below</button></div></details></li>`).join("")}</ol>${projected ? `<p class="fine projected">${esc(projected.lead || `Doing ${projected.count === 2 ? "both" : `all ${projected.count}`}`)} would take ${projected.what || "Fit"} from ${projected.from} to about ${projected.to}.</p>` : ""}<p class="fine">These come from the categories below, which list everything.</p></section>`;
}

// ---- the printed report (report.js)

const CATEGORY_NAME = { skill: "Skills", work: "Your work", habit: "Layout and wording", check: "Layout and wording", gpa: "Layout and wording", degree: "Degree" };
let report = null;   // what the report says, rebuilt with every set of results
/**
 * Every problem the page has, best first, as the report prints them. The same ranking as "Do these first" (advice.js), all of it: skills that are only in a skills list share one
 * entry, and so do skills that are nowhere, so thirty of them do not become thirty pages. c: what results() worked out.
 */
function collectReport(c) {
  const { layout } = viewer, text = (ids) => ids.map((i) => layout.lines[i].text).join(" ");
  const ranked = topActions({ gaps: c.gaps, points: (x) => worth(c.found, x), entries: c.entries, habits: c.fixes, checks: c.qfails, degree: c.fitDegree, text, limit: 999 });
  const first = new Set(c.actions.map((x) => x.key)), gapOf = new Map(c.gaps.map((x) => [`skill:${x.say}`, x])), fixOf = new Map(c.merged.map((f) => [`fix:${f.id}`, f]));
  const reads = mostRead(layout, scansAt(SCORED), 3).map((x) => x.line);
  const findings = [];
  let missing = null, listed = null;
  for (const a of ranked) {
    const priority = first.has(a.key);
    if (a.kind === "skill") {
      const x = gapOf.get(a.key), only = x.parts.every((p) => p.state !== "missing") && x.parts.some((p) => p.state === "listed");
      const group = only
        ? (listed ??= (findings.push({ cat: "Skills", title: "Move these skills from your skills list into bullets", why: "Recruiters skip skills lists, so a skill that is only there is barely seen. Use each in a bullet under a job or project that is about it, if it is true.", lines: [], skills: [] }), findings.at(-1)))
        : (missing ??= (findings.push({ cat: "Skills", title: "Show these skills in bullets", why: "These are on what postings ask for and nowhere on your resume. Add one only if it is true, in a bullet under the job or project where you used it, saying what you did and what came of it.", lines: [], add: reads, skills: [] }), findings.at(-1)));
      group.skills.push({ say: x.say, note: x.label ?? (x.share != null ? `${x.share}%` : "") });
      if (only) group.lines.push(...x.parts.filter((p) => p.state === "listed").flatMap((p) => p.at ?? []));
      group.priority ||= priority;
      continue;
    }
    const f = fixOf.get(a.key);
    const entry = a.kind === "work" ? c.entries[+a.key.split(":")[1]] : null;
    findings.push({ cat: CATEGORY_NAME[a.kind], priority, title: a.title, why: a.why, lines: entry ? [...entry.head, ...entry.hits] : a.lines ?? [],
      ...(f?.video && { video: watch(f.video, f.at) }), ...(a.kind === "degree" && { nowhere: "Your education section is part of the resume as a whole, so there is no one box to draw." }),
      ...(a.kind === "work" && { notes: [entry.known ? `${pct(entry.lines)} of its lines name a skill of this role's field.` : "Nothing in it says what field it is in."] }) });
  }
  findings.forEach((f, i) => { f.n = i + 1; });
  const r = ROLES[role];
  return {
    title: `Resume feedback - ${r.name}`, role: `Resume feedback for ${r.name}`, date: new Date().toLocaleDateString("en-US", { dateStyle: "long" }),
    scores: {
      fit: { pct: pct(c.whole.score), low: pct(c.whole.low), high: pct(c.whole.high), note: $("#totals .range").textContent },
      parts: c.cells.map(([k, name, what]) => ({ label: name, pct: c.parts[k] == null ? "–" : pct(c.parts[k]), note: what })),
      extra: [{ label: "Resume quality", pct: pct(c.strong.score), note: $("#totals .quality:not(.skim) .qrange").textContent }, { label: "Skim score", pct: pct(c.quick), note: $("#totals .skimrange").textContent }],
    },
    findings, summary: c.brief.lines, projected: c.brief.projected, heatNote: `Drawn for ${seconds} seconds of looking.`,
    order: ["Skills", "Your work", "Layout and wording", "Degree"],
    blurbs: {
      Skills: "What the postings for this role ask for, and whether each skill is shown in a bullet where a recruiter reads, not only in a list.",
      "Your work": "How much of each job or project is about this role, judged on its title and its bullets.",
      "Layout and wording": "How the resume is built: bullets that start with what you did, numbers, tools named, contact, sections, length.",
      Degree: "Your education against what the postings name.",
    },
    tags: Object.fromEntries(Object.entries({ Skills: c.gaps.length, "Your work": c.entries.filter((e) => !aboutRole(e)).length, "Layout and wording": c.merged.length }).filter(([, n]) => n).map(([k, n]) => [k, `${n} to fix`])),
    strengths: c.have.slice(0, 30).map((x) => ({ say: x.say, seen: pct(x.seen), lines: [...new Set(x.parts.flatMap((p) => p.lines))] })),
    hisGaps: c.post && c.his ? c.hisGaps.map((x) => x.say) : [],
  };
}

/** Where the sample leaves the share: at 95%, a share from n postings is within about 98/sqrt(n) points. */
const margin = (n) => Math.max(1, Math.round(98 / Math.sqrt(n)));

function results() {
  const r = ROLES[role], a = asked(role), post = a ? askedFound(role) : null, his = r.needs ? check(viewer.layout, r) : null;
  his?.forEach((x, i) => { const h = HIS[role]?.[1][i]; x.named = h?.[0]; x.partShares = h?.[1]; });   // how many postings name this item of his, and each skill in it
  // The postings' list is the headline where there is one: it is long, weighted by how many postings name each skill, and counted the same for every role. His list is short, so it gets its own block.
  const found = post ?? his, hisTotals = post && his ? totals(his, scansAt(SCORED)) : null;
  const scored = found.filter((x) => x.scored), have = scored.filter((x) => x.present === 1 && x.covered === 1);
  // A skill that is not fully there: the most asked for first, since a rare one matters less. His list: the least covered first.
  const gaps = scored.filter((x) => x.covered < 1).sort((x, y) => post ? (y.share ?? 0) - (x.share ?? 0) : x.covered - y.covered);
  const listedOnly = gaps.flatMap((x) => x.parts).filter((p) => p.state === "listed").length;
  const extra = (his ?? []).filter((x) => x.extra), asks = (his ?? []).filter((x) => x.ask), layout = habits(viewer.layout), fixes = layout.filter((h) => !h.ok), good = layout.filter((h) => h.ok);
  const full = r.level === "job", hisScored = his ? his.filter((x) => x.scored) : [];
  const hisGaps = hisScored.filter((x) => x.covered < 1).sort((x, y) => x.covered - y.covered), hisHave = hisScored.filter((x) => x.covered === 1);

  $("#role-name").textContent = r.name;
  const level = full ? "Full-time" : "Internship", sample = a && !a.posting ? `${a.n.toLocaleString()} recent US postings at ${a.employers.toLocaleString()} employers` : "";
  $("#from").innerHTML = (a?.posting ? `From the posting you gave, read by an AI model: ${r.posting.required.length} required and ${r.posting.preferred.length} preferred skills. A required skill counts in full and a preferred one half. Check the list in the Job posting box at the top.` : a ? `${a.pooled ? `Too few ${full ? "full-time" : "internship"} postings of this kind to count on their own, so this is ${sample}, internships and full-time together` : `${level} list from ${sample}`} (the open Stapply job dataset), counted ${builtOn()}. Each share is within about ${margin(a.n)} points.${stale() ? ` <b>These counts are ${stale()} months old and postings change, so treat them as a guide.</b>` : ""}` : "")
    + (r.needs ? `${a ? " " : ""}${full ? "Full-time" : "Internship"} list from <a href="${watch(r.video, r.at)}">Headless Headhunter</a>, who has shown one in ${r.videos} ${r.videos === 1 ? "video, so treat it as a rough guide" : "videos"}${a ? ", counted separately below" : ""}.${full && !a ? " Full-time lists ask for more, so gaps are normal for a student." : ""}` : "");
  // The numbers are built once, so the bars slide between roles.
  if (!$("#totals .overall")) $("#totals").innerHTML = `<div class="overall"><div><b></b><span></span></div><p class="range"></p></div>
    <div class="nums four">${["requirements", "visibility", "relevance", "clarity"].map((k) => `<div><b></b><h3></h3><span></span><i></i></div>`).join("")}</div><p class="quiet sub"></p>
    <div class="quality skim"><b></b><div><h3>Skim score</h3><span>of the skills that count, the share a recruiter notices in a quick 7-second look</span><p class="skimrange"></p></div></div>
    <div class="quality"><b></b><div><h3>Resume quality</h3><span>how well it is built, whatever the job: bullets, tools named, contact and sections, length and layout</span><p class="qrange"></p></div></div>`;
  scores.delete(role);
  const parts = partsOf(role, found), whole = overall(parts, { relevanceGate: parts.relMargin });
  scores.set(role, { parts, ...whole });
  $("#totals .overall b").textContent = pct(whole.score);
  $("#totals .overall span").textContent = `Fit for ${r.name}`;
  // What real resumes score, so the number can be read: the same scoring run on resumes people actually made (research/resumes/calibrate.mjs).
  const field = role === "posting" ? r.posting.group : roleField(r), real = CALIBRATION.fit[field], short = CALIBRATION.onePage?.fit[field];
  const lower = (b) => b[0].toUpperCase() + b.slice(1);
  $("#totals .range").textContent = `Likely range ${pct(whole.low)} to ${pct(whole.high)}. ${real ? `${lower(beats(real.q, whole.score))} of ${real.resumes} real resumes in this field scored lower. ` : ""}A judgement, not a measurement.`;
  const cells = [["requirements", "Requirements", post ? "of what postings ask for is on your resume" : "of his list is on your resume"], ["visibility", "Visibility", `of the skills you show get noticed in ${SCORED} seconds`], ["relevance", "Relevance", parts.relevance == null ? "no jobs or projects found to judge" : "of your work is about this role"], ["clarity", "Clarity", "of the layout and wording checks pass"]];
  document.querySelectorAll("#totals .nums > div").forEach((el, i) => {
    const [k, name, what] = cells[i];
    el.querySelector("b").textContent = parts[k] == null ? "–" : pct(parts[k]); el.querySelector("h3").textContent = name; el.querySelector("span").textContent = what; el.querySelector("i").style.width = parts[k] == null ? "0" : pct(parts[k]);
  });
  const strong = strength();
  // The skim: the same visibility at three fixed times. totals() leaves what each skill's "seen" is on the skills, so the picture's own time is put back last.
  const seenBy = (s) => totals(found, scansAt(s)).visible, quick = seenBy(SKIM), usual = seenBy(SCORED), long = seenBy(LONG);
  totals(found, viewer.scans);
  $("#totals .skim b").textContent = pct(quick);
  $("#totals .skimrange").textContent = `In ${SCORED} seconds, the time a typical recruiter spends: ${pct(usual)}. In ${LONG}: ${pct(long)}. Separate from Fit: it asks how much a hurried reader gets, not how good the resume is. A model of recruiters' eyes, fitted to one study of 196 of them; it is not a measurement of yours.`;
  $("#totals .quality:not(.skim) b").textContent = pct(strong.score);
  $("#totals .quality:not(.skim) .qrange").textContent = `Likely range ${pct(strong.low)} to ${pct(strong.high)}. ${lower(beats(CALIBRATION.quality.q, strong.score))} of ${CALIBRATION.quality.resumes} real resumes scored lower.`;
  const calib = `<p class="quiet">The real resumes are mostly experienced people, not interns.${real && short ? ` Among one-page resumes, ${beats(short.q, whole.score)} of ${short.resumes} in this field scored lower than your fit.` : ""}${CALIBRATION.onePage ? ` ${lower(beats(CALIBRATION.onePage.quality.q, strong.score))} of ${CALIBRATION.onePage.quality.resumes} one-page resumes scored lower than your resume quality.` : ""}</p>`;
  $("#totals .sub").textContent = post ? `Requirements gives a skill full credit in a bullet under a job about this role, less under a job about something else, and a quarter when it is only in a skills list${a?.posting ? "" : ", weighted by how many postings name it"}. An applicant tracking system looking anywhere on the page would find ${pct(parts.listed)} of the list; ${pct(parts.bullets)} of it is in a bullet at all.` : "";

  const reads = post && gaps.length ? mostRead(viewer.layout, scansAt(SCORED), 2) : [];
  const fitDegree = a ? degreeFit(viewer.layout, a) : null, entries = parts.rel?.entries ?? [];
  const qfails = strong.checks.filter((c) => !c.ok), merged = mergeFixes(fixes, qfails);
  const goods = [...good.map((h) => h.good), ...distinct(layout, strong.checks.filter((c) => c.ok)).map((c) => c.good)];
  const actions = topActions({ gaps, points: (x) => worth(found, x), entries, habits: fixes, checks: qfails, degree: fitDegree, text: (ids) => ids.map((i) => viewer.layout.lines[i].text).join(" ") });
  const brief = resumeBrief({ fit: whole, parts, quick, usual, seconds: { quick: SKIM, usual: SCORED }, gaps: gaps.length, listed: listedOnly, offTopic: entries.filter((e) => !aboutRole(e)).length, entries: entries.length, actions });
  report = collectReport({ gaps, found, entries, fixes, qfails, merged, fitDegree, actions, whole, parts, strong, cells, have, post, his, hisGaps, quick: seenBy(SKIM), brief });

  const how = post ? `<p class="fine">For each one, say what you did with it and what came of it, in a bullet under a job or project. Only add what is true.</p>` : "";
  const warn = listedOnly ? `<p class="warnline">${listedOnly === 1 ? "One skill is" : `${listedOnly} skills are`} only in a skills list, which recruiters skip. Move ${listedOnly === 1 ? "it" : "them"} into a bullet (the yellow chips).</p>` : "";
  const skills = (scored.length ? how + warn + (gaps.length ? `<p class="legend"><i class="missing"></i><span>Not on your resume</span><i class="listed"></i><span>Only in a skills list</span><span>Select a chip to see how to fix it.</span></p>${chips(gaps, skillChip, 12, a?.posting ? "" : ", asked by fewer postings")}` : `<p class="fine">Every skill on the list is on your resume.</p>`) : "")
    + (reads.length ? `<p class="fine">Most recruiters read these lines first, so a true skill belongs in bullets like them: ${reads.map((x) => `<button type="button" class="bit yes" data-lines="${x.line}">${esc(x.text.length > 56 ? `${x.text.slice(0, 55)}…` : x.text)}</button>`).join(" ")}</p>` : "")
    + (have.length ? `<h3 class="sub-h">Already there <span>${have.length}</span></h3><p class="fine">The number is how many recruiters notice it. Select one to see it on your resume.</p>${chips(have, haveChip, 40)}` : "")
    + (extra.length ? `<h3 class="sub-h">Nice to have</h3>${extra.map((x) => `<div class="bits">${x.parts.map(bit).join("")}</div>`).join("")}` : "");
  const hisRare = hisScored.filter((x) => x.named != null && (x.parts.length === 1 || x.any) && x.named < 10);
  const hisBlock = post && his ? `<h3 class="sub-h">His list <span>${hisScored.length}</span></h3><p class="fine">${hisRare.length ? `Few postings ask for ${hisRare.map((x) => `${esc(x.say)} (${x.named}%)`).join(", ")}, so his list may not match what this role asks for. ` : ""}${hisScored.length === 1 ? "One item" : `${hisScored.length} items`}, and you show ${Math.round(hisTotals.covered * hisScored.length)} of them. He wants about ${pct(PASS)}. His list is short, so read it next to what postings ask for.</p>${chips(hisGaps, skillChip)}${hisHave.length ? `<p class="fine">Already there:</p>${chips(hisHave, haveChip, 40)}` : ""}` : "";
  const elig = a && (a.citizen >= 15 || a.clearance >= 15)
    ? cards([`<li class="half"><h3>Eligibility they name</h3><p>${[a.citizen >= 15 && `${a.citizen}% mention U.S. citizenship or export control`, a.clearance >= 15 && `${a.clearance}% a security clearance`].filter(Boolean).join(", ")}. A resume cannot change that, but if it applies to you, say so in one line near the top (for example "U.S. citizen").</p></li>`]) : "";
  const degree = (a ? cards([educationHTML(a, fitDegree)].filter(Boolean)) : "") + elig + hisBlock + (asks.length ? `<h3 class="sub-h">Ask yourself</h3>${cards(asks.map((q) => `<li class="ask"><h3>${esc(q.say)}</h3><p>${esc(q.ask)}</p></li>`))}` : "");
  $("#found").innerHTML = briefHTML(brief) + firstHTML(actions, brief.projected) + catsHTML([
    { id: "skills", title: "Skills", count: gaps.length, html: skills },
    { id: "work", title: "Your work", count: entries.filter((e) => !aboutRole(e)).length, html: relevanceHTML(parts.rel) },
    { id: "layout", title: "Layout and wording", count: merged.length, html: `${rows(merged.map(fixRow))}${goods.length ? `<p class="fine">Good: ${esc(goods.map((g) => g.toLowerCase()).join(", "))}.</p>` : ""}<p class="fine">Layout and wording mostly come from his videos. How well it is built does not depend on the role.</p>` },
    { id: "degree", title: "Degree and his list", count: (fitDegree && (fitDegree.state === "none" || fitDegree.state === "other") ? 1 : 0) + (post ? hisGaps.length : 0), html: degree },
  ])
    + `<details class="how"><summary>How this is worked out</summary>${onetHTML(role)}${calib}
      <p class="quiet">The counts of what postings ask for were made on ${builtOn()} and are redone every few months (research/requirements/rebuild.sh).</p>
      <p class="quiet"><b>Requirements</b> ${a?.posting ? `is the share of the posting's skills that are on your resume. A required skill counts in full and a preferred one half, and it is out of everything the posting lists, so a resume that shows every required skill but no preferred one scores below 100%. The list was read by an AI model and checked against the posting's text.` : post ? `is how much of what postings ask for is on your resume, out of what a typical posting names: about ${parts.typical} of the ${found.length} skills listed, the most-named first. Showing that much scores 100%, because nobody needs every skill and a posting that names Python rarely names all the other languages. Each skill counts as many points as the share of postings that name it. Read it as how much of the usual wording you cover, not as a chance of an interview.` : "is the share of his list for this role that you show in a bullet."}${post ? ` Where a skill sits matters: in a bullet under a job or project that is about the role it counts in full; under one about something else it counts 20% plus the rest in proportion to how much that job is about the role; only in a skills list it counts half, scaled down again when the work behind the list is not about the role. And only the best few count: a typical posting names about ${parts.typical} of the skills, so that many of the skills worth most to your resume are measured against the same number of the most-named ones. So listing every skill under an unrelated job, or in a long skills list, does not score like doing the work.` : ""}</p>
      <p class="quiet"><b>Visibility</b> is, of the skills that count, the share the simulated recruiters would see on the lines they read in ${SCORED} seconds (the buttons above the picture change what is drawn, not the score), so a missing skill is held against Requirements and not twice. <b>Clarity</b> is the share of the layout and wording checks that pass, nearly all from his videos.</p>
      <p class="quiet"><b>Fit</b>, the big number, is how well the resume fits the role, Requirements (55%) and Visibility (45%), held back by up to a quarter for layout and wording problems, in proportion to how little of your work is about the role (Relevance, on a scale where a resume plainly about the role counts as 70% and one below 15% as none, so a resume whose work is not about the role at all cannot score), and by up to 15% for ${parts.degree == null ? "a degree the postings do not name (not used here: these postings name no degrees)" : "a degree the postings do not name"}. A clean layout cannot make up for missing what the role asks for. The parts are measured. How much each counts is my judgement: no study has linked any of these to interviews or offers. The range is the lowest and highest overall under ${Object.keys(WEIGHTS).length} ways of weighing them: ${Object.keys(WEIGHTS).join("; ")}. Subjectivity is large, so read the range, not the middle.</p>
      <p class="quiet"><b>Relevance</b> asks whether the jobs and projects the skills sit in are about the role. Each one is scored on whether its title names the role's field and on how many of its lines name a skill of the role's field; the newest count most. A job whose title is in the field counts for at least half on its bullets even if they name no tool. So a resume that names Python and Git inside a cashier's bullets scores well on Requirements and poorly here. How many lines earn full marks (a third) is my judgement, so Relevance is also worked out with a stricter and a looser cutoff and the range on Fit covers both.</p>
      <p class="quiet"><b>Resume quality</b> does not depend on the role. It blends five parts: layout and wording (from his videos), impact (bullets with numbers and bullets that open with what you did), specificity (bullets that name a tool), the basics (contact line, education, work, skills) and length. Only the layout and wording part comes from his videos. The rest is common resume advice, not measured against interviews or offers, so the page shows a range under ${Object.keys(QUALITY_WEIGHTS).length} ways of weighing them: ${Object.keys(QUALITY_WEIGHTS).join("; ")}.</p>
      <p class="quiet">It looks for words, so it can miss a good sentence or credit a weak one. This is one recruiter's opinion, and only add what is true.</p>
      <p class="quiet">Postings come from the open <a href="https://github.com/kalil0321/ats-scrapers">Stapply dataset</a> (CC0) and are counted by <code>research/requirements/mine.mjs</code>. A skill is listed only when enough postings name it and clearly more than postings in general do. The colors are a <a href="https://github.com/kalebtkim/internships/tree/main/packages/resume-heatmap">simulation</a> fitted to eye tracking of 196 recruiters.</p></details>`
    + (r.search ? `<p class="fine"><a href="/#role=${r.search}">See open internships like this</a></p>` : "");
}

function show() {
  timer.set(seconds);
  viewer.show(seconds);
  $("#play").textContent = "Watch a scan";
  results();
}
const colors = (on) => { document.body.classList.toggle("bare", !on); $("#hide").textContent = on ? "Hide colors" : "Show colors"; };
const fit = () => viewer.fit($("#desk").clientWidth);

// ---------------------------------------------------------------- opening a file

function say(text, busy = false) {
  $("#say").hidden = !text;
  $("#say").textContent = text;
  $("#say").classList.toggle("busy", busy);
}
async function open(read) {
  say("Reading your resume", true);
  try {
    if (!await viewer.open(await read())) return;
    say("");
    scores.clear(); fixed.clear(); neat = null; built = null; catOpen.clear();
    const [first] = viewer.layout.pages;
    $("#work").style.setProperty("--shape", first.width / first.height);
    $("#start").hidden = true;
    $("#work").hidden = false;
    colors(true);
    fit();
    show();
    scrollTo({ top: 0 });
    $("#desk").scrollTop = 0;
  } catch (e) {
    say(e.message);
    // With a resume already open, the message would be out of sight with the start screen.
    if ($("#start").hidden) { $("#start").hidden = false; $("#work").hidden = true; }
  }
}
const openFile = (file) => file && open(() => file.arrayBuffer());

document.querySelectorAll("#resume-mode input[type=file]").forEach((i) => {
  const take = () => { openFile(i.files[0]); i.value = ""; };
  i.addEventListener("change", take);
  if (i.files.length) take(); // chosen before this script had loaded
});
$("#sample").addEventListener("click", () => open(async () => {
  const r = await fetch("sample.pdf");
  if (!r.ok) throw new Error("The sample did not load. Try again.");
  return r.arrayBuffer();
}));
addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("drop"); });
addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("drop"); });
addEventListener("drop", (e) => {
  e.preventDefault(); document.body.classList.remove("drop");
  const file = e.dataTransfer.files[0];
  // An image is a portfolio screenshot, and mode.js shows that side; a PDF is a resume.
  if (file?.type.startsWith("image/")) return document.dispatchEvent(new CustomEvent("reviewer:image", { detail: file }));
  document.dispatchEvent(new CustomEvent("reviewer:pdf"));
  openFile(file);
});

// ---------------------------------------------------------------- controls

// Ticks the same distance apart. 7.4 is Ladders' first look and 20 the median time on a resume (Pina et al.); the model was fitted to views of 5.7 to 43 s (their 10th to 90th percentile),
// so 45 s (189 of the 2,043 views were that long) and 60 s (68) are at the thin end of what it was fitted to.
const timer = timeSlider($("#times"), [5, 7.4, 10, 15, 20, 30, 45, 60].map((s) => ({ value: s, label: `${s}s`, title: `${s} seconds` })), {
  value: seconds, label: "How many seconds the recruiter looks, for the picture", onChange: (s) => { seconds = s; show(); },
});
$("#hide").addEventListener("click", () => colors(document.body.classList.contains("bare")));
$("#export").addEventListener("click", async () => {
  const button = $("#export"), was = button.textContent;
  button.disabled = true; button.textContent = "Preparing…";
  try { await exportPdf({ viewer, doc: pdfDoc, report }); }
  catch (e) { say(`The report could not be made: ${e.message}`); }
  finally { button.disabled = false; button.textContent = was; }
});
$("#play").addEventListener("click", () => {
  if ($("#play").textContent !== "Watch a scan") return show();
  colors(true);
  $("#tip").hidden = true;
  viewer.play(seconds, (clock) => { $("#play").textContent = clock === null ? "Show everyone" : `Stop (${clock.toFixed(1)} s)`; });
});

const linesIn = (e) => { const b = e.target.closest?.("[data-lines]"); return b ? b.dataset.lines.split(",").map(Number) : []; };
/** Marks lines on the resume. Lines that follow each other share a box. */
function mark(ids) {
  document.querySelectorAll("#sheet .spot").forEach((x) => x.remove());
  if (!ids.length) return;
  const { pages } = viewer.layout, width = Math.max(...pages.map((p) => p.width)), height = pages.at(-1).top + pages.at(-1).height;
  $("#sheet").append(...boxesOf(viewer.layout, ids).map((b) => {
    const el = Object.assign(document.createElement("div"), { className: "spot" });
    Object.assign(el.style, { left: `${(b.x - 5) / width * 100}%`, top: `${(b.y - 2) / height * 100}%`, width: `${(b.right - b.x + 10) / width * 100}%`, height: `${(b.bottom - b.y + 4) / height * 100}%` });
    return el;
  }));
}
const still = matchMedia("(prefers-reduced-motion: reduce)");
for (const type of ["pointerover", "focusin"]) $("#found").addEventListener(type, (e) => mark(linesIn(e)));
for (const type of ["pointerleave", "focusout"]) $("#found").addEventListener(type, () => mark([]));
// What he opens or closes by hand is remembered; the first actions can open the category they come from.
$("#found").addEventListener("click", (e) => {
  const summary = e.target.closest("details.cat > summary");
  if (summary) setTimeout(() => { catOpen.set(summary.parentElement.id.slice(4), summary.parentElement.open); syncToggle(); });
  if (e.target.closest("#cats-toggle")) return cats(!allCats().every((d) => d.open));
  const to = e.target.closest("[data-cat]");
  if (to) { const d = catOf(to.dataset.cat); d.open = true; catOpen.set(to.dataset.cat, true); syncToggle(); d.scrollIntoView({ block: "start", behavior: still.matches ? "auto" : "smooth" }); d.querySelector("summary").focus({ preventScroll: true }); return; }
  const lines = linesIn(e);
  if (!lines.length) return;
  mark(lines);
  $("#sheet .spot").scrollIntoView({ block: "nearest", behavior: still.matches ? "auto" : "smooth" });
});
$("#sheet").addEventListener("pointermove", (e) => {
  const seen = document.body.classList.contains("bare") ? null : viewer.seenUnder(e), tip = $("#tip");
  tip.hidden = seen === null;
  if (seen === null) return;
  tip.textContent = `${pct(seen)} of recruiters look here`;
  tip.style.left = `${Math.min(e.clientX + 14, innerWidth - 220)}px`;
  tip.style.top = `${e.clientY + 16}px`;
});
$("#sheet").addEventListener("pointerleave", () => { $("#tip").hidden = true; });
new ResizeObserver(fit).observe($("#desk"));

// ---------------------------------------------------------------- a job posting

// A newly read posting becomes the role being judged. Taking a skill out of it keeps whatever role is showing.
let before = role, shownPosting = null;
onPosting((p) => {
  const fresh = p && `${p.title}|${p.company}|${p.chars}` !== shownPosting;
  shownPosting = p ? `${p.title}|${p.company}|${p.chars}` : null;
  if (p) {
    ROLES = { posting: postingRole(p), ...LISTED };
    if (fresh) { if (role !== "posting") before = role; role = "posting"; }
  } else {
    ROLES = LISTED;
    if (role === "posting") role = LISTED[before] ? before : "software";
  }
  scores.clear();
  if (!$("#work").hidden) results();
});
