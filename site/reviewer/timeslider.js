// A slider for how long the viewer looks, with a tick for each choice and the ticks the same distance apart whatever the times are (1, 3, 7, 15 s ... would crowd at one end
// if the distance followed the time). A native range input, so the arrow keys, Home, End and touch work, and a screen reader reads each stop's label.

/**
 * Fills `root` with the slider. stops: [{ value, label, title?, estimate? }]; value is whatever the page keeps (seconds, or "visit"); estimate marks a stop past what the
 * data behind it reaches (the tick is drawn hollow and the label says so). onChange(value) is called when the visitor picks a
 * stop. Returns { set(value) } to move it without calling onChange.
 */
export function timeSlider(root, stops, { value, label, onChange }) {
  const at = (v) => Math.max(0, stops.findIndex((s) => s.value === v));
  const input = Object.assign(document.createElement("input"), { type: "range", min: 0, max: stops.length - 1, step: 1, value: at(value) });
  input.setAttribute("aria-label", label);
  const ticks = document.createElement("div");
  ticks.className = "ticks";
  ticks.setAttribute("aria-hidden", "true");   // the input says it all; these are for the eye
  stops.forEach((s, i) => {
    const tick = document.createElement("button");
    tick.type = "button"; tick.tabIndex = -1; tick.dataset.i = i; tick.append(Object.assign(document.createElement("span"), { textContent: s.label }));
    tick.title = `${s.title ?? s.label}${s.estimate ? ": an estimate, little data this long" : ""}`;
    tick.classList.toggle("est", !!s.estimate);
    ticks.append(tick);
  });
  const sync = () => {
    const i = +input.value, s = stops[i];
    input.setAttribute("aria-valuetext", `${s.title ?? s.label}${s.estimate ? ", an estimate: little data this long" : ""}`);
    input.style.setProperty("--fill", `${stops.length > 1 ? (i / (stops.length - 1)) * 100 : 0}%`);
    [...ticks.children].forEach((t, k) => t.classList.toggle("on", k === i));
  };
  input.addEventListener("input", () => { sync(); onChange(stops[+input.value].value); });
  ticks.addEventListener("click", (e) => { const t = e.target.closest("button"); if (!t) return; input.value = t.dataset.i; sync(); onChange(stops[+input.value].value); });
  root.replaceChildren(input, ticks);
  root.style.setProperty("--n", stops.length);
  sync();
  return { set(v) { input.value = at(v); sync(); } };
}
