// The resume feedback as a document to keep: the resume with each problem boxed and numbered, then each problem on its own with a close-up of the spot, what is wrong, and what to do.
// It is a web page made for printing, shown in a hidden frame and sent to the browser's print dialog ("Save as PDF"), so the text stays text and the boxes stay sharp.
// Nothing here is uploaded. The pure parts (boxesOf, locate, clusters, reportHTML) have no page code in them, so they can be tested.

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/**
 * Boxes round lines, in the layout's own coordinates (points, the pages stacked): lines that follow each other, on one page, share a box.
 * ids: line numbers in layout.lines. Returns [{ page, x, y, right, bottom }].
 */
export function boxesOf(layout, ids) {
  const boxes = [];
  for (const i of [...new Set(ids)].sort((a, b) => a - b)) {
    const l = layout.lines[i];
    if (!l) continue;
    const last = boxes.at(-1), box = { i, page: l.page, x: l.x, y: l.y, right: l.x + l.w, bottom: l.y + l.h };
    if (last && i === last.i + 1 && l.page === last.page && box.y - last.bottom < l.h && box.y >= last.y) Object.assign(last, { i, x: Math.min(last.x, box.x), right: Math.max(last.right, box.right), bottom: box.bottom });
    else boxes.push(box);
  }
  return boxes.map(({ i, ...b }) => b);
}

/** The same boxes as { page, x, y, w, h } with y from the top of their own page, which is what a picture of that page needs. */
export function locate(layout, ids) {
  return boxesOf(layout, ids).map((b) => ({ page: b.page, x: b.x, y: b.y - layout.pages[b.page].top, w: b.right - b.x, h: b.bottom - b.y }));
}

/**
 * Boxes on one page grouped for close-ups: a group is boxes less than `gap` points apart, and its close-up runs from `pad` above the first to `pad` below the last, at least `least`
 * tall. Returns [{ page, y0, y1, boxes }] in page order, y in points from the top of the page.
 */
export function clusters(boxes, pageHeight, { gap = 110, pad = 34, least = 110 } = {}) {
  const out = [];
  for (const b of [...boxes].sort((p, q) => p.page - q.page || p.y - q.y)) {
    const last = out.at(-1);
    if (last && last.page === b.page && b.y - last.bottom < gap) { last.boxes.push(b); last.bottom = Math.max(last.bottom, b.y + b.h); }
    else out.push({ page: b.page, top: b.y, bottom: b.y + b.h, boxes: [b] });
  }
  return out.map((c) => {
    const h = pageHeight(c.page);
    let y0 = Math.max(0, c.top - pad), y1 = Math.min(h, c.bottom + pad);
    if (y1 - y0 < least) { const mid = (y0 + y1) / 2; y0 = Math.max(0, mid - least / 2); y1 = Math.min(h, y0 + least); y0 = Math.max(0, y1 - least); }
    return { page: c.page, y0, y1, boxes: c.boxes };
  });
}

/** A line's text, shortened to fit a quotation. */
export const quote = (text, n = 96) => (text.length > n ? `${text.slice(0, n - 1).trimEnd()}…` : text);

const COLORS = { priority: "#d23f3f", other: "#c98a00", add: "#2f6fe0", good: "#1f9d5a" };

/** One box over a picture of a page, in percent of the page, with its number. */
function boxHTML(b, page, kind, label) {
  const style = `left:${(b.x - 5) / page.w * 100}%;top:${(b.y - 2) / page.h * 100}%;width:${(b.w + 10) / page.w * 100}%;height:${(b.h + 4) / page.h * 100}%`;
  return `<i class="box ${kind}" style="${style}">${label ? `<b>${esc(label)}</b>` : ""}</i>`;
}

