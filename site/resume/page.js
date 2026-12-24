// The resume check: a heatmap of where recruiters look, next to one recruiter's list for the role.

import { Viewer } from "./heatmap.js";
import { check, habits, totals } from "./check.js";
import { NEEDS } from "./needs.js";
import { LISTS, NAMES } from "./asked.js";
import { skillFind } from "./skills.js";
import { DEGREES, MAJORS } from "./majors.js";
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
const ROLES = { ...NEEDS };
for (const [k, v] of Object.entries(LISTS)) if (v[5]) { const [kind, group, name, search] = v[5]; ROLES[k] = { level: kind, group, name, search, videos: 0, needs: null }; }
let seconds = 20, role = "software", level;
try { const last = localStorage.getItem("resume-role"); if (ROLES[last]) role = last; } catch { /* private window */ }

/** What the postings behind a role ask for, as a list for check(), and the degree and majors they name. */
function asked(key) {
  const a = LISTS[key];
  if (!a) return null;
  const pairs = (flat) => Array.from({ length: flat.length / 2 }, (_, i) => [NAMES[flat[i * 2]], flat[i * 2 + 1]]);
  return { n: a[0], employers: a[1], parts: pairs(a[2]).map(([name, share]) => ({ name, share, find: skillFind(name) })), majors: pairs(a[3]), degrees: a[4] };
}
/** check() over the postings' list. Each skill is its own item, and asking for one is a share of postings, not a rule. */
const askedFound = (key) => check(viewer.layout, { needs: asked(key).parts.map((p) => ({ say: p.name, share: p.share, parts: [{ name: p.name, find: p.find }] })) });

