/** Draws a PDF resume with the heatmap over it. Shared by this app and intern.kalebkim.dev/resume. */
import { addFixation, CELL, colours, emptyHeat, heatmap, seenAt, textMask, type Heat } from "./heat.ts";
import { readLayout, type Layout, type PdfDocument } from "./layout.ts";
import { simulate, type Scan } from "./simulate.ts";

/** Pixels per PDF point in the page canvases. */
const RESOLUTION = 2;
/** Seconds on one spot that count as a long look when watching a single recruiter. */
const LONG_LOOK = 0.7;
/** Page and text colours of the darkened resume. */
const PAPER = [20, 22, 27], INK = [232, 235, 240];

interface RenderablePdf extends PdfDocument {
  getPage(n: number): Promise<Awaited<ReturnType<PdfDocument["getPage"]>> & {
    render(o: { canvas: HTMLCanvasElement; viewport: unknown }): { promise: Promise<unknown> };
  }>;
}
type OpenPdf = (data: ArrayBuffer) => Promise<unknown>;
type Prominence = (layout: Layout, pages: HTMLCanvasElement[]) => Promise<number[] | undefined>;

/** Flips light and dark but keeps hues, so white paper goes dark and coloured headings keep their colour. */
function darken(page: HTMLCanvasElement) {
  const g = page.getContext("2d")!, image = g.getImageData(0, 0, page.width, page.height), { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    const flip = 255 - Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]);
    for (let c = 0; c < 3; c++) data[i + c] = PAPER[c] + ((INK[c] - PAPER[c]) * (data[i + c] + flip)) / 255;
  }
  g.putImageData(image, 0, 0);
}

const layer = <K extends "canvas" | "div">(tag: K, name: string) => {
  const el = document.createElement(tag);
  el.className = name;
  return el;
};

export class Viewer {
  layout?: Layout;
  /** Everything simulated for the map on show, or none before a resume is open. */
  scans: Scan[] = [];
  private shown?: Heat;
  private pages: HTMLCanvasElement[] = [];
  private mask = new Float32Array();
  private prominence?: number[];
  private scale = 1;
  private opening = 0;
  private played = 0;
  private frame = 0;
  private readonly heat = layer("canvas", "heat");
  private readonly eye = layer("div", "eye");
  private readonly mark = layer("div", "mark");
  private readonly sheet: HTMLElement;
  private readonly openPdf: OpenPdf;
  private readonly findProminence?: Prominence;

  constructor(sheet: HTMLElement, openPdf: OpenPdf, findProminence?: Prominence) {
    this.sheet = sheet;
    this.openPdf = openPdf;
    this.findProminence = findProminence;
  }

