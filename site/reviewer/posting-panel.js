// The box where someone gives a job posting, shared by the resume and the portfolio side: what is read from it is kept here and both sides ask for it.
// The pasted text goes to /api/posting, which has an AI model pick out what it asks for; the visitor can then remove anything it got wrong.

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const KEY = "reviewer-posting";

let current = null;
const listeners = new Set();

/** The posting being used, or null. */
export const posting = () => current;

/** fn(posting) now and whenever the posting changes; posting is null once it is cleared. A side that loads later still hears of one already read. */
export function onPosting(fn) {
  listeners.add(fn);
  if (current) fn(current);
}

function set(next, remember = true) {
  current = next;
  if (remember) try { next ? localStorage.setItem(KEY, JSON.stringify(next)) : localStorage.removeItem(KEY); } catch { /* private window: kept for this visit only */ }
  draw();
  listeners.forEach((fn) => fn(current));
}

const say = (text, busy = false) => { const el = $("#posting-say"); el.hidden = !text; el.textContent = text; el.classList.toggle("busy", busy); };
const count = (n, one) => `${n} ${one}`;

/** Where else on the page a visitor can give a posting: a button on each start screen, and a line above each picture, both saying what it is for. */
function drawPrompts(p) {
  const name = p ? esc(p.title || "your job posting") + (p.company ? `, ${esc(p.company)}` : "") : "";
  document.querySelectorAll(".posting-cta").forEach((el) => {
    const what = el.dataset.for;
    el.innerHTML = p
      ? `<button type="button" class="btn on" popovertarget="posting"><b>Matching: ${name}</b><span>change the job description, or go back to a listed role</span></button>`
      : `<button type="button" class="btn" popovertarget="posting"><b>Paste a job description</b><span>to see what percent of it your ${what} matches</span></button>`;
  });
  document.querySelectorAll("[data-strip]").forEach((el) => {
    el.innerHTML = p
      ? `<p>Judged against <b>${name}</b>: ${p.required.length + p.preferred.length} skills it asks for. <button type="button" class="link" popovertarget="posting">Change</button></p>`
      : `<p><b>How do you compare with a job?</b> Paste its description and the scores are judged against what it asks for. <button type="button" class="link" popovertarget="posting">Paste a job description</button></p>`;
  });
}

function draw() {
  const box = $("#posting-read"), p = current;
  drawPrompts(p);
  $("#posting-label").textContent = p ? `Matching: ${(p.title || "your job posting").slice(0, 28)}` : "Paste a job description";
  $("#posting-btn").classList.toggle("on", !!p);
  $("#posting-clear").hidden = !p;
  box.hidden = !p;
  if (!p) return;
  const chip = (name, label) => `<button type="button" class="bit ${label}" data-drop="${esc(name)}" data-label="${label}" title="Remove it if the posting does not ask for this">${esc(name)}<span aria-hidden="true">×</span></button>`;
  box.innerHTML = `<p class="fine"><b>${esc(p.title || "Your job posting")}</b>${p.company ? ` at ${esc(p.company)}` : ""}. ${p.level === "internship" ? "Internship" : "Full-time"}${p.field ? `, ${esc(p.field)}` : ""}. ${count(p.required.length, "required")}, ${count(p.preferred.length, "preferred")}.</p>
    <div class="bits">${p.required.map((n) => chip(n, "required")).join("")}${p.preferred.map((n) => chip(n, "preferred")).join("")}</div>
    <p class="quiet">Required skills count in full and preferred ones count half. A model read this, so check it: select a skill to take it out if the posting does not ask for it.${p.citizen ? " It mentions U.S. citizenship or export control." : ""}${p.clearance ? " It mentions a security clearance." : ""}</p>`;
}

$("#posting-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("#posting-text").value.trim();
  if (!text) return say("Paste the posting's text.");
  if (/^https?:\/\/\S+$/i.test(text)) return say("That is a link. Open the posting, copy its description and paste the text here.");
  say("Reading the posting", true);
  $("#posting-go").disabled = true;
  let reply;
  try {
    const r = await fetch("/api/posting", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
    reply = r.status === 401 ? { error: "You are signed out. Reload and sign in again." } : r.status === 501 ? { error: "Reading postings is not set up on this site yet." } : await r.json();
  } catch { reply = { error: "Could not reach the site's posting reader." }; }
  $("#posting-go").disabled = false;
  if (reply.error) return say(reply.error);
  say("");
  set(reply);
});
$("#posting-clear").addEventListener("click", () => { set(null); say(""); $("#posting-text").value = ""; });
$("#posting-read").addEventListener("click", (e) => {
  const b = e.target.closest("[data-drop]");
  if (!b || !current) return;
  const key = b.dataset.label, kept = current[key].filter((n) => n !== b.dataset.drop);
  if (kept.length + current[key === "required" ? "preferred" : "required"].length) set({ ...current, [key]: kept });
});

try { const saved = JSON.parse(localStorage.getItem(KEY)); if (saved?.required && saved?.preferred) current = saved; } catch { /* nothing saved */ }
draw();
