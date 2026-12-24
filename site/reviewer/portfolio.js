// Reviews a portfolio page from what was read off it. No page code here, so it can be tested; read.js reads the page.
//
// Three scores, none of them a prediction of an interview:
//   Visibility  the chance a viewer looks at your name, your code and a way to reach you in the first seconds (attention.js, tested on
//               eye tracking of pages it was not fitted on, and off by about 12 points at 3 seconds).
//   Standards   the share of HTML checks that pass, each from Lighthouse or WCAG.
//   Evidence    the share of two checks that pass, from what employers said they read (Marlow & Dabbish 2013).
// Every check names its source. research/reviewer/SOURCES.md has them.

import { SCREEN, mass, reach, reachError, density, positionDensity, visitShare } from "./attention.js";
import { blend } from "./blend.js";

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

/** The chance a viewer looks at at least one of the rectangles in the first `seconds`, taking them as independent. */
function reachOf(rects, grid, seconds) {
  let missed = 1;
  for (const rect of rects) { const r = onScreen(rect); if (r) missed *= 1 - reach(mass(grid, r), seconds); }
  return 1 - missed;
}

/**
 * page: { title, lang, viewport, description, robots, words, scripts, height, headings: [{ level, text, rect }],
 *         links: [{ text, href, rect }], images: [{ alt, rect }] }   rect in px on a 1920 wide render.
 * options: { seconds: 1 | 3 | 7, grid: a density from attention.js (position only when omitted) }
 */
export function review(page, { seconds = 7, grid = positionDensity(seconds) } = {}) {
  const links = page.links.map((l) => ({ ...l, kind: kindOf(l.href) }));
  const h1 = page.headings.find((h) => h.level === 1) ?? page.headings.find((h) => h.level <= 2);
  const groups = {
    who: { label: "Your name and what you do", elements: h1 ? [h1.rect] : [], sourceId: "nng" },
    code: { label: "Your code", elements: links.filter((l) => l.kind === "repo" || l.kind === "profile").map((l) => l.rect), sourceId: "marlow" },
    contact: { label: "A way to reach you", elements: links.filter((l) => l.kind === "contact").map((l) => l.rect), sourceId: "nng" },
  };
  const seen = Object.fromEntries(Object.entries(groups).map(([k, g]) => [k, { ...g, found: g.elements.length, reach: g.elements.length ? reachOf(g.elements, grid, seconds) : 0 }]));
  const visibility = Object.values(seen).reduce((a, g) => a + g.reach, 0) / Object.keys(seen).length;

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
  return {
    seconds, groups: seen, standards, evidence,
    parts: { visibility, standards: share(standards), evidence: share(evidence) },
    nojs: page.words < 40 && page.scripts > 0,
    fold: { generic: generic.length },
  };
}

export const WEIGHTS = {
  "the usual": { visibility: 0.45, standards: 0.30, evidence: 0.25 },
  "all three equal": { visibility: 1 / 3, standards: 1 / 3, evidence: 1 / 3 },
  "being found and seen matters most": { visibility: 0.6, standards: 0.25, evidence: 0.15 },
  "the code matters most": { visibility: 0.25, standards: 0.2, evidence: 0.55 },
  "a clean page matters most": { visibility: 0.25, standards: 0.55, evidence: 0.2 },
};
/** error: the typical error of the visibility estimate (reachError), so the range covers it too. */
export const overall = (parts, error = {}) => blend(parts, WEIGHTS, error);

/** Whole-visit shares for a few named things on the page, from NN/g's depth and left/right figures. */
export function visit(page, pick) {
  return pick.map(({ label, rect }) => ({ label, share: visitShare(rect, Math.max(page.height, SCREEN.height)) }));
}

export { density, reachError };
