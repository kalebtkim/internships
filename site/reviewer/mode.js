// Resume or Portfolio: one page, two reviewers. The choice is kept in the address (#portfolio) and in this browser.

const $ = (s) => document.querySelector(s);
const resume = $("#resume-mode"), portfolio = $("#portfolio-mode");
let loaded = null;

function set(mode, remember = true) {
  resume.hidden = mode !== "resume"; portfolio.hidden = mode !== "portfolio";
  document.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.mode === mode));
  document.title = `${mode === "portfolio" ? "Portfolio" : "Resume"} reviewer - Kaleb Kim`;
  history.replaceState(null, "", mode === "portfolio" ? "#portfolio" : location.pathname + location.search);
  if (remember) try { localStorage.setItem("reviewer-mode", mode); } catch { /* private window */ }
  if (mode === "portfolio") loaded ??= import("./portfolio-page.js");
  return loaded;
}
document.addEventListener("click", (e) => { const b = e.target.closest("[data-mode]"); if (b) set(b.dataset.mode); });
addEventListener("hashchange", () => set(location.hash === "#portfolio" ? "portfolio" : "resume", false));

// A PDF dropped on the page is a resume and an image is a screenshot, whichever side is showing.
document.addEventListener("reviewer:pdf", () => set("resume"));
document.addEventListener("reviewer:image", async (e) => { const page = await set("portfolio"); page.openShot(e.detail); });

let last = null;
try { last = localStorage.getItem("reviewer-mode"); } catch { /* private window */ }
set(location.hash === "#portfolio" || (location.hash === "" && last === "portfolio") ? "portfolio" : "resume", false);
