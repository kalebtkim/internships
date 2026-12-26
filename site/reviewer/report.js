// The feedback as a document to keep, for a resume and for a portfolio or GitHub profile. It opens with the score and a table of the categories, then the few things to do
// first, the thing itself with each problem boxed and numbered, and then every problem on its own, grouped by category, with a close-up of the spot, what is wrong, and what to do.
// It is a web page made for printing, shown in a hidden frame and sent to the browser's print dialog ("Save as PDF"), so the text stays text and the boxes stay sharp.
// Nothing here is uploaded. The pure parts (boxesOf, locate, clusters, grouped, reportHTML, portfolioHTML) have no page code in them, so they can be tested.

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
 * Boxes on one page grouped for close-ups: a group is boxes less than `gap` apart, and its close-up runs from `pad` above the first to `pad` below the last, at least `least`
 * tall. Returns [{ page, y0, y1, boxes }] in page order, y from the top of the page, in the units the boxes are in.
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
/** What a finding is called on its card: the first few are the ones worth doing before anything else. */
const TAGS = { priority: "Do first", other: "Fix next", advice: "Advice" };
const kindOf = (f) => f.kind ?? (f.priority ? "priority" : "other");

/**
 * Findings by category, in the order given and then any others as they come. Each group: { name, blurb, items, count }, items by number, count the ones that are to fix
 * (advice is not), tag a label to show instead of that count (tags { name: text }, for when the page counts something other than the findings). A category in `order` with
 * nothing in it is still returned, so the summary can say it is all good.
 */
export function grouped(findings, order = [], blurbs = {}, tags = {}) {
  const names = [...new Set([...order, ...findings.map((f) => f.cat)])];
  return names.map((name) => {
    const items = findings.filter((f) => f.cat === name).sort((a, b) => a.n - b.n);
    return { name, blurb: blurbs[name] ?? "", tag: tags[name], items, count: items.filter((f) => kindOf(f) !== "advice").length };
  });
}

/** One box over a picture of a page, in percent of the page, with its number. pad: [across, down] room round the box, in the page's units. */
function boxHTML(b, page, kind, label, pad = [5, 2]) {
  const style = `left:${(b.x - pad[0]) / page.w * 100}%;top:${(b.y - pad[1]) / page.h * 100}%;width:${(b.w + 2 * pad[0]) / page.w * 100}%;height:${(b.h + 2 * pad[1]) / page.h * 100}%`;
  return `<i class="box ${kind}" style="${style}">${label ? `<b>${esc(label)}</b>` : ""}</i>`;
}

/** A picture of part of a page with boxes on it. y0..y1 from the top of the page, in the page's units. */
function closeup(c, pages, kind, n, pad = [5, 2]) {
  const p = pages[c.page];
  const h = c.y1 - c.y0;
  const boxes = c.boxes.map((b) => `<i class="box ${kind}" style="left:${(b.x - pad[0]) / p.w * 100}%;top:${(b.y - c.y0 - pad[1]) / h * 100}%;width:${(b.w + 2 * pad[0]) / p.w * 100}%;height:${(b.h + 2 * pad[1]) / h * 100}%">${kind === "add" ? "<b>add here</b>" : `<b>${n}</b>`}</i>`).join("");
  return `<div class="shot" style="aspect-ratio:${p.w} / ${h}"><img src="${p.url}" alt="" style="width:100%;top:${-c.y0 / h * 100}%">${p.count > 1 ? `<span class="pg">page ${c.page + 1}</span>` : ""}${boxes}</div>`;
}

const stat = (x) => `<div class="stat"><b>${esc(x.pct)}</b><span>${esc(x.label)}</span>${x.note ? `<small>${esc(x.note)}</small>` : ""}</div>`;

