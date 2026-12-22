/** Finds a resume in a screenshot and reads it with OCR. Everything stays on this computer. */
import { spawn } from "node:child_process";
import { buildLayout, type Layout, type Word } from "../src/layout.ts";

export interface Shot { width: number; height: number; rgb: Uint8Array }
export interface Box { x: number; y: number; w: number; h: number }
/** `unit` is screenshot pixels per layout point. */
export interface Found { box: Box; layout: Layout; unit: number }

export function run(command: string, args: string[], input?: Uint8Array): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["pipe", "pipe", "ignore"], env: { ...process.env, OMP_THREAD_LIMIT: "1" } });
    const out: Buffer[] = [];
    child.stdout.on("data", (d: Buffer) => out.push(d));
    child.stdin.on("error", () => {}); // the exit code says what went wrong
    child.on("error", reject);
    child.on("close", (code) => (code ? reject(new Error(`${command} failed (${code})`)) : resolve(Buffer.concat(out))));
    child.stdin.end(input);
  });
}

/** Reads a binary PPM, which is what `grim -t ppm` writes. */
export function readPpm(data: Buffer): Shot {
  const head = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(data.subarray(0, 64).toString("latin1"));
  if (!head) throw new Error("Not a PPM image");
  return { width: +head[1], height: +head[2], rgb: data.subarray(head[0].length) };
}

const STEP = 4;

/** Large areas of one flat colour: sheets of paper, and also windows and wallpaper. */
export function flatAreas({ width, height, rgb }: Shot): (Box & { dark: boolean })[] {
  const gw = Math.floor(width / STEP), gh = Math.floor(height / STEP);
  const key = new Uint16Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const p = (j * STEP * width + i * STEP) * 3;
    key[j * gw + i] = ((rgb[p] >> 3) << 10) | ((rgb[p + 1] >> 3) << 5) | (rgb[p + 2] >> 3);
  }
  const done = new Uint8Array(gw * gh), queue = new Int32Array(gw * gh);
  const found: (Box & { dark: boolean; cells: number })[] = [];
  for (let s = 0; s < key.length; s++) {
    if (done[s]) continue;
    let n = 1, x0 = gw, x1 = 0, y0 = gh, y1 = 0;
    queue[0] = s;
    done[s] = 1;
    const visit = (c: number) => { if (!done[c] && key[c] === key[s]) { done[c] = 1; queue[n++] = c; } };
    for (let q = 0; q < n; q++) {
      const c = queue[q], i = c % gw, j = (c - i) / gw;
      x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j);
      if (i) visit(c - 1);
      if (i < gw - 1) visit(c + 1);
      if (j) visit(c - gw);
      if (j < gh - 1) visit(c + gw);
    }
    const w = (x1 - x0) * STEP, h = (y1 - y0) * STEP; // stops short of whatever lies past the edge
    if (n < key.length * 0.05 || w < 280 || h < 220) continue;
    const light = (key[s] >> 10) + ((key[s] >> 5) & 31) + (key[s] & 31);
    found.push({ x: x0 * STEP, y: y0 * STEP, w, h, dark: light < 46, cells: n });
  }
  // An area wrapped around a sheet nearly as big is the desk behind it.
  const holds = (a: Box, b: Box) => a !== b && b.w * b.h > a.w * a.h * 0.3
    && a.x <= b.x && a.y <= b.y && a.x + a.w >= b.x + b.w && a.y + a.h >= b.y + b.h;
  return found.filter((a) => !found.some((b) => holds(a, b))).sort((a, b) => b.cells - a.cells).slice(0, 4);
}

/** Splits a box into strips at blank rows, so they can be read side by side. */
function strips(gray: Uint8Array, w: number, h: number): [number, number][] {
  const blank = (y: number) => {
    const row = gray.subarray(y * w, (y + 1) * w), first = row[w >> 3];
    return row.every((v) => Math.abs(v - first) < 24);
  };
  const out: [number, number][] = [], size = Math.max(80, h / 12);
  let from = 0;
  for (let y = 0; y < h; y++) {
    if (y - from < size || h - y < size / 2 || !blank(y)) continue;
    let end = y;
    while (end + 1 < h && blank(end + 1)) end++;
    if (end - y < 2) continue;
    const cut = (y + end) >> 1; // mid-gap, so no letter touches an edge
    out.push([from, cut]);
    from = cut;
    y = end;
  }
  out.push([from, h]);
  return out;
}

/** Blank rows added above and below each strip. */
const PAD = 24;

const DESCENDER = /[gjpqyQ,;()|[\]{}]/, ASCENDER = /[A-Z0-9bdfhkltij()|[\]{}/#&@%]/;
/** What OCR makes of a bullet dot standing at the start of a line. */
const BULLET = /^(?:[^\p{L}\p{N}&]|[eoc])$/u;

const HEADINGS = ["education", "experience", "projects", "technical", "summary", "leadership", "activities", "extracurriculars", "employment", "certifications", "professional"];

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length];
}

