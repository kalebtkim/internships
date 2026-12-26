// The Portfolio side of the reviewer page: an address (a portfolio site or a GitHub profile) or a screenshot in, a heat map and checks out.

import { ROWS, SCREEN, density, featuresFromPixels, forReader, meanLuma, pageDensity, printedIn, reachError, reachedDepth, scaleFor, scrolled, strongMap, visitShare } from "./attention.js";
import { scanPath, stopsOf } from "./scan.js";
import { DATA } from "./attention-data.js";
import { clean, show } from "./read.js";
import { pacer } from "./pace.js";
import { timeSlider } from "./timeslider.js";
import { pickPages } from "./crawl.js";
import { SOURCES as SITE_SOURCES, WEIGHTS as SITE_WEIGHTS, assess, overall as siteOverall, pointsOf, review as reviewSite, scoreIfFixed, skim, summary, topFixes } from "./portfolio.js";
import { LimitError, WEIGHTS as GITHUB_WEIGHTS, load as loadGithub, parseTarget, pointsOf as githubPoints, review as reviewGithub, scoreIfFixed as githubIfFixed, summary as githubSummary } from "./github.js";
import { onPosting, posting } from "./posting-panel.js";
import { exportPortfolio } from "./report.js";

const $ = (s, el = document) => el.querySelector(s);
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const pct = (v) => `${Math.round(v * 100)}%`;
const points = (v) => `${Math.round(v * 100)} points`;
const secs = (n) => `${n} ${n === 1 ? "second" : "seconds"}`;

const root = $("#portfolio-mode");
const frame = $("#p-frame"), shot = $("#p-shot"), heat = $("#p-heat"), marks = $("#p-marks"), sheet = $("#p-sheet"), desk = $("#p-desk");
// seconds: how long the viewer looks. 30 because reviewers report about a minute for a whole portfolio and under 50 seconds a decision (see attention.js).
let seconds = 30, view = "glance", page = null, picture = null, features = null, siteFeatures = null, height = SCREEN.height, width = SCREEN.width, github = null;
// slicer(offset): the features of the screenful of the picture starting `offset` px down, for looks longer than 7 seconds. null where there is no picture.
let slicer = null;
/** The score reads the first 7 seconds at most: that is as long as the eye tracking it rests on ran. Longer windows only change the picture. */
const scored = () => Math.min(seconds, 7);
// What a real browser photographed of the whole page (a site, or a GitHub profile), when the server could: { url, img, width, height }. `look` is which
// of the site's two pictures is on the desk: the photograph ("shot") or the cleaned page the checks measure ("page").
let real = null, look = "page", photoNote = "";
// What the picture on the desk is like, for drawing the heat on it: { dark, strong } from readShot (attention.js meanLuma and strongMap: where something is printed), or null where the desk shows the cleaned page.
let shotMeta = null;
// The site being read: { pages: [{ url, label, kind, page, cleaned, photo, features }], current, links, reading, skipped }. Pages after the first arrive while it is read.
// catOpen: the open or closed state the visitor chose for each category of the review (the default is open when something in it fails).
let site = null, runId = 0, catOpen = new Map();
// One photographing request every 10.5 s (Cloudflare's free plan allows one in 10). noPhotos: why the rest of this review is read without photographs, or false.
const turn = pacer(10_500);
let noPhotos = false;
// The report the results say (see siteReport), and whether it is being made.
let report = null, exporting = false;

const say = (text, busy = false) => { const el = $("#p-say"); el.hidden = !text; el.textContent = text; el.classList.toggle("busy", busy); };

// ---------------------------------------------------------------- the heat

// Blue to purple to red. Over a dark picture the same three colours are brighter and are added to it (blend mode "screen"), because blue on black does not show.
const RAMPS = {
  light: [[0, [47, 102, 255, 0.34]], [0.5, [154, 77, 240, 0.58]], [1, [255, 44, 54, 0.76]]],
  dark: [[0, [84, 146, 255, 0.6]], [0.5, [196, 112, 255, 0.8]], [1, [255, 96, 84, 0.95]]],
};
/** Colour for a share v of the strongest looking: a power of 0.7 lifts the weak tail (a long page's lower screens) enough to see without flattening the peaks, and the faintest is left clear. */
function color(v, ramp) {
  const t = v ** 0.7;
  if (t < 0.1) return [0, 0, 0, 0];
  const u = (t - 0.1) / 0.9;
  const [lo, hi] = u < 0.5 ? [ramp[0], ramp[1]] : [ramp[1], ramp[2]], f = (u - lo[0]) / (hi[0] - lo[0]);
  const c = lo[1].map((x, i) => x + (hi[1][i] - x) * f);
  c[3] *= Math.min(1, u / 0.18);
  return c;
}
/**
 * The heat of a grid of looking for a reader, as a finer grid laid on what is printed: the grid is taken to a reader with a task (attention.js forReader: a blank cell is looked at
 * less, a printed one more), and each cell's looking is then laid on the printed parts of the cell, lines of text and pictures, not evenly over its 60 px square (the eye
 * tracking cannot say where inside a cell, and a reader's eye follows the lines). A cell with print in it keeps its whole share; one with almost none is left dim. Blocks of 4 px
 * of the picture as it is read (640 px wide), each looked at in a window 5 blocks across and 3 down so a line is one stripe. covered: the share of the picture's height the grid spans.
 */
/** BLANK: what a block with nothing printed is worth, against 1 for a printed one. SPARSE: a cell with less printed than this is not brightened to its whole share, so a cell with nothing in it stays dim. */
const BLANK = 0.06, SPARSE = 0.35;
/**
 * The heat of a grid of looking for a reader, as a finer grid laid on what is printed. The grid spans the picture from y0 to y1 (fractions of its height). It is taken to a
 * reader with a task (attention.js forReader: a blank cell is looked at less, a printed one more), and each cell's looking is then laid on the printed parts of the cell, lines of
 * text and pictures, not evenly over its 60 px square (the eye tracking cannot say where inside a cell, and a reader's eye follows the lines). A cell with print in it keeps its
 * whole share; one with almost none is left dim. Blocks of 4 px of the picture as it is read (640 px wide), each looked at in a window 5 blocks across and 3 down so a line is
 * one stripe. The colours are drawn from this, and so is the scan that is played (scan.js), so the two agree. Returns the rows of blocks, each a Float32Array.
 */
function fineHeat(grid, map, y0 = 0, y1 = 1) {
  const rows = grid.length, cols = grid[0].length, span = y1 - y0, cells = forReader(grid, map, y0, y1).map((r) => r.map((v) => v * rows * cols));
  const cw = Math.max(cols, Math.ceil(map.w / 4)), ch = Math.max(rows, Math.round((map.h * span) / 4)), share = new Float32Array(cw * ch), sum = Array.from({ length: rows }, () => new Float64Array(cols)), n = Array.from({ length: rows }, () => new Float64Array(cols));
  const cell = (i, j) => [Math.min(rows - 1, Math.floor(((i + 0.5) / ch) * rows)), Math.min(cols - 1, Math.floor(((j + 0.5) / cw) * cols))];
  for (let i = 0; i < ch; i++) for (let j = 0; j < cw; j++) {
    const m = BLANK + Math.min(1, printedIn(map, (j - 2) / cw, y0 + ((i - 1) / ch) * span, (j + 3) / cw, y0 + ((i + 2) / ch) * span) / 0.25), [r, c] = cell(i, j);
    share[i * cw + j] = m; sum[r][c] += m; n[r][c]++;
  }
  // the cell's value at this block, smoothly between the centres of the four cells around it, so the cells do not show as squares
  const at = (i, j) => {
    const y = Math.min(rows - 1, Math.max(0, ((i + 0.5) / ch) * rows - 0.5)), x = Math.min(cols - 1, Math.max(0, ((j + 0.5) / cw) * cols - 0.5)), r = Math.min(rows - 2, Math.floor(y)), c = Math.min(cols - 2, Math.floor(x)), fy = y - r, fx = x - c;
    const row = (k) => (rows > 1 ? cells[k][c] * (1 - fx) + cells[k][Math.min(cols - 1, c + 1)] * fx : 0);
    return rows > 1 ? row(r) * (1 - fy) + row(r + 1) * fy : cells[0][c];
  };
  const out = Array.from({ length: ch }, () => new Float32Array(cw));
  for (let i = 0; i < ch; i++) for (let j = 0; j < cw; j++) { const [r, c] = cell(i, j); out[i][j] = at(i, j) * (share[i * cw + j] / Math.max(sum[r][c] / n[r][c], SPARSE)); }
  return out;
}
/**
 * A grid of looking as a smooth picture, rows x columns of colour stretched over w x h px. meta: the picture it is drawn on (see shotMeta), whose dark or light decides the colours
 * and whose printed parts decide where in each cell the heat lies (fineHeat), so it sits on text and pictures and not on the empty space between. covered: the share of the picture's height this canvas spans.
 * That is only for how it looks: the scores and the percentages do not read it.
 */
function paint(canvas, grid, w, h, meta = null, covered = 1) {
  const ratio = devicePixelRatio || 1, dark = !!meta?.dark;
  canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
  canvas.style.mixBlendMode = dark ? "screen" : "normal";
  const rows = meta?.strong ? fineHeat(grid, meta.strong, 0, covered) : grid, ramp = RAMPS[dark ? "dark" : "light"];
  const small = document.createElement("canvas"); small.width = rows[0].length; small.height = rows.length;
  const sctx = small.getContext("2d"), img = sctx.createImageData(small.width, small.height);
  // the strongest is the 99.5th percentile, so one bright block does not turn the rest pale
  const all = Float32Array.from(rows.flatMap((r) => [...r]).filter((v) => v > 0)).sort(), top = all.length ? all[Math.floor((all.length - 1) * 0.995)] : 1;
  rows.forEach((row, r) => row.forEach((v, c) => { const [R, G, B, A] = color(Math.min(1, v / top), ramp), i = (r * small.width + c) * 4; img.data.set([R, G, B, Math.round(A * 255)], i); }));
  sctx.putImageData(img, 0, 0);
  const ctx = canvas.getContext("2d"); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
}
/** A whole visit: NN/g's shares by depth and by left/right, as a grid over the whole page. */
function visitGrid(pageHeight) {
  const rows = Math.max(ROWS, Math.min(120, Math.round(pageHeight / 60))), cols = 48, g = [];
  for (let r = 0; r < rows; r++) { g.push([]); for (let c = 0; c < cols; c++) g[r].push(visitShare([(c * SCREEN.width) / cols, (r * pageHeight) / rows, ((c + 1) * SCREEN.width) / cols, ((r + 1) * pageHeight) / rows], pageHeight) * rows * cols); }
  return g;
}

