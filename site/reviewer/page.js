// The resume check: a heatmap of where recruiters look, next to one recruiter's list for the role.

import { Viewer } from "./heatmap.js";
import { check, clarity, degreeFit, degreeScore, habits, mostRead, overall, totals, WEIGHTS, worth } from "./check.js";
import { scoreParts } from "./score.js";
import { quality, WEIGHTS as QUALITY_WEIGHTS } from "./quality.js";
import { fieldSkills, postingAsked, postingRole, roleField, roleTitles } from "./target.js";
import { onPosting, posting } from "./posting-panel.js";
import { HIS } from "./hisshare.js";
import { NEEDS } from "./needs.js";
import { BUILT, LISTS, NAMES } from "./asked.js";

/** When the counts of what postings ask for were made, and how many months old that is once it passes five. */
const builtOn = () => new Date(`${BUILT}T12:00:00`).toLocaleDateString("en", { month: "long", year: "numeric" });
const stale = () => { const months = Math.floor((Date.now() - Date.parse(BUILT)) / (30.44 * 864e5)); return months >= 5 ? months : 0; };
import { skillFind } from "./skills.js";
import * as ONET from "./onet.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const pct = (v) => `${Math.round(v * 100)}%`;
const watch = (id, at) => `https://www.youtube.com/watch?v=${id}&t=${at}s`;
/** The share of his list he says he has to find. */
const PASS = 0.75;
/** Below this share, most recruiters miss something that is on the page. */
const FEW = 0.25;

const viewer = new Viewer($("#sheet"), async (data) => {
  const pdf = await import("./pdf.min.mjs");
  pdf.GlobalWorkerOptions.workerSrc = new URL("pdf.worker.min.mjs", import.meta.url).href;
  return pdf.getDocument({ data }).promise;
});
// Every role: his list where he made one, and the roles postings alone define (keys i-… and j-… in asked.js).
const LISTED = { ...NEEDS };
for (const [k, v] of Object.entries(LISTS)) if (v[5]) { const [kind, group, name, search] = v[5]; LISTED[k] = { level: kind, group, name, search, videos: 0, needs: null }; }
// A job posting, once read, is the first role in the list (key "posting") and the one judged.
let ROLES = LISTED;
let seconds = 20, role = "software", level;
try { const last = localStorage.getItem("resume-role"); if (ROLES[last]) role = last; } catch { /* private window */ }