/** Small capitals often come back slightly wrong ("EpucAaTION"), which would lose the whole section. */
function fixHeading(text: string): string {
  const word = text.toLowerCase().replace(/[^a-z]/g, "");
  if (word.length < 6 || HEADINGS.includes(word)) return text;
  return HEADINGS.find((h) => distance(word, h) <= 2) ?? text;
}

/** Words from one strip of Tesseract's TSV, in pixels of the magnified strip. */
function parse(tsv: string): Word[] {
  const lines = new Map<string, { text: string; x: number; y: number; w: number; h: number }[]>();
  for (const row of tsv.split("\n").slice(1)) {
    const c = row.split("\t"), text = c[11]?.trim();
    if (c[0] !== "5" || !text || +c[10] < 30) continue;
    const id = c.slice(1, 5).join();
    if (!lines.has(id)) lines.set(id, []);
    lines.get(id)!.push({ text, x: +c[6], y: +c[7], w: +c[8], h: +c[9] });
  }
  const median = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1];
  return [...lines.values()].flatMap((words) => {
    // Letter shapes give the font size: a word like "on" is half as tall as "Skipping" in the same font.
    const size = median(words.map((w) => w.h / ((ASCENDER.test(w.text) ? 0.7 : 0.46) + (DESCENDER.test(w.text) ? 0.21 : 0))));
    const base = median(words.map((w) => w.y + w.h - (DESCENDER.test(w.text) ? 0.21 * size : 0)));
    return words.map((w, i) => ({
      text: i === 0 && words.length > 1 && BULLET.test(w.text) ? "•" : words.length <= 3 ? fixHeading(w.text) : w.text,
      x: w.x, w: w.w, y: base - 0.8 * size, h: size, font: "",
    }));
  });
}

async function readText(shot: Shot, box: Box & { dark: boolean }): Promise<Word[]> {
  const { w, h } = box, gray = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = ((box.y + y) * shot.width + box.x + x) * 3;
    const v = (shot.rgb[p] * 77 + shot.rgb[p + 1] * 150 + shot.rgb[p + 2] * 29) >> 8;
    // On a dark page, coloured glow behind pale text is dark in at least one channel; the text is not.
    gray[y * w + x] = box.dark ? 255 - Math.min(shot.rgb[p], shot.rgb[p + 1], shot.rgb[p + 2]) : v;
  }
  const parts = await Promise.all(strips(gray, w, h).map(async ([from, to]) => {
    // Screen text is about 13 pixels tall; Tesseract wants twice that, and some empty space around it.
    const W = w * 2, H = (to - from) * 2, head = Buffer.from(`P5\n${W} ${H + PAD * 2}\n255\n`);
    const big = Buffer.alloc(head.length + W * (H + PAD * 2), gray[w >> 3]);
    head.copy(big);
    for (let y = 0; y < H; y++) {
      const a = (from + (y >> 1)) * w, b = y & 1 && (y >> 1) + from + 1 < h ? a + w : a, o = head.length + (y + PAD) * W;
      for (let x = 0; x < w; x++) {
        const r = Math.min(x + 1, w - 1), left = gray[a + x] + gray[b + x];
        big[o + x * 2] = left >> 1;
        big[o + x * 2 + 1] = (left + gray[a + r] + gray[b + r]) >> 2;
      }
    }
    const tsv = await run("tesseract", ["-", "-", "--dpi", "200", "--psm", "11", "tsv"], big);
    return parse(tsv.toString()).map((v) => ({ ...v, x: v.x / 2, y: (v.y - PAD) / 2 + from, w: v.w / 2, h: v.h / 2 }));
  }));
  return parts.flat();
}

/** The resume on screen, or null if nothing there reads like one. */
export async function findResume(shot: Shot): Promise<Found | null> {
  const tries = await Promise.all(flatAreas(shot).map(async (box) => {
    const words = await readText(shot, box);
    if (words.length < 40) return null;
    // The model was fitted to body text of about 10 points, so scale the page to that.
    const unit = words.map((w) => w.h).sort((a, b) => a - b)[words.length >> 1] / 10;
    const layout = buildLayout([{ width: box.w / unit, height: box.h / unit, top: 0 }],
      [words.map((w) => ({ ...w, x: w.x / unit, y: w.y / unit, w: w.w / unit, h: w.h / unit }))]);
    const kinds = new Set(layout.sections.filter((s) => layout.lines[s.lines[0]].kind === "heading").map((s) => s.type));
    const likely = ["experience", "education", "skills", "projects"].filter((t) => kinds.has(t as "skills")).length;
    return likely >= 2 ? { box, layout, unit, likely } : null;
  }));
  // Two areas can hold the same text; the smaller one is the page.
  return tries.filter((t) => t !== null).sort((a, b) => b.likely - a.likely || a.box.w * a.box.h - b.box.w * b.box.h)[0] ?? null;
}