/** A picture of part of a page with boxes on it. y0..y1 in points from the top of the page. */
function closeup(c, pages, kind, n) {
  const p = pages[c.page];
  const h = c.y1 - c.y0;
  const boxes = c.boxes.map((b) => `<i class="box ${kind}" style="left:${(b.x - 5) / p.w * 100}%;top:${(b.y - c.y0 - 2) / h * 100}%;width:${(b.w + 10) / p.w * 100}%;height:${(b.h + 4) / h * 100}%">${kind === "add" ? "<b>add here</b>" : `<b>${n}</b>`}</i>`).join("");
  return `<div class="shot" style="aspect-ratio:${p.w} / ${h}"><img src="${p.url}" alt="" style="width:100%;top:${-c.y0 / h * 100}%"><span class="pg">page ${c.page + 1}</span>${boxes}</div>`;
}

const kindOf = (f) => (f.priority ? "priority" : "other");

/**
 * The whole document as HTML. data:
 *   title, role, date                      what to print at the top
 *   scores { fit: { pct, low, high, note }, parts: [{ label, pct, note }], extra: [{ label, pct, note }] }
 *   pages [{ url, w, h }]                  a picture (URL) of each resume page, with its size in points
 *   heat                                    a URL for the picture of where recruiters look, or null
 *   layout                                  { lines, pages } as read from the resume (for the quoted lines)
 *   findings [{ n, cat, priority, title, why, notes, lines, add, video, skills }]   lines and add are line numbers
 *   strengths [{ say, seen }]  hisGaps [name]  closing [text]
 */