/** What the postings behind a role ask for, as a list for check(), and the degree and majors they name. */
function asked(key) {
  if (key === "posting") return postingAsked(posting());
  const a = LISTS[key];
  if (!a) return null;
  const pairs = (flat) => Array.from({ length: flat.length / 2 }, (_, i) => [NAMES[flat[i * 2]], flat[i * 2 + 1]]);
  return { n: a[0], employers: a[1], parts: pairs(a[2]).map(([name, share]) => ({ name, share, find: skillFind(name) })), majors: pairs(a[3]), degrees: a[4], pooled: !!a[6], citizen: a[7]?.[0] ?? 0, clearance: a[7]?.[1] ?? 0 };
}
/** check() over the postings' list. Each skill is its own item, and asking for one is a share of postings, not a rule. */
const askedFound = (key) => check(viewer.layout, { needs: asked(key).parts.map((p) => ({ say: p.name, share: p.share, label: p.label, parts: [{ name: p.name, find: p.find }] })) });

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
  return `<details><summary>What the work involves, from O*NET</summary><p class="quiet">Closest occupations: ${esc(names.join(", "))}.${edu ? ` Usual education: ${esc(edu[0].toLowerCase())} (${edu[1]}% of workers), ${edu[2]}% say a bachelor's or more.` : ""}</p>
    <ul class="plain">${tasks.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
    <p class="quiet">The tasks workers rate most important. This page includes information from the <a href="https://www.onetcenter.org/database.html">O*NET 31.1 Database</a> by the U.S. Department of Labor, Employment and Training Administration (USDOL/ETA). Used under the <a href="https://www.onetcenter.org/license_db.html">CC BY 4.0</a> license. O*NET® is a trademark of USDOL/ETA. Kaleb Kim has modified all or some of this information: the occupations are matched to this role by job title and only the most important tasks are shown (<a href="https://github.com/kalebtkim/internships/blob/main/research/requirements/onet.mjs">how</a>). USDOL/ETA has not approved, endorsed, or tested these modifications.</p></details>`;
}

// ---------------------------------------------------------------- choosing a role

const scores = new Map();   // role -> its four parts and the overall, for this resume at this scan length
let neat = null;            // clarity does not depend on the role
let built = null;           // nor does how well the resume is built
const strength = () => (built ??= quality(viewer.layout));
/** The four parts of the overall score for one role. Requirements and visibility are the postings' list where there is one. */
function partsOf(key, found = asked(key) ? askedFound(key) : check(viewer.layout, NEEDS[key])) {
  const a = asked(key);
  neat ??= clarity(habits(viewer.layout));
  // Relevance asks about the role's whole field: for a role from the list, the skills of every role in its group that at least a quarter of postings name;
  // for a posting, its own skills (a required one counts in full, a preferred one half) and, if it names a field, that field's.
  // His list counts each of its skills the same.
  const own = a ? a.parts.map((p) => ({ key: p.name, find: p.find, weight: p.share })) : NEEDS[key].needs.filter((n) => !n.extra && !n.ask).flatMap((n) => n.parts.map((p) => ({ key: p.name, find: p.find, weight: 1 })));
  const field = key === "posting" ? { titles: ROLES[key].titles, field: ROLES[key].field, fieldName: ROLES[key].posting.group } : { ...roleTitles(ROLES[key]), fieldName: roleField(ROLES[key]) };
  return scoreParts(viewer.layout, viewer.scans, { found, own, ...field, list: !!a, degree: a ? degreeScore(degreeFit(viewer.layout, a)) : null, clarity: neat });
}
const scoreOf = (key) => {
  if (!scores.has(key)) { const parts = partsOf(key); scores.set(key, { parts, ...overall(parts, { relevanceGate: parts.relMargin }) }); }
  return scores.get(key).score;
};

/** One kind of job at a time, or both once something is typed. */
function drawRoles() {
  const want = $("#find-role").value.trim().toLowerCase();
  const shown = Object.entries(ROLES).filter(([, r]) => want ? `${r.name} ${r.group}`.toLowerCase().includes(want) : r.level === level);
  // A name that starts with it, then one that has it, then a group that has it.
  const rank = (r) => { const n = r.name.toLowerCase(); return n.startsWith(want) ? 2 : n.includes(want) ? 1 : 0; };
  if (want) shown.sort(([, a], [, b]) => rank(b) - rank(a));
  $("#role-list").innerHTML = [...Map.groupBy(shown, ([, r]) => r.group)].map(([group, roles]) => `<p class="part">${group}</p>${roles.map(([k, r]) =>
    `<button type="button" class="opt" data-role="${k}" aria-current="${k === role}"><span class="opt-t">${esc(r.name)}${want ? ` <small>${r.level === "job" ? "Full-time" : "Internship"}</small>` : ""}</span><span class="opt-n">${pct(scoreOf(k))}</span></button>`).join("")}`).join("") || `<p class="hint">No role has that name.</p>`;
  document.querySelectorAll("#level button").forEach((b) => b.setAttribute("aria-pressed", !want && b.dataset.level === level));
}
const menu = $("#roles");
menu.addEventListener("beforetoggle", (e) => {
  if (e.newState !== "open") return;
  const r = $("#role").getBoundingClientRect();
  menu.style.setProperty("--x", `${Math.max(12, Math.min(r.left, innerWidth - 352))}px`);
  menu.style.setProperty("--y", `${r.bottom + 6}px`);
  menu.style.setProperty("--h", `${innerHeight - r.bottom - 18}px`);
  level = ROLES[role].level;
  $("#find-role").value = "";
  drawRoles();
});
menu.addEventListener("toggle", (e) => {
  if (e.newState !== "open") return;
  $("#role-list [aria-current=true]").scrollIntoView({ block: "center" });
  if (matchMedia("(hover: hover)").matches) $("#find-role").focus({ preventScroll: true });
});
$("#find-role").addEventListener("input", drawRoles);
menu.addEventListener("keydown", (e) => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key], all = [...menu.querySelectorAll("[data-role]")];
  if (e.key === "Enter" && e.target.id === "find-role") { e.preventDefault(); all[0]?.click(); }
  if (!step) return;
  e.preventDefault();
  const at = all.indexOf(document.activeElement) + step;
  (at < 0 ? $("#find-role") : all[at])?.focus();
});
menu.addEventListener("click", (e) => {
  const { role: key, level: kind } = e.target.closest("button")?.dataset ?? {};
  if (kind) { level = kind; $("#find-role").value = ""; drawRoles(); menu.scrollTop = 0; }
  if (!key) return;
  role = key;
  if (role !== "posting") try { localStorage.setItem("resume-role", role); } catch { /* private window: kept for this visit only */ }
  menu.hidePopover();
  results();
});

// ---------------------------------------------------------------- results

const spot = (p) => `<button type="button" class="bit yes" data-lines="${p.lines}">${esc(p.name)}</button>`;
const bit = (p) => p.state === "shown" ? spot(p) : `<span class="bit ${p.state}">${esc(p.name)}</span>`;

/** Something not fully there: what is missing first, then what only sits in a skills list, then what he would find. */
function gapHTML(r) {
  const order = ["missing", "listed", "shown"], parts = [...r.parts].sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
  const alone = parts.length === 1, listed = parts.filter((p) => p.state === "listed");
  // His items are often bundles ("SQL, APIs, cloud and AI") that no one posting names whole, so a bundle shows each skill's share instead.
  const one = r.parts.length === 1 || r.any, rare = r.named != null && one && r.named < 10;
  const spread = r.label ? `The posting lists it as ${r.label}.` : r.share != null ? `${r.share}% of the postings name it.` : r.named == null ? null : one ? `${r.named}% of the postings name ${r.parts.length === 1 ? "it" : "one of these"}.` : `Postings name: ${r.parts.map((p, i) => `${p.name} ${r.partShares[i]}%`).join(", ")}.`;
  const notes = [spread, rare && "Few postings ask for it, so it matters less than his list suggests.", r.any && !alone && "One of these is enough.", listed.length && `${alone ? "It is" : listed.length === 1 ? `${listed[0].name} is` : "The yellow ones are"} only in a skills list or a title, which recruiters skip. Use ${listed.length === 1 ? "it" : "them"} in a bullet.`, r.tip].filter(Boolean);
  return `<li${r.covered ? ` class="half"` : ""}><h3>${esc(r.say)}</h3>${alone ? "" : `<div class="bits">${parts.map(bit).join("")}</div>`}${notes.map((n) => `<p>${esc(n)}</p>`).join("")}</li>`;
}
function haveHTML(r) {
  const lines = r.parts.flatMap((p) => p.lines), low = r.seen < FEW;
  return `<li><button type="button" data-lines="${[...new Set(lines)]}"><span>${esc(r.say)}</span><span${low ? ` class="low"` : ""}>${low ? "Only " : ""}${pct(r.seen)} notice</span></button></li>`;
}
const fixHTML = (h) => `<li class="half"><h3>${esc(h.bad)}</h3><p>${esc(h.why)}${h.video ? ` <a href="${watch(h.video, h.at)}">Hear him say it</a>` : ""}</p>${h.lines.length ? `<div class="bits"><button type="button" class="bit listed" data-lines="${h.lines}">Show me where</button></div>` : ""}</li>`;
const block = (title, count, body) => body ? `<h2>${title}${count ? `<span>${count}</span>` : ""}</h2>${body}` : "";
const cards = (items) => items.length ? `<ul class="cardlist">${items.join("")}</ul>` : "";

/** The skills postings ask for, as chips: green when in a bullet, yellow when only listed, grey when missing. */
function askedHTML(found) {
  return `<div class="bits">${found.map((r) => { const p = r.parts[0], s = `<small>${r.share}%</small>`;
    return p.state === "shown" ? `<button type="button" class="bit yes" data-lines="${p.lines}">${esc(r.say)} ${s}</button>` : `<span class="bit ${p.state}">${esc(r.say)} ${s}</span>`; }).join("")}</div>`;
}

/** How much of the resume's work is about the role: each job or project, newest first, with what made its score. */
function relevanceHTML(rel) {
  if (!rel) return "";
  const text = (ids) => ids.map((i) => viewer.layout.lines[i].text).join(" ");
  const items = rel.entries.map((e) => {
    const name = e.head.length ? text(e.head) : "Bullets with no title line", verdict = !e.known ? "Not counted." : e.score >= 0.67 ? "About this role." : e.score >= 0.34 ? "Partly about this role." : "Not much about this role.";
    const why = !e.known ? "Nothing in it says what field it is in: its title is not a kind of job and its lines name none of the role's skills. Name the tools or the field and it will count." : [e.title === true && "Its title is in the field.", e.title === false && "Its title is not in the field.", `${pct(e.lines)} of its lines name a skill of the role's field.`].filter(Boolean).join(" ");
    return `<li${e.known && e.score >= 0.67 ? "" : ` class="half"`}><h3>${esc(name.length > 80 ? `${name.slice(0, 79)}…` : name)}</h3><p>${verdict} ${why}</p>${e.hits.length ? `<div class="bits"><button type="button" class="bit yes" data-lines="${e.hits}">Show those lines</button></div>` : ""}</li>`;
  });
  return block("Is your work about this role?", rel.entries.length, `<p class="fine">Naming the right skills does not help much if the jobs and projects they sit in are about something else. Each is judged on its title and on its bullets, and the newest count most.${rel.score < 0.4 ? " Most of your work here is about something else, which holds the overall score down. If a job or project does involve this field, say so in its title line and bullets." : ""}</p>${cards(items)}`);
}

