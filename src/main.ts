import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { addFixation, CELL, colours, emptyHeat, heatmap, seenAt, textMask, type Heat } from "./heat.ts";
import { readLayout, type Layout, type PdfDocument } from "./layout.ts";
import { lineProminence } from "./saliency.ts";
import { score } from "./score.ts";
import { simulate, type Scan } from "./simulate.ts";

GlobalWorkerOptions.workerSrc = worker;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const viewer = $("viewer"), sheet = $("sheet"), message = $("message"), tip = $("tip"), play = $<HTMLButtonElement>("play");
const toggle = $("toggle");
/** Pixels per PDF point in the page canvases. */
const RESOLUTION = 2;
/** Seconds on one spot that count as a long look when watching a single recruiter. */
const LONG_LOOK = 0.7;

interface Resume { name: string; layout: Layout; canvases: HTMLCanvasElement[]; mask: Float32Array; prominence?: number[] }
let resume: Resume | undefined;
let shown: Heat | undefined;
let seconds = 7.4;
let scale = 1;
let stop: (() => void) | undefined;
let watched = 0;

const heat = document.createElement("canvas");
heat.id = "heat";
const eye = document.createElement("div");
eye.id = "eye";
eye.hidden = true;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Page and text colours of the darkened resume. */
const PAPER = [20, 22, 27], INK = [232, 235, 240];

/** Flips light and dark but keeps hues, so white paper goes dark and coloured headings keep their colour. */
function darken(page: HTMLCanvasElement) {
  const g = page.getContext("2d")!, image = g.getImageData(0, 0, page.width, page.height), { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    const flip = 255 - Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]);
    for (let c = 0; c < 3; c++) data[i + c] = mix(PAPER[c], INK[c], (data[i + c] + flip) / 255);
  }
  g.putImageData(image, 0, 0);
}

function paint(h: Heat, mask: Float32Array) {
  const small = new OffscreenCanvas(h.width, h.height);
  small.getContext("2d")!.putImageData(new ImageData(colours(h, mask, 0.42, 0.85), h.width, h.height), 0, 0);
  const g = heat.getContext("2d")!;
  g.clearRect(0, 0, heat.width, heat.height);
  g.imageSmoothingQuality = "high";
  // Cell centres sit on multiples of the cell size, so shift by half a cell.
  const cell = CELL * RESOLUTION;
  g.drawImage(small, -cell / 2, -cell / 2, h.width * cell, h.height * cell);
}

function fit() {
  if (!resume) return;
  const { pages } = resume.layout, last = pages.at(-1)!;
  const width = Math.max(...pages.map((p) => p.width)), height = last.top + last.height;
  const pad = getComputedStyle(viewer);
  scale = Math.min(viewer.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight), 860) / width;
  sheet.style.width = heat.style.width = `${width * scale}px`;
  sheet.style.height = heat.style.height = `${height * scale}px`;
  resume.canvases.forEach((c, i) => {
    Object.assign(c.style, { top: `${pages[i].top * scale}px`, width: `${pages[i].width * scale}px`, height: `${pages[i].height * scale}px` });
  });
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
  if (!resume) return;
  stop?.();
  for (const b of $("presets").querySelectorAll("button")) b.setAttribute("aria-pressed", String(+b.dataset.seconds! === seconds));
  shown = heatmap(resume.layout, simulate(resume.layout, { seconds, prominence: resume.prominence }));
  paint(shown, resume.mask);
}

function watch() {
  if (!resume) return;
  if (stop) return update();
  const { layout, mask, prominence } = resume;
  showOverlay(true);
  const [scan]: Scan[] = simulate(layout, { seconds, prominence, runs: 1, seed: 1000 + watched++ });
  const h = emptyHeat(layout);
  h.peak = LONG_LOOK;
  eye.hidden = false;
  play.textContent = "Stop";
  tip.hidden = true;
  let at = 0, last = 0, frame = 0, clock = 0;
  const step = (now: number) => {
    // A hidden tab pauses frames; the cap stops the scan from jumping ahead afterwards.
    clock += last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    while (at < scan.length && scan[at].start + scan[at].duration <= clock) at++;
    if (at < scan.length) {
      const f = scan[at];
      eye.style.transform = `translate(${f.x * scale}px, ${f.y * scale}px)`;
      const y = f.y * scale + sheet.getBoundingClientRect().top;
      if (y < 40 || y > innerHeight - 110) scrollBy({ top: y - innerHeight / 3 });
      play.textContent = `Stop (${clock.toFixed(1)} s)`;
    }
    h.dwell.fill(0);
    h.seen.fill(0);
    for (const f of scan) {
      if (f.start > clock) break;
      addFixation(h, f, Math.min(f.duration, clock - f.start));
    }
    paint(h, mask);
    if (at < scan.length) frame = requestAnimationFrame(step);
    else { eye.hidden = true; play.textContent = "Show everyone"; }
  };
  frame = requestAnimationFrame(step);
  stop = () => {
    cancelAnimationFrame(frame);
    stop = undefined;
    eye.hidden = true;
    play.textContent = "Play one scan";
  };
}

