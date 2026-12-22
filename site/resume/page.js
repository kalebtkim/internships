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

const viewer = new Viewer($("#sheet"), async (data) => {
  const pdf = await import("./pdf.min.mjs");
  pdf.GlobalWorkerOptions.workerSrc = new URL("pdf.worker.min.mjs", import.meta.url).href;
  return pdf.getDocument({ data }).promise;
});
let seconds = 20;

/** Lists the roles of one kind. Keeps the role when it has a list there too, or else the same field. */
function pick(level, key) {
  const from = NEEDS[key], roles = Object.entries(NEEDS).filter(([, r]) => r.level === level);
  const same = roles.find(([k]) => k === key) ?? roles.find(([, r]) => r.name === from?.name) ?? roles.find(([, r]) => r.group === from?.group) ?? roles[0];
  $("#role").innerHTML = [...Map.groupBy(roles, ([, r]) => r.group)].map(([g, rs]) => `<optgroup label="${g}">${rs.map(([k, r]) => `<option value="${k}">${r.name}</option>`).join("")}</optgroup>`).join("");
  $("#role").value = same[0];
  document.querySelectorAll("#level button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.level === level));
  $("#level-note").hidden = level === "intern";
}
let last;
try { last = localStorage.getItem("resume-role"); } catch { /* private window */ }
pick(NEEDS[last]?.level ?? "intern", last);

// ---------------------------------------------------------------- results

const spot = (lines, text) => `<button type="button" data-lines="${lines}">${esc(text)}</button>`;
const quote = (id) => `“${viewer.layout.lines[id].text}”`;

function needHTML(r) {
  if (r.ask) return `<li><h3>${esc(r.say)}<span>Check this yourself</span></h3><p>${esc(r.ask)}</p></li>`;
  const by = (state) => r.parts.filter((p) => p.state === state);
  const shown = by("shown"), listed = by("listed"), missing = by("missing"), one = r.parts.length === 1;
  const done = r.covered === 1, status = done ? "yes" : r.covered ? "some" : r.extra ? "" : "no";
  const label = done ? `Shown, noticed by ${pct(r.seen)}` : r.any || one ? (listed.length ? "Not in a bullet" : "Missing") : `${shown.length} of ${r.parts.length}`;
  const names = (ps) => esc(ps.map((p) => p.name).join(", "));
  const rows = [];
  if (one && shown.length) rows.push(shown[0].lines.slice(0, 2).map((id) => spot([id], quote(id))).join("<br>"));
  else if (shown.length) rows.push(`<b>Shown:</b> ${shown.map((p) => spot(p.lines, p.name)).join(", ")}`);
  if (listed.length && !(r.any && done)) rows.push(`<b>Only in a list or title, which he skips:</b> ${names(listed)}`);
  if (missing.length && !one && !(r.any && done)) rows.push(`<b>${r.any ? "Any one of" : "Missing"}:</b> ${names(missing)}`);
  if (!done && r.tip) rows.push(esc(r.tip));
  return `<li><h3>${esc(r.say)}<span class="${status}">${label}</span></h3>${rows.map((x) => `<p>${x}</p>`).join("")}</li>`;
}

function habitHTML(h) {
  const where = !h.ok && h.lines.length ? ` ${spot(h.lines, "Show me")}` : "";
  return `<li><h3>${esc(h.ok ? h.good : h.bad)}<span class="${h.ok ? "yes" : "no"}">${h.ok ? "Good" : "Fix"}</span></h3>${h.ok ? "" : `<p>${esc(h.why)} <a href="${watch(h.video, h.at)}">Hear him say it</a>${where}</p>`}</li>`;
}

const meter = (label, v, line) => `<div class="meter"><span>${label}</span><b>${pct(v)}</b><div><i style="width:${v * 100}%"></i>${line ? `<u style="left:${line * 100}%"></u>` : ""}</div></div>`;

function results() {
  const role = NEEDS[$("#role").value], found = check(viewer.layout, role), { covered, noticed } = totals(found, viewer.scans);
  $("#meters").innerHTML = meter("On your resume", covered, PASS) + meter(`Noticed in ${Math.round(seconds)} seconds`, noticed);
  $("#bar-note").innerHTML = `The red line is ${pct(PASS)}. He wants to <a href="${watch("NRb8pm2rI44", 999)}">find that much of the list in the first 20 seconds</a>.`;
  $("#needs").innerHTML = found.map(needHTML).join("");
  $("#habits").innerHTML = habits(viewer.layout).map(habitHTML).join("");
  $("#source").innerHTML = `List from <a href="${watch(role.video, role.at)}">this Headless Headhunter video</a>, his newest for this role. He has shown one for it in ${role.videos} ${role.videos === 1 ? "video, so treat it as a rough guide" : "videos"}.${role.search ? ` <a href="/#role=${role.search}">See open internships like this</a>.` : ""}`;
}

function show() {
  document.querySelectorAll("#times button").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.s === seconds));
  viewer.show(seconds);
  $("#play").textContent = "Play one scan";
  results();
}
const colors = (on) => { document.body.classList.toggle("bare", !on); $("#hide").textContent = on ? "Hide colors" : "Show colors"; };
const fit = () => viewer.fit($("#sheet").parentElement.clientWidth);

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
    $("#start").hidden = true;
    $("#work").hidden = false;
    colors(true);
    fit();
    show();
    scrollTo({ top: 0 });
  } catch (e) { say(e.message); }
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

function chosen() {
  try { localStorage.setItem("resume-role", $("#role").value); } catch { /* private window: kept for this visit only */ }
  results();
}
$("#role").addEventListener("change", chosen);
$("#level").addEventListener("click", (e) => { const { level } = e.target.dataset; if (level) { pick(level, $("#role").value); chosen(); } });
$("#times").addEventListener("click", (e) => { const s = e.target.dataset.s; if (s) { seconds = +s; show(); } });
$("#hide").addEventListener("click", () => colors(document.body.classList.contains("bare")));
$("#play").addEventListener("click", () => {
  if ($("#play").textContent !== "Play one scan") return show();
  colors(true);
  $("#tip").hidden = true;
  viewer.play(seconds, (clock) => { $("#play").textContent = clock === null ? "Show everyone" : `Stop (${clock.toFixed(1)} s)`; });
});

const linesIn = (e) => { const b = e.target.closest?.("[data-lines]"); return b ? b.dataset.lines.split(",").map(Number) : []; };
for (const type of ["pointerover", "focusin"]) $("#results").addEventListener(type, (e) => viewer.outline(linesIn(e)));
for (const type of ["pointerleave", "focusout"]) $("#results").addEventListener(type, () => viewer.outline([]));
$("#results").addEventListener("click", (e) => {
  const lines = linesIn(e);
  if (!lines.length) return;
  viewer.outline(lines);
  $("#sheet .mark").scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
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
new ResizeObserver(fit).observe($("#sheet").parentElement);