/** True where the desk shows a photograph or screenshot (not the cleaned page), and how much of the top the glance maps cover, in its px. */
const lookArea = () => { const photo = !!(picture || (real && look === "shot")); return { photo, first: Math.min(height, photo ? width * (SCREEN.height / SCREEN.width) : SCREEN.height) }; };

/**
 * The grid of looking for a picture at a look (seconds, or the whole visit) and how much of the picture's height it covers. at: the picture { width, height, first (the px
 * of its top that the glance maps cover), slicer, features }, as the desk has it (deskAt) or as the printed report has it for the home page.
 */
function gridOf(at, view, seconds) {
  if (view === "visit") return { grid: visitGrid(at.height), covered: 1 };
  if (seconds > 7) {
    // A longer look: the screen moves down the page at the speed people scrolled, so the colours cover as far as a viewer gets (attention.js pageDensity).
    const h = (at.height * SCREEN.width) / at.width, px = at.width / SCREEN.width;
    return { grid: pageDensity(seconds, h, (offset) => density(7, at.slicer ? at.slicer(offset * px) : null)), covered: 1 };
  }
  return { grid: density(seconds, seconds > 1 ? at.features : null), covered: at.first / at.height };
}
const deskAt = () => ({ width, height, first: lookArea().first, slicer, features: picture ? features : siteFeatures });

function draw() {
  const scale = sheet.clientWidth / width;
  const { photo } = lookArea(), meta = photo ? shotMeta : null;
  const line = $("#p-reach");
  line.hidden = true;
  const { grid, covered } = gridOf(deskAt(), view, seconds);
  paint(heat, grid, width * scale, height * covered * scale, meta, covered);
  if (view !== "visit" && seconds > 7) {
    const h = (height * SCREEN.width) / width, px = width / SCREEN.width, depth = reachedDepth(seconds, h);
    if (depth < h - 1) { line.hidden = false; line.style.top = `${depth * px * scale}px`; line.dataset.label = `The median scroller gets about this far in ${seconds >= 60 ? `${seconds / 60} min` : `${seconds} s`}${seconds > 45 ? " (estimate)" : ""}`; }
  }
  root.classList.toggle("visit", view === "visit");
  timer.set(view === "visit" ? "visit" : seconds);
}

/** Sizes the frame or picture to the desk and keeps the heat on it. */
function fit() {
  const scale = sheet.clientWidth / width;
  frame.style.transform = `scale(${scale})`; sheet.style.height = `${height * scale}px`;
  if (!frame.hidden) frame.style.transformOrigin = "0 0";
  if (page || picture) draw();
  if (scanning) { sizeScan(); drawScan(scanning.clock); }
}
new ResizeObserver(() => { if (!$("#p-work").hidden) fit(); }).observe(desk);

// ---------------------------------------------------------------- watch a scan
//
// One simulated viewer's fixations, moving the way measured eyes do over the heat map on the desk (scan.js: short steps in a stay, a jump now and then) and played back at the pace of real looking: dots where the eye rests, as
// big as the stay is long, joined in order. For a look over 7 seconds the viewer's screen moves down the page at the speed people scrolled (attention.js scrolled),
// and the desk follows it. Looks over 30 seconds are played faster, so a two minute look takes 30 seconds to watch.

const scanCanvas = $("#p-scan"), playButton = $("#p-play");
let scanning = null;   // { path, seconds, speed, start, clock, raf, done }
const scanSeconds = () => (view === "visit" ? 60 : seconds);