/** The categories as a table: how many things to fix in each, and which numbers they are. */
function summaryHTML(groups) {
  return `<table class="sum"><thead><tr><th>Category</th><th>Result</th><th>Problems</th></tr></thead><tbody>${groups.map((g) => `<tr><th scope="row">${esc(g.name)}${g.blurb ? `<small>${esc(g.blurb)}</small>` : ""}</th>
    <td class="${g.count ? "bad" : "ok"}">${esc(g.tag ?? (g.count ? `${g.count} to fix` : g.items.length ? "Advice only" : "All good"))}</td>
    <td>${g.items.map((f) => `<a class="ref ${kindOf(f)}" href="#f${f.n}">${f.n}</a>`).join("") || "–"}</td></tr>`).join("")}</tbody></table>`;
}

/** What putting one thing right is worth to the score: "+4 points", or nothing where there is no number or it is under half a point. */
const worth = (f) => (f.points >= 0.5 ? `<span class="worth">+${Math.round(f.points)} ${Math.round(f.points) === 1 ? "point" : "points"}</span>` : "");

/** The numbered list of what to do before anything else; each number goes to its card. projected: { count, from, to }, the score if all of them were done. */
function firstHTML(list, projected = null) {
  const line = projected ? `<p class="fine projected">${esc(projected.lead || `Doing ${projected.count === 2 ? "both" : `all ${projected.count}`}`)} would take the ${esc(projected.what || "overall score")} from ${esc(projected.from)} to about ${esc(projected.to)}.</p>` : "";
  return list.length
    ? `<h2>Do these first</h2>${line}<ol class="first">${list.map((f) => `<li><a class="num" href="#f${f.n}">${f.n}</a><div><b>${esc(f.title)}</b>${worth(f)}<p>${esc(f.lead ?? f.why)}</p></div></li>`).join("")}</ol>`
    : "<h2>Nothing stands out to fix</h2>";
}

/** A few plain sentences about the whole thing, under the score. */
const briefHTML = (lines) => (lines?.length ? `<section class="brief"><h2>In short</h2>${lines.map((t) => `<p>${esc(t)}</p>`).join("")}</section>` : "");

const legendHTML = (items) => `<ul class="legend">${items.map(([kind, text]) => `<li><i class="sw ${kind}"></i>${text}</li>`).join("")}</ul>`;

/** The cards, a heading for each category with its count first. */
function categoriesHTML(groups, card, legend = "") {
  return `<section class="cards"><h1>Each problem, by category</h1>${legend}${groups.filter((g) => g.items.length).map((g) => `<section class="catsec"><h2>${esc(g.name)}<span class="count${g.count ? "" : " ok"}">${esc(g.tag ?? (g.count ? `${g.count} to fix` : "Advice only"))}</span></h2>${g.blurb ? `<p class="fine">${esc(g.blurb)}</p>` : ""}${g.items.map(card).join("")}</section>`).join("")}</section>`;
}