/** The education section against what the postings name. */
function educationHTML(a) {
  const { lines, sections } = viewer.layout;
  const text = sections.filter((s) => s.type === "education").flatMap((s) => s.lines.map((i) => lines[i].text)).join(" ");
  if (!text) return `<li class="half"><h3>No education section found</h3><p>${a.degrees[0] ? `${a.degrees[0]}% of the postings that name a degree ask for a bachelor's. ` : ""}Add the degree, the school and the month you finish.</p></li>`;
  const mine = Object.entries(MAJORS).filter(([, re]) => re.test(text)).map(([n]) => n), asked = a.majors.map(([n]) => n);
  const level = Object.keys(DEGREES).filter((k) => DEGREES[k].test(text));
  const hit = mine.filter((n) => asked.includes(n));
  if (!asked.length) return "";
  const named = a.majors.slice(0, 4).map(([n, p]) => `${n} ${p}%`).join(", ");
  if (hit.length) return `<li><h3>Your degree is one the postings name</h3><p>${esc(hit.join(", "))}. Most named: ${esc(named)}. ${a.degrees[0] ? `${a.degrees[0]}% of the postings that name a degree ask for a bachelor's.` : ""}</p></li>`;
  return `<li class="half"><h3>${mine.length ? `Your degree (${esc(mine.join(", "))}) is not one they name most` : "Your degree is not one they name most"}</h3><p>Most named: ${esc(named)}. A different degree can still fit. Show the match in a bullet or project that does the same work.${level.length ? "" : " Also say the kind of degree, such as Bachelor of Science."}</p></li>`;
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

const scores = new Map();   // role -> how much of its list this resume shows
const scoreOf = (key) => {
  if (!scores.has(key)) scores.set(key, totals(ROLES[key].needs ? check(viewer.layout, NEEDS[key]) : askedFound(key), []).covered);
  return scores.get(key);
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
  try { localStorage.setItem("resume-role", role); } catch { /* private window: kept for this visit only */ }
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
  const notes = [r.share && `${r.share}% of the postings name it.`, r.any && !alone && "One of these is enough.", listed.length && `${alone ? "It is" : listed.length === 1 ? `${listed[0].name} is` : "The yellow ones are"} only in a skills list or a title, which recruiters skip. Use ${listed.length === 1 ? "it" : "them"} in a bullet.`, r.tip].filter(Boolean);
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

function results() {
  const r = ROLES[role], a = asked(role), askedResult = a ? askedFound(role) : null;
  // His list where there is one; otherwise the postings' own list is the list.
  const found = r.needs ? check(viewer.layout, r) : askedResult, { covered, noticed } = totals(found, viewer.scans);
  // His list: the least covered first. The postings' list: the most asked for first, since a rare skill matters less.
  const scored = found.filter((x) => x.scored), gaps = scored.filter((x) => x.covered < 1).sort((a, b) => r.needs ? a.covered - b.covered : (b.share ?? 0) - (a.share ?? 0)), have = scored.filter((x) => x.covered === 1);
  const listedOnly = gaps.flatMap((x) => x.parts).filter((p) => p.state === "listed").length;
  const start = gaps.slice(0, 3);
  const extra = found.filter((x) => x.extra), asks = found.filter((x) => x.ask), layout = habits(viewer.layout), fixes = layout.filter((h) => !h.ok), good = layout.filter((h) => h.ok);
  const full = r.level === "job";

  $("#role-name").textContent = r.name;
  $("#from").innerHTML = r.needs
    ? `${full ? "Full-time" : "Internship"} list from <a href="${watch(r.video, r.at)}">Headless Headhunter</a>, who has shown one in ${r.videos} ${r.videos === 1 ? "video, so treat it as a rough guide" : "videos"}.${full ? " Full-time lists ask for more, so gaps are normal for a student." : ""}${a ? ` Below it: what ${a.n.toLocaleString()} recent US postings ask for.` : ""}`
    : `${full ? "Full-time" : "Internship"} list from ${a.n.toLocaleString()} recent US postings at ${a.employers.toLocaleString()} employers (the open Stapply job dataset).`;
  // The bars are kept between roles so they slide to the new score.
  if (!$(".gauge")) $("#totals").innerHTML = `<div class="nums"><div><b></b><span><i></i><em></em></span></div><div><b></b><span><i></i><small></small></span></div></div><div class="gauge"><i></i><i></i><u style="left:${pct(PASS)}"></u><a href="${watch("NRb8pm2rI44", 999)}" style="left:${pct(PASS)}">He wants ${pct(PASS)}</a></div>`;
  const [on, seen] = document.querySelectorAll(".nums b"), [onBar, seenBar] = document.querySelectorAll(".gauge i");
  on.textContent = pct(covered); seen.textContent = pct(noticed);
  $(".nums em").textContent = r.needs ? "of his list is on your resume" : "of the skills postings ask for are on your resume";
  $(".nums small").textContent = `gets noticed in ${Math.round(seconds)} seconds`;
  $(".gauge u").hidden = $(".gauge a").hidden = !r.needs;
  onBar.style.width = pct(covered); seenBar.style.width = pct(noticed);

  const degrees = a ? cards([educationHTML(a)].filter(Boolean)) : "";
  const first = start.length > 1 ? `<div class="start-here"><h2>Start here</h2><p>${start.map((x) => `<b>${esc(x.say)}</b>${x.share ? ` <small>${x.share}%</small>` : ""}`).join("; ")}.${listedOnly ? ` ${listedOnly === 1 ? "One skill is" : `${listedOnly} skills are`} only in a skills list, which recruiters skip. Move ${listedOnly === 1 ? "it" : "them"} into a bullet.` : ""} Add only what is true.</p></div>` : "";
  // The postings' list can be long. The most asked for come first and the rest fold away.
  const SHOW = 12, shown = r.needs ? gaps : gaps.slice(0, SHOW), more = r.needs ? [] : gaps.slice(SHOW);
  const how = r.needs ? "" : `<p class="fine">For each one, say what you did with it and what came of it, in a bullet under a job or project. Only add what is true.</p>`;
  $("#found").innerHTML = first + block("Fix these", gaps.length, how + cards(shown.map(gapHTML)) + (more.length ? `<details class="more"><summary>${more.length} more, asked by fewer postings</summary>${cards(more.map(gapHTML))}</details>` : ""))
    + block("Already there", have.length, have.length ? `<ul class="have">${have.map(haveHTML).join("")}</ul>` : "")
    + (r.needs && a ? block("What postings ask for", 0, askedHTML(askedResult)) : "")
    + block("Your degree", 0, degrees)
    + block("Layout and wording", fixes.length, `${cards(fixes.map(fixHTML))}${good.length ? `<p class="fine">Good: ${esc(good.map((h) => h.good.toLowerCase()).join(", "))}.</p>` : ""}`)
    + block("Ask yourself", 0, cards(asks.map((q) => `<li class="ask"><h3>${esc(q.say)}</h3><p>${esc(q.ask)}</p></li>`)))
    + block("Nice to have", 0, extra.map((x) => `<div class="bits">${x.parts.map(bit).join("")}</div>`).join(""))
    + onetHTML(role)
    + `<details><summary>How this works</summary><p class="quiet">It looks for words, so it can miss a good sentence or credit a weak one. A skill counts only inside a bullet under a job or project, which is his rule${r.needs ? "; the postings are counted the same way" : ""}. This is one recruiter's opinion, and only add what is true.</p><p class="quiet">Postings come from the open <a href="https://github.com/kalil0321/ats-scrapers">Stapply dataset</a> (CC0) and are counted by <code>research/requirements/mine.mjs</code>; a share is how many name the skill, not how many require it. The colors are a <a href="https://github.com/kalebtkim/resume-heatmap">simulation</a> fitted to eye tracking of 196 recruiters.</p></details>`
    + (r.search ? `<p class="fine"><a href="/#role=${r.search}">See open internships like this</a></p>` : "");
}

function show() {
  document.querySelectorAll("#times button").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.s === seconds));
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
    scores.clear();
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

document.querySelectorAll("input[type=file]").forEach((i) => {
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
addEventListener("drop", (e) => { e.preventDefault(); document.body.classList.remove("drop"); openFile(e.dataTransfer.files[0]); });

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