export function reportHTML(data) {
  const { layout, pages, findings } = data;
  const pageH = (i) => pages[i].h;
  const located = findings.map((f) => ({ ...f, boxes: locate(layout, f.lines || []), adds: locate(layout, f.add || []) }));
  const good = locate(layout, (data.strengths || []).flatMap((s) => s.lines || []));
  const shortList = located.filter((f) => f.priority);

  const sheets = pages.map((p, i) => {
    const marks = located.flatMap((f) => f.boxes.filter((b) => b.page === i).map((b) => boxHTML(b, p, kindOf(f), f.n)));
    const adds = located.flatMap((f) => f.adds.filter((b) => b.page === i && !f.boxes.length).slice(0, 1).map((b) => boxHTML(b, p, "add", `${f.n}`)));
    const greens = good.filter((b) => b.page === i).map((b) => boxHTML(b, p, "good", ""));
    return `<section class="sheet"><h2>Your resume${pages.length > 1 ? `, page ${i + 1}` : ""}, marked</h2>
      <div class="page" style="aspect-ratio:${p.w} / ${p.h}"><img src="${p.url}" alt="Your resume, page ${i + 1}">${greens.join("")}${marks.join("")}${adds.join("")}</div></section>`;
  }).join("");

  const card = (f) => {
    const cl = f.boxes.length ? clusters(f.boxes, pageH) : [];
    const shots = cl.slice(0, 2).map((c) => closeup(c, pages, kindOf(f), f.n)).join("");
    const more = cl.length > 2 ? `<p class="more">and ${cl.length - 2} more place${cl.length === 3 ? "" : "s"}: see the numbered boxes on the marked pages.</p>` : "";
    const ac = !f.boxes.length && f.adds.length ? clusters(f.adds, pageH).slice(0, 1).map((c) => closeup(c, pages, "add", f.n)).join("") : "";
    const quotes = f.boxes.length && (f.lines || []).length ? `<ul class="quotes">${[...new Set(f.lines)].sort((a, b) => a - b).slice(0, 4).map((i) => `<li>${esc(quote(layout.lines[i].text))}</li>`).join("")}${f.lines.length > 4 ? `<li class="etc">and ${new Set(f.lines).size - 4} more lines</li>` : ""}</ul>` : "";
    const skills = f.skills?.length ? `<ul class="chips">${f.skills.map((s) => `<li>${esc(s.say)}${s.note ? ` <small>${esc(s.note)}</small>` : ""}</li>`).join("")}</ul>` : "";
    const where = !f.boxes.length && f.adds.length ? `<p class="where">The dashed box is where a recruiter reads most closely, so a true skill belongs in a bullet like these.</p>` : "";
    const nothing = !f.boxes.length && !f.adds.length ? `<p class="where">${esc(f.nowhere || "This is about the resume as a whole, so there is no one place to point to.")}</p>` : "";
    return `<article class="card ${kindOf(f)}"><header><span class="num">${f.n}</span><div><small>${esc(f.cat)}${f.priority ? " · do first" : ""}</small><h3>${esc(f.title)}</h3></div></header>
      <p>${esc(f.why)}</p>${(f.notes || []).map((t) => `<p>${esc(t)}</p>`).join("")}${skills}${quotes}${shots}${ac}${more}${where}${nothing}
      ${f.video ? `<p class="src">Source: <a href="${esc(f.video)}">${esc(f.video)}</a></p>` : ""}</article>`;
  };

  const s = data.scores;
  const stat = (x) => `<div class="stat"><b>${esc(x.pct)}</b><span>${esc(x.label)}</span>${x.note ? `<small>${esc(x.note)}</small>` : ""}</div>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(data.title)}</title><style>${CSS}</style></head><body>
<section class="cover">
  <small class="kicker">Resume feedback · ${esc(data.date)}</small>
  <h1>${esc(data.role)}</h1>
  <div class="hero"><div class="big"><b>${esc(s.fit.pct)}</b><span>Fit</span></div><p>${esc(s.fit.note)}</p></div>
  <div class="stats">${s.parts.map(stat).join("")}</div>
  <div class="stats two">${(s.extra || []).map(stat).join("")}</div>
  ${shortList.length ? `<h2>Do these first</h2><ol class="first">${shortList.map((f) => `<li><span class="num">${f.n}</span><div><b>${esc(f.title)}</b><p>${esc(f.why)}</p></div></li>`).join("")}</ol>` : "<h2>Nothing stands out to fix</h2>"}
  <ul class="legend"><li><i class="sw priority"></i>Fix first</li><li><i class="sw other"></i>Fix next</li><li><i class="sw add"></i>Where to add something</li><li><i class="sw good"></i>Already working</li></ul>
  ${(data.closing || []).map((t) => `<p class="fine">${esc(t)}</p>`).join("")}
</section>
${sheets}
${data.heat ? `<section class="sheet"><h2>Where recruiters look</h2>${pages.map((p, i) => `<div class="shot full" style="aspect-ratio:${p.w} / ${p.h}"><img src="${data.heat.url}" alt="Where recruiters look, page ${i + 1}" style="width:100%;top:${-layout.pages[i].top / p.h * 100}%"></div>`).join("")}<p class="fine">Red is where the most simulated recruiters look longest, blue where they glance, no colour where they skip. ${esc(data.heat.note || "")}</p></section>` : ""}
<section class="cards"><h2>Each problem, in order</h2>${located.map(card).join("")}</section>
${(data.strengths || []).length || (data.hisGaps || []).length ? `<section class="rest">
  ${(data.strengths || []).length ? `<h2>Already working</h2><p class="fine">Skills that are on your resume, with the share of simulated recruiters who notice each.</p><ul class="chips">${data.strengths.map((x) => `<li>${esc(x.say)} <small>${esc(x.seen)}</small></li>`).join("")}</ul>` : ""}
  ${(data.hisGaps || []).length ? `<h2>On his list and not fully shown</h2><ul class="chips">${data.hisGaps.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
</section>` : ""}
<footer class="fine">A judgement, not a measurement: no study has linked these scores to interviews or offers. It looks for words, so it can miss a good sentence or credit a weak one. Only add what is true. Made at intern.kalebkim.dev/reviewer; your resume was read in your browser and never uploaded.</footer>
</body></html>`;
}

const CSS = `
@page { size: Letter; margin: 0.45in; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html { font: 10.5pt/1.45 -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; color: #1b1d22; }
body { margin: 0; }
h1 { font-size: 24pt; font-weight: 300; margin: 2pt 0 10pt; letter-spacing: -0.01em; }
h2 { font-size: 13pt; font-weight: 600; margin: 16pt 0 6pt; }
h3 { font-size: 11.5pt; margin: 1pt 0 4pt; font-weight: 600; }
p { margin: 0 0 5pt; }
small, .kicker { color: #666b76; font-size: 8.5pt; text-transform: none; }
.kicker { text-transform: uppercase; letter-spacing: 0.06em; font-size: 8pt; }
.fine { color: #666b76; font-size: 8.5pt; }
a { color: #2457c4; word-break: break-all; }
.cover { break-after: page; }
.hero { display: flex; gap: 16pt; align-items: center; margin: 4pt 0 12pt; }
.big { display: flex; align-items: baseline; gap: 8pt; }
.big b { font-size: 46pt; font-weight: 200; line-height: 1; }
.big span { color: #666b76; font-size: 11pt; }
.hero p { color: #444955; font-size: 9.5pt; max-width: 3.9in; }
.stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8pt; margin-bottom: 8pt; }
.stats.two { grid-template-columns: repeat(2, 1fr); }
.stat { border-top: 2pt solid #d9dce3; padding-top: 4pt; }
.stat b { display: block; font-size: 20pt; font-weight: 300; }
.stat span { display: block; font-weight: 600; font-size: 9.5pt; }
.stat small { display: block; line-height: 1.3; }
.first { list-style: none; margin: 0; padding: 0; }
.first li { display: flex; gap: 9pt; margin: 0 0 7pt; break-inside: avoid; }
.first p { color: #444955; margin: 1pt 0 0; font-size: 9.5pt; }
.num { flex: none; width: 17pt; height: 17pt; border-radius: 50%; background: #d23f3f; color: #fff; font-weight: 700; font-size: 9.5pt; display: inline-flex; align-items: center; justify-content: center; }
.other .num { background: #c98a00; }
.legend { display: flex; flex-wrap: wrap; gap: 4pt 14pt; list-style: none; padding: 0; margin: 12pt 0 4pt; font-size: 8.5pt; color: #444955; }
.legend li { display: flex; align-items: center; gap: 5pt; }
.sw { width: 15pt; height: 9pt; border: 1.6pt solid; border-radius: 2pt; display: inline-block; }
.sw.priority { border-color: ${COLORS.priority}; } .sw.other { border-color: ${COLORS.other}; } .sw.add { border-color: ${COLORS.add}; border-style: dashed; } .sw.good { border-color: ${COLORS.good}; background: ${COLORS.good}22; }
.sheet { break-before: page; }
.page, .shot { position: relative; width: 100%; overflow: hidden; border: 0.6pt solid #cfd3db; background: #fff; }
.page { max-width: 6.9in; margin: 0 auto; }
.page img { display: block; width: 100%; }
.shot img { position: absolute; left: 0; display: block; }
.shot .pg { position: absolute; right: 4pt; bottom: 3pt; font-size: 7pt; color: #666b76; background: #fffc; padding: 0 3pt; }
.box { position: absolute; border: 1.8pt solid ${COLORS.priority}; border-radius: 2pt; background: ${COLORS.priority}14; }
.box.other { border-color: ${COLORS.other}; background: ${COLORS.other}14; }
.box.add { border-color: ${COLORS.add}; border-style: dashed; background: ${COLORS.add}12; }
.box.good { border: 0.8pt solid ${COLORS.good}; background: ${COLORS.good}1f; }
.box b { position: absolute; left: -2pt; top: -9pt; transform: translateX(-100%); min-width: 13pt; padding: 0 3pt; border-radius: 7pt; background: ${COLORS.priority}; color: #fff; font-size: 8pt; text-align: center; line-height: 13pt; height: 13pt; white-space: nowrap; }
.box.other b { background: ${COLORS.other}; } .box.add b { background: ${COLORS.add}; border-radius: 3pt; transform: none; left: auto; right: 0; top: -13pt; }
.cards { break-before: page; }
.card { break-inside: avoid; border: 0.8pt solid #d9dce3; border-left: 3pt solid ${COLORS.priority}; border-radius: 3pt; padding: 8pt 10pt 6pt; margin: 0 0 10pt; }
.card.other { border-left-color: ${COLORS.other}; }
.card header { display: flex; gap: 8pt; align-items: flex-start; margin-bottom: 3pt; }
.card p { font-size: 9.8pt; }
.quotes { margin: 2pt 0 6pt; padding: 0 0 0 12pt; color: #444955; font-size: 9pt; font-family: ui-monospace, Menlo, Consolas, monospace; }
.quotes li { margin: 0 0 1pt; } .quotes .etc { list-style: none; margin-left: -12pt; color: #888d98; font-family: inherit; }
.shot { margin: 4pt 0 6pt; }
.shot.full { max-width: 6.9in; margin: 0 auto 8pt; border: 0.6pt solid #cfd3db; }
.where, .more { color: #555a66; font-size: 8.8pt; font-style: italic; }
.src { font-size: 8pt; color: #666b76; }
.chips { display: flex; flex-wrap: wrap; gap: 4pt; list-style: none; padding: 0; margin: 4pt 0 6pt; }
.chips li { border: 0.7pt solid #cfd3db; border-radius: 9pt; padding: 1pt 7pt; font-size: 9pt; }
.chips small { color: #777c88; }
.rest { break-before: avoid; }
footer { margin-top: 18pt; border-top: 0.6pt solid #cfd3db; padding-top: 6pt; }
`;

// ---------------------------------------------------------------- in the browser

const SCALE = 3;   // pixels per point in the pictures of the pages: 216 dpi on paper

const toBlob = (canvas, quality = 0.9) => new Promise((done) => canvas.toBlob(done, "image/jpeg", quality));

/** Draws each page of the PDF again on white (the ones on screen are darkened) and keeps it as a picture. */
async function pictures(doc, layout) {
  const out = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n), viewport = page.getViewport({ scale: SCALE });
    const canvas = Object.assign(document.createElement("canvas"), { width: Math.ceil(viewport.width), height: Math.ceil(viewport.height) });
    await page.render({ canvas, viewport }).promise;
    out.push({ url: URL.createObjectURL(await toBlob(canvas)), w: layout.pages[n - 1].width, h: layout.pages[n - 1].height });
  }
  return out;
}

/**
 * Makes the document and hands it to the print dialog. viewer: the Viewer with the resume open; doc: its pdf.js document; report: what page.js collected (see reportHTML).
 * Returns the frame, which removes itself after printing.
 */
export async function exportPdf({ viewer, doc, report }) {
  const { layout } = viewer;
  const urls = [];
  const pages = await pictures(doc, layout);
  urls.push(...pages.map((p) => p.url));
  let heat = null;
  try {
    const canvas = viewer.picture(), blob = await toBlob(canvas, 0.82);
    heat = { url: URL.createObjectURL(blob), w: canvas.width, h: canvas.height, note: report.heatNote };
    urls.push(heat.url);
  } catch { /* the picture of the map is a bonus */ }
  const html = reportHTML({ ...report, layout, pages, heat });
  const frame = Object.assign(document.createElement("iframe"), { className: "report-frame", title: "Feedback to print" });
  Object.assign(frame.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0" });
  const loaded = new Promise((done) => frame.addEventListener("load", done, { once: true }));
  frame.srcdoc = html;
  document.body.append(frame);
  await loaded;
  const win = frame.contentWindow;
  await Promise.all([...win.document.images].map((img) => img.decode().catch(() => {})));
  const clean = () => { frame.remove(); urls.forEach((u) => URL.revokeObjectURL(u)); };
  win.addEventListener("afterprint", clean, { once: true });
  setTimeout(clean, 10 * 60_000);
  win.focus();
  win.print();
  return frame;
}
