// Reads one job posting for the reviewer: from text the visitor pasted, or from a link. An AI model (Cloudflare Workers AI) picks the skills,
// degrees and field out of the text; the answer is then checked against the text, so a skill the model made up is dropped.
//
// Pasted text and a posting's text are sent to Workers AI and nowhere else, and nothing is stored. Links are read from the employer's own
// job board where it has a public JSON feed (Greenhouse, Lever, Ashby, Workday), else from the page's JobPosting data or its text.
// The hosts those feeds are read from are fixed by the patterns below, so a link cannot make this fetch an address of its own choosing,
// and any other link goes through the same checks as /api/page (pagefetch.js).

import { fetchPage } from "./pagefetch.js";
import { ELIGIBILITY, MAJORS } from "./site/reviewer/majors.js";
import { SKILLS, skillFind } from "./site/reviewer/skills.js";
import { FIELDS, termsOf } from "./site/reviewer/target.js";

export const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const MIN = 200, MAX_IN = 60_000, MAX_AI = 14_000, TIMEOUT = 8000;
const AGENT = { "User-Agent": "internship-index-reviewer/1.0 (+https://github.com/kalebtkim/internships)", Accept: "application/json" };

// ------------------------------------------------------------------ text

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "-", mdash: "-", rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', bull: "•", hellip: "..." };
const decode = (s) => s.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi, (m, d, h, n) => {
  if (n) return ENTITIES[n.toLowerCase()] ?? m;
  const code = d ? +d : parseInt(h, 16);
  return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
});

