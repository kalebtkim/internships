// Reviews a GitHub profile from GitHub's public API. No page code here, so it can be tested: `get` is fetch, or a stand-in.
//
// What it checks comes from what employers said they trust on GitHub (Marlow & Dabbish, CSCW 2013, 13 interviews, 7 employers):
// work you own, recent activity, and contributions other projects accepted. Stars, followers and forks are shown and not scored,
// because those employers did not trust them. Repository health is GitHub's own measure. research/reviewer/SOURCES.md has the sources.

import { blend } from "./blend.js";
import { roleScore, textFit } from "./target.js";

const API = "https://api.github.com", RAW = "https://raw.githubusercontent.com";
const NAME = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;   // GitHub's rule for a username

export const SOURCES = {
  marlow: { name: "Marlow & Dabbish 2013, 13 interviews, 7 employers", url: "https://www.cs.cmu.edu/~xia/resources/Documents/Marlow-cscw13.pdf" },
  health: { name: "GitHub community profile", url: "https://docs.github.com/en/rest/metrics/community" },
  readme: { name: "GitHub: managing your profile README", url: "https://docs.github.com/en/account-and-profile/how-tos/profile-customization/managing-your-profile-readme" },
  events: { name: "GitHub REST: events (300 events, 30 days)", url: "https://docs.github.com/en/rest/activity/events" },
};

/** A github.com address, @name or a bare username gives { kind: "github", user }; any other address gives { kind: "site", url }. */
export function parseTarget(input) {
  const text = String(input ?? "").trim();
  if (!text) return null;
  const bare = text.replace(/^@/, "");
  if (!/[./:]/.test(bare) && NAME.test(bare)) return { kind: "github", user: bare };
  let u;
  try { u = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".")) return null;
  if (/^(?:www\.)?github\.com$/i.test(u.hostname)) { const user = u.pathname.split("/").filter(Boolean)[0]; return user && NAME.test(user) ? { kind: "github", user } : null; }
  return { kind: "site", url: u.href };
}

export class LimitError extends Error { constructor(reset) { super("GitHub's limit for requests without signing in is used up."); this.reset = reset; } }

async function json(get, url) {
  const r = await get(url, { headers: { Accept: "application/vnd.github+json" } });
  if (r.status === 404) return null;
  if (r.status === 403 || r.status === 429) throw new LimitError(+r.headers.get("x-ratelimit-reset") * 1000 || null);
  if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
  return r.json();
}
async function text(get, url) { const r = await get(url); return r.ok ? r.text() : null; }

/** Everything the review reads: 7 API requests and 4 raw file requests (60 API requests an hour are allowed without signing in). */
export async function load(user, get = fetch) {
  const profile = await json(get, `${API}/users/${user}`);
  if (!profile) return null;
  const [repos, events, merged, profileReadme] = await Promise.all([
    json(get, `${API}/users/${user}/repos?per_page=100&sort=pushed&type=owner`),
    json(get, `${API}/users/${user}/events/public?per_page=100`),
    json(get, `${API}/search/issues?q=${encodeURIComponent(`author:${user} type:pr is:merged -user:${user}`)}&per_page=1`),
    text(get, `${RAW}/${user}/${user}/HEAD/README.md`),
  ]);
  const own = (repos ?? []).filter((r) => !r.fork), top = own.filter((r) => !r.archived).slice(0, 3);
  const detail = await Promise.all(top.map(async (r) => {
    const community = await json(get, `${API}/repos/${user}/${r.name}/community/profile`);
    const path = community?.files?.readme?.url?.split("/contents/")[1];
    const readme = path ? await text(get, `${RAW}/${user}/${r.name}/HEAD/${path}`) : null;
    return { repo: r, community, readme };
  }));
  return { profile, repos: repos ?? [], events: events ?? [], merged: merged?.total_count ?? 0, profileReadme, detail };
}

