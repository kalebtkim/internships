// Reviews a portfolio from what was read off its pages. No page code here, so it can be tested; read.js reads a page, crawl.js picks which pages.
//
// Four scores that are about a portfolio, none of them a prediction of an interview:
//   First seconds  the chance a viewer looks at your name, your work and a way to reach you in the first seconds, each as a share of the best it
//                  could have at its size (attention.js, tested on eye tracking of pages it was not fitted on). The home page only.
//   Projects       whether the work is there to be checked: three or more projects, code and a live demo to open, the tools named, a result stated,
//                  what you did yourself. Any page of the site.
//   Reach          whether they can tell what you do and get to you: a headline, an email in plain text, a resume, your profiles, a site that is not
//                  abandoned. Any page of the site.
//   Reliability    whether it works when they open it: links that go somewhere, text without scripts, a phone layout, and the page standards.
//                  It can only hold the score back.
// With a job posting there is also Role fit. Every check names its source, and where a count of real developer portfolios exists it is shown with the
// check (`base`). research/reviewer/SOURCES.md has the sources, and says which are surveys and which are one company's count.

import { SCREEN, bestShare, mass, reach, reachError, density, positionDensity, secondsToReach, visitShare } from "./attention.js";
import { blend } from "./blend.js";
import { SKILLS } from "./skills.js";
import { roleScore, textFit } from "./target.js";

export const SOURCES = {
  nng: { name: "Nielsen Norman Group 2018 and 2017, 120+ people, 130,000+ fixations", url: "https://www.nngroup.com/articles/scrolling-and-attention/" },
  ueyes: { name: "UEyes, CHI 2023, 62 viewers, 495 web pages", url: "https://zenodo.org/records/8010312" },
  marlow: { name: "Marlow & Dabbish 2013, 7 employers interviewed", url: "https://www.cs.cmu.edu/~xia/resources/Documents/Marlow-cscw13.pdf" },
  audit: { name: "MyIntro 2026, 100 developer portfolio homepages (72 readable), a company's count", url: "https://myintro.io/blog/we-opened-100-developer-portfolios-here-s-what-we-found" },
  profy: { name: "Profy.dev 2021, 60+ hiring managers and team leads of developers", url: "https://profy.dev/article/portfolio-websites-survey" },
  uxfolio: { name: "UXfolio 2026, 100+ hiring decision-makers, for design portfolios", url: "https://blog.uxfol.io/how-hiring-managers-review-ux-portfolios" },
  title: { name: "WCAG 2.2 SC 2.4.2 Page Titled", url: "https://www.w3.org/WAI/WCAG22/Understanding/page-titled.html" },
  alt: { name: "WCAG 2.2 SC 1.1.1 Non-text Content", url: "https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html" },
  lang: { name: "WCAG 2.2 SC 3.1.1 Language of Page", url: "https://www.w3.org/WAI/WCAG22/Understanding/language-of-page.html" },
  description: { name: "Lighthouse: meta description", url: "https://developer.chrome.com/docs/lighthouse/seo/meta-description" },
  viewport: { name: "Lighthouse: viewport", url: "https://developer.chrome.com/docs/lighthouse/best-practices/viewport" },
  links: { name: "Lighthouse: link text", url: "https://developer.chrome.com/docs/lighthouse/seo/link-text" },
  crawl: { name: "Lighthouse: is-crawlable", url: "https://developer.chrome.com/docs/lighthouse/seo/is-crawlable" },
  almanac: { name: "HTTP Archive, Web Almanac 2025: 15.4 million mobile home pages, July 2025", url: "https://almanac.httparchive.org/en/2025/seo" },
  webaim: { name: "WebAIM Million 2026: the 1,000,000 most visited home pages", url: "https://webaim.org/projects/million/" },
};

