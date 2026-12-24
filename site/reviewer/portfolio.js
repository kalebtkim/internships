// Reviews a portfolio page from what was read off it. No page code here, so it can be tested; read.js reads the page.
//
// Three scores, none of them a prediction of an interview:
//   Visibility  how well your name, your code and a way to reach you are placed for the first seconds: the chance a viewer looks at each
//               as a share of the best it could have at its size (attention.js, tested on eye tracking of pages it was not fitted on).
//   Standards   the share of HTML checks that pass, each from Lighthouse or WCAG.
//   Evidence    the share of two checks that pass, from what employers said they read (Marlow & Dabbish 2013).
// Every check names its source. research/reviewer/SOURCES.md has them.

import { SCREEN, bestShare, mass, reach, reachError, density, positionDensity, visitShare } from "./attention.js";
import { blend } from "./blend.js";
import { roleScore, textFit } from "./target.js";

export const SOURCES = {
  nng: { name: "Nielsen Norman Group 2018 and 2017, 120+ people, 130,000+ fixations", url: "https://www.nngroup.com/articles/scrolling-and-attention/" },
  ueyes: { name: "UEyes, CHI 2023, 62 viewers, 495 web pages", url: "https://zenodo.org/records/8010312" },
  marlow: { name: "Marlow & Dabbish 2013, 7 employers interviewed", url: "https://www.cs.cmu.edu/~xia/resources/Documents/Marlow-cscw13.pdf" },
  title: { name: "WCAG 2.2 SC 2.4.2 Page Titled", url: "https://www.w3.org/WAI/WCAG22/Understanding/page-titled.html" },
  alt: { name: "WCAG 2.2 SC 1.1.1 Non-text Content", url: "https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html" },
  lang: { name: "WCAG 2.2 SC 3.1.1 Language of Page", url: "https://www.w3.org/WAI/WCAG22/Understanding/language-of-page.html" },
  description: { name: "Lighthouse: meta description", url: "https://developer.chrome.com/docs/lighthouse/seo/meta-description" },
  viewport: { name: "Lighthouse: viewport", url: "https://developer.chrome.com/docs/lighthouse/best-practices/viewport" },
  links: { name: "Lighthouse: link text", url: "https://developer.chrome.com/docs/lighthouse/seo/link-text" },
  crawl: { name: "Lighthouse: is-crawlable", url: "https://developer.chrome.com/docs/lighthouse/seo/is-crawlable" },
};

const GENERIC = new Set(["click here", "click this", "go", "here", "this", "start", "right here", "more", "learn more"]);   // Lighthouse's list
const CODE_HOSTS = /^(?:www\.)?(?:github\.com|gitlab\.com|bitbucket\.org)$/i;

/** What a link points to: a repository, a profile on a code host, a way to reach the person, or something else. */
export function kindOf(href) {
  let u;
  try { u = new URL(href); } catch { return "other"; }
  if (u.protocol === "mailto:" || u.protocol === "tel:") return "contact";
  if (/^(?:[a-z]+\.)?linkedin\.com$/i.test(u.hostname)) return /^\/(?:in|pub)\//i.test(u.pathname) ? "contact" : "other";
  if (CODE_HOSTS.test(u.hostname)) { const parts = u.pathname.split("/").filter(Boolean); return parts.length >= 2 ? "repo" : parts.length === 1 ? "profile" : "other"; }
  return "other";
}

/** A rectangle in px on a 1920 wide render as fractions of the first screen, clipped to it. null when none of it is on the first screen. */
export function onScreen([x0, y0, x1, y1]) {
  const r = [Math.max(0, x0 / SCREEN.width), Math.max(0, y0 / SCREEN.height), Math.min(1, x1 / SCREEN.width), Math.min(1, y1 / SCREEN.height)];
  return r[2] > r[0] && r[3] > r[1] ? r : null;
}

/**
 * How well a group of rectangles is placed for a glance of `seconds`. reach: the chance a viewer looks at one of them, as for things that hold
 * something (the attention model was tested on regions with content), taking them as independent. best: the same for the best spot each could have
 * on the first screen at its size. placement: reach as a share of best, so a big heading and a small link are each judged against what their size allows.
 * low and high: placement with reach moved by the model's typical error.
 */
function placed(rects, grid, seconds) {
  const err = reachError(seconds, true);
  let missed = 1, bestMissed = 1, lowMissed = 1, highMissed = 1;
  for (const rect of rects) {
    const r = onScreen(rect);
    if (!r) continue;
    const share = mass(grid, r), top = bestShare(grid, r[2] - r[0], r[3] - r[1]), one = reach(share, seconds, true);
    missed *= 1 - one; bestMissed *= 1 - reach(top, seconds, true);
    lowMissed *= 1 - Math.max(0, one - err); highMissed *= 1 - Math.min(1, one + err);
  }
  const reachNow = 1 - missed, best = 1 - bestMissed;
  const ratio = (v) => (best > 0 ? Math.min(1, v / best) : 0);
  return { reach: reachNow, best, placement: ratio(reachNow), low: ratio(1 - lowMissed), high: ratio(1 - highMissed) };
}

/**
 * page: { title, lang, viewport, description, robots, words, scripts, height, headings: [{ level, text, rect }],
 *         links: [{ text, href, rect }], images: [{ alt, rect }] }   rect in px on a 1920 wide render.
 *         text: the words on the page (optional)
 * options: { seconds: 1 | 3 | 7, grid: a density from attention.js (position only when omitted), posting: a job posting read by target.js, to judge the page against }
 */
