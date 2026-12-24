// Built from https://github.com/kalebtkim/resume-heatmap with `npm run build:lib`. Change it there.
/** Where fewer recruiters than this looked, a spot counts as skipped and gets no colour. */
var SKIPPED = .2;
/** Spread of the time spent on one fixation. */
var SX = 15;
var SY = 7;
/** What one fixation takes in: about 4 letters to the left and 15 to the right (Rayner 1998), on one line. */
var LEFT = 18;
var RIGHT = 65;
var ABOVE = 5;
var EDGE = 10;
function emptyHeat(layout) {
	const last = layout.pages.at(-1);
	const width = Math.ceil(Math.max(...layout.pages.map((p) => p.width)) / 4) + 1;
	const height = Math.ceil((last.top + last.height) / 4) + 1;
	return {
		width,
		height,
		dwell: new Float32Array(width * height),
		seen: new Float32Array(width * height),
		peak: 1
	};
}
var fade = (over) => Math.min(1, Math.max(0, 1 - over / EDGE));
/** Calls `each` with every cell near a fixation, its share of the dwell, and how far it was taken in (0 to 1). */
function stamp({ width, height }, { x, y }, each) {
	const x0 = Math.max(0, Math.ceil((x - SX * 2.5) / 4)), x1 = Math.min(width - 1, Math.floor((x + RIGHT + EDGE) / 4));
	const y0 = Math.max(0, Math.ceil((y - SY * 2.5) / 4)), y1 = Math.min(height - 1, Math.floor((y + SY * 2.5) / 4));
	const across = [];
	for (let i = x0; i <= x1; i++) {
		const dx = i * 4 - x;
		across.push([Math.exp(-((dx / SX) ** 2) / 2), fade(dx < 0 ? -dx - LEFT : dx - RIGHT)]);
	}
	for (let j = y0; j <= y1; j++) {
		const dy = j * 4 - y, dwell = Math.exp(-((dy / SY) ** 2) / 2), seen = fade(Math.abs(dy) - ABOVE);
		for (let i = x0; i <= x1; i++) each(j * width + i, dwell * across[i - x0][0], seen * across[i - x0][1]);
	}
}
function heatmap(layout, scans) {
	const heat = emptyHeat(layout), n = scans.length;
	const owner = new Int32Array(heat.dwell.length).fill(-1), most = new Float32Array(heat.dwell.length);
	scans.forEach((scan, run) => {
		for (const f of scan) stamp(heat, f, (c, dwell, seen) => {
			heat.dwell[c] += dwell * f.duration / n;
			if (owner[c] !== run) {
				owner[c] = run;
				most[c] = 0;
			}
			if (seen > most[c]) {
				heat.seen[c] += (seen - most[c]) / n;
				most[c] = seen;
			}
		});
	});
	const hot = heat.dwell.filter((_, i) => heat.seen[i] >= SKIPPED).sort();
	heat.peak = hot[Math.floor(hot.length * .97)] || Math.max(...heat.dwell) || 1;
	return heat;
}
/** Adds one fixation of a single scan. */
function addFixation(heat, at, seconds) {
	stamp(heat, at, (c, dwell, seen) => {
		heat.dwell[c] += dwell * seconds;
		heat.seen[c] = Math.max(heat.seen[c], seen);
	});
}
/** 1 on text, fading to 0 in blank space, so colour follows the lines. */
function textMask(layout) {
	const { width, height, seen: mask } = emptyHeat(layout);
	for (const { words } of layout.lines) words.forEach((w, n) => {
		const after = words[n + 1], gap = after ? after.x - w.x - w.w : 1e400;
		const x0 = w.x, x1 = w.x + w.w + (gap < w.h * 3 ? gap : 0), mid = w.y + w.h / 2;
		for (let j = Math.max(0, Math.floor((w.y - EDGE) / 4)); j <= Math.min(height - 1, (w.y + w.h + EDGE) / 4); j++) for (let i = Math.max(0, Math.floor((x0 - 20) / 4)); i <= Math.min(width - 1, (x1 + 20) / 4); i++) {
			const x = i * 4, dx = Math.max(x0 - x, x - x1, 0) / 2, dy = Math.max(Math.abs(j * 4 - mid) - w.h / 2, 0);
			const c = j * width + i;
			mask[c] = Math.max(mask[c], fade(Math.hypot(dx, dy)));
		}
	});
	return mask;
}
/** Share of recruiters who took in the spot at x, y. */
function seenAt(heat, x, y) {
	return heat.seen[Math.round(y / 4) * heat.width + Math.round(x / 4)] ?? 0;
}
var BLUE = [
	38,
	96,
	255
];
var VIOLET = [
	168,
	48,
	220
];
var RED = [
	255,
	36,
	44
];
/** RGBA pixels, one per cell: blue for a glance through red for the longest look, clear where skipped. */
function colours(heat, mask, faint, strong) {
	const out = new Uint8ClampedArray(heat.dwell.length * 4);
	heat.dwell.forEach((v, i) => {
		const t = Math.min(1, v / heat.peak);
		const [from, to, u] = t < .5 ? [
			BLUE,
			VIOLET,
			t * 2
		] : [
			VIOLET,
			RED,
			t * 2 - 1
		];
		for (let c = 0; c < 3; c++) out[i * 4 + c] = from[c] + (to[c] - from[c]) * u;
		const shown = Math.min(1, Math.max(0, (heat.seen[i] - SKIPPED) / .12)) * mask[i];
		out[i * 4 + 3] = 255 * shown * (faint + (strong - faint) * t);
	});
	return out;
}
// src/layout.ts
var PAGE_GAP = 16;
var BULLET = /^[•◦▪●○‣∙·*–—\-➢►]$/;
var HAS_TEXT = /[\p{L}\p{N}]/u;
var DATE = new RegExp(`\\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?,? ?'?\\d{2,4}\\b|\\b(?:19|20)\\d{2}\\b ?(?:[–—-]|to) ?(?:(?:19|20)?\\d{2}\\b|now|present|current)|\\b(?:spring|summer|fall|winter) (?:19|20)\\d{2}\\b|(?:19|20)\\d{2}$`, "i");
var CONTACT = /@|\(?\d{3}\)?[-. ]\d{3}|linkedin|github|https?:|www\.|\.(?:com|dev|io|me|net|org)\b|, [A-Z]{2}\b/;
/** Earlier entries win, so "Research Experience" is experience and "Technical Projects" is projects. */
var HEADINGS = [
	["experience", /^(experience|experiences|employment|work|internships?|career)$/],
	["projects", /^(projects?|research|publications?|portfolio)$/],
	["education", /^(education|academics?|qualifications)$/],
	["skills", /^(skills?|technologies|competencies|expertise|proficienc(y|ies)|languages|tools|toolbox)$/],
	["contact", /^(contact|details)$/],
	["summary", /^(summary|profile|objective|about|overview)$/],
	["activities", /^(activities|leadership|awards?|honou?rs|volunteer(ing)?|memberships?|organizations?|extracurriculars?|involvement|certifications?|certificates|interests|hobbies|service|achievements|accomplishments|affiliations|coursework|courses|patents|training|references)$/]
];
var HEADING_FILLER = /^(and|of|the|me|my|professional|relevant|technical|selected|additional|other|key|core|personal|academic|history|background|community|industry|teaching|military|leadership|statement|executive|career|programming|software|areas|honors|in|scholarships|licenses|open|source|notable|recent|student|campus)$/;
function headingType(text) {
	const tokens = text.toLowerCase().replace(/[^\p{L}\s]/gu, " ").split(/\s+/).filter(Boolean);
	if (!tokens.length || tokens.length > 6) return null;
	if (!tokens.every((t) => HEADING_FILLER.test(t) || HEADINGS.some(([, re]) => re.test(t)))) return null;
	return HEADINGS.find(([, re]) => tokens.some((t) => re.test(t)))?.[0] ?? null;
}
var isCaps = (s) => s === s.toUpperCase() && /\p{Lu}{3}/u.test(s);
var total = (xs, f) => xs.reduce((a, x) => a + f(x), 0);
/** Rough width of a character next to an average one; pdf.js only reports whole-string widths. */
var charWidth = (c) => /[iljtfrI1.,:;'|!()\[\] ]/.test(c) ? .6 : /[mwMW@%]/.test(c) ? 1.6 : /[A-Z&]/.test(c) ? 1.3 : 1;
/** Does this row have a clear column gap at x? */
function splitsAt(row, x) {
	let left = -1e400, right = 1e400;
	for (const w of row.words) if (w.x + w.w / 2 < x) left = Math.max(left, w.x + w.w);
	else right = Math.min(right, w.x);
	return left < x && right > x && right - left > Math.max(10, row.h);
}
/** Most common value, weighted by text length. */
function dominant(words, key) {
	const n = /* @__PURE__ */ new Map();
	for (const w of words) n.set(key(w), (n.get(key(w)) ?? 0) + w.text.length);
	return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
}
function toWords(items, view, top) {
	const out = [];
	let open = false;
	for (const it of items) {
		if (!it.str) continue;
		if (!it.str.trim()) {
			open = false;
			continue;
		}
		const [a, b, c, d, e, f] = it.transform;
		if (Math.abs(b) > Math.abs(a) * .1) continue;
		const h = Math.hypot(c, d);
		const x0 = view[0] * e + view[2] * f + view[4];
		const base = view[1] * e + view[3] * f + view[5] + top;
		const edge = [0];
		for (const ch of it.str.split("")) edge.push(edge.at(-1) + charWidth(ch));
		const at = (i) => edge[i] / edge.at(-1) * it.width;
		for (const m of it.str.matchAll(/\S+/g)) {
			const from = at(m.index);
			const word = {
				text: m[0],
				x: x0 + from,
				y: base - h * .8,
				w: at(m.index + m[0].length) - from,
				h,
				font: it.fontName
			};
			const last = out.at(-1);
			if (open && last && m.index === 0 && Math.abs(last.y + last.h * .8 - base) < h * .4 && Math.abs(word.x - last.x - last.w) < h * .12 && !BULLET.test(last.text)) {
				last.text += word.text;
				last.w = word.x + word.w - last.x;
			} else out.push(word);
			open = true;
		}
		open = !/\s$/.test(it.str);
	}
	return out;
}
function toRows(words) {
	const rows = [];
	const mid = (w) => w.y + w.h * .55;
	for (const w of [...words].sort((a, b) => mid(a) - mid(b))) {
		const r = rows.at(-1);
		if (r && Math.abs(r.y - mid(w)) < Math.max(r.h, w.h) * .5) {
			r.words.push(w);
			r.h = Math.max(r.h, w.h);
		} else rows.push({
			words: [w],
			y: mid(w),
			h: w.h
		});
	}
	for (const r of rows) r.words.sort((a, b) => a.x - b.x);
	return rows;
}
/** x of a gutter that splits the page into two columns, if there is one. */
function findGutter(rows, width) {
	const all = total(rows, (r) => r.words.length);
	let best = null;
	for (let x = width * .2; x <= width * .8; x += 3) {
		let crossing = 0, left = 0, right = 0;
		for (const r of rows) {
			if (!splitsAt(r, x)) {
				crossing++;
				continue;
			}
			const l = r.words.filter((w) => w.x < x).length;
			left += l;
			right += r.words.length - l;
		}
		if (left < all * .15 || right < all * .2 || crossing > rows.length * .15) continue;
		if (!best || crossing < best.crossing) best = {
			x,
			crossing
		};
	}
	return best?.x ?? null;
}
/** A date in a sentence is prose. One on a short line, or set off by a gap, belongs to a job or degree. */
var isDated = (l) => DATE.test(l.text) && (l.words.length <= 8 || l.words.some((w, i, all) => i > 0 && w.x - all[i - 1].x - all[i - 1].w > w.h * 2));
/** Rows in reading order: the left column before the right, restarting at each full-width row. */
function readingOrder(rows, gutter) {
	if (gutter === null) return rows.map((r) => r.words);
	const out = [];
	let left = [], right = [];
	const flush = () => {
		out.push(...left, ...right);
		left = [];
		right = [];
	};
	for (const row of rows) {
		const { words } = row;
		if (!splitsAt(row, gutter)) {
			flush();
			out.push(words);
			continue;
		}
		const l = words.filter((w) => w.x < gutter), r = words.filter((w) => w.x >= gutter);
		if (l.length) left.push(l);
		if (r.length) right.push(r);
	}
	flush();
	return out;
}
function buildLayout(pages, perPage) {
	const everything = perPage.flat();
	const bodySize = dominant(everything, (w) => Math.round(w.h * 2) / 2) ?? 10;
	const bodyFont = dominant(everything, (w) => w.font);
	const lines = [];
	perPage.forEach((raw, page) => {
		const rows = toRows(raw);
		for (const all of readingOrder(rows, findGutter(rows, pages[page].width))) {
			const words = all.filter((w) => HAS_TEXT.test(w.text));
			if (!words.length) continue;
			const x = words[0].x, y = Math.min(...words.map((w) => w.y));
			const end = words.at(-1);
			lines.push({
				words,
				text: words.map((w) => w.text).join(" "),
				kind: "text",
				section: -1,
				page,
				x,
				y,
				w: end.x + end.w - x,
				h: Math.max(...words.map((w) => w.y + w.h)) - y,
				bullet: BULLET.test(all[0].text),
				size: Math.max(...words.map((w) => w.h)),
				emphasis: words[0].font !== bodyFont
			});
		}
	});
	const style = (l) => `${l.words[0].font}/${l.size.toFixed(1)}/${isCaps(l.text)}`;
	const large = (l) => l.size > bodySize * 1.08 || isCaps(l.text);
	const headings = /* @__PURE__ */ new Map();
	lines.forEach((l, i) => {
		const type = !l.bullet && (large(l) || l.emphasis) ? headingType(l.text) : null;
		if (type) headings.set(i, type);
	});
	const first = headings.size ? Math.min(...headings.keys()) : lines.length;
	const styles = new Set([...headings.keys()].map((i) => style(lines[i])));
	lines.forEach((l, i) => {
		if (i > first && !headings.has(i) && !l.bullet && l.words.length <= 5 && large(l) && styles.has(style(l)) && !DATE.test(l.text)) headings.set(i, "activities");
	});
	const sections = [];
	const open = (type, title) => sections.push({
		type,
		title,
		lines: [],
		words: 0
	});
	const head = lines.slice(0, first).filter((l) => l.page === 0);
	const biggest = head.length ? head.reduce((a, l) => l.size > a.size ? l : a) : null;
	lines.forEach((l, i) => {
		if (i < first) {
			const type = l === biggest && l.words.length <= 6 ? "name" : CONTACT.test(l.text) && l.words.length < 20 ? "contact" : "summary";
			if (sections.at(-1)?.type !== type) open(type, {
				name: "Name",
				contact: "Contact"
			}[type] ?? "Headline");
			l.kind = type === "name" || type === "contact" ? type : l.words.length <= 8 ? "role" : "text";
		} else if (headings.has(i)) {
			open(headings.get(i), l.text);
			l.kind = "heading";
		} else {
			const { type } = sections.at(-1);
			const prev = lines[i - 1];
			const entries = type !== "skills" && type !== "summary";
			if (entries && !l.bullet && (isDated(l) || l.emphasis && l.words.length <= 14)) l.kind = "role";
			else if (entries && prev.kind === "role") l.kind = "lead";
		}
		l.section = sections.length - 1;
		sections.at(-1).lines.push(i);
		sections.at(-1).words += l.words.length;
	});
	return {
		pages,
		sections,
		words: total(lines, (l) => l.words.length),
		lines: lines.map(({ bullet: _b, size: _s, emphasis: _e, ...l }) => l)
	};
}
async function readLayout(doc) {
	const pages = [], perPage = [];
	let top = 0;
	for (let n = 1; n <= doc.numPages; n++) {
		const page = await doc.getPage(n);
		const { width, height, transform } = page.getViewport({ scale: 1 });
		const { items } = await page.getTextContent();
		perPage.push(toWords(items.filter((i) => typeof i.str === "string"), transform, top));
		pages.push({
			width,
			height,
			top
		});
		top += height + PAGE_GAP;
	}
	return buildLayout(pages, perPage);
}
var sections_default = {
	t0: 15,
	types: {
		"name": {
			"pull": 0,
			"pullTime": 0,
			"dwell": -1.2247,
			"dwellTime": .0957,
			"dwellSd": .5835,
			"words": 2
		},
		"contact": {
			"pull": .4469,
			"pullTime": -.0221,
			"dwell": -1.1096,
			"dwellTime": .1179,
			"dwellSd": .6216,
			"words": 9
		},
		"education": {
			"pull": 1.5323,
			"pullTime": -.0605,
			"dwell": -.4823,
			"dwellTime": .2455,
			"dwellSd": .8836,
			"words": 24
		},
		"experience": {
			"pull": 1.7504,
			"pullTime": .0123,
			"dwell": .5077,
			"dwellTime": .6054,
			"dwellSd": .9519,
			"words": 67
		},
		"projects": {
			"pull": 1.4782,
			"pullTime": -.007,
			"dwell": -.12,
			"dwellTime": .6727,
			"dwellSd": 1.0239,
			"words": 53
		},
		"activities": {
			"pull": 1.7049,
			"pullTime": -.1247,
			"dwell": -.7525,
			"dwellTime": .2776,
			"dwellSd": .7552,
			"words": 8
		},
		"skills": {
			"pull": 1.9643,
			"pullTime": .0374,
			"dwell": -.6242,
			"dwellTime": .3835,
			"dwellSd": .9265,
			"words": 13
		}
	},
	step: {
		"next": 1.1368,
		"previous": .9374,
		"skipAhead": -1.17,
		"skipBack": -.273
	},
	dwellPerLogWord: .4484,
	startDensity: [
		{
			"top": .063,
			"bottom": .111,
			"p": .0819
		},
		{
			"top": .111,
			"bottom": .159,
			"p": .2029
		},
		{
			"top": .159,
			"bottom": .256,
			"p": .3974
		},
		{
			"top": .256,
			"bottom": .591,
			"p": .2466
		},
		{
			"top": .591,
			"bottom": .775,
			"p": .0391
		},
		{
			"top": .775,
			"bottom": .849,
			"p": .023
		},
		{
			"top": .849,
			"bottom": .927,
			"p": .0092
		}
	],
	fixationRate: [3.1676, .0345],
	fixationsPerDwellSecond: 3.9245,
	calibration: {
		"name": [.4318, .3127],
		"contact": [.081, .1367],
		"education": [.0533, -.0586],
		"experience": [.028, .0306],
		"projects": [-.1731, .1547],
		"activities": [-.3356, .197],
		"skills": [-.0993, .115]
	}
};
var reading_default = {
	regimes: [
		{
			"wpm": 293,
			"moves": {
				"forward": .6245,
				"back": .1766,
				"refixate": .0992,
				"down": .0461,
				"up": .0535
			},
			"forwardWords": 2.092,
			"landing": .218,
			"word": {
				"perLetter": .321,
				"digit": .593,
				"capital": -.003,
				"stopword": -.385
			}
		},
		{
			"wpm": 443,
			"moves": {
				"forward": .6713,
				"back": .1612,
				"refixate": .0671,
				"down": .0506,
				"up": .0498
			},
			"forwardWords": 2.311,
			"landing": .216,
			"word": {
				"perLetter": .284,
				"digit": .453,
				"capital": .004,
				"stopword": -.356
			}
		},
		{
			"wpm": 602,
			"moves": {
				"forward": .6829,
				"back": .1539,
				"refixate": .055,
				"down": .0583,
				"up": .0499
			},
			"forwardWords": 2.526,
			"landing": .224,
			"word": {
				"perLetter": .247,
				"digit": .413,
				"capital": .053,
				"stopword": -.341
			}
		},
		{
			"wpm": 929,
			"moves": {
				"forward": .6466,
				"back": .1485,
				"refixate": .0459,
				"down": .0958,
				"up": .0632
			},
			"forwardWords": 2.785,
			"landing": .277,
			"word": {
				"perLetter": .173,
				"digit": .298,
				"capital": .19,
				"stopword": -.296
			}
		}
	],
	fixationLogSd: .392
};
// src/model/stopwords.json
var stopwords_default = [
	"a",
	"an",
	"and",
	"are",
	"as",
	"at",
	"be",
	"been",
	"but",
	"by",
	"for",
	"from",
	"had",
	"has",
	"have",
	"he",
	"her",
	"his",
	"i",
	"in",
	"into",
	"is",
	"it",
	"its",
	"not",
	"of",
	"on",
	"or",
	"our",
	"she",
	"that",
	"the",
	"their",
	"they",
	"this",
	"through",
	"to",
	"was",
	"we",
	"were",
	"which",
	"while",
	"with",
	"you"
];
// src/simulate.ts
var ASSUMED = {
	/** How strongly each kind of line draws the eye. Ladders (2012, 2018) ranks job titles first but gives no rate. */
	kind: {
		name: 1,
		contact: 1,
		heading: .6,
		role: 4,
		lead: 1.5,
		text: 1
	},
	/** Chance of passing over a line when skimming. Readers of plain paragraphs pass over 1 in 10. */
	hop: .5,
	/** Chance of crossing a wide gap, such as from a job title to the date at the right margin. */
	gap: .5,
	/** Pull of a line already read, relative to a new one. */
	reread: .35,
	/** Exponent on neural saliency when choosing between lines. */
	saliency: .5,
	/** Pull of moving to a section on another page. */
	pageTurn: .5
};
var STOP = new Set(stopwords_default);
var clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
/** Small seeded generator (mulberry32), so the same resume always gives the same map. */
function random(seed) {
	return () => {
		seed = seed + 0x6d2b79f5 | 0;
		let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
		t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
		return ((t ^ t >>> 14) >>> 0) / 4294967296;
	};
}
/** Reading behaviour at a given speed, interpolated between the fitted groups. */
function regime(wpm) {
	const r = reading_default.regimes;
	let i = 0;
	while (i < r.length - 2 && wpm > r[i + 1].wpm) i++;
	const t = clamp(Math.log(wpm / r[i].wpm) / Math.log(r[i + 1].wpm / r[i].wpm), 0, 1);
	const mix = (f) => f(r[i]) * (1 - t) + f(r[i + 1]) * t;
	const span = Math.log(r.at(-1).wpm / r[0].wpm);
	return {
		back: mix((g) => g.moves.back),
		refixate: mix((g) => g.moves.refixate),
		down: mix((g) => g.moves.down),
		up: mix((g) => g.moves.up),
		forwardWords: mix((g) => g.forwardWords),
		landing: mix((g) => g.landing),
		perLetter: mix((g) => g.word.perLetter),
		digit: mix((g) => g.word.digit),
		capital: mix((g) => g.word.capital),
		stopword: mix((g) => g.word.stopword),
		skim: clamp(Math.log(wpm / r[0].wpm) / span, 0, 1)
	};
}
/** Sections share the study's types, except summaries, which it had none of. They borrow education's. */
var studied = (t) => t === "summary" ? "education" : t;
function simulate(layout, options) {
	const { seconds, runs = 400, seed = 1, prominence, model = sections_default, assumed = ASSUMED } = options;
	const { lines, sections } = layout;
	if (!sections.length) return [];
	const rand = random(seed);
	const normal = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
	/** Index drawn in proportion to weight; -1 if nothing has any. */
	const pick = (weights) => {
		let r = rand() * weights.reduce((a, b) => a + b, 0);
		if (!(r > 0)) return weights.findIndex((w) => w > 0);
		for (let i = 0; i < weights.length; i++) if ((r -= weights[i]) < 0) return i;
		return weights.length - 1;
	};
	const logTime = Math.log(seconds / model.t0);
	const budget = Math.max(2, Math.round(seconds * (model.fixationRate[0] + model.fixationRate[1] * logTime)));
	const eye = regime(layout.words / (seconds / 60));
	const hop = .1 + (assumed.hop - .1) * eye.skim;
	const pageOf = (s) => lines[s.lines[0]].page;
	const start = sections.map((s) => {
		const { height } = layout.pages[0];
		const on = s.lines.map((i) => lines[i]).filter((l) => l.page === 0);
		if (!on.length) return 0;
		const top = Math.min(...on.map((l) => l.y)) / height, bottom = Math.max(...on.map((l) => l.y + l.h)) / height;
		return model.startDensity.reduce((sum, d) => sum + d.p * Math.max(0, Math.min(bottom, d.bottom) - Math.max(top, d.top)) / (d.bottom - d.top), 1e-4);
	});
	const next = sections.map((from, i) => sections.map((to, j) => {
		if (i === j) return 0;
		const t = model.types[studied(to.type)], d = j - i;
		const step = d === 1 ? model.step.next : d === -1 ? model.step.previous : d > 0 ? model.step.skipAhead * (d - 1) : model.step.skipBack * (-d - 1);
		return Math.exp(t.pull + t.pullTime * logTime + step) * (pageOf(from) === pageOf(to) ? 1 : assumed.pageTurn);
	}));
	const visit = sections.map((s) => {
		const type = studied(s.type), t = model.types[type], [offset, slope] = model.calibration?.[type] ?? [0, 0];
		return {
			mean: t.dwell + t.dwellTime * logTime + model.dwellPerLogWord * Math.log(s.words / t.words) + offset + slope * logTime,
			sd: t.dwellSd
		};
	});
	const linePull = lines.map((l, i) => assumed.kind[l.kind] * (prominence?.[i] ?? 1) ** assumed.saliency);
	const wordPull = lines.map((l) => l.words.map(({ text }) => {
		const core = text.replace(/[^\p{L}\p{N}]/gu, "");
		return Math.exp(eye.perLetter * Math.min(core.length, 14) + (/\d/.test(text) ? eye.digit : 0) + (/^\p{Lu}/u.test(core) ? eye.capital : 0) + (STOP.has(core.toLowerCase()) ? eye.stopword : 0));
	}));
	/** Which run of words each word belongs to, split at wide gaps. */
	const segments = lines.map((l) => {
		let n = 0;
		return l.words.map((w, i) => i && w.x - l.words[i - 1].x - l.words[i - 1].w > w.h * 3 ? ++n : n);
	});
	const scan = () => {
		const out = [];
		const read = /* @__PURE__ */ new Set();
		const reached = sections.map(() => -1);
		/** A line from `ids`, nearest first, passing over some. */
		const chooseLine = (ids) => ids.length ? ids[pick(ids.map((id, k) => linePull[id] * hop ** k * (read.has(id) ? assumed.reread : 1)))] : -1;
		const chooseWord = (line, from, direction, mean) => {
			const weights = [], here = segments[line];
			for (let k = 1, w = from + direction; k <= 8 && here[w] === here[from]; k++, w += direction) weights.push((1 - 1 / mean) ** (k - 1) * wordPull[line][w]);
			if (weights.length) return from + direction * (1 + pick(weights));
			return here[from + direction] !== void 0 && rand() < assumed.gap ? from + direction : -1;
		};
		const land = (line) => {
			const n = segments[line].filter((s) => s === 0).length;
			return Math.min(n - 1, Math.floor(-Math.log(1 - rand()) * eye.landing * n));
		};
		let section = pick(start);
		while (out.length < budget) {
			const own = sections[section].lines;
			let left = Math.max(1, Math.round(Math.exp(visit[section].mean + visit[section].sd * normal()) * model.fixationsPerDwellSecond));
			const rest = own.slice(reached[section] + 1);
			let line = chooseLine(rest.length ? rest : own);
			let word = land(line);
			while (left-- > 0 && out.length < budget) {
				const { x, y, w, h } = lines[line].words[word];
				out.push({
					line,
					word,
					x: x + w * (.3 + .4 * rand()),
					y: y + h / 2,
					start: 0,
					duration: Math.exp(reading_default.fixationLogSd * normal())
				});
				read.add(line);
				const at = own.indexOf(line);
				reached[section] = Math.max(reached[section], at);
				let r = rand(), to = word;
				if ((r -= eye.refixate) < 0) continue;
				if ((r -= eye.back) < 0) to = chooseWord(line, word, -1, 2);
				else if ((r -= eye.up) < 0) {
					const above = chooseLine(own.slice(0, at).reverse());
					if (above >= 0) {
						line = above;
						to = land(line);
					}
				} else {
					to = (r -= eye.down) < 0 ? -1 : chooseWord(line, word, 1, eye.forwardWords);
					if (to < 0) {
						line = chooseLine(own.slice(at + 1));
						if (line < 0) break;
						to = land(line);
					}
				}
				if (to >= 0) word = to;
			}
			const following = pick(next[section]);
			if (following >= 0) section = following;
		}
		const scale = seconds / out.reduce((a, f) => a + f.duration, 0);
		let t = 0;
		for (const f of out) {
			f.start = t;
			f.duration *= scale;
			t += f.duration;
		}
		return out;
	};
	return Array.from({ length: runs }, scan);
}
// src/viewer.ts
/** Draws a PDF resume with the heatmap over it. Shared by this app and intern.kalebkim.dev/resume. */
/** Pixels per PDF point in the page canvases. */
var RESOLUTION = 2;
/** Seconds on one spot that count as a long look when watching a single recruiter. */
var LONG_LOOK = .7;
/** Page and text colours of the darkened resume. */
var PAPER = [
	20,
	22,
	27
];
var INK = [
	232,
	235,
	240
];
/** Flips light and dark but keeps hues, so white paper goes dark and coloured headings keep their colour. */
function darken(page) {
	const g = page.getContext("2d"), image = g.getImageData(0, 0, page.width, page.height), { data } = image;
	for (let i = 0; i < data.length; i += 4) {
		const flip = 255 - Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]);
		for (let c = 0; c < 3; c++) data[i + c] = PAPER[c] + (INK[c] - PAPER[c]) * (data[i + c] + flip) / 255;
	}
	g.putImageData(image, 0, 0);
}
var layer = (tag, name) => {
	const el = document.createElement(tag);
	el.className = name;
	return el;
};
var Viewer = class {
	layout;
	/** Everything simulated for the map on show, or none before a resume is open. */
	scans = [];
	shown;
	pages = [];
	mask = /* @__PURE__ */ new Float32Array();
	prominence;
	scale = 1;
	opening = 0;
	played = 0;
	frame = 0;
	heat = layer("canvas", "heat");
	eye = layer("div", "eye");
	mark = layer("div", "mark");
	sheet;
	openPdf;
	findProminence;
	constructor(sheet, openPdf, findProminence) {
		this.sheet = sheet;
		this.openPdf = openPdf;
		this.findProminence = findProminence;
	}
	/** False if another file was opened before this one was ready. Throws an Error with a message fit to show. */
	async open(data) {
		const id = ++this.opening;
		const doc = await this.openPdf(data).catch((e) => {
			throw new Error(e.name === "PasswordException" ? "This PDF is locked with a password. Save a copy without one and try again." : e.name === "InvalidPDFException" ? "This file is not a PDF, or it is damaged." : e.message);
		});
		const layout = await readLayout(doc);
		if (!layout.words) throw new Error("This PDF has no text in it, so it is probably a scan or an image. Export your resume from the program you wrote it in and try again.");
		const pages = [];
		for (let n = 1; n <= doc.numPages; n++) {
			const page = await doc.getPage(n), viewport = page.getViewport({ scale: RESOLUTION });
			const canvas = layer("canvas", "page");
			canvas.width = Math.ceil(viewport.width);
			canvas.height = Math.ceil(viewport.height);
			await page.render({
				canvas,
				viewport
			}).promise;
			pages.push(canvas);
		}
		const prominence = await this.findProminence?.(layout, pages);
		pages.forEach(darken);
		if (id !== this.opening) return false;
		this.stop();
		Object.assign(this, {
			layout,
			pages,
			prominence,
			mask: textMask(layout)
		});
		const last = layout.pages.at(-1);
		this.heat.width = Math.max(...layout.pages.map((p) => p.width)) * RESOLUTION;
		this.heat.height = (last.top + last.height) * RESOLUTION;
		this.eye.hidden = true;
		this.mark.hidden = true;
		this.sheet.replaceChildren(...pages, this.heat, this.mark, this.eye);
		return true;
	}
	/** Sizes the pages to a width in CSS pixels. */
	fit(room) {
		if (!this.layout) return;
		const { pages } = this.layout, last = pages.at(-1);
		const width = Math.max(...pages.map((p) => p.width)), height = last.top + last.height;
		this.scale = room / width;
		const size = (el, w, h) => Object.assign(el.style, {
			width: `${w * this.scale}px`,
			height: `${h * this.scale}px`
		});
		size(this.sheet, width, height);
		size(this.heat, width, height);
		this.pages.forEach((c, i) => {
			size(c, pages[i].width, pages[i].height).top = `${pages[i].top * this.scale}px`;
		});
	}
	/** Shows where 400 simulated recruiters look in this many seconds. */
	show(seconds) {
		if (!this.layout) return;
		this.stop();
		this.scans = simulate(this.layout, {
			seconds,
			prominence: this.prominence
		});
		this.shown = heatmap(this.layout, this.scans);
		this.paint(this.shown);
	}
	/** Plays one recruiter's scan in real time. `tick` gets the clock, then null at the end. */
	play(seconds, tick) {
		if (!this.layout) return;
		this.stop();
		const [scan] = simulate(this.layout, {
			seconds,
			prominence: this.prominence,
			runs: 1,
			seed: 1e3 + this.played++
		});
		const h = emptyHeat(this.layout);
		h.peak = LONG_LOOK;
		this.eye.hidden = false;
		let at = 0, last = 0, clock = 0;
		const step = (now) => {
			clock += last ? Math.min((now - last) / 1e3, .1) : 0;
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
	get playing() {
		return this.frame !== 0;
	}
	stop() {
		cancelAnimationFrame(this.frame);
		this.frame = 0;
		this.eye.hidden = true;
	}
	/** Outlines some lines of the resume, or none. */
	outline(ids) {
		this.mark.hidden = !ids.length || !this.layout;
		if (this.mark.hidden) return;
		const lines = ids.map((i) => this.layout.lines[i]);
		const x = Math.min(...lines.map((l) => l.x)) - 6, y = Math.min(...lines.map((l) => l.y)) - 3;
		const right = Math.max(...lines.map((l) => l.x + l.w)) + 6, bottom = Math.max(...lines.map((l) => l.y + l.h)) + 3;
		const px = (v) => `${v * this.scale}px`;
		Object.assign(this.mark.style, {
			left: px(x),
			top: px(y),
			width: px(right - x),
			height: px(bottom - y)
		});
	}
	/** Share of recruiters who look at the text under the pointer, or null if there is none. */
	seenUnder(e) {
		if (!this.layout || !this.shown || this.playing) return null;
		const box = this.sheet.getBoundingClientRect(), x = (e.clientX - box.left) / this.scale, y = (e.clientY - box.top) / this.scale;
		return this.layout.lines.some((l) => x > l.x - 4 && x < l.x + l.w + 4 && y > l.y - 1 && y < l.y + l.h + 1) ? seenAt(this.shown, x, y) : null;
	}
	/** The resume with the map on show, as one picture. */
	picture() {
		const out = document.createElement("canvas"), g = out.getContext("2d");
		out.width = this.heat.width;
		out.height = this.heat.height;
		g.fillStyle = "#0b0c0f";
		g.fillRect(0, 0, out.width, out.height);
		this.pages.forEach((c, i) => g.drawImage(c, 0, this.layout.pages[i].top * RESOLUTION));
		g.globalCompositeOperation = "screen";
		g.drawImage(this.heat, 0, 0);
		return out;
	}
	paint(h) {
		const small = new OffscreenCanvas(h.width, h.height);
		small.getContext("2d").putImageData(new ImageData(colours(h, this.mask, .42, .85), h.width, h.height), 0, 0);
		const g = this.heat.getContext("2d");
		g.clearRect(0, 0, this.heat.width, this.heat.height);
		g.imageSmoothingQuality = "high";
		const cell = 4 * RESOLUTION;
		g.drawImage(small, -cell / 2, -cell / 2, h.width * cell, h.height * cell);
	}
};
export { Viewer, readLayout, simulate };