// How many real home pages pass each page check, from the HTTP Archive's July 2025 crawl behind the Web Almanac (mobile pages; the desktop figure is within
// 2 points of each). These are popular sites (those with enough Chrome traffic to be in the Chrome UX Report), not student portfolios, so the page says "popular".
// research/datasets/portfolio/benchmarks.json has them with the sheet each came from. alt: of the pages that have images. webaim: the same check in WebAIM's own count.
const WEB = {
  title: { pass: 98.6 }, description: { pass: 66.3 }, lang: { pass: 88.5, webaim: 86.5 }, alt: { pass: 69.1, webaim: 46.9 }, links: { pass: 86.6 }, crawl: { pass: 98.1 }, viewport: { pass: 94.9 },
};
/** The sentence saying how common passing a page check is among popular home pages, or undefined for a check with no count. */
const common = (id) => (WEB[id] ? `${WEB[id].pass}% of popular home pages pass${WEB[id].webaim ? ` (${WEB[id].webaim}% in WebAIM's stricter count)` : ""}` : undefined);

const GENERIC = new Set(["click here", "click this", "go", "here", "this", "start", "right here", "more", "learn more"]);   // Lighthouse's list
const CODE_HOSTS = /^(?:www\.)?(?:github\.com|gitlab\.com|bitbucket\.org)$/i;
const SOCIAL = /^(?:[a-z]+\.)?(?:linkedin\.com|twitter\.com|x\.com|facebook\.com|instagram\.com|youtube\.com|medium\.com|dev\.to)$/i;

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

// ---------------------------------------------------------------- what a page says

const PROJECTS_HEADING = /\b(?:projects?|work|selected work|portfolio|case stud(?:y|ies)|things i(?:'ve| have)? (?:built|made)|what i(?:'ve| have)? (?:built|made)|apps?|builds?)\b/i;
const ROLE_WORDS = /\b(?:developer|engineer|programmer|designer|student|intern|software|firmware|embedded|data (?:scientist|analyst)|analyst|full[- ]?stack|front[- ]?end|back[- ]?end|researcher|maker|computer science|computer engineering|electrical engineering)\b/i;
const OPEN_TO_WORK = /\b(?:open to|available for|seeking|looking for|actively looking|currently looking)\b[^.]{0,50}\b(?:work|opportunit|roles?|intern|internships?|jobs?|positions?|hire|hiring)\b|\bhire me\b/i;
const RESUME = /\b(?:r[ée]sum[ée]|cv|curriculum vitae)\b/i;
const LIVE = /\b(?:live|demo|visit|view (?:site|app|project|it)|try it|launch|deployed|website|open app)\b/i;
const RESULT = /\b\d+(?:[.,]\d+)?\s?(?:%|x\b|ms\b|users?\b|downloads?\b|stars?\b|visitors?\b|installs?\b|customers?\b|students?\b|fps\b|req(?:uests)?\/s\b)|\b(?:cut|reduced|improved|increased|saved|grew|sped up|boosted)\b[^.]{0,50}\d/i;
const FIRST_PERSON = /\b(?:i|we)\s+(?:built|wrote|designed|developed|implemented|created|led|made|shipped|ported|debugged|architected|trained|deployed)\b|\bmy (?:role|contribution)\b/i;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;
const YEAR = /\b(20\d{2})\b/g;

let tools = null;
/**
 * The tools a developer portfolio would name, as patterns: the skills list up to where mechanical engineering starts (languages, web, cloud, security,
 * testing, AI and data, GIS, embedded and electronics, chips, robotics). The list is in that order (skills.js), and a placeholder (0) has no pattern.
 */
const toolPatterns = () => (tools ??= Object.values(SKILLS).slice(0, Object.keys(SKILLS).indexOf("CAD")).filter(Boolean));

/** The projects a page lists: the headings under a "Projects" (or "Work") heading, and failing that its distinct repository links. */
export function projectsOf(page, links = page.links.map((l) => ({ ...l, kind: kindOf(l.href) }))) {
  const hs = page.headings ?? [];
  const items = [];
  hs.forEach((h, i) => {
    if (!PROJECTS_HEADING.test(h.text) || h.text.split(/\s+/).length > 5) return;
    for (let j = i + 1; j < hs.length && hs[j].level > h.level; j++) items.push(hs[j]);
  });
  const repos = [...new Set(links.filter((l) => l.kind === "repo").map((l) => l.href.replace(/\/+$/, "").toLowerCase()))];
  return { items, count: Math.max(items.length, repos.length), repos };
}

/** Facts one page states, from its text, headings and links: what the checks read. now: the date, for whether the page looks abandoned. */
export function factsOf(page, now = new Date()) {
  const links = page.links.map((l) => ({ ...l, kind: kindOf(l.href) }));
  const text = [page.text ?? "", page.description ?? "", ...(page.headings ?? []).map((h) => h.text)].join("\n");
  const top = [...(page.headings ?? []).slice(0, 3).map((h) => h.text), page.description ?? "", (page.text ?? "").slice(0, 400)].join("\n");
  const projects = projectsOf(page, links);
  const years = [...text.matchAll(YEAR)].map((m) => +m[1]).filter((y) => y <= now.getFullYear() + 1);
  const named = new Set();
  toolPatterns().forEach((re, i) => { if (re.test(text)) named.add(i); });
  const live = links.filter((l) => l.kind === "other" && LIVE.test(l.text) && !SOCIAL.test(safeHost(l.href)));
  return {
    links, projects, live, tools: named,
    says: ROLE_WORDS.test(top), open: OPEN_TO_WORK.test(text), result: RESULT.test(text), mine: FIRST_PERSON.test(text),
    email: links.some((l) => l.href.startsWith("mailto:")) || EMAIL.test(text),
    resume: links.some((l) => RESUME.test(l.text) || (/\.pdf(?:$|[?#])/i.test(l.href) && RESUME.test(l.href))),
    github: links.some((l) => l.kind === "repo" || l.kind === "profile"), linkedin: links.some((l) => /linkedin\.com\/(?:in|pub)\//i.test(l.href)),
    latest: years.length ? Math.max(...years) : null,
  };
}
const safeHost = (href) => { try { return new URL(href).hostname; } catch { return ""; } };

// ---------------------------------------------------------------- one page

/**
 * page: { url, title, lang, viewport, description, robots, words, scripts, height, text, headings: [{ level, text, rect }],
 *         links: [{ text, href, rect }], images: [{ alt, rect }] }   rect in px on a 1920 wide render. words: what the HTML said before scripts ran.
 * options: { seconds: 1 | 3 | 7, grid: a density from attention.js (position only when omitted), now: a Date }
 * Returns what this page shows the first seconds (groups, visibility, margin) and what it breaks of the page standards.
 */
export function review(page, { seconds = 7, grid = positionDensity(seconds), now = new Date() } = {}) {
  const f = factsOf(page, now), links = f.links;
  const h1 = page.headings.find((h) => h.level === 1) ?? page.headings.find((h) => h.level <= 2);
  const groups = {
    who: { label: "Your name and what you do", elements: h1 ? [h1.rect] : [], sourceId: "nng" },
    work: { label: "Your work", elements: [...links.filter((l) => l.kind === "repo" || l.kind === "profile").map((l) => l.rect), ...f.live.map((l) => l.rect), ...f.projects.items.map((h) => h.rect)], sourceId: "marlow" },
    contact: { label: "A way to reach you", elements: links.filter((l) => l.kind === "contact").map((l) => l.rect), sourceId: "nng" },
  };
  const seen = Object.fromEntries(Object.entries(groups).map(([k, g]) => [k, { ...g, found: g.elements.length, ...(g.elements.length ? placed(g.elements, grid, seconds) : { reach: 0, best: 0, placement: 0, low: 0, high: 0 }) }]));
  const n = Object.keys(seen).length;
  const visibility = Object.values(seen).reduce((a, g) => a + g.placement, 0) / n;
  const margin = Object.values(seen).reduce((a, g) => a + (g.high - g.low) / 2, 0) / n;

  const generic = links.filter((l) => GENERIC.has(l.text.trim().toLowerCase().replace(/[.!…]+$/, "")));
  const noAlt = page.images.filter((i) => i.alt == null);
  const standards = [
    { id: "title", ok: !!page.title.trim(), label: page.title.trim() ? "The page has a title" : "The page has no title", fix: "Add a <title> that says who you are and what you do.", source: SOURCES.title, base: common("title"), also: SOURCES.almanac },
    { id: "description", ok: !!page.description.trim(), label: page.description.trim() ? "The page has a meta description" : "The page has no meta description", fix: "Add <meta name=\"description\" content=\"…\">. Search results show it.", source: SOURCES.description, base: common("description"), also: SOURCES.almanac },
    { id: "lang", ok: !!page.lang.trim(), label: page.lang.trim() ? "The page says what language it is in" : "The page does not say what language it is in", fix: "Add lang=\"en\" to the <html> tag.", source: SOURCES.lang, base: common("lang"), also: SOURCES.almanac },
    { id: "alt", ok: !noAlt.length, label: noAlt.length ? `${noAlt.length} of ${page.images.length} images have no text alternative` : "Every image has a text alternative", fix: "Give each image alt text, or alt=\"\" if it is only decoration.", source: SOURCES.alt, base: common("alt"), also: SOURCES.almanac, n: noAlt.length, applies: page.images.length > 0 },
    { id: "links", ok: !generic.length, label: generic.length ? `${generic.length} links say only “${[...new Set(generic.map((l) => l.text.trim()))].slice(0, 3).join("”, “")}”` : "Links say where they go", fix: "Name the place: “Rover firmware on GitHub”, not “here” or “learn more”.", source: SOURCES.links, base: common("links"), also: SOURCES.almanac, n: generic.length },
    { id: "crawl", ok: !/noindex/i.test(page.robots), label: /noindex/i.test(page.robots) ? "The page asks search engines not to list it" : "Search engines may list the page", fix: "Remove noindex, or searching your name will not find it.", source: SOURCES.crawl, base: common("crawl"), also: SOURCES.almanac },
  ].filter((c) => c.applies !== false);

  return {
    seconds, groups: seen, standards, margin, visibility, facts: f, url: page.url ?? null,
    viewport: /width=/i.test(page.viewport ?? ""), nojs: page.words != null && page.words < 40 && page.scripts > 0, rawKnown: page.words != null,
  };
}

// ---------------------------------------------------------------- the whole site

const share = (cs) => (cs.length ? cs.reduce((a, c) => a + (c.partial ?? (c.ok ? 1 : 0)), 0) / cs.length : null);
const pagesText = (list) => (list.length ? `on ${list.slice(0, 3).join(", ")}${list.length > 3 ? ` and ${list.length - 3} more` : ""}` : "");

/**
 * pages: the page objects of review(), the home page first. options: { seconds, grids (one density per page, position only where missing), posting, now, links }.
 * links: how the links were checked, { [url]: "ok" | "broken" | "unknown" }, or null when they were not (the check is then left out).
 * Returns { home: review of the home page, reviews, categories: { projects, reach, reliability }, parts, role, nojs, margin }.
 */
export function assess(pages, { seconds = 7, grids = [], posting = null, now = new Date(), links = null } = {}) {
  const reviews = pages.map((p, i) => review(p, { seconds, now, ...(grids[i] ? { grid: grids[i] } : {}) }));
  const home = reviews[0], facts = reviews.map((r) => r.facts);
  const any = (f) => facts.some(f), toolCount = new Set(facts.flatMap((f) => [...f.tools])).size;
  const projectCount = Math.max(...facts.map((f) => f.projects.count)), repos = new Set(facts.flatMap((f) => f.projects.repos)).size;
  const live = new Set(facts.flatMap((f) => f.live.map((l) => l.href))).size;
  const latest = facts.map((f) => f.latest).filter((y) => y != null);

  const projects = [
    { id: "count", ok: projectCount >= 3, partial: Math.min(1, projectCount / 3), label: projectCount ? `${projectCount} ${projectCount === 1 ? "project" : "projects"} shown` : "No projects shown", fix: "Show three or more projects, the best first. Reviewers open the one nearest the role, and few look past three.", base: "39% of 72 developer homepages show a project, 29% show three or more", source: SOURCES.audit, also: SOURCES.uxfolio },
    { id: "code", ok: repos > 0, label: repos ? `${repos} ${repos === 1 ? "link goes" : "links go"} to a repository` : "No link goes to a repository", fix: "Link each project to its code. Employers said they read the code of the project you worked on most.", source: SOURCES.marlow },
    { id: "live", ok: live > 0, label: live ? "A project can be opened live" : "No project has a live link", fix: "Add a link that opens something: a deployed app, a demo or a video. Of the portfolios that showed projects, 10 of 28 described work the visitor could not open.", base: "18 of 28 homepages with projects link to a live site or code", source: SOURCES.audit },
    { id: "tools", ok: toolCount >= 3, partial: Math.min(1, toolCount / 3), label: `${toolCount} tools or technologies named`, fix: "Name the languages and tools each project used. Employers read a project's description and what it was built with.", source: SOURCES.marlow },
    { id: "result", ok: any((f) => f.result), label: any((f) => f.result) ? "A result is stated with a number" : "No result is stated with a number", fix: "Add one measured outcome per project: users, load time, tests passing, time saved.", base: "12% of 72 developer homepages state a result with a number", source: SOURCES.audit },
    { id: "mine", ok: any((f) => f.mine), label: any((f) => f.mine) ? "It says what you did yourself" : "It never says what you did yourself", fix: "Say which part was yours: “I wrote the motor driver”, not “the rover has a motor driver”. Hiring managers asked for your role and your decisions.", source: SOURCES.uxfolio },
  ];

  const reach_ = [
    { id: "says", ok: any((f) => f.says), label: any((f) => f.says) ? "It says what you do near the top" : "It does not say what you do near the top", fix: "Put your field in the headline: “Computer engineering student building firmware”.", base: "86% of 72 developer homepages do", source: SOURCES.audit },
    { id: "email", ok: any((f) => f.email), label: any((f) => f.email) ? "An email address or a mail link is there" : "No email address", fix: "Show an email address as text or a mail link. Social-only contact asks a recruiter to have the right account.", base: "50% of 72 developer homepages give an email or a form", source: SOURCES.audit },
    { id: "resume", ok: any((f) => f.resume), label: any((f) => f.resume) ? "A resume or CV is linked" : "No resume or CV is linked", fix: "Link your resume as a PDF. For developers the resume is read first, and the site second.", base: "29% of 72 developer homepages link a CV", source: SOURCES.profy, also: SOURCES.audit },
    { id: "profiles", ok: any((f) => f.github) && any((f) => f.linkedin), label: `${any((f) => f.github) ? "GitHub" : "No GitHub"} and ${any((f) => f.linkedin) ? "LinkedIn" : "no LinkedIn"} ${any((f) => f.github) && any((f) => f.linkedin) ? "are linked" : "link"}`, fix: "Link your GitHub profile and LinkedIn so they can see recent activity and your history.", source: SOURCES.marlow },
    ...(latest.length ? [{ id: "fresh", ok: Math.max(...latest) > now.getFullYear() - 3, label: `The newest year on the site is ${Math.max(...latest)}`, fix: "Update the year, the latest project or the footer. A site that last showed 2023 or earlier looks abandoned.", base: "22% of 72 developer homepages last showed 2023 or earlier", source: SOURCES.audit }] : []),
  ];
  // Not scored: whether to say you are looking is the visitor's choice, and no study says what it changes.
  const advice = [{ id: "open", ok: any((f) => f.open), advisory: true, label: any((f) => f.open) ? "It says you are open to work" : "It does not say you are open to work", fix: "If you are applying, one line saying so answers a recruiter's first question.", base: "12% of 72 developer homepages say it", source: SOURCES.audit }];

  const standardIds = [...new Set(reviews.flatMap((r) => r.standards.map((c) => c.id)))];
  const standards = standardIds.map((id) => {
    const per = reviews.map((r) => ({ r, c: r.standards.find((x) => x.id === id) })).filter((x) => x.c);
    const fails = per.filter((x) => !x.c.ok), first = per[0].c;
    return { ...first, ok: !fails.length, partial: 1 - fails.length / per.length, label: fails.length ? fails[0].c.label : first.label, where: reviews.length > 1 ? pagesText(fails.map((x) => pathOf(x.r.url))) : "" };
  });
  const noScripts = reviews.slice(0, 1).map((r) => r.nojs);
  const reliability = [
    ...(links ? [(() => {
      const bad = Object.entries(links).filter(([, s]) => s === "broken").map(([u]) => u), checked = Object.values(links).filter((s) => s !== "unknown").length;
      return { id: "linksWork", ok: !bad.length, label: bad.length ? `${bad.length} of ${checked} checked links are broken` : checked ? `All ${checked} checked links open` : "No link could be checked", fix: `Fix or remove: ${bad.slice(0, 3).join(", ")}${bad.length > 3 ? ` and ${bad.length - 3} more` : ""}. Three in four reviewers stop at a broken link.`, base: "75% of 100+ hiring decision-makers stop at a broken link (design portfolios)", source: SOURCES.uxfolio, also: SOURCES.profy, n: bad.length, applies: checked > 0 };
    })()] : []),
    { id: "noscript", ok: !noScripts[0], applies: home.rawKnown, label: noScripts[0] ? "The page is almost empty until its scripts run" : "The page has text before any script runs", fix: "Make the page show its text without scripts. Link previews, crawlers and some assistants see only that. 13 of 100 developer portfolios showed nothing without scripts.", base: "13 of 100 developer portfolios showed no content without scripts", source: SOURCES.audit },
    { id: "viewport", ok: reviews.every((r) => r.viewport), label: reviews.every((r) => r.viewport) ? "The pages are set up for phones" : "A page is not set up for phones", fix: "Add <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">. Design hiring managers often open portfolios on a phone (UXfolio 2026).", base: common("viewport"), source: SOURCES.viewport, also: SOURCES.almanac },
    ...standards,
  ].filter((c) => c.applies !== false);

  const role = posting ? textFit(pages.flatMap((p) => [p.title, p.description, p.text ?? "", ...p.headings.map((h) => h.text), ...p.links.map((l) => l.text)]).join("\n"), posting, [pages[0].title, pages[0].description, ...pages[0].headings.slice(0, 4).map((h) => h.text)].join("\n")) : null;
  return {
    seconds, home, reviews, margin: home.margin, role, nojs: home.nojs, pages: pages.length,
    categories: { projects, reach: reach_, reliability, advice },
    parts: { first: home.visibility, projects: share(projects), reach: share(reach_), reliability: share(reliability), role: role ? roleScore(role) : null },
  };
}
const pathOf = (u) => { try { return new URL(u).pathname || "/"; } catch { return u ?? "this page"; } };

const FIRST_FIX = {
  who: ["Your name and what you do is hard to find in the first seconds", "Make your name and what you do the biggest thing at the top left of the first screen."],
  work: ["Your work is not where a viewer looks in the first seconds", "Put a project, or a link to its code, on the first screen. Only 39% of developer homepages show any project."],
  contact: ["A way to reach you is not where a viewer looks in the first seconds", "Put an email link near the top, in text."],
};
/**
 * The few things most worth fixing, most valuable first: each failing check weighed by how much of its score it holds (the usual weights, split over the
 * checks of its category) and how far from passing it is, plus the parts of the first seconds that are badly placed. Reliability counts for less because
 * it only holds the score back. Returns [{ id, cat, label, fix, base?, source? }].
 */
export function topFixes(a, n = 4) {
  const w = WEIGHTS["the usual"], weight = { projects: w.fit.projects, reach: w.fit.reach, reliability: w.polish.reliability };
  const items = [];
  for (const cat of ["projects", "reach", "reliability"]) {
    const cs = a.categories[cat];
    for (const c of cs) if (!c.ok && !c.advisory) items.push({ ...c, cat, loss: (weight[cat] / cs.length) * (1 - (c.partial ?? 0)) });
  }
  for (const [k, g] of Object.entries(a.home.groups)) if (g.placement < 0.5) items.push({ id: `first-${k}`, cat: "first", label: g.found ? FIRST_FIX[k][0] : `${g.label}: not found on the home page`, fix: FIRST_FIX[k][1], source: SOURCES.nng, loss: (w.fit.first / 3) * (1 - g.placement) });
  return items.sort((x, y) => y.loss - x.loss).slice(0, n).map(({ loss, ...rest }) => rest);
}

// first, projects, reach and the posting say how well it does what a portfolio is for; reliability can only hold that back. How much each counts is a
// judgement nobody has tested against interviews or offers, so the range is the lowest and highest result under these sets.
export const WEIGHTS = {
  "the usual": { fit: { first: 0.3, projects: 0.4, reach: 0.3, role: 0.5 }, polish: { reliability: 0.3 } },
  "the first seconds matter most": { fit: { first: 0.6, projects: 0.25, reach: 0.15, role: 0.3 }, polish: { reliability: 0.3 } },
  "the projects matter most": { fit: { first: 0.15, projects: 0.65, reach: 0.2, role: 0.3 }, polish: { reliability: 0.3 } },
  "being reachable matters most": { fit: { first: 0.25, projects: 0.3, reach: 0.45, role: 0.3 }, polish: { reliability: 0.3 } },
  "a working site matters most": { fit: { first: 0.3, projects: 0.4, reach: 0.3, role: 0.5 }, polish: { reliability: 0.5 } },
  "polish hardly matters": { fit: { first: 0.3, projects: 0.4, reach: 0.3, role: 0.5 }, polish: { reliability: 0.1 } },
  "matching the posting matters most": { fit: { first: 0.2, projects: 0.2, reach: 0.1, role: 1 }, polish: { reliability: 0.3 } },
};
/** error: the typical error of the first-seconds estimate (reachError), so the range covers it too. */
export const overall = (parts, error = {}) => blend(parts, WEIGHTS, error);

/** Whole-visit shares for a few named things on the page, from NN/g's depth and left/right figures. */
export function visit(page, pick) {
  return pick.map(({ label, rect }) => ({ label, share: visitShare(rect, Math.max(page.height, SCREEN.height)) }));
}

/**
 * The skim score: of the things a visitor should get from a portfolio, how many are on screen within the time a hiring manager typically spends, taking the
 * home page only (anything a visitor must click to find is counted as not seen). The things: the name, a way to reach you, a resume link, a link to code or
 * something live, and the first three projects. "On screen" is not read, and the viewer is a model: the page is scrolled at the speeds people scrolled
 * Google results pages while shopping (AdSERP; attention.js has the data and what is wrong with using it for portfolios). score is for the viewer at the
 * median speed, low for the one at the 10th percentile (slow), high for the 90th (fast). Each item has the seconds until it is on screen at those speeds.
 * seconds: 55, the average of 16 hiring managers over 243 portfolio applications (Presentum); under 50 s a decision in the same kind of study (Vasilev).
 */
export const SKIM_SECONDS = 55;
/** The path of the first other page read that has this thing (a click away from the home page, so not counted in the skim), or null. */
function elsewhere(a, id) {
  const has = (r) => {
    const f = r.facts, n = id.startsWith("project") ? +id.slice(7) : 0;
    if (id === "who") return r.groups.who.elements.length > 0;
    if (id === "contact") return r.groups.contact.elements.length > 0;
    if (id === "resume") return f.resume;
    if (id === "code") return f.links.some((l) => l.kind === "repo") || f.live.length > 0;
    return f.projects.items.length >= n;
  };
  const r = a.reviews.slice(1).find(has);
  try { return r?.url ? new URL(r.url).pathname : r ? "another page" : null; } catch { return r ? "another page" : null; }
}
export function skim(a, { seconds = SKIM_SECONDS } = {}) {
  const f = a.reviews[0].facts, g = a.home.groups, top = (rects) => (rects.length ? Math.min(...rects.map((r) => r[3])) : null);
  const items = [
    { id: "who", label: "Your name", y: top(g.who.elements) },
    { id: "contact", label: "A way to reach you", y: top(g.contact.elements) },
    { id: "resume", label: "A resume link", y: top(f.links.filter((l) => RESUME.test(l.text) || (/\.pdf(?:$|[?#])/i.test(l.href) && RESUME.test(l.href))).map((l) => l.rect)) },
    { id: "code", label: "A link to code or something live", y: top([...f.links.filter((l) => l.kind === "repo").map((l) => l.rect), ...f.live.map((l) => l.rect)]) },
    ...[0, 1, 2].map((i) => ({ id: `project${i + 1}`, label: `Project ${i + 1}${f.projects.items[i] ? `: ${f.projects.items[i].text.slice(0, 40)}` : ""}`, y: f.projects.items[i]?.rect[3] ?? null })),
  ].map((it) => {
    const at = (q) => (it.y == null ? null : secondsToReach(it.y, q));
    return { ...it, slow: at(0.1), typical: at(0.5), fast: at(0.9), elsewhere: it.y == null ? elsewhere(a, it.id) : null };
  });
  const within = (key) => items.filter((it) => it[key] != null && it[key] <= seconds).length / items.length;
  return { seconds, items, score: within("typical"), low: within("slow"), high: within("fast") };
}

export { density, reachError };