const page = (title, body, note) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body>${body}
<footer class="fine">${note}</footer>
</body></html>`;

// ---------------------------------------------------------------- the resume

/**
 * The resume's document as HTML. data:
 *   title, role, date                      what to print at the top
 *   scores { fit: { pct, low, high, note }, parts: [{ label, pct, note }], extra: [{ label, pct, note }] }
 *   pages [{ url, w, h }]                  a picture (URL) of each resume page, with its size in points
 *   heat                                    a URL for the picture of where recruiters look, or null
 *   layout                                  { lines, pages } as read from the resume (for the quoted lines)
 *   findings [{ n, cat, priority, title, why, notes, lines, add, video, skills }]   lines and add are line numbers
 *   order [category], blurbs { category: text } and tags { category: text }   how the categories are laid out, what each is about, and a count to show in place of the number of findings
 *   strengths [{ say, seen }]  hisGaps [name]  closing [text]
 */
export function reportHTML(data) {
  const { layout, pages, findings } = data;
  const pageH = (i) => pages[i].h;
  const located = findings.map((f) => ({ ...f, boxes: locate(layout, f.lines || []), adds: locate(layout, f.add || []) }));
  const good = locate(layout, (data.strengths || []).flatMap((s) => s.lines || []));
  const shortList = located.filter((f) => f.priority);
  const groups = grouped(located, data.order, data.blurbs, data.tags);

  const sheets = pages.map((p, i) => {
    const marks = located.flatMap((f) => f.boxes.filter((b) => b.page === i).map((b) => boxHTML(b, p, kindOf(f), f.n)));
    const adds = located.flatMap((f) => f.adds.filter((b) => b.page === i && !f.boxes.length).slice(0, 1).map((b) => boxHTML(b, p, "add", `${f.n}`)));
    const greens = good.filter((b) => b.page === i).map((b) => boxHTML(b, p, "good", ""));
    return `<section class="sheet"><h2>Your resume${pages.length > 1 ? `, page ${i + 1}` : ""}, marked</h2>
      <div class="page" style="aspect-ratio:${p.w} / ${p.h}"><img src="${p.url}" alt="Your resume, page ${i + 1}">${greens.join("")}${marks.join("")}${adds.join("")}</div></section>`;
  }).join("");

  const sized = pages.map((p) => ({ ...p, count: pages.length }));
  const card = (f) => {
    const cl = f.boxes.length ? clusters(f.boxes, pageH) : [];
    const shots = cl.slice(0, 2).map((c) => closeup(c, sized, kindOf(f), f.n)).join("");
    const more = cl.length > 2 ? `<p class="more">and ${cl.length - 2} more place${cl.length === 3 ? "" : "s"}: see the numbered boxes on the marked pages.</p>` : "";
    const ac = !f.boxes.length && f.adds.length ? clusters(f.adds, pageH).slice(0, 1).map((c) => closeup(c, sized, "add", f.n)).join("") : "";
    const quotes = f.boxes.length && (f.lines || []).length ? `<ul class="quotes">${[...new Set(f.lines)].sort((a, b) => a - b).slice(0, 4).map((i) => `<li>${esc(quote(layout.lines[i].text))}</li>`).join("")}${f.lines.length > 4 ? `<li class="etc">and ${new Set(f.lines).size - 4} more lines</li>` : ""}</ul>` : "";
    const skills = f.skills?.length ? `<ul class="chips">${f.skills.map((s) => `<li>${esc(s.say)}${s.note ? ` <small>${esc(s.note)}</small>` : ""}</li>`).join("")}</ul>` : "";
    const where = !f.boxes.length && f.adds.length ? `<p class="where">The dashed box is where a recruiter reads most closely, so a true skill belongs in a bullet like these.</p>` : "";
    const nothing = !f.boxes.length && !f.adds.length ? `<p class="where">${esc(f.nowhere || "This is about the resume as a whole, so there is no one place to point to.")}</p>` : "";
    return `<article class="card ${kindOf(f)}" id="f${f.n}"><header><span class="num">${f.n}</span><div><small>${TAGS[kindOf(f)]}</small><h3>${esc(f.title)}</h3></div>${worth(f)}</header>
      <p>${esc(f.why)}</p>${(f.notes || []).map((t) => `<p>${esc(t)}</p>`).join("")}${skills}${quotes}${shots}${ac}${more}${where}${nothing}
      ${f.video ? `<p class="src">Source: <a href="${esc(f.video)}">${esc(f.video)}</a></p>` : ""}</article>`;
  };

  const s = data.scores;
  const body = `
<section class="cover">
  <small class="kicker">Resume feedback · ${esc(data.date)}</small>
  <h1>${esc(data.role)}</h1>
  <div class="hero"><div class="big"><b>${esc(s.fit.pct)}</b><span>Fit</span></div><p>${esc(s.fit.note)}</p></div>
  ${briefHTML(data.summary)}
  <div class="stats">${s.parts.map(stat).join("")}</div>
  <div class="stats two">${(s.extra || []).map(stat).join("")}</div>
  <h2>By category</h2>${summaryHTML(groups)}
  ${firstHTML(shortList, data.projected)}
  ${(data.closing || []).map((t) => `<p class="fine">${esc(t)}</p>`).join("")}