/** Where the sample leaves the share: at 95%, a share from n postings is within about 98/sqrt(n) points. */
const margin = (n) => Math.max(1, Math.round(98 / Math.sqrt(n)));

function results() {
  const r = ROLES[role], a = asked(role), post = a ? askedFound(role) : null, his = r.needs ? check(viewer.layout, r) : null;
  his?.forEach((x, i) => { const h = HIS[role]?.[1][i]; x.named = h?.[0]; x.partShares = h?.[1]; });   // how many postings name this item of his, and each skill in it
  // The postings' list is the headline where there is one: it is long, weighted by how many postings name each skill, and counted the same for every role. His list is short, so it gets its own block.
  const found = post ?? his, hisTotals = post && his ? totals(his, viewer.scans) : null;
  const scored = found.filter((x) => x.scored), have = scored.filter((x) => x.present === 1 && x.covered === 1);
  // A skill that is not fully there: the most asked for first, since a rare one matters less. His list: the least covered first.
  const gaps = scored.filter((x) => x.covered < 1).sort((x, y) => post ? (y.share ?? 0) - (x.share ?? 0) : x.covered - y.covered);
  const listedOnly = gaps.flatMap((x) => x.parts).filter((p) => p.state === "listed").length;
  const start = gaps.slice(0, 3);
  const extra = (his ?? []).filter((x) => x.extra), asks = (his ?? []).filter((x) => x.ask), layout = habits(viewer.layout), fixes = layout.filter((h) => !h.ok), good = layout.filter((h) => h.ok);
  const full = r.level === "job", hisScored = his ? his.filter((x) => x.scored) : [];
  const hisGaps = hisScored.filter((x) => x.covered < 1).sort((x, y) => x.covered - y.covered), hisHave = hisScored.filter((x) => x.covered === 1);

  $("#role-name").textContent = r.name;
  const level = full ? "Full-time" : "Internship", sample = a && !a.posting ? `${a.n.toLocaleString()} recent US postings at ${a.employers.toLocaleString()} employers` : "";
  $("#from").innerHTML = (a?.posting ? `From the posting you gave, read by an AI model: ${r.posting.required.length} required and ${r.posting.preferred.length} preferred skills. A required skill counts in full and a preferred one half. Check the list in the Job posting box at the top.` : a ? `${a.pooled ? `Too few ${full ? "full-time" : "internship"} postings of this kind to count on their own, so this is ${sample}, internships and full-time together` : `${level} list from ${sample}`} (the open Stapply job dataset), counted ${builtOn()}. Each share is within about ${margin(a.n)} points.${stale() ? ` <b>These counts are ${stale()} months old and postings change, so treat them as a guide.</b>` : ""}` : "")
    + (r.needs ? `${a ? " " : ""}${full ? "Full-time" : "Internship"} list from <a href="${watch(r.video, r.at)}">Headless Headhunter</a>, who has shown one in ${r.videos} ${r.videos === 1 ? "video, so treat it as a rough guide" : "videos"}${a ? ", counted separately below" : ""}.${full && !a ? " Full-time lists ask for more, so gaps are normal for a student." : ""}` : "");
  // The numbers are built once, so the bars slide between roles.
  if (!$(".overall")) $("#totals").innerHTML = `<div class="overall"><div><b></b><span></span></div><p class="range"></p></div>
    <div class="nums four">${["requirements", "visibility", "relevance", "clarity"].map((k) => `<div><b></b><h3></h3><span></span><i></i></div>`).join("")}</div><p class="quiet sub"></p>
    <div class="quality"><b></b><div><h3>Resume quality</h3><span>how well it is built, whatever the job: bullets, tools named, contact and sections, length and layout</span><p class="qrange"></p></div></div>`;
  scores.delete(role);
  const parts = partsOf(role, found), whole = overall(parts, { relevanceGate: parts.relMargin });
  scores.set(role, { parts, ...whole });
  $(".overall b").textContent = pct(whole.score);
  $(".overall span").textContent = `Fit for ${r.name}`;
  $(".range").textContent = `Likely range ${pct(whole.low)} to ${pct(whole.high)}. A judgement, not a measurement.`;
  const cells = [["requirements", "Requirements", post ? "of what postings ask for is on your resume" : "of his list is on your resume"], ["visibility", "Visibility", `of the skills you show get noticed in ${Math.round(seconds)} seconds`], ["relevance", "Relevance", parts.relevance == null ? "no jobs or projects found to judge" : "of your work is about this role"], ["clarity", "Clarity", "of the layout and wording checks pass"]];
  document.querySelectorAll(".nums > div").forEach((el, i) => {
    const [k, name, what] = cells[i];
    el.querySelector("b").textContent = parts[k] == null ? "–" : pct(parts[k]); el.querySelector("h3").textContent = name; el.querySelector("span").textContent = what; el.querySelector("i").style.width = parts[k] == null ? "0" : pct(parts[k]);
  });
  const strong = strength();
  $(".quality b").textContent = pct(strong.score);
  $(".qrange").textContent = `Likely range ${pct(strong.low)} to ${pct(strong.high)}. Does not depend on the role.`;
  $(".sub").textContent = post ? `Requirements gives a skill full credit in a bullet under a job about this role, less under a job about something else, and half when it is only in a skills list${a?.posting ? "" : ", weighted by how many postings name it"}. An applicant tracking system looking anywhere on the page would find ${pct(parts.listed)} of the list; ${pct(parts.bullets)} of it is in a bullet at all.` : "";

  const reads = post && gaps.length ? mostRead(viewer.layout, viewer.scans, 2) : [];
  const degrees = a ? cards([educationHTML(a, degreeFit(viewer.layout, a))].filter(Boolean)) : "";
  const elig = a && (a.citizen >= 15 || a.clearance >= 15)
    ? cards([`<li class="half"><h3>Eligibility they name</h3><p>${[a.citizen >= 15 && `${a.citizen}% mention U.S. citizenship or export control`, a.clearance >= 15 && `${a.clearance}% a security clearance`].filter(Boolean).join(", ")}. A resume cannot change that, but if it applies to you, say so in one line near the top (for example "U.S. citizen").</p></li>`]) : "";
  const first = start.length > 1 ? `<div class="start-here"><h2>Start here</h2><p>${start.map((x) => `<b>${esc(x.say)}</b>${x.label ? ` <small>${x.label}, +${worth(found, x)} points</small>` : x.share ? ` <small>${x.share}% name it, +${worth(found, x)} points</small>` : ""}`).join("; ")}.${listedOnly ? ` ${listedOnly === 1 ? "One skill is" : `${listedOnly} skills are`} only in a skills list, which recruiters skip. Move ${listedOnly === 1 ? "it" : "them"} into a bullet.` : ""} Add only what is true.</p>${reads.length ? `<p class="plain">Most recruiters read these lines first, so a true skill belongs in bullets like them: ${reads.map((x) => `<button type="button" class="bit yes" data-lines="${x.line}">${esc(x.text.length > 56 ? `${x.text.slice(0, 55)}…` : x.text)}</button>`).join(" ")}</p>` : ""}</div>` : "";
  // The postings' list can be long. The most asked for come first and the rest fold away.
  const SHOW = 12, shown = post ? gaps.slice(0, SHOW) : gaps, more = post ? gaps.slice(SHOW) : [];
  const how = post ? `<p class="fine">For each one, say what you did with it and what came of it, in a bullet under a job or project. Only add what is true.</p>` : "";
  const hisRare = hisScored.filter((x) => x.named != null && (x.parts.length === 1 || x.any) && x.named < 10);
  const hisBlock = post && his ? block("His list", hisScored.length, `<p class="fine">${hisRare.length ? `Few postings ask for ${hisRare.map((x) => `${esc(x.say)} (${x.named}%)`).join(", ")}, so his list may not match what this role asks for. ` : ""}${hisScored.length === 1 ? "One item" : `${hisScored.length} items`}, and you show ${Math.round(hisTotals.covered * hisScored.length)} of them. He wants about ${pct(PASS)}. His list is short, so read it next to what postings ask for.</p>${cards(hisGaps.map(gapHTML))}${hisHave.length ? `<ul class="have">${hisHave.map(haveHTML).join("")}</ul>` : ""}`) : "";
  $("#found").innerHTML = first + block("Fix these", gaps.length, how + cards(shown.map(gapHTML)) + (more.length ? `<details class="more"><summary>${more.length} more${a?.posting ? "" : ", asked by fewer postings"}</summary>${cards(more.map(gapHTML))}</details>` : ""))
    + block("Already there", have.length, have.length ? `<ul class="have">${have.map(haveHTML).join("")}</ul>` : "")
    + relevanceHTML(parts.rel)
    + hisBlock
    + block("Your degree", 0, degrees)
    + block("Also asked", 0, elig)
    + block("Layout and wording", fixes.length, `${cards(fixes.map(fixHTML))}${good.length ? `<p class="fine">Good: ${esc(good.map((h) => h.good.toLowerCase()).join(", "))}.</p>` : ""}`)
    + block("How well it is built", strong.checks.filter((c) => !c.ok).length, `<p class="fine">These do not depend on the role: they are what makes a resume worth reading for any job.</p>${cards(strong.checks.filter((c) => !c.ok).map(fixHTML))}${strong.checks.some((c) => c.ok) ? `<p class="fine">Good: ${esc(strong.checks.filter((c) => c.ok).map((c) => c.good.toLowerCase()).join(", "))}.</p>` : ""}`)
    + block("Ask yourself", 0, cards(asks.map((q) => `<li class="ask"><h3>${esc(q.say)}</h3><p>${esc(q.ask)}</p></li>`)))
    + block("Nice to have", 0, extra.map((x) => `<div class="bits">${x.parts.map(bit).join("")}</div>`).join(""))
    + onetHTML(role)
    + `<details><summary>How the scores work</summary>
      <p class="quiet">The counts of what postings ask for were made on ${builtOn()} and are redone every few months (research/requirements/rebuild.sh).</p>
      <p class="quiet"><b>Requirements</b> ${a?.posting ? `is the share of the posting's skills that are on your resume. A required skill counts in full and a preferred one half, and it is out of everything the posting lists, so a resume that shows every required skill but no preferred one scores below 100%. The list was read by an AI model and checked against the posting's text.` : post ? `is how much of what postings ask for is on your resume, out of what a typical posting names: about ${parts.typical} of the ${found.length} skills listed, the most-named first. Showing that much scores 100%, because nobody needs every skill and a posting that names Python rarely names all the other languages. Each skill counts as many points as the share of postings that name it. Read it as how much of the usual wording you cover, not as a chance of an interview.` : "is the share of his list for this role that you show in a bullet."}${post ? ` Where a skill sits matters: in a bullet under a job or project that is about the role it counts in full; under one about something else it counts 20% plus the rest in proportion to how much that job is about the role; only in a skills list it counts half, scaled down again when the work behind the list is not about the role. And only the best few count: a typical posting names about ${parts.typical} of the skills, so that many of the skills worth most to your resume are measured against the same number of the most-named ones. So listing every skill under an unrelated job, or in a long skills list, does not score like doing the work.` : ""}</p>
      <p class="quiet"><b>Visibility</b> is, of the skills that count, the share the simulated recruiters would see on the lines they read in the time you chose, so a missing skill is held against Requirements and not twice. <b>Clarity</b> is the share of the layout and wording checks that pass, nearly all from his videos.</p>
      <p class="quiet"><b>Fit</b>, the big number, is how well the resume fits the role, Requirements (55%) and Visibility (45%), held back by up to a quarter for layout and wording problems, in proportion to how little of your work is about the role (Relevance, on a scale where a resume plainly about the role counts as 70% and one below 15% as none, so a resume whose work is not about the role at all cannot score), and by up to 15% for ${parts.degree == null ? "a degree the postings do not name (not used here: these postings name no degrees)" : "a degree the postings do not name"}. A clean layout cannot make up for missing what the role asks for. The parts are measured. How much each counts is my judgement: no study has linked any of these to interviews or offers. The range is the lowest and highest overall under ${Object.keys(WEIGHTS).length} ways of weighing them: ${Object.keys(WEIGHTS).join("; ")}. Subjectivity is large, so read the range, not the middle.</p>
      <p class="quiet"><b>Relevance</b> asks whether the jobs and projects the skills sit in are about the role. Each one is scored on whether its title names the role's field and on how many of its lines name a skill of the role's field; the newest count most. A job whose title is in the field counts for at least half on its bullets even if they name no tool. So a resume that names Python and Git inside a cashier's bullets scores well on Requirements and poorly here. How many lines earn full marks (a third) is my judgement, so Relevance is also worked out with a stricter and a looser cutoff and the range on Fit covers both.</p>
      <p class="quiet"><b>Resume quality</b> does not depend on the role. It blends five parts: layout and wording (from his videos), impact (bullets with numbers and bullets that open with what you did), specificity (bullets that name a tool), the basics (contact line, education, work, skills) and length. Only the layout and wording part comes from his videos. The rest is common resume advice, not measured against interviews or offers, so the page shows a range under ${Object.keys(QUALITY_WEIGHTS).length} ways of weighing them: ${Object.keys(QUALITY_WEIGHTS).join("; ")}.</p>
      <p class="quiet">It looks for words, so it can miss a good sentence or credit a weak one. This is one recruiter's opinion, and only add what is true.</p>
      <p class="quiet">Postings come from the open <a href="https://github.com/kalil0321/ats-scrapers">Stapply dataset</a> (CC0) and are counted by <code>research/requirements/mine.mjs</code>. A skill is listed only when enough postings name it and clearly more than postings in general do. The colors are a <a href="https://github.com/kalebtkim/internships/tree/main/packages/resume-heatmap">simulation</a> fitted to eye tracking of 196 recruiters.</p></details>`
    + (r.search ? `<p class="fine"><a href="/#role=${r.search}">See open internships like this</a></p>` : "");
}

