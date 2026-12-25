// Which other pages of a portfolio to open after its home page. No page code here, so it can be tested.
//
// A portfolio's work is often on a page of its own, and the resume, the about page and the contact details on others, so judging the home page alone
// would call a good site empty. This takes the links the home page shows and picks up to four pages of the same site worth reading, one of each kind
// first: projects, about, resume or contact, writing. Only pages on the same host (www. ignored) are chosen; files, other sites, mail links and
// addresses with only a #fragment are not. Which pages are read is the visitor's own site, so nothing here follows a link to anywhere else.

const FILE = /\.(?:pdf|png|jpe?g|gif|webp|svg|ico|zip|mp4|mov|webm|mp3|css|js|json|xml|txt|docx?|pptx?)$/i;
const KINDS = [
  ["projects", /project|work|portfolio|case[- ]?stud|\bapps?\b|builds?|\blab\b|showcase/i, 5],
  ["about", /\babout\b|\bbio\b|who i am|\bme\b/i, 4],
  ["contact", /contact|hire|reach|get in touch/i, 3],
  ["resume", /r[ée]sum[ée]|\bcv\b/i, 3],
  ["writing", /\bblog\b|writing|posts?\b|articles?|notes/i, 2],
];

const host = (u) => u.hostname.replace(/^www\./i, "").toLowerCase();

/** The page's address without its fragment, query and trailing slash, or null if it is not an http(s) address. */
function normal(href, base) {
  let u;
  try { u = new URL(href, base); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  u.hash = ""; u.search = "";
  if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, "");
  return u;
}

/**
 * home: the home page's address. links: [{ text, href, rect }] as read.js gives them. Returns [{ url, label, kind }], at most `max`, the likeliest first.
 */
export function pickPages(home, links, max = 4) {
  const base = normal(home, home);
  if (!base) return [];
  const key = (u) => host(u) + u.pathname, seen = new Set([key(base)]), found = [];
  for (const l of links) {
    const u = normal(l.href, base);
    if (!u || host(u) !== host(base) || FILE.test(u.pathname) || seen.has(key(u))) continue;
    seen.add(key(u));
    const words = `${l.text} ${decodeURIComponent(u.pathname).replace(/[-_/]+/g, " ")}`;
    const hit = KINDS.find(([, re]) => re.test(words));
    const nav = (l.rect?.[1] ?? 9999) < 300;
    found.push({ url: u.href, label: l.text.trim().slice(0, 40) || u.pathname, kind: hit ? hit[0] : "other", score: hit ? hit[2] : nav ? 1 : 0 });
  }
  const chosen = [], taken = new Set();
  for (const p of found.filter((x) => x.score > 0).sort((a, b) => b.score - a.score)) {
    if (chosen.length >= max) break;
    if (p.kind !== "other" && taken.has(p.kind)) continue;
    taken.add(p.kind); chosen.push(p);
  }
  return chosen.map(({ url, label, kind }) => ({ url, label, kind }));
}