/** HTML as the text a reader sees: no scripts or styles, lists as lines, other tags gone. */
export function htmlToText(html) {
  return decode(String(html)
    .replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<li\b[^>]*>/gi, "\n- ").replace(/<\/(?:p|div|h[1-6]|ul|ol|tr|section|article|header|footer)>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " "))
    .replace(/[ \t\f\v\u00a0]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
/** Greenhouse sends its HTML escaped (&lt;p&gt;), so it is unescaped first. */
const fromEscapedHtml = (s) => htmlToText(/<[a-z]/i.test(s) ? s : decode(s));

// ------------------------------------------------------------------ links

async function json(get, url) {
  let r;
  try { r = await get(url, { headers: AGENT, signal: AbortSignal.timeout(TIMEOUT), redirect: "error" }); } catch { return null; }
  if (!r.ok) return null;
  try { return await r.json(); } catch { return null; }
}

/** Employers' boards that publish a posting as JSON. Each returns { title, company, text } or null. The fetched address is built from fixed hosts and matched parts only. */
export const BOARDS = [
  {   // boards.greenhouse.io/acme/jobs/123 and job-boards.greenhouse.io/acme/jobs/123
    match: (u) => /^(?:job-)?boards(?:\.eu)?\.greenhouse\.io$/.test(u.hostname) && /^\/([\w-]+)\/jobs\/(\d+)/.exec(u.pathname),
    async read(m, get) {
      const j = await json(get, `https://boards-api.greenhouse.io/v1/boards/${m[1]}/jobs/${m[2]}`);
      return j?.content ? { title: j.title, company: j.company_name || m[1], text: fromEscapedHtml(j.content) } : null;
    },
  },
  {   // jobs.lever.co/acme/<uuid>
    match: (u) => /^jobs(?:\.eu)?\.lever\.co$/.test(u.hostname) && /^\/([\w-]+)\/([\da-f-]{36})/i.exec(u.pathname),
    async read(m, get, u) {
      const j = await json(get, `https://api.${u.hostname.includes(".eu.") ? "eu." : ""}lever.co/v0/postings/${m[1]}/${m[2]}`);
      if (!j?.text) return null;
      const lists = (j.lists ?? []).map((l) => `${l.text}\n${htmlToText(l.content ?? "")}`).join("\n\n");
      return { title: j.text, company: m[1], text: [j.descriptionPlain ?? htmlToText(j.description ?? ""), lists, j.additionalPlain ?? ""].filter(Boolean).join("\n\n") };
    },
  },
  {   // jobs.ashbyhq.com/acme/<uuid>
    match: (u) => u.hostname === "jobs.ashbyhq.com" && /^\/([\w.-]+)\/([\da-f-]{36})/i.exec(u.pathname),
    async read(m, get) {
      const j = await json(get, `https://api.ashbyhq.com/posting-api/job-board/${m[1]}`), job = j?.jobs?.find((x) => x.id === m[2]);
      return job ? { title: job.title, company: m[1], text: job.descriptionPlain ?? htmlToText(job.descriptionHtml ?? "") } : null;
    },
  },
  {   // acme.wd5.myworkdayjobs.com/en-US/Careers/job/Austin-TX/Software-Intern_R123
    match: (u) => /^([\w-]+)\.wd\d+\.myworkdayjobs\.com$/.test(u.hostname) && /^(?:\/[a-z]{2}-[A-Z]{2})?\/([\w-]+)\/job\/([^?#]+)/.exec(u.pathname),
    async read(m, get, u) {
      const tenant = u.hostname.split(".")[0];
      const j = await json(get, `https://${u.hostname}/wday/cxs/${tenant}/${m[1]}/job/${m[2].split("/").map(encodeURIComponent).join("/")}`), info = j?.jobPostingInfo;
      return info?.jobDescription ? { title: info.title, company: tenant, text: htmlToText(info.jobDescription) } : null;
    },
  },
];

/** The JobPosting in a page's structured data, as { title, company, text }, or null. */
export function jobPostingIn(html) {
  for (const [, body] of String(html).matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    try { data = JSON.parse(body.trim()); } catch { continue; }
    const stack = [data];
    while (stack.length) {
      const node = stack.pop();
      if (Array.isArray(node)) { stack.push(...node); continue; }
      if (!node || typeof node !== "object") continue;
      if (node["@graph"]) stack.push(node["@graph"]);
      const type = [node["@type"]].flat();
      if (type.includes("JobPosting") && node.description) {
        const org = node.hiringOrganization;
        return { title: String(node.title ?? ""), company: String(typeof org === "string" ? org : org?.name ?? ""), text: fromEscapedHtml(String(node.description)) };
      }
    }
  }
  return null;
}

/** { title, company, text, url } for a link, or { error }. */
export async function readLink(href, get = fetch) {
  let u;
  try { u = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(href) ? href : `https://${href}`); } catch { return { error: "That does not look like a link to a job posting." }; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return { error: "That does not look like a link to a job posting." };
  for (const board of BOARDS) {
    const m = board.match(u);
    if (!m) continue;
    const found = await board.read(m, get, u);
    if (found?.text) return { ...found, url: u.href };
  }
  const page = await fetchPage(u.href, get);
  if (page.error) return { error: `${page.error} Paste the posting's text instead.` };
  const ld = jobPostingIn(page.html);
  if (ld?.text) return { ...ld, url: page.url };
  const text = htmlToText(page.html);
  // A page that only fills in its text with scripts (most job sites) gives almost nothing here.
  return text.length >= 800 ? { title: "", company: "", text, url: page.url } : { error: "That page does not show the posting without running scripts. Paste the posting's text instead." };
}

// ------------------------------------------------------------------ the model

const SKILL_NAMES = Object.keys(SKILLS), MAJOR_NAMES = Object.keys(MAJORS);

const SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    company: { type: "string" },
    level: { type: "string", enum: ["internship", "full-time"] },
    field: { type: "string" },
    group: { type: "string", enum: FIELDS },
    titleTerms: { type: "array", items: { type: "string" } },
    required: { type: "array", items: { type: "string" } },
    preferred: { type: "array", items: { type: "string" } },
    majors: { type: "array", items: { type: "string" } },
  },
  required: ["title", "level", "field", "group", "titleTerms", "required", "preferred", "majors"],
};

const SYSTEM = `You read one job posting and list what it asks for. Answer with JSON only.
- title, company: as written. level: "internship" for an internship, co-op or summer program, else "full-time".
- field: two to four words for the kind of work ("embedded software", "data analysis", "mechanical design").
- group: the one of these that the job belongs to: ${FIELDS.join("; ")}.
- titleTerms: three to eight lower case words or short phrases that a job or project in this field would carry in its title ("embedded", "firmware", "rtos"). Not words that only say level, like "intern" or "engineer".
- required: skills, tools, languages and methods the posting says are required, minimum or must-have. preferred: those it calls preferred, a plus, nice to have or bonus.
- Name a skill with one of these names when one fits, written exactly as listed; otherwise use its common name (two words at most): ${SKILL_NAMES.join("; ")}.
- Only skills the text names or plainly means. Leave out soft skills, years of experience, degrees and benefits. At most 25 required and 15 preferred.
- majors: the degree fields the posting names, each written exactly as one of: ${MAJOR_NAMES.join("; ")}. None if it names no field.`;

const clean = (s, max = 60) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const unique = (xs) => [...new Map(xs.map((x) => [x.toLowerCase(), x])).values()];

/**
 * The model's answer as a posting, with what the text does not support taken out. A skill stays only if the text names it (its pattern for
 * a listed skill, else the words themselves); a required skill that is also preferred counts as required; eligibility comes from the text.
 */
export function verify(answer, text, source, url) {
  const strings = (xs, max) => unique((Array.isArray(xs) ? xs : []).map((x) => clean(x)).filter(Boolean)).slice(0, max);
  // The skill's own pattern is strict (it is also what reads a resume), so a posting that writes "C and an RTOS" would fail it; the words as written pass too.
  const literal = (n) => new RegExp(`(?<![\\w+#])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w+#])`, n.length <= 2 ? "" : "i");
  const named = (n) => skillFind(n).test(text) || literal(n).test(text);
  const required = strings(answer?.required, 25).filter(named), taken = new Set(required.map((n) => n.toLowerCase()));
  const preferred = strings(answer?.preferred, 15).filter((n) => !taken.has(n.toLowerCase()) && named(n));
  const title = clean(answer?.title, 120);
  return {
    title, company: clean(answer?.company, 80), level: answer?.level === "internship" ? "internship" : "full-time", field: clean(answer?.field, 60),
    group: FIELDS.includes(answer?.group) ? answer.group : "",
    titleTerms: unique([...strings(answer?.titleTerms, 8).map((t) => t.toLowerCase()), ...termsOf(title)]).slice(0, 12),
    required, preferred,
    majors: strings(answer?.majors, 8).filter((m) => MAJORS[m]?.test(text)),
    citizen: ELIGIBILITY.citizenship.test(text), clearance: ELIGIBILITY.clearance.test(text),
    source, ...(url && { url }), chars: text.length,
  };
}

/** Asks the model. `ai` is the Workers AI binding, or a stand-in with run(model, input). null if it fails or says nothing usable. */
async function ask(ai, text) {
  let out;
  try {
    out = await ai.run(MODEL, { messages: [{ role: "system", content: SYSTEM }, { role: "user", content: text.slice(0, MAX_AI) }], response_format: { type: "json_schema", json_schema: SCHEMA }, max_tokens: 1200, temperature: 0 });
  } catch { return null; }
  const answer = out?.response ?? out;
  if (typeof answer === "string") { try { return JSON.parse(answer); } catch { return null; } }
  return answer && typeof answer === "object" ? answer : null;
}

/**
 * body: { text } pasted, or { url } a link (a pasted text that is only a link counts as one). Returns a posting, or { error } in words fit to show.
 * get is fetch, or a stand-in.
 */
export async function readPosting(body, ai, get = fetch) {
  const given = String(body?.text ?? "").trim(), link = String(body?.url ?? "").trim() || (/^https?:\/\/\S+$/i.test(given) ? given : "");
  let read, source;
  if (link) {
    read = await readLink(link, get); source = "link";
    if (read.error) return read;
  } else { read = { text: given }; source = "paste"; }
  const text = read.text.slice(0, MAX_IN);
  if (text.length < MIN) return { error: "That is too short to be a job posting. Paste the whole description." };
  const answer = await ask(ai, text);
  if (!answer) return { error: "The posting could not be read just now. Try again in a moment." };
  const posting = verify(answer, text, source, read.url);
  // A board's own title and company are better than the model's guess.
  if (read.title) posting.title = clean(read.title, 120);
  if (read.company && !posting.company) posting.company = clean(read.company, 80);
  if (!posting.required.length && !posting.preferred.length) return { error: "No skills were found in that text. Make sure it is the whole posting, including the requirements." };
  return posting;
}
