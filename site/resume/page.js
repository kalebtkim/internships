// The resume check: a heatmap of where recruiters look, next to one recruiter's list for the role.

import { Viewer } from "./heatmap.js";
import { check, habits, totals } from "./check.js";
import { NEEDS } from "./needs.js";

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
let seconds = 20, role = "software", level;
try { const last = localStorage.getItem("resume-role"); if (NEEDS[last]) role = last; } catch { /* private window */ }

// ---------------------------------------------------------------- choosing a role

const scores = new Map();   // role -> how much of its list this resume shows
const scoreOf = (key) => {
  if (!scores.has(key)) scores.set(key, totals(check(viewer.layout, NEEDS[key]), []).covered);
  return scores.get(key);
};

/** One kind of job at a time, or both once something is typed. */
function drawRoles() {
  const want = $("#find-role").value.trim().toLowerCase();
  const shown = Object.entries(NEEDS).filter(([, r]) => want ? `${r.name} ${r.group}`.toLowerCase().includes(want) : r.level === level);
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
  level = NEEDS[role].level;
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
  const notes = [r.any && !alone && "One of these is enough.", listed.length && `${alone ? "It is" : listed.length === 1 ? `${listed[0].name} is` : "The yellow ones are"} only in a skills list or a title, which he skips. Use ${listed.length === 1 ? "it" : "them"} in a bullet.`, r.tip].filter(Boolean);
  return `<li${r.covered ? ` class="half"` : ""}><h3>${esc(r.say)}</h3>${alone ? "" : `<div class="bits">${parts.map(bit).join("")}</div>`}${notes.map((n) => `<p>${esc(n)}</p>`).join("")}</li>`;
}
function haveHTML(r) {
  const lines = r.parts.flatMap((p) => p.lines), low = r.seen < FEW;
  return `<li><button type="button" data-lines="${[...new Set(lines)]}"><span>${esc(r.say)}</span><span${low ? ` class="low"` : ""}>${low ? "Only " : ""}${pct(r.seen)} notice</span></button></li>`;
}
const fixHTML = (h) => `<li class="half"><h3>${esc(h.bad)}</h3><p>${esc(h.why)} <a href="${watch(h.video, h.at)}">Hear him say it</a></p>${h.lines.length ? `<div class="bits"><button type="button" class="bit listed" data-lines="${h.lines}">Show me where</button></div>` : ""}</li>`;
const block = (title, count, body) => body ? `<h2>${title}${count ? `<span>${count}</span>` : ""}</h2>${body}` : "";
const cards = (items) => items.length ? `<ul class="cardlist">${items.join("")}</ul>` : "";

function results() {
  const r = NEEDS[role], found = check(viewer.layout, r), { covered, noticed } = totals(found, viewer.scans);
  const scored = found.filter((x) => x.scored), gaps = scored.filter((x) => x.covered < 1).sort((a, b) => a.covered - b.covered), have = scored.filter((x) => x.covered === 1);
  const extra = found.filter((x) => x.extra), asks = found.filter((x) => x.ask), layout = habits(viewer.layout), fixes = layout.filter((h) => !h.ok), good = layout.filter((h) => h.ok);
  const full = r.level === "job";

  $("#role-name").textContent = r.name;
  $("#from").innerHTML = `${full ? "Full-time" : "Internship"} list from <a href="${watch(r.video, r.at)}">Headless Headhunter</a>, who has shown one in ${r.videos} ${r.videos === 1 ? "video, so treat it as a rough guide" : "videos"}.${full ? " Full-time lists ask for more, so gaps are normal for a student." : ""}`;
  // The bars are kept between roles so they slide to the new score.
  if (!$(".gauge")) $("#totals").innerHTML = `<div class="nums"><div><b></b><span><i></i>of his list is on your resume</span></div><div><b></b><span><i></i><small></small></span></div></div><div class="gauge"><i></i><i></i><u style="left:${pct(PASS)}"></u><a href="${watch("NRb8pm2rI44", 999)}" style="left:${pct(PASS)}">He wants ${pct(PASS)}</a></div>`;
  const [on, seen] = document.querySelectorAll(".nums b"), [onBar, seenBar] = document.querySelectorAll(".gauge i");
  on.textContent = pct(covered); seen.textContent = pct(noticed);
  $(".nums small").textContent = `gets noticed in ${Math.round(seconds)} seconds`;
  onBar.style.width = pct(covered); seenBar.style.width = pct(noticed);

  $("#found").innerHTML = block("Fix these", gaps.length, cards(gaps.map(gapHTML)))
    + block("Already there", have.length, have.length ? `<ul class="have">${have.map(haveHTML).join("")}</ul>` : "")
    + block("Layout and wording", fixes.length, `${cards(fixes.map(fixHTML))}${good.length ? `<p class="fine">Good: ${esc(good.map((h) => h.good.toLowerCase()).join(", "))}.</p>` : ""}`)
    + block("Ask yourself", 0, cards(asks.map((a) => `<li class="ask"><h3>${esc(a.say)}</h3><p>${esc(a.ask)}</p></li>`)))
    + block("Nice to have", 0, extra.map((x) => `<div class="bits">${x.parts.map(bit).join("")}</div>`).join(""))
    + `<details><summary>How this works</summary><p class="quiet">It looks for words, so it can miss a good sentence or credit a weak one. A skill counts only inside a bullet under a job or project, which is his rule. This is one recruiter's opinion, and only add what is true.</p><p class="quiet">The colors are a <a href="https://github.com/kalebtkim/resume-heatmap">simulation</a> fitted to eye tracking of 196 recruiters.</p></details>`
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