const words = (t) => (t ? t.replace(/<[^>]*>|!?\[[^\]]*\]\([^)]*\)|[#>*_`|-]/g, " ").split(/\s+/).filter(Boolean).length : 0);
const DAY = 86400000, many = (n, one, plural) => `${n} ${n === 1 ? one : plural}`;

// role: how well the profile matches a job posting. It is left out (and activity is all of the fit) when no posting was given.
export const WEIGHTS = {
  "the usual": { fit: { activity: 1, role: 0.8 }, polish: { repos: 0.4 } },
  "what you did matters most": { fit: { activity: 1, role: 0.5 }, polish: { repos: 0.2 } },
  "how it is kept matters most": { fit: { activity: 1, role: 0.8 }, polish: { repos: 0.7 } },
  "matching the posting matters most": { fit: { activity: 0.5, role: 1 }, polish: { repos: 0.4 } },
};

/** All the words a profile shows about what its owner works with: bio, profile README, and each own repository's name, description, topics, language and README. */
function profileText(data) {
  const { profile, repos, profileReadme, detail } = data, readmes = new Map(detail.map((d) => [d.repo.name, d.readme]));
  return [profile.bio, profileReadme, ...repos.filter((r) => !r.fork).flatMap((r) => [r.name.replace(/[-_]/g, " "), r.description, r.language, ...(r.topics ?? []), readmes.get(r.name)])].filter(Boolean).join("\n");
}

/** `now` is a Date, so a test can fix the day. posting: a job posting read by target.js, to judge the profile against. */
export function review(data, now = new Date(), posting = null) {
  const { profile, repos, events, merged, profileReadme, detail } = data;
  const own = repos.filter((r) => !r.fork), forks = repos.length - own.length;
  const recent = events.filter((e) => now - new Date(e.created_at) <= 30 * DAY && (e.type === "PushEvent" || e.type === "PullRequestEvent"));
  const languages = Object.entries(own.reduce((a, r) => (r.language ? { ...a, [r.language]: (a[r.language] ?? 0) + 1 } : a), {})).sort((a, b) => b[1] - a[1]);
  const signals = [
    { id: "own", ok: own.length > 0, label: own.length ? `${many(own.length, "repository", "repositories")} you own${forks ? `, and ${many(forks, "fork", "forks")}` : ""}` : "No repositories of your own", fix: "Employers read an empty profile as a newcomer. Put a project you built here, even a small one.", source: SOURCES.marlow },
    { id: "recent", ok: recent.length > 0, label: recent.length ? `${many(recent.length, "push or pull request", "pushes or pull requests")} in the last 30 days` : "No pushes or pull requests in the last 30 days", fix: "Employers looked for recent, frequent commits. GitHub only shows the last 30 days (300 events), and only public work.", source: SOURCES.events },
    { id: "merged", ok: merged > 0, label: merged ? `${many(merged, "pull request", "pull requests")} merged into other people's projects` : "No pull requests merged into other people's projects yet", fix: "This was the signal employers trusted most and the hardest to fake. A small fix to a project you use counts. Forking alone does not.", source: SOURCES.marlow },
  ];
  const repoCards = detail.map(({ repo, community, readme }) => {
    const health = community ? community.health_percentage : null, files = community?.files ?? {};
    return {
      name: repo.name, url: repo.html_url, description: repo.description, language: repo.language, pushed: repo.pushed_at, homepage: repo.homepage,
      health, readmeWords: words(readme), hasReadme: !!files.readme, license: !!files.license, hasDescription: !!repo.description,
      missing: [!repo.description && "a description", !files.readme && "a README", !files.license && "a license"].filter(Boolean),
    };
  });
  const healths = repoCards.map((r) => r.health).filter((h) => h != null);
  // The headline for the field is the bio and the top of the profile README: what the owner says they do.
  const role = posting ? textFit(profileText(data), posting, [profile.bio, profileReadme?.slice(0, 600)].filter(Boolean).join("\n")) : null;
  const parts = {
    activity: signals.filter((s) => s.ok).length / signals.length,
    repos: healths.length ? healths.reduce((a, b) => a + b, 0) / healths.length / 100 : null,
    role: role ? roleScore(role) : null,
  };
  return {
    signals, repoCards, parts, role, overall: blend(parts, WEIGHTS), languages,
    glance: { repos: repos.length, own: own.length, forks, followers: profile.followers, stars: own.reduce((a, r) => a + r.stargazers_count, 0), since: profile.created_at, profileReadme: !!profileReadme, bio: !!profile.bio, link: profile.blog || null, email: profile.email || null },
    capped: profile.public_repos > repos.length,
  };
}

/** How many points of the overall score (0 to 100) one failing signal would add if it were put right, nothing else changing; 0 for one that passes or is not there. */
export function pointsOf(r, id) {
  const s = r.signals.find((x) => x.id === id);
  return s && !s.ok ? (blend({ ...r.parts, activity: r.parts.activity + 1 / r.signals.length }, WEIGHTS).score - r.overall.score) * 100 : 0;
}
/** The overall score (0 to 1) if every signal in `ids` were put right at once. */
export const scoreIfFixed = (r, ids) => blend({ ...r.parts, activity: r.parts.activity + r.signals.filter((s) => !s.ok && ids.includes(s.id)).length / r.signals.length }, WEIGHTS).score;

const PART = { activity: "work", repos: "repositories", role: "role fit" };
/** A few plain sentences about a profile, from its own numbers. Returns [string]. */
export function summary(r) {
  const pct = (v) => `${Math.round(v * 100)}%`, named = Object.entries(r.parts).filter(([, v]) => v != null).map(([k, v]) => ({ name: PART[k], v })).sort((a, b) => b.v - a.v);
  const best = named.filter((x) => x.v >= 0.75).slice(0, 2), worst = named.filter((x) => x.v < 0.6).slice(-2).reverse();
  const lines = [`Overall ${pct(r.overall.score)}, likely between ${pct(r.overall.low)} and ${pct(r.overall.high)}.${best.length ? ` What works: ${best.map((x) => `${x.name} (${pct(x.v)})`).join(" and ")}.` : ""}${worst.length ? ` What holds it back: ${worst.map((x) => `${x.name} (${pct(x.v)})`).join(" and ")}.` : ""}`];
  const fixes = r.signals.filter((s) => !s.ok).map((s) => ({ ...s, points: pointsOf(r, s.id) })).sort((a, b) => b.points - a.points);
  if (fixes[0]) lines.push(`The most valuable change: ${fixes[0].label.charAt(0).toLowerCase()}${fixes[0].label.slice(1)}, worth about ${Math.max(1, Math.round(fixes[0].points))} ${Math.round(fixes[0].points) <= 1 ? "point" : "points"}.`);
  const cards = r.repoCards, lacking = ["a description", "a README", "a license"].map((w) => [w, cards.filter((c) => c.missing.includes(w)).length]).filter(([, n]) => n);
  if (cards.length && lacking.length) lines.push(`Of your ${cards.length === 1 ? "latest repository" : `${cards.length} latest repositories`}, ${lacking.map(([w, n]) => `${n === cards.length ? (cards.length === 1 ? "it lacks" : "all lack") : n === 1 ? "1 lacks" : `${n} lack`} ${w}`).join(", ")}.`);
  return lines;
}
