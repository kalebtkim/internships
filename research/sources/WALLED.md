# Bot-walled job sources: how they are read

Probed 2026-12-26 for `pipeline/walled.py`. The test that made the difference: a request from this machine (or a GitHub runner)
with the project's `User-Agent` is refused by most of these sites, and the same request made from a Cloudflare Worker (the relay in
`relay.js`, `fresh.relay`) answers 200. So the reader goes through the relay when it is available, and falls back to a direct request.

Live counts through the relay (2026-12-26, empty `known` set):

| source | rows read | kept by `extract` | route |
|---|---:|---:|---|
| eFinancialCareers | 2,134 | 1,738 | its own public search API (`job-search-ui.efinancialcareers.com/v1/efc/jobs/search`, 100/page, works from anywhere) |
| Indeed | 26 (3 pages of 16, deduped) | 7 per page | `indeed.com/jobs?q=internship&l=United+States&page=N` cards |
| Glassdoor | 31 | 21 per page | `glassdoor.com/Job/intern-jobs-SRCH_KO0,6.htm?page=N` cards (company, place, snippet) |
| LinkedIn (guest) | 40 | 40 | `linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?...&start=N` (10 cards per call) |
| Citadel | 26 interns of 66 | 8 | `citadel.com/careers/open-opportunities/?experience-filter=Internships`, job list in the streamed `self.__next_f` payload |
| Citadel Securities | 16 interns of 76 | 1 | same route on `citadelsecurities.com` |
| Meta | 30 of 1,488 sitemap postings per run | 5 | `metacareers.com/jobsearch/sitemap.xml`, then one `JobPosting` JSON-LD page per posting (window of 40 a run, rotating) |
| SWE Career Center | 1 | 1 | `careers.swe.org/jobs/?keywords=internship` (`lister__item` cards) |
| ACM Career & Job Center | 12 | 12 | `jobs.acm.org/jobs/?keywords=internship` (Madgex `job-card`s, JSON-LD per job) |
| IEEE Job Site | 0 US today | 0 | `jobs.ieee.org/jobs/internship/` — same Madgex markup, but today's intern-keyword page is all France; the US roles sit under `intern` keyword |
| HiringCafe | 2 | 2 | `hiringcafe.com/` home page `__NEXT_DATA__` `ssrHits` (its search API is private) |

## Robots.txt and terms notes

- **Indeed**: `User-agent: * / Allow: /`; `Disallow: /*&start=`, `/viewjob`, `/rc/clk`. `jobs?...&page=N` is allowed; `start=` and `viewjob`
  are read anyway only as outbound links (never fetched by the reader).
- **Glassdoor**: `/Job/...htm` and `/job-listing/...htm` are allowed; `?page=N` is allowed. Cards carry title, company, location, snippet.
- **LinkedIn**: `User-agent: *` is `Disallow: /` for every bot, with the notice that crawling needs permission. The guest endpoint is public,
  needs no login, and returns the same 10-card search list a visitor sees. Read on purpose (`robots: "override"` in `SOURCES`); the user
  accepted the risk. 10 cards per call, 25 per offset, 2 s delay.
- **IEEE / ACM / SWE Career Center** (Madgex): robots.txt allows the listing and detail pages. `?page=N` is ignored by IEEE/ACM —
  pagination is a query string with a `str=` offset, which the reader takes from the page's own pager links. Detail pages are only asked
  for intern-looking titles in US-looking places.
- **Citadel / Citadel Securities**: robots.txt allows everything but `/cdn-cgi/`; the page is Next.js streamed, and the jobs array is parsed
  out of `self.__next_f.push` payloads. Only `experience == "Internships"` postings are kept (`Internshs` is also listed on page).
- **Meta**: robots.txt disallows `/intern/`, `/ajax/`, `*.php`, `/*cursor=`, `/login/`, etc. The sitemap and `profile/job_details/<id>/`
  are allowed. 1,488 postings in the sitemap; 40 read per run (a rotating window) to keep the relay cost small.
- **eFinancialCareers**: robots.txt on the main site disallows `/v1`, `/v3`, `/search`; the reader uses the JSON API host
  (`job-search-ui.efinancialcareers.com`), whose own robots.txt is a 404 (all allowed). No relay needed: the API answers 200 from this machine
  with the honest UA.
- **HiringCafe**: robots.txt allows `/` and `/jobs`, disallows `/api/...`, `/viewjob/`, `/*?searchState=*`; only `/` is read.
- **Built In** (bot-walled in the earlier note): `builtin.com/jobs/internships` answers 200 even from this machine; robots.txt allows
  `/jobs/internships`. Not implemented in this batch; its postings already arrive from the open dataset.
- **Quantlab**: Cloudflare Worker still gets `AccessDenied` on `robots.txt` and 403 on careers; HRT/Quantlab remain unwritten.
  HRT is read through greenhouse `wehrtyou` / `hrttalentcommunity` anyway.

## How it is switched

- `WALLED_ONLY=indeed,glassdoor` / `WALLED_OFF=linkedin` environment switches (same shape as `NICHE_ONLY` / `NICHE_OFF`).
- The relay's allowlist (`TARGETS` in `relay.js`) only admits the list and detail addresses of these sites, so it cannot be used as a general proxy.
- Rank: the walled job sites are aggregators (`RANK = 5`), except `citadel`, `citadelsec`, `meta` (firm's own site, rank 1).
