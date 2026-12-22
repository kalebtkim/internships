import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { Layout } from "./layout.ts";
import { lineProminence } from "./saliency.ts";
import { score } from "./score.ts";
import { Viewer } from "./viewer.ts";

GlobalWorkerOptions.workerSrc = worker;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const area = $("viewer"), sheet = $("sheet"), message = $("message"), tip = $("tip"), play = $("play"), toggle = $("toggle");
const viewer = new Viewer(sheet, (data) => getDocument({ data }).promise, (layout, pages) =>
  lineProminence(layout, pages).catch((e: unknown) => {
    console.warn("Saliency model unavailable; lines are ranked by type only.", e);
    return undefined;
  }));
let seconds = 7.4;
let file = "";

function fit() {
  const pad = getComputedStyle(area);
  viewer.fit(Math.min(area.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight), 860));
}

function showOverlay(on: boolean) {
  document.body.classList.toggle("bare", !on);
  toggle.textContent = on ? "Hide overlay" : "Show overlay";
}

function showScore(layout: Layout) {
  const { total, facts } = score(layout);
  $("score").hidden = false;
  $("score").textContent = `Score ${total}`;
  $("total").textContent = String(total);
  $("facts").replaceChildren(...facts.map(({ label, seen }) => {
    const row = document.createElement("li"), name = document.createElement("span"), value = document.createElement("b"), bar = document.createElement("i");
    name.textContent = label;
    value.textContent = seen === null ? "Not found" : `${Math.round(seen * 100)}%`;
    bar.style.setProperty("--seen", `${(seen ?? 0) * 100}%`);
    row.append(name, value, bar);
    return row;
  }));
}

function update() {
  for (const b of $("presets").querySelectorAll("button")) b.setAttribute("aria-pressed", String(+b.dataset.seconds! === seconds));
  viewer.show(seconds);
  play.textContent = "Play one scan";
}

function say(text: string | null) {
  message.hidden = !text;
  message.textContent = text;
}

async function open(name: string, data: ArrayBuffer) {
  say("Reading the page…");
  try {
    if (!(await viewer.open(data))) return;
    file = name;
    document.title = `${name} - Resume Heatmap`;
    say(null);
    fit();
    showScore(viewer.layout!);
    scrollTo(0, 0);
    showOverlay(true);
    update();
  } catch (e) {
    say((e as Error).message);
  }
}

async function openFile(picked: File | undefined) {
  if (picked) await open(picked.name, await picked.arrayBuffer());
}

sheet.onpointermove = (e) => {
  const seen = document.body.classList.contains("bare") ? null : viewer.seenUnder(e);
  tip.hidden = seen === null;
  if (seen === null) return;
  tip.textContent = `${Math.round(seen * 100)}% of recruiters look here`;
  Object.assign(tip.style, { left: `${Math.min(e.clientX + 14, innerWidth - 250)}px`, top: `${e.clientY + 16}px` });
};
sheet.onpointerleave = () => { tip.hidden = true; };
$("presets").onclick = (e) => {
  const picked = (e.target as HTMLElement).closest("button")?.dataset.seconds;
  if (picked) { seconds = +picked; update(); }
};
toggle.onclick = () => showOverlay(document.body.classList.contains("bare"));
$("score").onclick = () => {
  const show = $("details").hidden;
  $("details").hidden = !show;
  $("score").setAttribute("aria-expanded", String(show));
};
play.onclick = () => {
  if (play.textContent !== "Play one scan") return update();
  showOverlay(true);
  tip.hidden = true;
  viewer.play(seconds, (clock) => { play.textContent = clock === null ? "Show everyone" : `Stop (${clock.toFixed(1)} s)`; });
};
$("save").onclick = () => {
  if (!viewer.layout) return;
  const a = document.createElement("a");
  a.download = `${file.replace(/\.pdf$/i, "")} heatmap.png`;
  a.href = viewer.picture().toDataURL("image/png");
  a.click();
};
$<HTMLInputElement>("open").onchange = (e) => {
  const input = e.target as HTMLInputElement;
  void openFile(input.files?.[0]);
  input.value = "";
};
new ResizeObserver(fit).observe(area);
addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("drop"); });
addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("drop"); });
addEventListener("drop", (e) => {
  e.preventDefault();
  document.body.classList.remove("drop");
  void openFile(e.dataTransfer?.files[0]);
});

void fetch(`${import.meta.env.BASE_URL}sample.pdf`).then(async (r) => open("Sample resume", await r.arrayBuffer()));