function say(text: string | null) {
  message.hidden = !text;
  message.textContent = text;
}

let opening = 0;
async function open(name: string, data: ArrayBuffer) {
  const id = ++opening;
  say("Reading the page…");
  try {
    const doc = await getDocument({ data }).promise;
    const layout = await readLayout(doc as unknown as PdfDocument);
    if (!layout.words) throw new Error("This PDF has no text in it, so it is probably a scan or an image. Export your resume from the program you wrote it in and try again.");
    const canvases: HTMLCanvasElement[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n), viewport = page.getViewport({ scale: RESOLUTION });
      const canvas = document.createElement("canvas");
      canvas.className = "page";
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
      canvases.push(canvas);
    }
    const prominence = await lineProminence(layout, canvases).catch((e: unknown) => {
      console.warn("Saliency model unavailable; lines are ranked by type only.", e);
      return undefined;
    });
    canvases.forEach(darken); // after the model has seen the page as recruiters do
    if (id !== opening) return; // another file was opened meanwhile
    stop?.();
    resume = { name, layout, canvases, mask: textMask(layout), prominence };
    const last = layout.pages.at(-1)!;
    heat.width = Math.max(...layout.pages.map((p) => p.width)) * RESOLUTION;
    heat.height = (last.top + last.height) * RESOLUTION;
    sheet.replaceChildren(...canvases, heat, eye);
    document.title = `${name} - Resume Heatmap`;
    say(null);
    fit();
    showScore(layout);
    scrollTo(0, 0);
    showOverlay(true);
    update();
  } catch (e) {
    if (id !== opening) return;
    const { name: kind, message: text } = e as Error;
    say(kind === "PasswordException" ? "This PDF is locked with a password. Save a copy without one and try again."
      : kind === "InvalidPDFException" ? "This file is not a PDF, or it is damaged." : text);
  }
}

async function openFile(file: File | undefined) {
  if (file) await open(file.name, await file.arrayBuffer());
}

function save() {
  if (!resume) return;
  const out = document.createElement("canvas"), g = out.getContext("2d")!;
  out.width = heat.width;
  out.height = heat.height;
  g.fillStyle = "#0b0c0f";
  g.fillRect(0, 0, out.width, out.height);
  resume.canvases.forEach((c, i) => g.drawImage(c, 0, resume!.layout.pages[i].top * RESOLUTION));
  g.globalCompositeOperation = "screen";
  g.drawImage(heat, 0, 0);
  const a = document.createElement("a");
  a.download = `${resume.name.replace(/\.pdf$/i, "")} heatmap.png`;
  a.href = out.toDataURL("image/png");
  a.click();
}

sheet.onpointermove = (e) => {
  if (!resume || !shown || stop || document.body.classList.contains("bare")) { tip.hidden = true; return; }
  const box = sheet.getBoundingClientRect(), x = (e.clientX - box.left) / scale, y = (e.clientY - box.top) / scale;
  const line = resume.layout.lines.some((l) => x > l.x - 4 && x < l.x + l.w + 4 && y > l.y - 1 && y < l.y + l.h + 1);
  tip.hidden = !line;
  tip.textContent = `${Math.round(seenAt(shown, x, y) * 100)}% of recruiters look here`;
  Object.assign(tip.style, { left: `${Math.min(e.clientX + 14, innerWidth - 250)}px`, top: `${e.clientY + 16}px` });
};
sheet.onpointerleave = () => { tip.hidden = true; };
$("presets").onclick = (e) => {
  const picked = (e.target as HTMLElement).closest("button")?.dataset.seconds;
  if (picked) { seconds = +picked; update(); }
};
toggle.onclick = () => showOverlay(document.body.classList.contains("bare"));
$("score").onclick = () => {
  const open = $("details").hidden;
  $("details").hidden = !open;
  $("score").setAttribute("aria-expanded", String(open));
};
play.onclick = watch;
$("save").onclick = save;
$<HTMLInputElement>("open").onchange = (e) => {
  const input = e.target as HTMLInputElement;
  void openFile(input.files?.[0]);
  input.value = "";
};
new ResizeObserver(fit).observe(viewer);
addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("drop"); });
addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("drop"); });
addEventListener("drop", (e) => {
  e.preventDefault();
  document.body.classList.remove("drop");
  void openFile(e.dataTransfer?.files[0]);
});

void fetch(`${import.meta.env.BASE_URL}sample.pdf`).then(async (r) => open("Sample resume", await r.arrayBuffer()));