function show() {
  document.querySelectorAll("#times button").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.s === seconds));
  viewer.show(seconds);
  scores.clear();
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
    scores.clear(); neat = null; built = null;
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

$("#times").addEventListener("click", (e) => { const s = e.target.dataset.s; if (s) { seconds = +s; show(); } });
$("#hide").addEventListener("click", () => colors(document.body.classList.contains("bare")));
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
  const { lines, pages } = viewer.layout, width = Math.max(...pages.map((p) => p.width)), height = pages.at(-1).top + pages.at(-1).height;
  const boxes = [];
  for (const i of [...ids].sort((a, b) => a - b)) {
    const l = lines[i], last = boxes.at(-1), box = { i, x: l.x, y: l.y, right: l.x + l.w, bottom: l.y + l.h };
    if (last && i === last.i + 1 && box.y - last.bottom < l.h && box.y >= last.y) Object.assign(last, { i, x: Math.min(last.x, box.x), right: Math.max(last.right, box.right), bottom: box.bottom });
    else boxes.push(box);
  }
  $("#sheet").append(...boxes.map((b) => {
    const el = Object.assign(document.createElement("div"), { className: "spot" });
    Object.assign(el.style, { left: `${(b.x - 5) / width * 100}%`, top: `${(b.y - 2) / height * 100}%`, width: `${(b.right - b.x + 10) / width * 100}%`, height: `${(b.bottom - b.y + 4) / height * 100}%` });
    return el;
  }));
}
const still = matchMedia("(prefers-reduced-motion: reduce)");
for (const type of ["pointerover", "focusin"]) $("#found").addEventListener(type, (e) => mark(linesIn(e)));
for (const type of ["pointerleave", "focusout"]) $("#found").addEventListener(type, () => mark([]));
$("#found").addEventListener("click", (e) => {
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