  /** False if another file was opened before this one was ready. Throws an Error with a message fit to show. */
  async open(data: ArrayBuffer): Promise<boolean> {
    const id = ++this.opening;
    const doc = (await this.openPdf(data).catch((e: Error) => {
      throw new Error(e.name === "PasswordException" ? "This PDF is locked with a password. Save a copy without one and try again."
        : e.name === "InvalidPDFException" ? "This file is not a PDF, or it is damaged." : e.message);
    })) as RenderablePdf;
    const layout = await readLayout(doc);
    if (!layout.words) throw new Error("This PDF has no text in it, so it is probably a scan or an image. Export your resume from the program you wrote it in and try again.");
    const pages: HTMLCanvasElement[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n), viewport = page.getViewport({ scale: RESOLUTION });
      const canvas = layer("canvas", "page");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
      pages.push(canvas);
    }
    const prominence = await this.findProminence?.(layout, pages);
    pages.forEach(darken); // after the model has seen the page as recruiters do
    if (id !== this.opening) return false;
    this.stop();
    Object.assign(this, { layout, pages, prominence, mask: textMask(layout) });
    const last = layout.pages.at(-1)!;
    this.heat.width = Math.max(...layout.pages.map((p) => p.width)) * RESOLUTION;
    this.heat.height = (last.top + last.height) * RESOLUTION;
    this.eye.hidden = true;
    this.mark.hidden = true;
    this.sheet.replaceChildren(...pages, this.heat, this.mark, this.eye);
    return true;
  }

  /** Sizes the pages to a width in CSS pixels. */
  fit(room: number) {
    if (!this.layout) return;
    const { pages } = this.layout, last = pages.at(-1)!;
    const width = Math.max(...pages.map((p) => p.width)), height = last.top + last.height;
    this.scale = room / width;
    const size = (el: HTMLElement, w: number, h: number) => Object.assign(el.style, { width: `${w * this.scale}px`, height: `${h * this.scale}px` });
    size(this.sheet, width, height);
    size(this.heat, width, height);
    this.pages.forEach((c, i) => { size(c, pages[i].width, pages[i].height).top = `${pages[i].top * this.scale}px`; });
  }

  /** Shows where 400 simulated recruiters look in this many seconds. */
  show(seconds: number) {
    if (!this.layout) return;
    this.stop();
    this.scans = simulate(this.layout, { seconds, prominence: this.prominence });
    this.shown = heatmap(this.layout, this.scans);
    this.paint(this.shown);
  }

  /** Plays one recruiter's scan in real time. `tick` gets the clock, then null at the end. */
  play(seconds: number, tick: (clock: number | null) => void) {
    if (!this.layout) return;
    this.stop();
    const [scan] = simulate(this.layout, { seconds, prominence: this.prominence, runs: 1, seed: 1000 + this.played++ });
    const h = emptyHeat(this.layout);
    h.peak = LONG_LOOK;
    this.eye.hidden = false;
    let at = 0, last = 0, clock = 0;
    const step = (now: number) => {
      // A hidden tab pauses frames; the cap stops the scan from jumping ahead afterwards.
      clock += last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now;
      while (at < scan.length && scan[at].start + scan[at].duration <= clock) at++;
      h.dwell.fill(0);
      h.seen.fill(0);
      for (const f of scan) {
        if (f.start > clock) break;
        addFixation(h, f, Math.min(f.duration, clock - f.start));
      }
      this.paint(h);
      if (at < scan.length) {
        const f = scan[at], y = f.y * this.scale + this.sheet.getBoundingClientRect().top;
        this.eye.style.transform = `translate(${f.x * this.scale}px, ${f.y * this.scale}px)`;
        if (y < 90 || y > innerHeight - 110) scrollBy({ top: y - innerHeight / 3 });
        this.frame = requestAnimationFrame(step);
      } else {
        this.frame = 0;
        this.eye.hidden = true;
      }
      tick(at < scan.length ? clock : null);
    };
    this.frame = requestAnimationFrame(step);
  }

  get playing() { return this.frame !== 0; }

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.eye.hidden = true;
  }

  /** Outlines some lines of the resume, or none. */
  outline(ids: number[]) {
    this.mark.hidden = !ids.length || !this.layout;
    if (this.mark.hidden) return;
    const lines = ids.map((i) => this.layout!.lines[i]);
    const x = Math.min(...lines.map((l) => l.x)) - 6, y = Math.min(...lines.map((l) => l.y)) - 3;
    const right = Math.max(...lines.map((l) => l.x + l.w)) + 6, bottom = Math.max(...lines.map((l) => l.y + l.h)) + 3;
    const px = (v: number) => `${v * this.scale}px`;
    Object.assign(this.mark.style, { left: px(x), top: px(y), width: px(right - x), height: px(bottom - y) });
  }

  /** Share of recruiters who look at the text under the pointer, or null if there is none. */
  seenUnder(e: { clientX: number; clientY: number }): number | null {
    if (!this.layout || !this.shown || this.playing) return null;
    const box = this.sheet.getBoundingClientRect(), x = (e.clientX - box.left) / this.scale, y = (e.clientY - box.top) / this.scale;
    const line = this.layout.lines.some((l) => x > l.x - 4 && x < l.x + l.w + 4 && y > l.y - 1 && y < l.y + l.h + 1);
    return line ? seenAt(this.shown, x, y) : null;
  }

  /** The resume with the map on show, as one picture. */
  picture(): HTMLCanvasElement {
    const out = document.createElement("canvas"), g = out.getContext("2d")!;
    out.width = this.heat.width;
    out.height = this.heat.height;
    g.fillStyle = "#0b0c0f";
    g.fillRect(0, 0, out.width, out.height);
    this.pages.forEach((c, i) => g.drawImage(c, 0, this.layout!.pages[i].top * RESOLUTION));
    g.globalCompositeOperation = "screen";
    g.drawImage(this.heat, 0, 0);
    return out;
  }

  private paint(h: Heat) {
    const small = new OffscreenCanvas(h.width, h.height);
    small.getContext("2d")!.putImageData(new ImageData(colours(h, this.mask, 0.42, 0.85), h.width, h.height), 0, 0);
    const g = this.heat.getContext("2d")!;
    g.clearRect(0, 0, this.heat.width, this.heat.height);
    g.imageSmoothingQuality = "high";
    // Cell centres sit on multiples of the cell size, so shift by half a cell.
    const cell = CELL * RESOLUTION;
    g.drawImage(small, -cell / 2, -cell / 2, h.width * cell, h.height * cell);
  }
}