/** Where the viewer's screen is at second t, as scan.js asks: the map of looking over the part of the page it shows. */
const fineCache = new Map();   // the reader's heat for a screenful of the picture, by where the screen is and which glance, for the scan that is being played
function scanAt(t) {
  const { first } = lookArea(), f = picture ? features : siteFeatures, strong = lookArea().photo ? shotMeta?.strong : null;
  let glance, y0, y1, top = 0, offset = 0;
  if (scanning.seconds <= 7) { glance = Math.min(t < 1 ? 1 : t < 3 ? 3 : 7, scanning.seconds); y0 = 0; y1 = first / height; }
  else {
    const h = (height * SCREEN.width) / width, px = width / SCREEN.width, shown = Math.min(SCREEN.height, h);
    top = Math.round(Math.min(scrolled(t), Math.max(0, h - SCREEN.height)) / 30) * 30; glance = 7; y0 = top / h; y1 = (top + shown) / h;
    offset = top * px;
  }
  const key = `${glance}|${top}`;
  if (!fineCache.has(key)) {
    if (fineCache.size > 40) fineCache.clear();
    const grid = density(glance, scanning.seconds <= 7 ? f : slicer ? slicer(offset) : null);
    fineCache.set(key, { grid: strong ? fineHeat(grid, strong, y0, y1) : grid, y0, y1 });
  }
  return fineCache.get(key);
}
function sizeScan() {
  const scale = sheet.clientWidth / width, ratio = devicePixelRatio || 1;
  scanCanvas.width = Math.round(width * scale * ratio); scanCanvas.height = Math.round(height * scale * ratio);
  scanCanvas.style.width = `${width * scale}px`; scanCanvas.style.height = `${height * scale}px`;
}
/** The scan up to `clock` seconds: a dot at each place the eye stayed, as big as the stay is long (numbered while there are few), a line from each to the next, and a ring on the one happening now. */
function drawScan(clock) {
  const ctx = scanCanvas.getContext("2d"), W = scanCanvas.width, H = scanCanvas.height, k = (devicePixelRatio || 1) * Math.max(0.6, Math.min(1.4, sheet.clientWidth / 700));
  ctx.clearRect(0, 0, W, H);
  const stops = stopsOf(scanning.path.filter((f) => f.t <= clock).map((f) => ({ ...f, dur: Math.min(f.dur, Math.max(0.02, clock - f.t)) })), height / width), now = stops.at(-1), numbered = stops.length <= 45;
  ctx.lineJoin = ctx.lineCap = "round";
  for (const [halo, colour, w] of [["rgba(0,0,0,0.55)", null, 5], [null, "rgba(255,255,255,0.9)", 2]]) {
    ctx.beginPath(); ctx.strokeStyle = halo ?? colour; ctx.lineWidth = w * k;
    stops.forEach((f, i) => (i ? ctx.lineTo(f.x * W, f.y * H) : ctx.moveTo(f.x * W, f.y * H)));
    ctx.stroke();
  }
  stops.forEach((f, i) => {
    const r = (6 + 15 * Math.sqrt(f.dur)) * k, current = f === now && clock < f.t + f.dur + 0.1;
    ctx.beginPath(); ctx.arc(f.x * W, f.y * H, r, 0, 2 * Math.PI);
    ctx.fillStyle = current ? "rgba(255,60,70,0.75)" : "rgba(255,60,70,0.42)"; ctx.fill();
    ctx.lineWidth = (current ? 3 : 1.5) * k; ctx.strokeStyle = "#fff"; ctx.stroke();
    if (numbered && r > 9 * k) { ctx.fillStyle = "#fff"; ctx.font = `${Math.round(11 * k)}px sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(i + 1, f.x * W, f.y * H); }
  });
  return now ? { x: now.x, y: now.y } : null;
}
function tick(at) {
  if (!scanning) return;
  scanning.start ??= at;
  const clock = Math.min(scanning.seconds, ((at - scanning.start) / 1000) * scanning.speed);
  scanning.clock = clock;
  const now = drawScan(clock);
  // a longer look moves down the page: keep the viewer's fixation on the desk
  if (now && scanning.seconds > 7) { const y = now.y * scanCanvas.clientHeight; if (y < desk.scrollTop + 40 || y > desk.scrollTop + desk.clientHeight - 40) desk.scrollTo({ top: Math.max(0, y - desk.clientHeight / 2), behavior: "smooth" }); }
  if (clock >= scanning.seconds) { scanning.done = true; playButton.textContent = "Show heat map"; return; }
  playButton.textContent = `Stop (${clock.toFixed(1)} s)`;
  scanning.raf = requestAnimationFrame(tick);
}
/** Ends a scan (or the picture of a finished one) and brings the heat map back. */
function stopScan() {
  if (!scanning) return;
  cancelAnimationFrame(scanning.raf); scanning = null;
  scanCanvas.getContext("2d").clearRect(0, 0, scanCanvas.width, scanCanvas.height);
  root.classList.remove("scanning"); playButton.textContent = "Watch a scan";
}
function startScan() {
  if (!page && !picture) return;
  const total = scanSeconds();
  scanning = { seconds: total, speed: Math.max(1, total / 30), start: null, clock: 0, raf: 0, done: false, path: [] };
  fineCache.clear();
  const map = lookArea().photo ? shotMeta?.strong : null;   // what is printed on the photograph, so the eyes stay on text and pictures
  const look = map ? (x, y) => Math.min(1, printedIn(map, x - 6 / map.w, y - 3 / map.h, x + 6 / map.w, y + 3 / map.h) / 0.25) : null;
  scanning.path = scanPath({ seconds: total, at: scanAt, aspect: height / width, look });
  root.classList.add("scanning"); sizeScan(); desk.scrollTo({ top: 0 });
  scanning.raf = requestAnimationFrame(tick);
}
playButton.addEventListener("click", () => (scanning ? stopScan() : startScan()));

// ---------------------------------------------------------------- results

const cell = (name, value, what, bar = true) => `<div><b>${value == null ? "–" : pct(value)}</b><h3>${esc(name)}</h3><span>${esc(what)}</span>${bar && value != null ? `<i style="width:${pct(value)}"></i>` : ""}</div>`;
const sourceLink = (s) => `<a href="${esc(s.url)}">${esc(s.name)}</a>`;
const check = (c) => `<li${c.ok ? "" : ' class="half"'}><h3>${c.ok ? "" : "Fix: "}${esc(c.label)}${worthChip(c.points)}</h3>${c.ok ? "" : `<p>${esc(c.fix)}</p>`}<p class="src">${sourceLink(c.source)}</p></li>`;
const hero = (o, name) => `<div class="overall"><div><b>${pct(o.score)}</b><span>${esc(name)}</span></div><p class="range">Likely range ${pct(o.low)} to ${pct(o.high)}. A judgement, not a measurement.</p></div>`;
const setsText = (sets) => Object.keys(sets).join("; ");
const SOURCE_FILE = "https://github.com/kalebtkim/internships/blob/main/research/reviewer/SOURCES.md";

/** What a page or profile shows of what a job posting asks for: each skill, and whether it says what field the work is in. */
function roleHTML(fit, p, where) {
  const shown = fit.found.filter((s) => s.hit), missed = fit.found.filter((s) => !s.hit);
  const chip = (s) => `<span class="bit ${s.hit ? "yes" : "missing"}">${esc(s.name)} <small>${s.label}</small></span>`;
  return `<h2>What the posting asks for<span>${shown.length} of ${fit.found.length}</span></h2>
    <ul class="cardlist"><li${missed.some((s) => s.label === "required") ? ' class="half"' : ""}><h3>${esc(p.title || "The posting")}${p.company ? `, ${esc(p.company)}` : ""}</h3>
    <p>${where} shows ${shown.length ? `${shown.length} of the ${fit.found.length}` : `none of the ${fit.found.length}`} skills it lists.${missed.length ? " For the others you have really used, name them in a project's description along with what you built. Add only what is true." : ""}</p>
    <div class="bits">${fit.found.map(chip).join("")}</div></li>
    ${fit.field == null ? "" : `<li${fit.field ? "" : ' class="half"'}><h3>${fit.field ? "It says what field you work in" : "It does not say what field you work in"}</h3><p>${fit.field ? "The headline, description or top headings use the posting's words for it." : `The headline, description and top headings never use the posting's words for its field${p.field ? ` (${esc(p.field)})` : ""}. Say it near the top.`}</p></li>`}</ul>`;
}
const roleCell = (r) => (r.role ? cell("Role fit", r.parts.role, "of what the posting asks for is shown here: its skills, and whether it says what field you work in") : "");

// ---- what a visitor reads: the numbers, the few things to fix first, then the rest in categories

const markOf = (c) => (c.advisory ? "Advice" : c.ok ? "Good" : c.partial > 0 ? "Partly" : "Fix");
/** One check, compact: what was found, and if it fails what to do, how common it is among real portfolios and where that comes from. */
/** "+4 points": what putting this right would add to the overall score (portfolio.js pointsOf), left out where it is under half a point. */
const worthChip = (p) => (p >= 0.5 ? `<small class="pts">+${Math.round(p)} ${Math.round(p) === 1 ? "point" : "points"}</small>` : "");
const row = (c) => `<li class="row ${c.advisory ? "advice" : c.ok ? "ok" : c.partial > 0 ? "part" : "bad"}"><h3><span class="mark">${markOf(c)}</span> ${esc(c.label)}${c.where ? ` <small>${esc(c.where)}</small>` : ""}${worthChip(c.points)}</h3>${c.ok ? "" : `<p>${esc(c.fix)}</p>`}${c.base ? `<p class="base">${esc(c.base)}</p>` : ""}<p class="src">${sourceLink(c.source)}${c.also ? `, ${sourceLink(c.also)}` : ""}</p></li>`;
const fails = (cs) => cs.filter((c) => !c.ok && !c.advisory).length;

/** The first seconds: where the eye lands on the three things a viewer should get, on the home page. */
function firstHTML(a) {
  const err = reachError(scored(), true), s = scored();
  return `<p class="quiet">Where viewers look on your <b>home page</b> in the first ${secs(s)}, for your name, your work and a way to reach you. The score reads the first ${secs(7)} at most, because that is as long as the eye tracking it rests on ran; the longer times above the picture show where a viewer gets to as they scroll.</p>
    ${reachHTML(a)}
    <ul class="cardlist">${Object.entries(a.home.groups).map(([k, x]) => `<li${x.found && x.placement >= 0.5 ? "" : ' class="half"'}><h3>${esc(x.label)}</h3><p>${x.found ? `${x.found} on the page. About ${pct(Math.max(0, x.reach - err))} to ${pct(Math.min(1, x.reach + err))} of viewers look at one of them in ${secs(s)}. ${x.high - x.low > 0.6 ? `Something this small gets at most ${pct(x.best)} of viewers wherever it sits, and the model is not exact enough to say where in that range it falls.` : `It sits at ${pct(x.low)} to ${pct(x.high)} of the best spot for something its size, which would be ${pct(x.best)}.`}` : "Not found on the page."}</p>${x.found ? `<div class="bits"><button type="button" class="bit yes" data-mark="${k}">Show me where</button></div>` : ""}<p class="src">${sourceLink(SITE_SOURCES[x.sourceId])}, ${sourceLink(SITE_SOURCES.ueyes)}</p></li>`).join("")}</ul>`;
}
/** A time like "12 s", or "–" for a thing that is not on the page or not reached in 4 minutes. */
const secText = (t) => (t == null ? "–" : t < 1 ? "at once" : t >= 60 ? `${(t / 60).toFixed(1)} min` : `${Math.round(t)} s`);
const px = (d) => `${Math.round(d).toLocaleString("en-US")} px`;
/** The skim score and how far down a viewer gets, for the home page. Both rest on a model of scrolling from one study: see attention.js. */
function reachHTML(a, at = site.current, brief = false) {
  const s = skim(a), p = site.pages[at], h = p.page.height, projects = a.reviews[at].facts.projects.items;
  const when = (i) => (i.typical == null ? "–" : i.slow === i.fast ? secText(i.typical) : `${secText(i.typical)} (${secText(i.fast)} fast, ${secText(i.slow)} slow)`);
  const things = s.items.map((i) => `<tr><th scope="row">${esc(i.label)}</th><td>${i.y == null ? (i.elsewhere ? `not on the home page; on ${esc(i.elsewhere)}, a click away` : "not on the home page") : `${px(i.y)} down`}</td><td>${i.y == null ? "–" : when(i)}</td></tr>`).join("");
  const count = (d) => projects.filter((i) => i.rect[3] <= d).length;
  const depth = [7, 15, 30, 45, 60, 120].map((t) => {
    const slow = reachedDepth(t, h, 0.1), mid = reachedDepth(t, h, 0.5), fast = reachedDepth(t, h, 0.9);
    return `<tr><th scope="row">${secText(t)}${t > 45 ? " (estimate)" : ""}</th><td>${mid >= h - 1 ? `the whole page (${px(h)})` : `${px(mid)} (${px(slow)} slow, ${px(fast)} fast)`}</td><td>${projects.length ? `${count(mid)} of ${projects.length}` : "–"}</td></tr>`;
  }).join("");
  return `<p><b>Skim score ${pct(s.score)}</b>, from ${pct(s.low)} for a slow scroller to ${pct(s.high)} for a fast one. Of seven things a visitor should get from a home page, how many are on screen within ${s.seconds} seconds. On screen is not read, and a thing that needs a click to find counts as missed.</p>
    <table class="reach"><caption>When each thing comes into view (the median scroller)</caption><thead><tr><th>Thing</th><th>Where on the page</th><th>In view after</th></tr></thead><tbody>${things}</tbody></table>
    <table class="reach"><caption>How far down the median scroller gets, on the page shown (${px(h)} tall)</caption><thead><tr><th>Time</th><th>Seen down to</th><th>Projects above that</th></tr></thead><tbody>${depth}</tbody></table>
    ${brief ? `<p class="quiet">Scrolling speeds come from one study of 47 people on Google results pages (AdSERP), not of hiring managers, so a real reader may be faster or slower. Past 45 seconds the model extends the last rate, so 1 and 2 minutes are estimates. The ${s.seconds} seconds is what hiring managers report: 55 on average (Presentum, 16 of them).</p>` : `<p class="quiet">How fast people scroll comes from one study: 47 people shopping on Google results pages, their scrolling logged (AdSERP). Of the viewers still looking at 30 seconds, the median had scrolled 1,100 px, the slowest tenth 300 and the fastest tenth 1,800. That is not a hiring manager reading a portfolio, so a real reader may scroll faster or slower than these. The picture averages over the five speeds. Against the study's own gaze, depth by depth, the picture is off by 1 to 3 points at 5 to 45 seconds. Past 45 seconds it extends the last rate (only 11 viewers were still looking at 60), so 1 and 2 minutes are estimates. The ${s.seconds} seconds is what hiring managers report: 55 on average (Presentum, 16 of them, 243 portfolio applications), under 50 a decision (Vasilev), one to two minutes (UXfolio).</p>`}`;
}
/** One row per page read, with a button to put its picture and heat on the desk, and what it shows in its own first seconds. */
function pagesHTML(a) {
  const rows = site.pages.map((p, i) => {
    const r = a.reviews[i], on = i === site.current;
    return `<li class="row${on ? " ok" : ""}"><h3>${esc(p.label)} <small>${esc(new URL(p.page.url ?? p.url).pathname)}</small></h3><p>${p.photo ? "Photographed." : "Read without a photograph."} In its first ${secs(scored())}: ${Object.values(r.groups).filter((g) => g.found).map((g) => `${esc(g.label.toLowerCase())} ${pct(g.placement)}`).join(", ") || "nothing the review looks for"} of the best spot. ${fails(r.standards)} page standards failing.</p><div class="bits"><button type="button" class="bit ${on ? "yes" : ""}" data-page="${i}">${on ? "Showing" : "Show its heat"}</button></div></li>`;
  });
  const skipped = (site.skipped ?? []).map((s) => `<li class="row bad"><h3>${esc(s.label)} <small>${esc(new URL(s.url).pathname)}</small></h3><p>Not read: ${esc(s.error)}</p></li>`);
  return `<p class="quiet">The home page is read first, then up to four more pages of the same site: projects, about, contact or resume, writing. Projects, Reach and Reliability are judged over all of them; the first seconds on the home page only.${site.reading ? ` <b>${esc(site.reading)}</b>` : ""}</p><ul class="cardlist">${rows.join("")}${skipped.join("")}</ul>`;
}

// ---- the printed report (report.js)

const DOWNLOAD = `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 2v8m0 0L5 7m3 3 3-3M3 13.5h10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
/** The button above the results. waiting: the other pages are still being read, and the report should have all of them. */
const exportButton = (waiting = false) => `<button type="button" class="btn export" id="p-export"${waiting || exporting ? " disabled" : ""} title="${waiting ? "Available once every page has been read" : "A PDF of this review with each problem marked and explained"}">${DOWNLOAD}<span>${exporting ? "Preparing…" : "Export feedback"}</span></button>`;

/** A site is what the results show (and not a GitHub profile read after it, which leaves the site in place). */
const onSite = () => !github && !!site;
const RANK = { priority: 0, other: 1, advice: 2 };
/** Numbers the findings: do first, then fix next, then advice, each in the order given. */
const numbered = (list) => list.map((f, i) => [f, i]).sort(([x, i], [y, j]) => RANK[x.kind] - RANK[y.kind] || i - j).map(([f], i) => ({ ...f, n: i + 1 }));
const rectBox = ([x0, y0, x1, y1]) => ({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
const part = (label, v, note) => ({ label, pct: v == null ? "–" : pct(v), note });
const NOTE = "A judgement, not a measurement: no study has linked these scores to interviews or offers. The colours are a model of where viewers look, fitted to eye tracking of web pages and a study of how people scroll, not a measurement of your visitors. Made at intern.kalebkim.dev/reviewer. A screenshot or address is read once to make this and not stored.";

const SITE_ORDER = ["First seconds", "Projects", "Reach", "Reliability", "Role fit"];
const SITE_BLURBS = {
  "First seconds": "Where a viewer's eyes land on your home page: your name, your work and a way to reach you.",
  Projects: "What the hiring managers and developers asked said they look at in the work itself.",
  Reach: "Whether a visitor can tell what you do and get to you.",
  Reliability: "Whether the site works: links, text without scripts, phones, standards. It can only hold the score back.",
  "Role fit": "How much of what the job posting asks for your pages show.",
};
const SITE_NAMES = { first: "First seconds", projects: "Projects", reach: "Reach", reliability: "Reliability" };

/** The findings about a posting's skills and the field it names, for a site or a profile. */
function roleFindings(fit, p, whose) {
  const shown = fit.found.filter((s) => s.hit), missed = fit.found.filter((s) => !s.hit), out = [];
  if (missed.length) out.push({ cat: "Role fit", kind: "other", title: `${missed.length} of the ${fit.found.length} skills in the posting are not on ${whose}`, found: `${whose[0].toUpperCase()}${whose.slice(1)} shows ${shown.length} of the ${fit.found.length} skills it lists${p?.title ? ` (${p.title}${p.company ? `, ${p.company}` : ""})` : ""}.`, fix: "For the ones you have really used, name them in a project's description along with what you built. Add only what is true.", chips: fit.found.map((s) => ({ say: s.name, note: s.label, kind: s.hit ? "" : "miss" })) });
  if (fit.field === false) out.push({ cat: "Role fit", kind: "other", title: "It does not say what field you work in", found: `The headline, description and top headings never use the posting's words for its field${p?.field ? ` (${p.field})` : ""}.`, fix: "Say it near the top." });
  return out;
}
const roleWorking = (fit) => (fit ? [fit.found.some((s) => s.hit) && { cat: "Role fit", label: `${fit.found.filter((s) => s.hit).length} of ${fit.found.length} skills in the posting are shown` }, fit.field && { cat: "Role fit", label: "It says what field you work in" }].filter(Boolean) : []);

/** What the printed report says about a site, from what siteResults worked out. */
function siteReport(a, o, sk) {
  const s = scored(), err = reachError(s, true), c = a.categories, home = site.pages[0], posted = posting();
  const ranked = topFixes(a, 99), top = new Set(ranked.slice(0, 4).map((x) => x.id));
  const list = ranked.map((x) => {
    const f = { cat: SITE_NAMES[x.cat], kind: top.has(x.id) ? "priority" : "other", title: x.label, fix: x.fix, base: x.base, where: x.where, points: x.points, source: [x.source, x.also] };
    if (x.cat === "first") {
      const g = a.home.groups[x.id.slice(6)];
      Object.assign(f, { found: g.found ? `${g.found} on the page. About ${pct(Math.max(0, g.reach - err))} to ${pct(Math.min(1, g.reach + err))} of viewers look at one of them in the first ${secs(s)}.` : "It is not on the home page.", boxes: g.elements.map(rectBox), source: [x.source, SITE_SOURCES.ueyes] });
    }
    return { ...f, source: f.source.filter(Boolean) };
  });
  for (const x of c.advice.filter((x) => !x.ok)) list.push({ cat: "Reach", kind: "advice", title: x.label, fix: x.fix, base: x.base, source: [x.source].filter(Boolean) });
  if (a.role) list.push(...roleFindings(a.role, posted, "your site"));
  const groups = Object.values(a.home.groups);
  const host = new URL(home.page.url).hostname, name = home.page.title || host;
  const four = ranked.slice(0, 4), after = four.length > 1 ? scoreIfFixed(a, four) : null;
  return {
    kicker: "Portfolio feedback", title: `Portfolio feedback - ${name}`, heading: name, sub: home.page.url,
    summary: summary(a, sk, four, o),
    projected: after != null && after - o.score >= 0.005 ? { count: four.length, from: pct(o.score), to: pct(after) } : null,
    date: new Date().toLocaleDateString("en-US", { dateStyle: "long" }),
    scores: {
      fit: { pct: pct(o.score), label: "Overall", note: `Likely range ${pct(o.low)} to ${pct(o.high)}. How well the site does what a portfolio is for: the first seconds, the projects and being reachable${a.role ? ", and the posting" : ""}, held back when it is unreliable.` },
      parts: [part("First seconds", a.parts.first, `your name, work and a way to reach you, placed for the first ${secs(s)}`), part("Projects", a.parts.projects, "three projects, code, a live demo, tools, a result, what you did"), part("Reach", a.parts.reach, "headline, email, resume, profiles, a live site"), part("Reliability", a.parts.reliability, "links, text without scripts, phones, standards"), ...(a.role ? [part("Role fit", a.parts.role, "of what the posting asks for")] : [])],
      extra: [{ label: "Skim score", pct: pct(sk.score), note: `of seven things a visitor should get, on screen within ${sk.seconds} s for a median scroller (${pct(sk.low)} slow, ${pct(sk.high)} fast)` }],
    },
    order: a.role ? SITE_ORDER : SITE_ORDER.filter((x) => x !== "Role fit"), blurbs: SITE_BLURBS, findings: numbered(list),
    goods: groups.filter((g) => g.found && g.placement >= 0.5).flatMap((g) => g.elements.map(rectBox)),
    working: [
      ...groups.filter((g) => g.found && g.placement >= 0.5).map((g) => ({ cat: "First seconds", label: `${g.label}: found, and well placed in the first ${secs(s)}` })),
      ...[["Projects", c.projects], ["Reach", [...c.reach, ...c.advice]], ["Reliability", c.reliability]].flatMap(([cat, cs]) => cs.filter((x) => x.ok).map((x) => ({ cat, label: x.label }))),
      ...roleWorking(a.role),
    ],
    sections: [{ title: "How far a viewer gets", html: reachHTML(a, 0, true) }],
    pages: [...site.pages.map((p) => ({ label: p.label, path: new URL(p.page.url ?? p.url).pathname, note: p.photo ? "Photographed by a real browser" : "Read as text, without a photograph" })), ...(site.skipped ?? []).map((x) => ({ label: x.label, path: new URL(x.url).pathname, note: `Not read: ${x.error}` }))],
    closing: [posted ? `Judged against the posting you gave${posted.title ? `: ${posted.title}${posted.company ? `, ${posted.company}` : ""}` : ""}.` : "", photoNote].filter(Boolean),
    note: NOTE,
  };
}

/** The same for a GitHub profile. */
function githubReport(user, data, r) {
  const g = r.glance, posted = posting();
  const failing = r.signals.filter((x) => !x.ok).map((x) => ({ ...x, points: githubPoints(r, x.id) })).sort((a, b) => b.points - a.points), after = failing.length > 1 ? githubIfFixed(r, failing.map((x) => x.id)) : null;
  const list = failing.map((x, i) => ({ cat: "Work", kind: i < 3 ? "priority" : "other", title: x.label, fix: x.fix, points: x.points, source: [x.source, x.also].filter(Boolean) }));
  if (!g.profileReadme) list.push({ cat: "Work", kind: "advice", title: "No profile README", fix: `Make a public repository named ${user} with a README.md in it and GitHub shows it on your profile.`, source: [{ name: "GitHub: profile README", url: "https://docs.github.com/en/account-and-profile/how-tos/profile-customization/managing-your-profile-readme" }] });
  for (const x of r.repoCards.filter((x) => x.missing.length)) list.push({ cat: "Repositories", kind: "other", title: `${x.name} is missing ${x.missing.join(", ")}`, found: `${x.description || "No description."}${x.readmeWords ? ` README: ${x.readmeWords} words.` : ""}${x.health == null ? "" : ` GitHub health ${x.health}%.`}`, fix: "Add what is missing. Employers read repository descriptions, and ones that said how finished a project was helped.", source: [{ name: "GitHub community profile", url: "https://docs.github.com/en/rest/metrics/community" }, { name: "Marlow & Dabbish 2013", url: "https://www.cs.cmu.edu/~xia/resources/Documents/Marlow-cscw13.pdf" }] });
  if (r.role) list.push(...roleFindings(r.role, posted, "your profile"));
  const since = new Date(g.since).getFullYear();
  return {
    kicker: "GitHub feedback", title: `GitHub feedback - ${user}`, heading: data.profile.name || user, sub: `github.com/${user}`,
    summary: githubSummary(r), projected: after != null && after - r.overall.score >= 0.005 ? { count: failing.length, from: pct(r.overall.score), to: pct(after) } : null,
    date: new Date().toLocaleDateString("en-US", { dateStyle: "long" }),
    scores: {
      fit: { pct: pct(r.overall.score), label: "Overall", note: `Likely range ${pct(r.overall.low)} to ${pct(r.overall.high)}. Your own work, recent activity and accepted contributions, held back when the repositories you show lack what GitHub's checklist asks for.` },
      parts: [part("Work", r.parts.activity, "of the three things employers trusted are there"), part("Repositories", r.parts.repos, "GitHub's own health score, your three latest repositories"), ...(r.role ? [part("Role fit", r.parts.role, "of what the posting asks for")] : [])],
      extra: [],
    },
    order: r.role ? ["Work", "Repositories", "Role fit"] : ["Work", "Repositories"],
    blurbs: { Work: "The things employers in an interview study said they trusted: your own work, recent commits, contributions other projects accepted.", Repositories: "Whether the repositories you show say what they are and how finished they are.", "Role fit": SITE_BLURBS["Role fit"] },
    findings: numbered(list), goods: [],
    working: [...r.signals.filter((x) => x.ok).map((x) => ({ cat: "Work", label: x.label })), ...(g.profileReadme ? [{ cat: "Work", label: "You have a profile README" }] : []), ...r.repoCards.filter((x) => !x.missing.length).map((x) => ({ cat: "Repositories", label: `${x.name} has what GitHub's checklist asks for` })), ...roleWorking(r.role)],
    sections: [{ title: "At a glance", html: `<p>${g.own} repositories you own, ${g.forks} forks, ${g.stars} stars, ${g.followers} followers, on GitHub since ${since}.${r.languages.length ? ` Languages: ${esc(r.languages.slice(0, 5).map(([l, n]) => `${l} (${n})`).join(", "))}.` : ""}</p><p class="fine">GitHub does not show pinned repositories without signing in, so the three most recently updated repositories you own stand in for them.</p>` }],
    pages: [],
    closing: [posted ? `Judged against the posting you gave${posted.title ? `: ${posted.title}${posted.company ? `, ${posted.company}` : ""}` : ""}.` : ""].filter(Boolean),
    noPicture: "No photograph of your profile was taken, so there is no picture here. The checks were made from GitHub's own data.",
    note: NOTE,
  };
}

/**
 * The pictures for the report, drawn the way the desk draws them, with the photograph under the colours: the first screen at 7 seconds, and the whole page at the look the visitor
 * has chosen. Of a site it is the home page, whichever page is on the desk. null where there is no photograph.
 */
function reportShots() {
  const home = onSite() ? site.pages[0] : null, meta = home ? home.photo : shotMeta;
  if (!meta?.img?.naturalWidth) return null;
  const img = meta.img, W = img.naturalWidth, H = img.naturalHeight, F = Math.min(H, Math.round(W * (SCREEN.height / SCREEN.width)));
  const at = { width: W, height: H, first: F, slicer: meta.featuresAt, features: home ? home.features : features };
  /** The picture's top `rows` px with the colours of `grid` over its top `covered` share, outW px wide. */
  const compose = (grid, covered, rows, outW) => {
    const s = outW / W, out = Object.assign(document.createElement("canvas"), { width: outW, height: Math.max(1, Math.round(rows * s)) }), ctx = out.getContext("2d");
    ctx.drawImage(img, 0, 0, W, rows, 0, 0, out.width, out.height);
    const layer = document.createElement("canvas");
    paint(layer, grid, out.width, out.height * covered * (H / rows), meta, covered);
    ctx.globalCompositeOperation = meta.dark ? "screen" : "source-over";
    ctx.drawImage(layer, 0, 0, layer.width, layer.height, 0, 0, out.width, Math.round(out.height * covered * (H / rows)));
    return out;
  };
  const glance = gridOf(at, "glance", 7), look = gridOf(at, view, seconds);
  const sMax = Math.min(1000 / W, 2600 / H), time = view === "visit" ? "a whole visit" : `${secs(seconds)} of looking`;
  return {
    first: { canvas: compose(glance.grid, glance.covered, F, Math.min(W, 1500)), w: W, h: F },
    firstNote: `The first screen as a viewer sees it, for the first ${secs(7)}.`,
    // The whole page is a picture of its own only where it is more than the first screen, or the look is longer than the first screen shows.
    whole: H > F * 1.15 || view === "visit" || seconds > 7 ? { canvas: compose(look.grid, look.covered, H, Math.max(1, Math.round(W * sMax))), w: W, h: H } : null,
    wholeNote: `The whole page, drawn for ${time}.`,
    photo: { url: meta.url, w: W, h: H }, scale: W / SCREEN.width,
    // The boxes are measured on the page as a browser laid it out without scripts; they are drawn on the photograph only when it is the same height, within 4%.
    aligned: !!home && Math.abs(H / (W / SCREEN.width) - home.page.height) <= 0.04 * home.page.height,
  };
}

async function exportReport() {
  if (!report || exporting) return;
  exporting = true; setExport();
  let failed = false;
  try { await exportPortfolio({ report, shots: reportShots() }); }
  catch (e) { failed = true; console.error(e); }
  exporting = false; setExport(failed ? "Could not export. Try again" : undefined);
  if (failed) setTimeout(() => setExport(), 5000);
}
/** Puts the button back, or says something else on it for a moment. */
function setExport(text) {
  const b = $("#p-export"); if (!b) return;
  b.disabled = exporting || (onSite() && !!site.reading);
  b.querySelector("span").textContent = exporting ? "Preparing…" : text ?? "Export feedback";
}

function siteResults() {
  const pages = site.pages.map((p) => p.page);
  const a = assess(pages, { seconds: scored(), grids: site.pages.map((p) => density(scored(), scored() > 1 ? p.features : null)), posting: posting(), links: site.links }), o = siteOverall(a.parts, { first: a.margin });
  const fixes = topFixes(a, 4), c = a.categories, sk = skim(a);
  for (const cat of ["projects", "reach", "reliability"]) for (const x of c[cat]) if (!x.ok && !x.advisory) x.points = pointsOf(a, { ...x, cat });
  const brief = summary(a, sk, fixes, o), projected = fixes.length > 1 ? scoreIfFixed(a, fixes) : null;
  report = siteReport(a, o, sk);
  const tabs = [
    { id: "first", name: "First seconds, and how far a viewer gets", n: Object.values(a.home.groups).filter((g) => g.placement < 0.5).length, html: firstHTML(a) },
    { id: "projects", name: "Projects", n: fails(c.projects), html: `<ul class="cardlist rows">${c.projects.map(row).join("")}</ul>` },
    { id: "reach", name: "Reach", n: fails(c.reach), html: `<ul class="cardlist rows">${[...c.reach, ...c.advice].map(row).join("")}</ul>` },
    { id: "reliability", name: "Reliability", n: fails(c.reliability), html: `<ul class="cardlist rows">${c.reliability.map(row).join("")}</ul>${site.links ? "" : `<p class="quiet">${site.checking ? "Checking the links…" : "The links could not be checked."}</p>`}<div id="p-vitals"></div>` },
    { id: "pages", name: `Pages read (${site.pages.length})`, n: 0, tag: `${site.pages.length} read`, html: pagesHTML(a) },
    ...(a.role ? [{ id: "role", name: "Role fit", n: a.role.found.filter((s) => !s.hit && s.label === "required").length, html: roleHTML(a.role, posting(), "Your site") }] : []),
  ];
  const isOpen = (t) => catOpen.get(t.id) ?? t.n > 0;
  $("#p-results").innerHTML = `
    <div class="head"><h2 class="what">${esc(site.pages[0].page.title || new URL(site.pages[0].page.url).hostname)}</h2>${exportButton(!!site.reading)}</div>
    ${hero(o, "Overall for this portfolio")}
    <div class="nums${a.role ? " five" : " four"}">${cell("First seconds", a.parts.first, `how well your name, your work and a way to reach you are placed on the home page for the first ${secs(scored())}, as a share of the best spot for things their size, give or take ${points(a.margin)}`)}${cell("Projects", a.parts.projects, "of what reviewers look for in the work: three projects, code, a live demo, tools named, a result, what you did")}${cell("Reach", a.parts.reach, "of what tells them what you do and lets them reach you: headline, email, resume, profiles, a live site")}${cell("Reliability", a.parts.reliability, "of the checks that it works pass: links, text without scripts, phones, page standards. It only holds the score back")}${a.role ? roleCell({ role: a.role, parts: a.parts }) : ""}</div>
    <div class="quality"><b>${pct(sk.score)}</b><div><h3>Skim score</h3><span>of the seven things a visitor should get from your home page (name, a way to reach you, resume, code or live link, three projects), the share on screen within ${sk.seconds} seconds for a scroller at the median pace</span><p class="qrange">Between ${pct(sk.low)} (a slow scroller) and ${pct(sk.high)} (a fast one). Separate from the overall score: it asks how much a hurried reader gets to, not how good the work is.</p></div></div>
    <p class="quiet sub">${photoNote ? `${esc(photoNote)} ` : ""}${site.pages.length > 1 ? `${site.pages.length} pages read.` : "One page read."} ${real ? "The colours are drawn on a photograph of the page taken by a real browser, and its contrast and edges feed the model." : siteFeatures && seconds > 1 ? "The colours also read your screenshot's contrast and edges." : `Without a photograph the first seconds are estimated from where things sit, so a page that does not fill the screen is under-estimated. <label class="link">Add a screenshot<input class="sr" type="file" accept="image/*" data-for="site"></label> of the top of this page for the page's contrast and edges.`}${site.reading ? ` <b>${esc(site.reading)}</b>` : ""}</p>
    ${a.nojs ? `<p class="quiet sub">This page has almost no text until its scripts run. A browser read it after they ran, but link previews and crawlers will not.</p>` : ""}
    <section class="brief"><h2>In short</h2>${brief.map((t) => `<p>${esc(t)}</p>`).join("")}</section>
    <section class="fixfirst"><h2>${fixes.length ? "Fix these first" : "Nothing urgent"}<span>${fixes.length}</span></h2>${fixes.length ? `<ol>${fixes.map((x) => `<li><b>${esc(x.label)}</b>${worthChip(x.points)}<p>${esc(x.fix)}</p></li>`).join("")}</ol>${projected != null && projected - o.score >= 0.005 ? `<p class="quiet projected">Doing ${fixes.length === 2 ? "both" : `all ${fixes.length}`} would take the overall score from ${pct(o.score)} to about ${pct(projected)}.</p>` : ""}` : `<p class="quiet">Every check that counts passes and the home page puts your name, work and contact where viewers look. Read the categories for the detail.</p>`}</section>
    <div class="cats-bar"><h2>Everything, by category</h2><button type="button" class="btn" id="cats-toggle">${tabs.every(isOpen) ? "Collapse all" : "Expand all"}</button></div>
    ${tabs.map((t) => `<details class="cat" id="cat-${t.id}"${isOpen(t) ? " open" : ""}><summary><span class="cat-t">${esc(t.name)}</span><span class="n${t.n ? "" : " ok"}">${t.tag ?? (t.n ? `${t.n} to fix` : "all good")}</span></summary><div class="cat-body">${t.html}</div></details>`).join("")}
    ${howSite()}`;
  vitals(site.pages[0].page.url);
}
const ms = (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${Math.round(v)} ms`);
/** Load speed from Google, if this site has a key for it. A card between the checks and the explanation; the scores do not use it. */
async function vitals(url) {
  let v;
  try { const r = await fetch(`/api/vitals?u=${encodeURIComponent(url)}`); if (r.status === 501) return; v = await r.json(); } catch { return; }
  const box = $("#p-vitals");
  if (!box || page?.url !== url || v.error) return;
  const verdict = (ok) => (ok == null ? "" : ok ? "good" : "slow");
  const lines = [v.field && `Real visitors, at the 75th percentile: ${[["LCP", v.field.lcp, ms, 2500], ["INP", v.field.inp, ms, 200], ["CLS", v.field.cls, (x) => x.toFixed(2), 0.1]].filter(([, m]) => m).map(([n, m, f, limit]) => `${n} ${f(m.value)} (${m.value <= limit ? "good" : "needs work"})`).join(", ")}.`,
    v.lab.lcp != null && `One test on a phone: the biggest thing appeared after ${ms(v.lab.lcp)} (${verdict(v.lab.lcpGood)}), and the page shifted ${v.lab.cls?.toFixed(2)} (${verdict(v.lab.clsGood)}).`].filter(Boolean);
  if (!lines.length) return;
  box.innerHTML = `<h2>Load speed</h2><ul class="cardlist"><li${v.field?.passes ?? v.lab.lcpGood ? "" : ' class="half"'}><h3>${v.field ? (v.field.passes ? "Real visitors find it fast" : "Real visitors find part of it slow") : "Speed from one test"}</h3>${lines.map((l) => `<p>${esc(l)}</p>`).join("")}<p class="base">Across the web, 54% of sites pass all three on a phone and 62% on a computer (Chrome UX Report, November 2026). By how a site is built, on a phone: Wix 82%, Squarespace 73%, Webflow 75%, Astro 75%, GitHub Pages 70%, Netlify 47%, Vercel 48%, Next.js 41%.</p><p class="src"><a href="https://web.dev/articles/vitals">web.dev: Core Web Vitals</a> (good is LCP 2.5 s, INP 200 ms, CLS 0.1), Google PageSpeed Insights, and <a href="https://httparchive.org/reports/techreport/landing">HTTP Archive Technology Report</a> for the shares. Not part of the scores.</p></li></ul>`;
}
/**
 * What surveys of people who hire say about portfolios and GitHub, each with who was asked, how many and who paid for it. Read from the sources in December 2026
 * (research/datasets/portfolio/hiring_claims.csv has the rest, and the ones that could not be traced). None measures who got an interview.
 */
const SURVEYS = [
  ["38% of 222 engineering leaders hiring across industries name side projects or portfolios as a top sign an early-career engineer is ready, outside interviews, and 34% name public code such as GitHub (technical interviews 54%, internship 35%).", "CodePath 2025, a nonprofit that trains CS students", "https://www.codepath.org/news/what-do-tech-companies-want-from-new-hires"],
  ["Only 11% of recruiters say reviewing a portfolio best reflects on-the-job ability (developers say 23%); 60% say a technical discussion or live coding does. “Portfolio review” was not defined.", "CoderPad 2026, 650+ developers and recruiters, a vendor of coding interviews", "https://coderpad.io/survey-reports/coderpad-state-of-tech-hiring-2026/"],
  ["86% of HR professionals check a candidate's online presence at least sometimes; a personal website or blog is seen as a plus by 29% and as neutral by 67%. All industries, not only tech.", "Novoresume 2025, 200+ HR professionals, a resume builder", "https://novoresume.com/career-blog/hr-survey"],
  ["All 15 recruiters said a GitHub profile shows ability more reliably than a resume. 13 valued the languages shown and 12 the frequency of commits.", "Academic interview study, 2024, 15 recruiters, mostly at large companies", "https://labsoft-ufmg.github.io/publications/2024/ijseke-johnatan-2024.pdf"],
  ["All 13 people interviewed (7 employers, 6 job seekers) believed a GitHub account shows ability more reliably than a resume.", "Marlow and Dabbish, CSCW 2013", "https://www.cs.cmu.edu/~xia/resources/Documents/Marlow-cscw13.pdf"],
  ["Of 10 people comparing 5 candidates' GitHub and Stack Overflow profiles, all started at the profile page and one opened the code.", "Kuttal et al. 2021, 10 participants", "https://par.nsf.gov/servlets/purl/10357418"],
];
function surveysHTML() {
  return `<details><summary>What surveys of people who hire say</summary><ul class="cardlist">${SURVEYS.map(([claim, who, url]) => `<li><p>${esc(claim)}</p><p class="src"><a href="${esc(url)}">${esc(who)}</a></p></li>`).join("")}</ul>
    <p class="quiet">Surveys, not studies of who got interviews, and some are paid for by companies that sell a related service. A portfolio is useful to some employers and ignored by most, which is why the review treats it as one thing a resume cannot show, not as a requirement.</p></details>`;
}
function howSite() {
  return `<details><summary>How the scores work</summary>
    <p class="quiet"><b>First seconds</b> asks, for your name (the first big heading), your work (links to code, live links and project headings) and your ways to be reached: how likely is a viewer to look at it, compared with the best spot on the screen for something that size? A small link can never be looked at by most viewers, so it is judged against what its size allows, and the three are averaged. The likelihood comes from where 62 people looked on 495 web pages in UEyes, a free-viewing eye-tracking study (CHI 2023). On pages the model had not seen, the chance of looking at a region with something in it was off by about ${points(reachError(1, true))}, ${points(reachError(3, true))} and ${points(reachError(7, true))} at 1, 3 and 7 seconds, which is why it is shown with a margin. Those people had no task and were not recruiters.</p>
    <p class="quiet"><b>Projects</b>, <b>Reach</b> and <b>Reliability</b> are each the share of their checks that pass, counted over every page read, with partial credit for fewer than three projects or tools. What each asks comes from what hiring managers and developers said they look at, and from a count of what 72 real developer homepages contain (a company's count, not a survey), shown beside the check. The surveys: Marlow &amp; Dabbish 2013 (7 employers), Profy.dev 2021 (60+ hiring managers of developers) and UXfolio 2026 (100+ hiring decision-makers, for design portfolios, so it speaks for how reviewers treat any portfolio but not for developers' hiring). No study links any of these to interviews or offers.</p>
    <p class="quiet"><b>Links</b> are asked for by this site's server, one request each, up to 25. Only an answer saying the page is gone (404, 410, a server error) counts as broken; a site that turns the request away proves nothing and is left out.</p>
    <p class="quiet"><b>Role fit</b>, when a job posting is given, is the weighted share of its skills that appear in the text of the pages read (required in full, preferred half) and, for a quarter, whether the title, description or top headings use the posting's words for its field. A skill has to be written on the page to count.</p>
    <p class="quiet"><b>Overall</b> is how well the site does what a portfolio is for, First seconds (30%), Projects (40%) and Reach (30%) and, with a posting, Role fit, held back by up to 30% when it is unreliable, so a clean page cannot make up for hiding your work. The range is the lowest and highest result under ${Object.keys(SITE_WEIGHTS).length} ways of weighing these, with the first-seconds margin added: ${esc(setsText(SITE_WEIGHTS))}. Read the range, not the middle.</p>
    <p class="quiet">The "whole visit" colours use Nielsen Norman Group's published depth, 57% of viewing above the fold (120 people on pages in general), and how 89 students' eyes spread across the screen while they searched the web: 67% on the left half, most of it in the content column. Nielsen Norman's own 80% on the left half is the figure for Google result pages, which three free-viewing studies and two browsing studies did not reproduce on pages in general. Sources for every number: <a href="${SOURCE_FILE}">research/reviewer/SOURCES.md</a>.</p></details>${surveysHTML()}`;
}

function githubResults(user, data) {
  const r = reviewGithub(data, undefined, posting()), g = r.glance, o = r.overall;
  const since = new Date(g.since).getFullYear();
  for (const x of r.signals) if (!x.ok) x.points = githubPoints(r, x.id);
  report = githubReport(user, data, r);
  $("#p-results").innerHTML = `
    <div class="head"><h2 class="what">${esc(data.profile.name || user)} <small>github.com/${esc(user)}</small></h2>${exportButton()}</div>
    ${hero(o, "Overall for this GitHub profile")}
    <div class="nums${r.role ? "" : " two"}">${cell("Work", r.parts.activity, "of the three things employers trusted are there: your own work, recent activity, work other projects accepted")}${cell("Repositories", r.parts.repos, "average of GitHub's own health score for your three most recently updated repositories")}${roleCell(r)}</div>
    <section class="brief"><h2>In short</h2>${githubSummary(r).map((t) => `<p>${esc(t)}</p>`).join("")}</section>
    ${r.role ? roleHTML(r.role, posting(), "Your profile") : ""}
    <h2>What employers trusted<span>${r.signals.length}</span></h2><ul class="cardlist">${r.signals.map(check).join("")}</ul>
    <h2>Your most recent repositories<span>${r.repoCards.length}</span></h2>
    ${r.repoCards.length ? `<ul class="cardlist">${r.repoCards.map((x) => `<li${x.missing.length ? ' class="half"' : ""}><h3><a href="${esc(x.url)}">${esc(x.name)}</a> <small>${x.health == null ? "" : `GitHub health ${x.health}%`}</small></h3><p>${x.description ? esc(x.description) : "No description."} ${x.readmeWords ? `README: ${x.readmeWords} words.` : ""}</p>${x.missing.length ? `<p>Missing ${esc(x.missing.join(", "))}. Employers read repository descriptions, and ones that said how finished a project was helped.</p>` : ""}<p class="src"><a href="https://docs.github.com/en/rest/metrics/community">GitHub community profile</a>, <a href="https://www.cs.cmu.edu/~xia/resources/Documents/Marlow-cscw13.pdf">Marlow &amp; Dabbish 2013</a></p></li>`).join("")}</ul>` : `<p class="quiet">No repository of your own that is not archived.</p>`}
    <h2>Shown, not scored</h2>
    <ul class="cardlist"><li><h3>At a glance</h3><p>${g.own} repositories you own, ${g.forks} forks, ${g.stars} stars, ${g.followers} followers, on GitHub since ${since}. ${r.languages.length ? `Languages: ${esc(r.languages.slice(0, 5).map(([l, n]) => `${l} (${n})`).join(", "))}.` : ""}${r.capped ? " Only the 100 most recently updated are counted." : ""}</p><p>Stars, followers and forks are not scored: the employers interviewed did not trust them, and said forking a project shows nothing by itself.</p><p class="src">${sourceLink(SITE_SOURCES.marlow)}</p></li>
    <li class="${g.profileReadme ? "" : "half"}"><h3>${g.profileReadme ? "You have a profile README" : "No profile README"}</h3><p>${g.profileReadme ? "It shows at the top of your profile." : `Make a public repository named ${esc(user)} with a README.md in it and GitHub shows it on your profile.`}</p><p class="src"><a href="https://docs.github.com/en/account-and-profile/how-tos/profile-customization/managing-your-profile-readme">GitHub: profile README</a></p></li></ul>
    <p class="quiet">GitHub does not show pinned repositories without signing in, so the three most recently updated repositories you own stand in for them. It also does not let other pages display your profile, so ${picture ? "the colours are drawn on a photograph a browser took of it. They show where eyes land; the scores above do not use them." : `there is no heat map. <label class="link">Add a screenshot<input class="sr" type="file" accept="image/*"></label> of your profile to see where eyes land on it.`}</p>
    <details><summary>How the scores work</summary>
    <p class="quiet"><b>Work</b> counts three things that employers in a 2013 interview study (13 people, 7 of them employers) said they trusted: work you own, recent commits, and contributions other projects accepted. <b>Repositories</b> is GitHub's own community health percentage, which counts which recommended files a repository has. Recent activity is limited by GitHub to the last 30 days and 300 public events.</p>
    <p class="quiet"><b>Role fit</b>, when a job posting is given, is the weighted share of its skills named in your bio, profile README and your repositories' names, descriptions, topics, languages and READMEs (the three most recent), and, for a quarter, whether your bio or README opening uses the posting's words for its field.</p>
    <p class="quiet"><b>Overall</b> is Work and, with a posting, Role fit, held back by up to 40% when the repositories you show lack what GitHub's checklist asks for. The range is the lowest and highest under ${Object.keys(GITHUB_WEIGHTS).length} ways of weighing this: ${esc(setsText(GITHUB_WEIGHTS))}. No study links any of this to interviews or offers. Sources: <a href="${SOURCE_FILE}">research/reviewer/SOURCES.md</a>.</p></details>${surveysHTML()}`;
}

// ---------------------------------------------------------------- opening things

function open(kind, withShot = false) {
  $("#p-start").hidden = true; $("#p-work").hidden = false;
  frame.hidden = kind !== "site"; shot.hidden = !(kind === "shot" || withShot);
  $("#p-work").classList.toggle("only", kind === "github" && !withShot);
  scrollTo({ top: 0 });
}

// ---- the photograph

/** A JPEG sent as base64, as a Blob. */
const blobOf = (base64, type = "image/jpeg") => new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type });
/** What the server's browser saw of a page: { html, url, screenshot } (the screenshot base64), { error } for words to show, or null where the service is not there. */
async function snapshotOf(url) {
  try {
    const r = await fetch(`/api/snapshot?u=${encodeURIComponent(url)}`);
    if (r.status === 501) return null;
    return r.status === 401 ? { error: "You are signed out. Reload and sign in again." } : await r.json();
  } catch { return null; }
}
/** The server's browser's photograph of one page, read as a screenshot (see readShot), or null. */
async function pictureOf(url) {
  try {
    const r = await fetch(`/api/screenshot?u=${encodeURIComponent(url)}`);
    if (!r.ok || !/^image\//.test(r.headers.get("content-type") ?? "")) return null;
    return await readShot(await r.blob());
  } catch { return null; }
}
/** Loads the current page's cleaned HTML into the visible frame, unless it is already there. */
function loadFrame() {
  const p = site.pages[site.current];
  if (frame.dataset.at === `${runId}:${site.current}`) return;
  frame.dataset.at = `${runId}:${site.current}`;
  frame.setAttribute("sandbox", "allow-same-origin");   // no scripts, no forms, no navigation
  frame.style.width = `${SCREEN.width}px`; frame.style.height = `${p.page.height}px`; frame.srcdoc = p.cleaned.html;
}
/** Puts the site's photograph or its cleaned page on the desk. Marks and measurements belong to the cleaned page, so they are shown on it. */
function setLook(next) {
  stopScan();
  look = real ? next : "page";
  const onShot = look === "shot";
  if (!onShot) loadFrame();
  frame.hidden = onShot; shot.hidden = !onShot;
  height = onShot ? real.height : page.height; width = onShot ? real.width : SCREEN.width;
  $("#p-look").hidden = !real; $("#p-look").textContent = onShot ? "Show the cleaned page" : "Show the photograph";
  fit();
}
/** Puts page i of the site on the desk, with its heat, and keeps looking at the photograph if it has one. */
function showPage(i) {
  stopScan();
  site.current = i;
  const p = site.pages[i];
  shotMeta = p.photo ?? null;
  page = p.page; siteFeatures = p.features ?? null; slicer = p.photo?.featuresAt ?? p.slicer ?? null; real = p.photo ? { url: p.photo.url, img: p.photo.img, width: p.photo.img.naturalWidth, height: p.photo.img.naturalHeight } : null;
  if (real) shot.src = real.url;
  renderPageStrip();
  setLook(real && look !== "page" ? "shot" : real ? "shot" : "page");
}
/** One button per page read, above the picture; hidden while there is only the home page. */
function renderPageStrip() {
  const strip = $("#p-pages");
  strip.hidden = site.pages.length < 2;
  strip.replaceChildren(...site.pages.map((p, i) => Object.assign(document.createElement("button"), { type: "button", className: "btn", textContent: i === 0 ? "Home" : p.label, title: p.url, ariaPressed: String(i === site.current), onclick: () => { showPage(i); siteResults(); } })));
}

// ---- reading a whole site

/** The page laid out where it can be measured but not seen, so the one on the desk is not disturbed. */
async function measure(cleaned) {
  const f = document.createElement("iframe");
  f.setAttribute("aria-hidden", "true"); f.tabIndex = -1; f.style.cssText = "position:fixed;left:-10000px;top:0;border:0;visibility:hidden";
  document.body.append(f);
  try { return await show(f, cleaned); } finally { f.remove(); }
}
/**
 * One page, as { reply: { html, url }, photo, raw } or { error }. A browser opens it and photographs all of it where the server can; where it cannot
 * (not set up, out of time, the page would not open) the page's HTML is read as before and there is no photograph. `raw` is the HTML as sent, before scripts,
 * for whether the page is empty without them.
 */
async function fetchOne(url, { home = false, waiting = () => {} } = {}) {
  // The free plan takes one page every 10 seconds (turn waits out the rest of the gap, so none is refused for coming too soon). A refusal anyway is the
  // daily limit or a busy minute: it is asked again once and, if refused again, the rest of this review is read without photographs.
  let reply = null;
  if (!noPhotos) {
    await turn(waiting); reply = await snapshotOf(url);
    if (reply?.busy) { await turn(waiting); reply = await snapshotOf(url); }
    if (reply?.busy) noPhotos = reply.error;
    else if (reply === null) noPhotos = "not set up";
  }
  const note = reply?.error ? `No photograph was taken: ${reply.error}` : reply?.cut ? `This page is very tall, so only its first ${reply.cut.toLocaleString("en-US")} px were photographed.` : "";
  let photo = null, raw = null;
  const asSent = async () => { try { const r = await fetch(`/api/page?u=${encodeURIComponent(url)}`); return r.status === 401 ? { error: "You are signed out. Reload and sign in again." } : await r.json(); } catch { return { error: "Could not reach the site's page reader." }; } };
  if (reply && !reply.error && reply.html) {
    if (reply.screenshot) photo = await readShot(blobOf(reply.screenshot));
    if (home) { const sent = await asSent(); if (!sent.error) raw = clean(sent.html, sent.url).facts; }
  } else {
    say("Fetching the page", true);
    reply = await asSent();
    if (reply.error) return { error: reply.error };
  }
  return { reply, photo, raw, note };
}
/** The addresses on the pages read worth checking, code and live links first, at most 25. */
function linksOf(pages) {
  const all = pages.flatMap((p) => p.page.links.map((l) => l.href)).filter((h) => /^https?:/i.test(h)).map((h) => h.replace(/#.*$/, ""));
  const rank = (h) => (/github\.com\/[^/]+\/[^/]+/i.test(h) ? 0 : /github\.com|linkedin\.com/i.test(h) ? 2 : 1);
  return [...new Set(all)].sort((x, y) => rank(x) - rank(y)).slice(0, 25);
}
async function checkLinks(run) {
  site.checking = true; siteResults();
  let reply = null;
  try { const r = await fetch("/api/links", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ urls: linksOf(site.pages) }) }); if (r.ok) reply = (await r.json()).links; } catch { /* the check is left out */ }
  if (run !== runId) return;
  site.checking = false; site.links = reply; siteResults();
}
/** After the home page: the other pages worth reading, one at a time, each added to the review as it arrives. */
async function crawl(run) {
  const picks = pickPages(site.pages[0].page.url, site.pages[0].page.links);
  checkLinks(run);
  for (const [n, pick] of picks.entries()) {
    if (run !== runId) return;
    site.reading = `Reading ${pick.label} (${n + 1} of ${picks.length}).`; siteResults();
    const got = await fetchOne(pick.url, { waiting: (ms) => { site.reading = `Reading ${pick.label} (${n + 1} of ${picks.length}). Waiting ${Math.ceil(ms / 1000)} s: the photographing service takes one page every 10 seconds.`; siteResults(); } });
    if (run !== runId) return;
    if (got.error) { (site.skipped ??= []).push({ ...pick, error: got.error }); continue; }
    const cleaned = clean(got.reply.html, got.reply.url), measured = await measure(cleaned);
    if (run !== runId) return;
    site.pages.push({ ...pick, page: { ...measured, url: got.reply.url, words: null }, cleaned, photo: got.photo, features: got.photo?.features });
    renderPageStrip();
  }
  site.reading = ""; if (typeof noPhotos === "string" && noPhotos !== "not set up") photoNote = `The photographing service refused more pages (${noPhotos}), so the other pages were read without photographs.`;
  renderPageStrip(); siteResults();
  if (site.pages.length > 1) checkLinks(run);
}

async function runSite(url) {
  const run = ++runId;
  say("Opening your page in a browser and photographing all of it", true);
  noPhotos = false;
  const got = await fetchOne(url, { home: true, waiting: (ms) => say(`The photographing service takes one page every 10 seconds, so this waits ${Math.ceil(ms / 1000)} s`, true) });
  if (got.error) return say(got.error);
  say("Laying the page out", true);
  photoNote = got.note;
  const cleaned = clean(got.reply.html, got.reply.url), measured = await measure(cleaned);
  // A browser-rendered page has its text; whether it is empty without scripts is read from the HTML as sent.
  const homePage = { ...measured, url: got.reply.url, ...(got.raw ? { words: got.raw.words, scripts: got.raw.scripts } : got.photo ? { words: null } : {}) };
  open("site"); view = "glance"; picture = null; features = null; github = null; width = SCREEN.width; look = "page"; catOpen = new Map();
  site = { pages: [{ url: got.reply.url, label: "Home", kind: "home", page: homePage, cleaned, photo: got.photo, features: got.photo?.features }], current: 0, links: null, reading: "", skipped: [] };
  frame.dataset.at = "";
  say(""); showPage(0); siteResults();
  crawl(run);
}
async function runGithub(user) {
  say("Reading your GitHub and photographing your profile", true);
  const photo = turn().then(() => pictureOf(`https://github.com/${encodeURIComponent(user)}`));   // the browser works while GitHub's API is read
  let data;
  try { data = await loadGithub(user); } catch (e) {
    return say(e instanceof LimitError ? `GitHub only lets this page ask 60 times an hour without signing in, and that is used up${e.reset ? `. It resets at ${new Date(e.reset).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : ""}.` : "GitHub did not answer. Try again in a moment.");
  }
  if (!data) return say(`There is no GitHub user called ${user}.`);
  const taken = await photo;
  say(""); page = null; real = null; look = "page"; github = { user, data }; view = "glance"; siteFeatures = null;
  if (taken) {
    shotMeta = taken; features = taken.features; slicer = taken.featuresAt; shot.src = taken.url; width = taken.img.naturalWidth; height = taken.img.naturalHeight; picture = { top: taken.top };
    open("github", true); $("#p-look").hidden = true;
    await new Promise((r) => requestAnimationFrame(r)); fit();
  } else { picture = null; features = null; open("github"); }
  githubResults(user, data);
}
/** A screenshot's features, from the top screenful of the picture. null if it cannot be read as an image. */
async function readShot(file) {
  const url = URL.createObjectURL(file), img = new Image();
  try { img.src = url; await img.decode(); } catch { return null; }
  const { width: w, height: h } = scaleFor(img.naturalWidth, img.naturalHeight), canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true }); ctx.imageSmoothingQuality = "high"; ctx.drawImage(img, 0, 0, w, h);
  // A screenshot of a whole long page is not one screenful. The model learned on screenfuls (height at most 1.11 times the width), so it reads the top of the picture,
  // and for a longer look each screenful down the page in turn (featuresAt, in steps of 30 scaled px so the same one is not read twice).
  const everything = ctx.getImageData(0, 0, w, h).data, dark = meanLuma(everything) < 0.45, strong = strongMap(everything, w, h);
  const top = Math.min(h, Math.round(w * 0.625)), cache = new Map();
  const featuresAt = (offset) => {
    const y0 = Math.max(0, Math.min(h - top, Math.round(((offset * h) / img.naturalHeight) / 30) * 30));
    if (!cache.has(y0)) cache.set(y0, featuresFromPixels(ctx.getImageData(0, y0, w, top).data, w, top));
    return cache.get(y0);
  };
  return { url, img, top: top / h, features: featuresAt(0), featuresAt, dark, strong };
}
/** A screenshot of the page already open: it sharpens the visibility estimate and changes nothing else. */
async function addSiteShot(file) {
  const shotData = await readShot(file);
  if (!shotData) return say("That could not be read as an image. Choose a PNG or JPG screenshot.");
  say(""); siteFeatures = shotData.features; slicer = shotData.featuresAt; Object.assign(site.pages[site.current], { features: shotData.features, slicer }); draw(); siteResults();
}
async function runShot(file) {
  if (!file) return;
  say("Reading your screenshot", true);
  const read = await readShot(file);
  if (!read) return say("That could not be read as an image. Choose a PNG or JPG screenshot.");
  const { url, img } = read;
  shotMeta = read; features = read.features; slicer = read.featuresAt;
  shot.src = url; width = img.naturalWidth; height = img.naturalHeight; picture = { top: read.top };
  open("shot"); view = "glance"; page = null; real = null; siteFeatures = null; github = null; say(""); $("#p-look").hidden = true;
  await new Promise((r) => requestAnimationFrame(r)); fit();
  $("#p-results").innerHTML = `<h2 class="what">Your screenshot</h2>
    <p>The colours show where viewers' eyes land in the first ${secs(Math.min(seconds, 7))}, and for a longer look (15 seconds to 2 minutes) where they get to as they scroll. They combine where things sit on a page with this screenshot's own contrast, edges, brightness and colour.</p>
    ${img.naturalHeight > img.naturalWidth * 1.3 ? `<p class="quiet">Your screenshot is longer than a screen. The eye-tracking data covers one screenful, so up to 7 seconds the colours cover only its top. Choose 15 seconds or longer, or <b>Whole visit</b>, to see further down. The longer looks estimate how far a viewer scrolls from a study of 139 people on long web pages (see attention.js); they are not eye tracking of portfolios.</p>` : ""}
    <p class="quiet">Tested on 490 web pages' real eye tracking that the model had not seen, it matched where people looked with a correlation of ${DATA.contentCv["3"].cc_features.toFixed(2)} at 3 seconds and ${DATA.contentCv["7"].cc_features.toFixed(2)} at 7 (position alone: ${DATA.contentCv["3"].cc_position.toFixed(2)} and ${DATA.contentCv["7"].cc_position.toFixed(2)}; 1 is perfect). Those viewers had no task and were not recruiters. Data: <a href="https://zenodo.org/records/8010312">UEyes</a> (CC BY 4.0).</p>`;
}

$("#p-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const t = parseTarget($("#p-url").value);
  if (!t) return say("Type a web address such as kalebkim.dev, or a GitHub name such as github.com/you.");
  return t.kind === "github" ? runGithub(t.user) : runSite(t.url);
});
root.addEventListener("change", (e) => { const input = e.target; if (input.matches("input[type=file]")) { (input.dataset.for === "site" ? addSiteShot : runShot)(input.files[0]); input.value = ""; } });
// Ticks the same distance apart; the last is the whole visit (a task, scrolling: Nielsen Norman Group), the rest are looks of that many seconds. Up to 7 s is eye tracking (UEyes), after that a scroll model.
// 45 s is as far as there is scroll data (149 viewers were still looking then; 11 at 60 s), so 1 and 2 minutes are drawn as estimates.
const timer = timeSlider($("#p-times"), [1, 3, 7, 15, 30, 45, 60, 120, "visit"].map((s) => ({ value: s, label: s === "visit" ? "Whole" : s >= 60 ? `${s / 60}m` : `${s}s`, estimate: s !== "visit" && s > 45, title: s === "visit" ? "The whole visit" : s >= 60 ? `${s / 60} ${s === 60 ? "minute" : "minutes"}` : `${s} seconds` })), {
  value: seconds, label: "How long the viewer looks, for the picture",
  onChange: (s) => {
    if (!site && !picture) { timer.set(view === "visit" ? "visit" : seconds); return; }
    stopScan();
    if (s === "visit") view = "visit"; else { view = "glance"; seconds = s; if (site) siteResults(); }   // the review changes only across the 7 s line, but its text names the time
    draw();
  },
});
const allCats = () => [...$("#p-results").querySelectorAll("details.cat")];
const syncToggle = () => { const t = $("#cats-toggle"); if (t) t.textContent = allCats().every((d) => d.open) ? "Collapse all" : "Expand all"; };
// What the visitor opens or closes is remembered for as long as this site is open; a category they have not touched follows whether it has something to fix.
// (A click on the summary, not the toggle event, which also fires when the review is drawn.)
$("#p-results").addEventListener("click", (e) => {
  const d = e.target.closest?.("summary")?.parentElement; if (!d?.matches("details.cat")) return;
  setTimeout(() => { catOpen.set(d.id.slice(4), d.open); syncToggle(); });
});
$("#p-hide").addEventListener("click", () => { const off = root.classList.toggle("bare"); $("#p-hide").textContent = off ? "Show colors" : "Hide colors"; });
$("#p-again").addEventListener("click", () => { stopScan(); $("#p-start").hidden = false; $("#p-work").hidden = true; page = null; picture = null; siteFeatures = null; slicer = null; github = null; real = null; look = "page"; site = null; runId++; $("#p-url").focus(); });
$("#p-look").addEventListener("click", () => setLook(look === "shot" ? "page" : "shot"));
root.addEventListener("click", (e) => {
  if (e.target.closest("#p-export")) return exportReport();
  const pg = e.target.closest("[data-page]"); if (pg && site) { showPage(+pg.dataset.page); siteResults(); return; }
  if (e.target.closest("#cats-toggle")) { const on = !allCats().every((d) => d.open); allCats().forEach((d) => { d.open = on; catOpen.set(d.id.slice(4), on); }); syncToggle(); return; }
  const b = e.target.closest("[data-mark]"); if (!b || !page) return;
  if (look === "shot") setLook("page");   // the marks are measured on the cleaned page
  const scale = sheet.clientWidth / width, r = reviewSite(page, { seconds: scored() }).groups[b.dataset.mark];
  marks.replaceChildren(...r.elements.map(([x0, y0, x1, y1]) => Object.assign(document.createElement("div"), { className: "spot", style: `left:${x0 * scale}px;top:${y0 * scale}px;width:${(x1 - x0) * scale}px;height:${(y1 - y0) * scale}px` })));
  marks.firstChild?.scrollIntoView({ block: "center", behavior: "smooth" });
  setTimeout(() => marks.replaceChildren(), 2500);
});
// A posting given or changed after a page or profile is open judges that page or profile against it.
onPosting(() => {
  if ($("#p-work").hidden) return;
  if (site) siteResults(); else if (github) githubResults(github.user, github.data);
});
export const openShot = runShot;