</section>
${sheets}
${data.heat ? `<section class="sheet"><h2>Where recruiters look</h2>${pages.map((p, i) => `<div class="shot full" style="aspect-ratio:${p.w} / ${p.h}"><img src="${data.heat.url}" alt="Where recruiters look, page ${i + 1}" style="width:100%;top:${-layout.pages[i].top / p.h * 100}%"></div>`).join("")}<p class="fine">Red is where the most simulated recruiters look longest, blue where they glance, no colour where they skip. ${esc(data.heat.note || "")}</p></section>` : ""}
${categoriesHTML(groups, card, legendHTML([["priority", "Do first"], ["other", "Fix next"], ["add", "Where to add something"], ["good", "Already working"]]))}
${(data.strengths || []).length || (data.hisGaps || []).length ? `<section class="rest">
  ${(data.strengths || []).length ? `<h2>Already working</h2><p class="fine">Skills that are on your resume, with the share of simulated recruiters who notice each.</p><ul class="chips">${data.strengths.map((x) => `<li>${esc(x.say)} <small>${esc(x.seen)}</small></li>`).join("")}</ul>` : ""}
  ${(data.hisGaps || []).length ? `<h2>On his list and not fully shown</h2><ul class="chips">${data.hisGaps.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
</section>` : ""}`;
  return page(data.title, body, "A judgement, not a measurement: no study has linked these scores to interviews or offers. It looks for words, so it can miss a good sentence or credit a weak one. Only add what is true. Made at intern.kalebkim.dev/reviewer; your resume was read in your browser and never uploaded.");
}

// ---------------------------------------------------------------- a portfolio or a GitHub profile

/**
 * The document for a portfolio site or a GitHub profile. data:
 *   title, heading, sub, date, kicker       what to print at the top (sub: the address)
 *   scores { fit: { pct, label, note }, parts: [{ label, pct, note }], extra: [{ label, pct, note }] }
 *   order [category], blurbs { category: text }
 *   findings [{ n, cat, kind ("priority" | "other" | "advice"), title, found, fix, base, where, lead, source: [{ name, url }], chips: [{ say, note }], boxes: [{ x, y, w, h }] }]
 *     boxes are where on the home page, in the px of the page as it was measured (1920 wide)
 *   working [{ cat, label }]                what already passes
 *   goods [{ x, y, w, h }]                  what is already well placed, boxed in green
 *   sections [{ title, html }]              more, as HTML the page made itself (already escaped)
 *   pages [{ label, path, note }]           the pages that were read
 *   pictures { first, whole, photo, scale, aligned }   first and whole: { url, w, h, note } pictures with the colours on; photo: { url, w, h } the plain photograph;
 *                                           scale: photograph px per page px; aligned: whether the photograph is the same page as the measurements (boxes only go on it if so)
 *   closing [text]  note                    sentences at the end, and the footer
 */
export function portfolioHTML(data) {
  const { findings } = data, pic = data.pictures ?? null, aligned = !!(pic?.photo && pic.aligned), k = pic?.scale ?? 1;
  const mapBox = (b) => ({ page: 0, x: b.x * k, y: b.y * k, w: b.w * k, h: b.h * k });
  const located = findings.map((f) => ({ ...f, lead: f.lead ?? f.fix, boxes: aligned ? (f.boxes || []).map(mapBox) : [] }));
  const goods = aligned ? (data.goods || []).map(mapBox) : [];
  const groups = grouped(located, data.order, data.blurbs, data.tags);
  const shortList = located.filter((f) => kindOf(f) === "priority");
  const pad = [k * 14, k * 8];

  const picture = (p, extra = "") => {
    const inside = (b) => b.y < p.h;
    const marks = located.flatMap((f) => f.boxes.filter(inside).map((b) => boxHTML(b, p, kindOf(f), f.n, pad)));
    const greens = goods.filter(inside).map((b) => boxHTML(b, p, "good", "", pad));
    return `<div class="page${extra}" style="aspect-ratio:${p.w} / ${p.h}${p.max ? `;max-width:${p.max}in` : ""}"><img src="${p.url}" alt="${esc(p.alt)}">${greens.join("")}${marks.join("")}</div>${p.note ? `<p class="fine">${esc(p.note)}</p>` : ""}`;
  };
  const shown = pic?.first
    ? `<section class="sheet"><h2>The first screen, marked</h2>${picture({ ...pic.first, max: "5.6", alt: "The first screen of your page with the colours of where viewers look" })}
      <p class="fine">Red is where the most simulated viewers look longest, blue where they glance, no colour where they skip.${!pic.photo || aligned || !findings.some((f) => (f.boxes || []).length) ? "" : " The photograph is not exactly the page that was measured, so no boxes are drawn on it."}</p></section>`
    : `<section class="rest"><h2>Where viewers look</h2><p class="fine">${esc(data.noPicture || "No photograph of the page was taken, so there is no picture here. The checks below were measured on the page's text and layout.")}</p></section>`;
  const whole = pic?.whole ? `<section class="sheet"><h2>The whole page</h2>${picture({ ...pic.whole, max: Math.min(6.9, 8.4 * pic.whole.w / pic.whole.h).toFixed(2), alt: "The whole page with the colours of where viewers look" }, " tall")}</section>` : "";

  const px = pic?.photo ? [{ url: pic.photo.url, w: pic.photo.w, h: pic.photo.h, count: 1 }] : null;
  const card = (f) => {
    const cl = f.boxes.length && px ? clusters(f.boxes, () => px[0].h, { gap: k * 500, pad: k * 150, least: k * 420 }) : [];
    const shots = cl.slice(0, 2).map((c) => closeup(c, px, kindOf(f), f.n, pad)).join("");
    const more = cl.length > 2 ? `<p class="more">and ${cl.length - 2} more place${cl.length === 3 ? "" : "s"}: see the numbered boxes on the marked page.</p>` : "";
    const rows = [["What we found", f.found], ["What to do", f.fix, "do"], ["How common", f.base]].filter((r) => r[1]);
    const chips = f.chips?.length ? `<ul class="chips">${f.chips.map((s) => `<li class="${esc(s.kind || "")}">${esc(s.say)}${s.note ? ` <small>${esc(s.note)}</small>` : ""}</li>`).join("")}</ul>` : "";
    const src = (f.source || []).length ? `<p class="src">Source: ${f.source.map((s) => `<a href="${esc(s.url)}">${esc(s.name)}</a>`).join(", ")}</p>` : "";
    return `<article class="card ${kindOf(f)}" id="f${f.n}"><header><span class="num">${f.n}</span><div><small>${TAGS[kindOf(f)]}${f.where ? ` · ${esc(f.where)}` : ""}</small><h3>${esc(f.title)}</h3></div>${worth(f)}</header>
      <dl class="rows">${rows.map(([name, text, cls]) => `<dt>${name}</dt><dd${cls ? ` class="${cls}"` : ""}>${esc(text)}</dd>`).join("")}</dl>${chips}${shots}${more}${src}</article>`;
  };

  const s = data.scores;
  const working = (data.working || []).length ? `<section class="rest"><h2>Already working</h2><p class="fine">Checks that pass. Keep them when you change things.</p>${[...new Set(data.working.map((w) => w.cat))].map((cat) => `<h3>${esc(cat)}</h3><ul class="done">${data.working.filter((w) => w.cat === cat).map((w) => `<li>${esc(w.label)}</li>`).join("")}</ul>`).join("")}</section>` : "";
  const read = (data.pages || []).length ? `<section class="rest"><h2>Pages read</h2><table class="reach"><thead><tr><th>Page</th><th>Address</th><th>What was read</th></tr></thead><tbody>${data.pages.map((p) => `<tr><th scope="row">${esc(p.label)}</th><td>${esc(p.path)}</td><td>${esc(p.note)}</td></tr>`).join("")}</tbody></table></section>` : "";
  const body = `
<section class="cover">
  <small class="kicker">${esc(data.kicker)} · ${esc(data.date)}</small>
  <h1>${esc(data.heading)}</h1>${data.sub ? `<p class="fine">${esc(data.sub)}</p>` : ""}
  <div class="hero"><div class="big"><b>${esc(s.fit.pct)}</b><span>${esc(s.fit.label)}</span></div><p>${esc(s.fit.note)}</p></div>
  ${briefHTML(data.summary)}
  <div class="stats" style="grid-template-columns:repeat(${Math.max(2, Math.min(6, s.parts.length + (s.extra || []).length))},1fr)">${[...s.parts, ...(s.extra || [])].map(stat).join("")}</div>
  <h2>By category</h2>${summaryHTML(groups)}
  ${firstHTML(shortList, data.projected)}
  ${(data.closing || []).map((t) => `<p class="fine">${esc(t)}</p>`).join("")}
</section>
${shown}
${(data.sections || []).map((x) => `<section class="rest"><h2>${esc(x.title)}</h2>${x.html}</section>`).join("")}
${whole}
${categoriesHTML(groups, card, legendHTML([["priority", "Do first"], ["other", "Fix next"], ["add", "Advice"], ["good", "Already well placed"]]))}
${working}${read}`;
  return page(data.title, body, data.note);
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
.fine, .quiet { color: #666b76; font-size: 8.5pt; }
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
.sum { width: 100%; border-collapse: collapse; margin: 2pt 0 6pt; font-size: 9.5pt; }
.sum th, .sum td { text-align: left; padding: 4pt 6pt 4pt 0; border-bottom: 0.6pt solid #e1e4ea; vertical-align: top; }
.sum thead th { font-size: 7.8pt; text-transform: uppercase; letter-spacing: 0.06em; color: #666b76; font-weight: 600; border-bottom: 1pt solid #cfd3db; }
.sum tbody th { font-weight: 600; width: 46%; }
.sum tbody th small { display: block; font-weight: 400; line-height: 1.3; }
.cover .sum tbody th small { display: none; }
h2, h1 { break-after: avoid; }
.first li { break-inside: avoid; }
.sum td.bad { color: #b53030; font-weight: 600; white-space: nowrap; }
.sum td.ok { color: #1f7a4a; font-weight: 600; white-space: nowrap; }
.ref { display: inline-flex; align-items: center; justify-content: center; min-width: 14pt; height: 14pt; margin: 0 3pt 2pt 0; padding: 0 3pt; border-radius: 7pt; background: ${COLORS.priority}; color: #fff; font-size: 8pt; font-weight: 700; text-decoration: none; word-break: normal; }
.ref.other { background: ${COLORS.other}; } .ref.advice { background: ${COLORS.add}; }
.first { list-style: none; margin: 0; padding: 0; }
.first li { display: flex; gap: 9pt; margin: 0 0 7pt; break-inside: avoid; }
.first p { color: #444955; margin: 1pt 0 0; font-size: 9.5pt; }
.num { flex: none; width: 17pt; height: 17pt; border-radius: 50%; background: ${COLORS.priority}; color: #fff; font-weight: 700; font-size: 9.5pt; display: inline-flex; align-items: center; justify-content: center; text-decoration: none; word-break: normal; }
.other .num { background: ${COLORS.other}; } .advice .num { background: ${COLORS.add}; }
.legend { display: flex; flex-wrap: wrap; gap: 4pt 14pt; list-style: none; padding: 0; margin: 12pt 0 4pt; font-size: 8.5pt; color: #444955; }
.legend li { display: flex; align-items: center; gap: 5pt; }
.sw { width: 15pt; height: 9pt; border: 1.6pt solid; border-radius: 2pt; display: inline-block; }
.brief { margin: 10pt 0 6pt; padding: 7pt 10pt 3pt; border-left: 2.5pt solid #b9bfcc; background: #f6f7fa; break-inside: avoid; }
.brief h2 { margin: 0 0 4pt; font-size: 10.5pt; }
.brief p { margin: 0 0 4pt; font-size: 9.5pt; line-height: 1.4; }
.worth { margin-left: auto; align-self: flex-start; flex: none; padding: 1pt 6pt; border-radius: 8pt; background: #1f9d5a1c; color: #17763f; font-size: 8.5pt; font-weight: 700; white-space: nowrap; }
.first .worth { margin-left: 6pt; }
.projected { margin: 4pt 0 0; }
.sw.priority { border-color: ${COLORS.priority}; } .sw.other { border-color: ${COLORS.other}; } .sw.add { border-color: ${COLORS.add}; border-style: dashed; } .sw.good { border-color: ${COLORS.good}; background: ${COLORS.good}22; }
.sheet { break-before: page; }
.sheet > h2:first-child { margin-top: 0; }
.page, .shot { position: relative; width: 100%; overflow: hidden; border: 0.6pt solid #cfd3db; background: #fff; }
.page { max-width: 6.9in; margin: 0 auto; }
.page.tall { margin-top: 4pt; }
.page img { display: block; width: 100%; }
.shot img { position: absolute; left: 0; display: block; }
.shot .pg { position: absolute; right: 4pt; bottom: 3pt; font-size: 7pt; color: #666b76; background: #fffc; padding: 0 3pt; }
.box { position: absolute; border: 1.8pt solid ${COLORS.priority}; border-radius: 2pt; background: ${COLORS.priority}14; }
.box.other { border-color: ${COLORS.other}; background: ${COLORS.other}14; }
.box.add, .box.advice { border-color: ${COLORS.add}; border-style: dashed; background: ${COLORS.add}12; }
.box.good { border: 0.8pt solid ${COLORS.good}; background: ${COLORS.good}1f; }
.box b { position: absolute; left: -2pt; top: -9pt; transform: translateX(-100%); min-width: 13pt; padding: 0 3pt; border-radius: 7pt; background: ${COLORS.priority}; color: #fff; font-size: 8pt; text-align: center; line-height: 13pt; height: 13pt; white-space: nowrap; }
.box.other b { background: ${COLORS.other}; } .box.add b, .box.advice b { background: ${COLORS.add}; border-radius: 3pt; transform: none; left: auto; right: 0; top: -13pt; }
.cards { break-before: page; }
.cards > h1 { font-size: 17pt; }
.catsec { margin: 0 0 12pt; }
.catsec > h2 { display: flex; align-items: baseline; gap: 10pt; margin: 8pt 0 4pt; padding-bottom: 3pt; border-bottom: 1pt solid #cfd3db; break-after: avoid; }
.count { font-size: 9pt; font-weight: 600; color: #b53030; } .count.ok { color: #1f7a4a; }
.catsec > .fine { margin: 0 0 7pt; break-after: avoid; }
.card { break-inside: avoid; border: 0.8pt solid #d9dce3; border-left: 3pt solid ${COLORS.priority}; border-radius: 3pt; padding: 8pt 10pt 6pt; margin: 0 0 10pt; }
.card.other { border-left-color: ${COLORS.other}; } .card.advice { border-left-color: ${COLORS.add}; }
.card header { display: flex; gap: 8pt; align-items: flex-start; margin-bottom: 3pt; }
.card header small { text-transform: uppercase; letter-spacing: 0.05em; font-size: 7.6pt; font-weight: 600; }
.card p { font-size: 9.8pt; }
.rows { display: grid; grid-template-columns: 1.1in 1fr; gap: 4pt 10pt; margin: 4pt 0 6pt; }
.rows dt { font-size: 7.6pt; text-transform: uppercase; letter-spacing: 0.06em; color: #666b76; font-weight: 600; padding-top: 2.5pt; }
.rows dd { margin: 0; font-size: 9.8pt; }
.rows dd.do { background: #f2f6fd; border-left: 2pt solid ${COLORS.add}; padding: 3pt 7pt; }
.quotes { margin: 2pt 0 6pt; padding: 0 0 0 12pt; color: #444955; font-size: 9pt; font-family: ui-monospace, Menlo, Consolas, monospace; }
.quotes li { margin: 0 0 1pt; } .quotes .etc { list-style: none; margin-left: -12pt; color: #888d98; font-family: inherit; }
.shot { margin: 4pt 0 6pt; }
.shot.full { max-width: 6.9in; margin: 0 auto 8pt; border: 0.6pt solid #cfd3db; }
.where, .more { color: #555a66; font-size: 8.8pt; font-style: italic; }
.src { font-size: 8pt; color: #666b76; }
.chips { display: flex; flex-wrap: wrap; gap: 4pt; list-style: none; padding: 0; margin: 4pt 0 6pt; }
.chips li { border: 0.7pt solid #cfd3db; border-radius: 9pt; padding: 1pt 7pt; font-size: 9pt; }
.chips li.miss { border-color: ${COLORS.other}; background: ${COLORS.other}14; }
.chips small { color: #777c88; }
.done { margin: 2pt 0 8pt; padding: 0 0 0 14pt; font-size: 9.3pt; columns: 2; column-gap: 18pt; }
.done li { break-inside: avoid; margin: 0 0 2pt; }
.reach { width: 100%; border-collapse: collapse; margin: 4pt 0 8pt; font-size: 9pt; break-inside: avoid; }
.reach caption { text-align: left; font-weight: 600; margin-bottom: 2pt; }
.reach th, .reach td { text-align: left; padding: 2.2pt 6pt 2.2pt 0; border-bottom: 0.6pt solid #e1e4ea; vertical-align: top; }
.reach thead th { font-size: 7.8pt; text-transform: uppercase; letter-spacing: 0.05em; color: #666b76; }
.rest { break-before: avoid; }
.rest h3 { margin-top: 6pt; }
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
 * Shows the document in a hidden frame and hands it to the print dialog. urls: object URLs the document uses, let go of once it has printed.
 * Returns the frame, which removes itself after printing.
 */
async function printHTML(html, urls) {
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

/**
 * Makes the resume's document and hands it to the print dialog. viewer: the Viewer with the resume open; doc: its pdf.js document; report: what page.js collected (see reportHTML).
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
  return printHTML(reportHTML({ ...report, layout, pages, heat }), urls);
}

/**
 * Makes the portfolio or GitHub document and hands it to the print dialog. report: what portfolio-page.js collected (see portfolioHTML), without the pictures.
 * shots: what it drew, or null with no photograph: { first, whole (or null), firstNote, wholeNote, photo: { url, w, h } (the plain photograph), scale, aligned }. first and whole are
 * { canvas, w, h }: the picture, and the size in photograph px of the part of the page it shows, which is what the boxes are measured in.
 */
export async function exportPortfolio({ report, shots }) {
  const urls = [];
  let pictures = null;
  if (shots) {
    const make = async ({ canvas, w, h }, note) => { const url = URL.createObjectURL(await toBlob(canvas, 0.86)); urls.push(url); return { url, w, h, note }; };
    pictures = { first: await make(shots.first, shots.firstNote), whole: shots.whole ? await make(shots.whole, shots.wholeNote) : null, photo: shots.photo, scale: shots.scale, aligned: shots.aligned };
  }
  return printHTML(portfolioHTML({ ...report, pictures }), urls);
}