export function review(page, { seconds = 7, grid = positionDensity(seconds), posting = null } = {}) {
  const links = page.links.map((l) => ({ ...l, kind: kindOf(l.href) }));
  const h1 = page.headings.find((h) => h.level === 1) ?? page.headings.find((h) => h.level <= 2);
  const groups = {
    who: { label: "Your name and what you do", elements: h1 ? [h1.rect] : [], sourceId: "nng" },
    code: { label: "Your code", elements: links.filter((l) => l.kind === "repo" || l.kind === "profile").map((l) => l.rect), sourceId: "marlow" },
    contact: { label: "A way to reach you", elements: links.filter((l) => l.kind === "contact").map((l) => l.rect), sourceId: "nng" },
  };
  const seen = Object.fromEntries(Object.entries(groups).map(([k, g]) => [k, { ...g, found: g.elements.length, ...(g.elements.length ? placed(g.elements, grid, seconds) : { reach: 0, best: 0, placement: 0, low: 0, high: 0 }) }]));
  const visibility = Object.values(seen).reduce((a, g) => a + g.placement, 0) / Object.keys(seen).length;
  const margin = Object.values(seen).reduce((a, g) => a + (g.high - g.low) / 2, 0) / Object.keys(seen).length;

  const generic = links.filter((l) => GENERIC.has(l.text.trim().toLowerCase().replace(/[.!…]+$/, "")));
  const noAlt = page.images.filter((i) => i.alt == null);
  const standards = [
    { id: "title", ok: !!page.title.trim(), label: "The page has a title", fix: "Add a <title> that says who you are and what you do.", source: SOURCES.title },
    { id: "description", ok: !!page.description.trim(), label: "The page has a meta description", fix: "Add <meta name=\"description\" content=\"…\">. Search results show it.", source: SOURCES.description },
    { id: "lang", ok: !!page.lang.trim(), label: "The page says what language it is in", fix: "Add lang=\"en\" to the <html> tag.", source: SOURCES.lang },
    { id: "viewport", ok: /width=/i.test(page.viewport), label: "The page is set up for phones", fix: "Add <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">.", source: SOURCES.viewport },
    { id: "alt", ok: !noAlt.length, label: noAlt.length ? `${noAlt.length} of ${page.images.length} images have no text alternative` : "Every image has a text alternative", fix: "Give each image alt text, or alt=\"\" if it is only decoration.", source: SOURCES.alt, n: noAlt.length, applies: page.images.length > 0 },
    { id: "links", ok: !generic.length, label: generic.length ? `${generic.length} links say only “${[...new Set(generic.map((l) => l.text.trim()))].slice(0, 3).join("”, “")}”` : "Links say where they go", fix: "Name the place: “Rover firmware on GitHub”, not “here” or “learn more”.", source: SOURCES.links, n: generic.length },
    { id: "crawl", ok: !/noindex/i.test(page.robots), label: /noindex/i.test(page.robots) ? "The page asks search engines not to list it" : "Search engines may list the page", fix: "Remove noindex, or searching your name will not find it.", source: SOURCES.crawl },
  ].filter((c) => c.applies !== false);

  const repos = links.filter((l) => l.kind === "repo"), profile = links.filter((l) => l.kind === "profile");
  const evidence = [
    { id: "repos", ok: repos.length > 0, label: repos.length ? `${repos.length} links go to a repository` : "No link goes to a repository", fix: "Link each project to its code. Employers said they read the code of the project you worked on most.", source: SOURCES.marlow },
    { id: "profile", ok: profile.length + repos.length > 0, label: profile.length + repos.length ? "The page links to your GitHub" : "No link to your GitHub or other code host", fix: "Link your profile so they can see your recent activity.", source: SOURCES.marlow },
  ];
  const share = (cs) => cs.filter((c) => c.ok).length / cs.length;
  // Against a posting: how much of what it asks for the page shows, and whether the page says what field the work is in (the title, description and top headings).
  const role = posting ? textFit([page.title, page.description, page.text ?? "", ...page.headings.map((h) => h.text), ...links.map((l) => l.text)].join("\n"), posting, [page.title, page.description, ...page.headings.slice(0, 4).map((h) => h.text)].join("\n")) : null;
  return {
    seconds, groups: seen, standards, evidence, margin, role,
    parts: { visibility, standards: share(standards), evidence: share(evidence), role: role ? roleScore(role) : null },
    nojs: page.words < 40 && page.scripts > 0,
    fold: { generic: generic.length },
  };
}

// role: how well the page matches a job posting. It is left out (and the others keep their weights) when no posting was given.
export const WEIGHTS = {
  "the usual": { fit: { visibility: 0.6, evidence: 0.4, role: 0.5 }, polish: { standards: 0.3 } },
  "being found and seen matters most": { fit: { visibility: 0.8, evidence: 0.2, role: 0.3 }, polish: { standards: 0.3 } },
  "the code matters most": { fit: { visibility: 0.3, evidence: 0.7, role: 0.3 }, polish: { standards: 0.3 } },
  "a clean page matters most": { fit: { visibility: 0.6, evidence: 0.4, role: 0.5 }, polish: { standards: 0.5 } },
  "polish hardly matters": { fit: { visibility: 0.6, evidence: 0.4, role: 0.5 }, polish: { standards: 0.1 } },
  "matching the posting matters most": { fit: { visibility: 0.3, evidence: 0.2, role: 1 }, polish: { standards: 0.3 } },
};
/** error: the typical error of the visibility estimate (reachError), so the range covers it too. */
export const overall = (parts, error = {}) => blend(parts, WEIGHTS, error);

/** Whole-visit shares for a few named things on the page, from NN/g's depth and left/right figures. */
export function visit(page, pick) {
  return pick.map(({ label, rect }) => ({ label, share: visitShare(rect, Math.max(page.height, SCREEN.height)) }));
}

export { density, reachError };
