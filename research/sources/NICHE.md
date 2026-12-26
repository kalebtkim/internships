# Niche and public sources of student internships

Vetted 2026-12-25/26 for `pipeline/niche.py`. Every fetch used `User-Agent: internship-index/1.0 (+https://github.com/kalebtkim/internships)`, no login, about one request a second per host, robots.txt read first. "Index" below is the published `us-6b2f4a9d.json` (29,552 postings).

## Result in one table

Live run of `niche.READERS[...]` then `extract.extract` (kept = a US undergraduate internship) then compared with the index by apply URL, by the job id in the URL, and by company + title ("new" = in none of those). `new` is per source, not summed: the same posting is often in several lists; counted once, in the first source that has it, the eight sources add **1,365** postings (1,801 new rows in total, 1,733 distinct apply URLs).

| source | decision | rows read | kept by `extract` | **new to the index** | what the new ones are |
|---|---|---:|---:|---:|---|
| openhardware (openhardwarejobs.com) | implement | 189 of 219 listed (the rest are abroad) | 177 | **9** | hardware: mechanical 5, electrical 4 |
| coawp (US Engineering Internships 2027) | implement | 3,101 | 2,964 | **953** | civil/construction 299, other engineering 178, hardware & electrical 163, mechanical 156, robotics 31 |
| kevin (TrueInterview Summer 2027 Tech Internships) | implement | 1,344 (those with an employer link) | 817 | **387** | software 125, AI/ML/data 68, other engineering 68, hardware 29, mechanical 29, security 17 |
| speedyapply (SWE + AI college jobs) | implement | 1,485 | 1,243 | **286** | AI/ML/data 154, software 106, hardware 18 |
| quantscraper (quant, big tech, AI student lists) | implement | 1,701 (most abroad) | 308 | **78** | software 25, AI/ML 12, quant & trading 10, science 7, hardware 5 |
| applyguy (ApplyGuy 2027 Internships) | implement | 278 | 262 | **58** | software 38, product/project 13, AI/ML 6 |
| jobbie (Jobbie Summer 2027) | implement | 180 | 167 | **26** | all industries (AI/ML 5, mechanical 4, marketing 3, ...) |
| hn (Ask HN: Who is hiring?, last 3 threads) | implement | 5 | 4 | **4** | startups |
| usajobs (Pathways, `HiringPath=student`) | implement, **off unless `USAJOBS_KEY` is set** | not measured (no key) | | | needs a free key |

Across all of them, the new postings by field: civil/construction 307, software 306, other engineering 252, AI/ML/data 248, hardware & electrical 220, mechanical 194, robotics 41, security 26. The apply links are the employers' own. By platform (distinct new URLs): iCIMS 360, Workday 264, Greenhouse 223, Oracle 184, Ashby 127, Lever 95, SmartRecruiters 90, Workable 16, other 374 (company career sites such as careers.skyworksinc.com, jobs.dayforcehcm.com, jobs.crh.com). They sit on about 565 distinct boards/hosts (Workday 133, iCIMS 79, Greenhouse 77, Ashby 54, Lever 26, Oracle 26, SmartRecruiters 25, Workable 6, other hosts 139), so they also tell `build.refresh` which boards to watch (`BOARD_FROM_URL`).

Spot check: 12 random new rows, 7 answered 200 on the employer's page, 4 were `*.icims.com` hosts that do not resolve from this machine (DNS), 1 was Citadel's bot wall (403).

Quality caveat of the lists, which `extract` already handles: they carry rows with no place, or "Remote" only, or mislabeled places (one "Werkstudent (m/w/d) ... Internship" at a German company is listed with "Remote, U.S."). `extract` drops unplaced and remote rows that say nothing of the US, so for rows without a description (the JSON and markdown lists have none) some real US remote internships are lost, and the lists' own place text is trusted when it names a US place.

## How the lead hooks it in

```python
import niche
for raw in niche.read(known):                 # known: set of stored keys; returns raw jobs, keys "niche-<source>:<id>"
    rec = extract.extract(raw)                # -> record or None, exactly like a board reader's rows
niche.LIVE      # source -> set of keys listed in the last read(); present only for sources whose whole list was read,
                # so a stored posting of that source whose key is not in it may be closed. hn and failed sources have no entry.
niche.STATS     # source -> {"rows": n} or {"rows": 0, "error": "..."}   (one failing source costs only its own rows)
niche.SOURCES   # name -> {label, url, kind, license, attribution, focus, expected_rows, expected_us, delay, enabled}  (for the dashboard)
```

Switches: `SOURCES[name]["enabled"]`; env `NICHE_OFF=a,b` and `NICHE_ONLY=a,b`; `usajobs` is enabled only when `USAJOBS_KEY` is set (`USAJOBS_EMAIL` becomes its User-Agent, as USAJOBS asks). Per-source pause: `SOURCES[name]["delay"]` seconds between requests to a host (1.0 everywhere), robots.txt of each host read once and obeyed (a missing file allows, a refused or broken one blocks; the keyed USAJOBS API is asked under its API terms instead).

Cost: the JSON and markdown lists are 1 to 3 requests a source. `openhardware` reads one list page, then one detail page per posting not in `known` and in a US-looking place: the first run is about 190 requests (3 to 4 minutes at 1 per second), later runs only the new ones. `hn` is 1 + 1 per thread. Whole `niche.read` on a warm `known`: about 20 requests (8 of them to raw.githubusercontent.com), under a minute at one a second per host. Postings that `extract` dropped should go in `work/rejected.json` as for other readers, or the list sources will return them again each run (they cost no request, only parsing).

Attribution: coawp and applyguy are CC BY 4.0, kevin and jobbie MIT; `SOURCES[name]["attribution"]` holds the credit line, to be shown where the postings are. Only facts are taken (company, role, place, pay, date, the employer's apply link); no editorial text.

Note on the project's own rule ("only board addresses are taken from community lists, never their rows" in `fresh.boards_from_lists`): these readers do take rows. If the lead prefers the old rule, turn the markdown/JSON list sources off and use the row URLs only to discover boards.

## Implemented sources

### openhardware: OpenHardwareJobs, https://openhardwarejobs.com/students
- Offers: hardware engineering only (chip design/verification, analog, FPGA, embedded, electrical/PCB, RF, photonics, mechanical, test), read from employers' career pages daily; the Apply button goes to the employer. 3,332 job pages in the sitemap; `/students` lists 220 internships and 49 junior roles in server-rendered HTML; each job page has schema.org `JobPosting` JSON-LD (description, datePosted, employmentType, hiringOrganization) and the employer's apply URL.
- robots.txt: `User-agent: *` / `Allow: /` / `Disallow: /api/` / `Disallow: /alerts` / `Disallow: /saved`. `/students` and `/jobs/...` are allowed.
- Terms: no terms page (`/terms`, `/legal` 404); `/privacy` only. `/faq`: "We follow a fixed list of companies and pull their openings from their own career pages". The site itself publishes an MCP server for AI assistants ("free and needs no account and no key", `/ai`), i.e. it invites automated reading. Nothing forbids it.
- Logged-out listing: yes (HTML + JSON-LD; also `/rss.xml`, newest 100 only).
- Volume: 219 internship cards, 189 in US-looking places; 177 kept; 9 not in the index (the hardware employers are mostly boards we already read, so this is a check more than a gain).
- Decision: implement. It is the only hardware-only source and flags hardware employers that are not on any list.

### coawp: US Engineering Internships 2027, https://github.com/coawp-com/US-Engineering-Internships-2027
- Offers: `listings.json` (1.4 MB), 2,900+ US engineering internships and co-ops (mechanical, electrical, civil, chemical, aerospace, industrial, hardware...), all industries (Cummins, utilities, construction, defense, auto...), each with the employer's apply URL, place, work mode, majors, posted date; refreshed daily.
- robots.txt: raw.githubusercontent.com has none (404). License: CC BY 4.0 (`LICENSE`).
- Terms: license grants reuse with attribution.
- Logged-out: yes (raw JSON). Volume: 3,101 rows (the 25 `student_job` rows, student workers, are skipped), 2,964 kept, 953 new.
- Decision: implement. The biggest single gain, and the best for hardware/electrical/mechanical outside tech.

### kevin: Summer 2027 Tech Internships by TrueInterview, https://github.com/kevin-2023-code/Summer-2027-Tech-Internships
- Offers: `.github/scripts/listings.json` (2,242 rows: software, data & AI, hardware & engineering, quant finance, product). 1,342 rows carry `applyUrl` (the employer's link); the others only a trueinterview.io page, which is skipped.
- robots.txt: none on raw.githubusercontent.com. License: MIT (Copyright (c) 2026 TrueInterview).
- Logged-out: yes. Volume: 1,344 rows, 817 kept, 387 new (a third of them software at banks, insurers and manufacturers, which matches the "software outside tech" ask).
- Decision: implement.

### speedyapply: SpeedyApply 2027 SWE and AI college jobs, https://github.com/speedyapply/2027-SWE-College-Jobs and `.../2027-AI-College-Jobs`
- Offers: README tables "2027 USA SWE/AI Internships" in FAANG+, Quant and Other sections with company, role, place, pay and the employer's posting link. Only these sections are read (the international and new grad files are not).
- robots.txt: none. License: none stated (facts only are taken). Repo data is also in a Supabase the maintainers' own scripts read; not used.
- Logged-out: yes. Volume: 1,485 rows, 1,243 kept, 286 new (AI/ML 154, software 106, hardware 18).
- Decision: implement.

### quantscraper: QuantScraper lists, https://github.com/quant-scraper/Quant-Internships-New-Grad-2027, `.../Big-Tech-Student-Roles`, `.../AI-Student-Roles`
- Offers: 57 quant trading firms, hedge funds and market makers (Citadel, Jane Street, Jump, SIG, Five Rings, Millennium, Point72, D. E. Shaw, Tower, Virtu, Optiver...) "read from each firm's own careers page every six hours", by discipline (trading, quant research, software, operations); the same maintainers' big-tech and AI lists. The row's link is the firm's own page (the company cell links to quant-scraper.com and is ignored). Only the "Internships" part of each file is read; graduate roles and programmes are not.
- robots.txt: none on raw.githubusercontent.com (quant-scraper.com itself says `User-Agent: *` / `Disallow: /`, which is why the site's pages are not read, only the open repo files). License: none stated.
- Logged-out: yes. Volume: 1,701 rows (most abroad: London, Hong Kong, Singapore...), 308 kept, 78 new (software 25, AI/ML 12, quant & trading 10, hardware 5). A US firm whose place is a suburb only ("Bala Cynwyd" for SIG) is dropped by `extract.in_us`; adding such towns to `US_CITY` would recover a few quant rows (not my file).
- Decision: implement. It is the quant source.

### applyguy: ApplyGuy 2027 Internships, https://github.com/ApplyGuy/2027-Internships
- Offers: `data/internships.json`, 278 software and product internships; `listingUrl` is the employer's link, `url` is applyguy.ai (not used).
- robots.txt: none. License: CC BY 4.0.
- Volume: 278 rows, 262 kept, 58 new. Decision: implement.

### jobbie: Jobbie Summer 2027 Tech Internships, https://github.com/jobbie-bot/Summer-2027-Tech-Internships
- Offers: README tables in six areas (software/data, finance/business/ops, marketing/media/design, science/healthcare/research, HR/legal/education/government), with employer links ("Job listing") and ISO posted dates. Pay is in the role text ("· $22 – $27/hr"), moved to the description.
- robots.txt: none. License: MIT.
- Volume: 180 rows, 167 kept, 26 new. Decision: implement (small, but it is the one list outside tech).

### hn: Hacker News "Ask HN: Who is hiring?", https://hn.algolia.com/api/v1 (HN Search API)
- Offers: the monthly thread's top-level comments. Only a comment whose first line is "Company | Role | Place | ..." and names an intern/co-op role is taken; the apply link is the first link in the comment, else the comment's page.
- robots.txt: `news.ycombinator.com` has `Crawl-delay: 30` and is not read; `hn.algolia.com/robots.txt` is a 404 and its API is the public, documented HN search (the official Firebase API at hacker-news.firebaseio.com is the other way in).
- Terms: public API; no scraping clause found.
- Volume: 5 rows in the last three threads (about 2 a month), 4 kept, 4 new. Tiny, but startups the boards lists never show.
- Decision: implement (cheap: 3 requests).

### usajobs: USAJOBS Pathways internships, https://data.usajobs.gov/api/search
- Offers: official REST API, `HiringPath=student` (Pathways internships and "Student Trainee" series), with agency, place, pay, deadline, summary, apply URL. Needs a free key (developer.usajobs.gov), sent as `Authorization-Key`, with the registrant's email as `User-Agent`.
- robots.txt of data.usajobs.gov: `User-agent: *` / `Disallow: /`, written for crawlers; the API is only reachable with a registered key under its Terms of Service ("As a USAJOBS API Consumer, you agree to ..."; the Search API is "designed to support lightweight JOA content consumption by ... Commercial Job Boards"), so the reader does not check robots.txt for it and is off unless `USAJOBS_KEY` is set.
- Volume: not measured, no key here. The test uses a fixture written from the documented response schema, not a live answer. [INFERENCE] a few hundred open Pathways internships at any time.
- Decision: implement, optional (env `USAJOBS_KEY`, `USAJOBS_EMAIL`).

## Candidates not implemented

| candidate | URL | robots.txt | terms | logged-out listing | volume | decision |
|---|---|---|---|---|---|---|
| WayUp | https://www.wayup.com/s/internships/ | `User-Agent: *` `Allow: /` `Disallow: /api/` (`/thirdpartyapply/`, `/member/` too) | /terms: "data mining, scraping, or for releasing spiders, robots, web crawlers, or any other data gathering or extraction tools to collect any information from our Services, including any information related to the Job Postings, except to the extent our Services are indexed ..." | the page renders only 12 jobs for every category and page number (the rest load from `/api/`, disallowed) | 12 | skip: terms forbid it; nothing to gain |
| Internships.com (Chegg Internships) | https://www.internships.com/ | `Allow: /api/company-logo/`, `Disallow: /api/`, `/posting/bug_` ... ; `/posting/*` allowed | Chegg Terms of Use: "You agree not to view, copy, screenshot, or procure content or information from the Services by automated means (such as scripts, bots, spiders, crawlers, or scrapers) ... unless formally authorized by Chegg under a separate written agreement" | posting pages yes, no sitemap or list | not measured | skip: terms |
| Parker Dewey | https://www.parkerdewey.com/ | allows all but preview paths | client/contractor terms only forbid harvesting contact data | none: only "example projects"; opportunities are inside the app | 0 | skip: micro-internships (short paid projects) are not listed publicly |
| QuantNet jobs | https://www.quantnet.com/jobs/ | `User-agent: *` `Content-Signal: search=yes,ai-train=no,use=reference` `Allow: /` | no terms page reachable | "Validating browser... JavaScript is off. Enable it to finish the browser check." | not readable | skip: bot wall (not bypassed) |
| eFinancialCareers | https://www.efinancialcareers.com/ | `Disallow: /search` `Disallow: /login` `crawl-delay: 10` | /terms answers 405 | "Human Verification ... solve a CAPTCHA puzzle" | not readable | skip: CAPTCHA wall (not bypassed) |
| IEEE Job Site / ACM Career & Job Center | https://jobs.ieee.org/, https://jobs.acm.org/ | robots.txt answers 403 | not reachable | "Just a moment... Enable JavaScript and cookies" (Cloudflare challenge) | not readable | skip: bot wall |
| SWE career center | https://careers.swe.org/ | 403 | | "Error 403 Access Denied" | not readable | skip |
| SHPE jobs | https://jobs.shpe.org/ | host does not resolve | | | | skip: unreachable |
| NSBE | https://nsbe.org/ | `User-agent: *` (no rules) | | no public job board found (`/careers` 404) | 0 | skip |
| Wellfound | https://wellfound.com/ | `Disallow: /_jobs/`, `/*?jobId=*`, `/*?role=*`, `/search` ... | /terms: "copy, disclose or distribute Content except as expressly permitted by the Terms (including through the use of automated or non-automated harvesting, collection or “scraping”)" | role pages render (1,056 results for one query) | n/a | skip: terms |
| Built In | https://builtin.com/jobs/internships | `Disallow: /jobs*?search=`, `/jobs/*mid-level` ... (the page itself is allowed) | Community Terms of Use (f): "access, use or copy any portion of the Site or Services through the use of bots, spiders, scrapers, web crawlers, indexing agents, or other automated devices or mechanisms" | yes, HTML | n/a | skip: terms |
| Jobright.ai | https://www.jobright.ai/jobs/internship | `Allow: /jobs/*` | /legal/service: "you will not access the Services through automated or non-human means, whether through a bot, script or otherwise"; "using any data mining, robots, or similar data gathering and extraction tools" | yes ("3138 results") | n/a | skip: terms |
| hiring.cafe | https://hiring.cafe/ | `Allow: /jobs`, `Disallow: /viewjob/`, `/api/applyclick/` | terms page 403 | "Just a moment... Enable JavaScript and cookies" | n/a | skip: bot wall |
| Work at a Startup (YC) | https://www.workatastartup.com/jobs | `Disallow:` (nothing) | YC Terms: "you agree not to modify, copy, frame, scrape, rent, lease, loan, sell, distribute or create derivative works based on the Site or the Site Content" | answers 406 to a plain request | n/a | skip: terms |
| The Muse public API | https://www.themuse.com/api/public/jobs?level=Internship | `Disallow: /apply/` | | the API now answers 404 | 0 | skip: gone |
| RemoteOK / Remotive / Jobicy APIs | https://remoteok.com/api etc. | allowed | RemoteOK: "Please link back ... If you do not we'll have to suspend API access" | yes, JSON | 0 interns in 100 (RemoteOK), 0 in 50 (Jobicy), 12 search hits and none an internship (Remotive) | skip: no internships |
| NASA intern.nasa.gov, NSF REU | https://intern.nasa.gov/, https://www.nsf.gov/funding/opportunities/reu-research-experiences-undergraduates | NASA robots 403; NSF allows | | NASA: 403; NSF: program information, not postings | 0 | skip: not a posting feed |
| Handshake | https://app.joinhandshake.com/ | `User-agent: *` `Disallow:` (nothing) but a list of blocked AI/scraper bots | /legal/tos/: "does not permit third parties to bulk collect student data, employer data, job descriptions, or other marketplace information from our Services through the use of automated scripts (“scraping”)" | no: `/stu/postings` redirects to "Log in or sign up" | | do not implement (login wall, terms) |
| LinkedIn | https://www.linkedin.com/jobs/ | `User-agent: *` ... `Disallow: /` ("The use of robots or other automated means to access LinkedIn without the express permission of LinkedIn is strictly prohibited.") | User Agreement | public search page loads | | do not implement |
| Indeed | https://www.indeed.com/ | allows `/` with many Disallow rules | Terms | "Security Check ... Additional Verification Required" (403) | | do not implement |
| Glassdoor | https://www.glassdoor.com/ | many `Disallow` rules | | "Humans only" security page (403) | | do not implement |
| RippleMatch | https://ripplematch.com/jobs/ | `Disallow: /sample-*` only | terms page not found at `/legal/tos/` or `/terms` | a logged-out `/jobs/` page loads (280 KB) | not measured | do not implement (assignment: login-walled / bans scraping; not read) |

### Other GitHub lists seen, not implemented

| repo | why not |
|---|---|
| SimplifyJobs/Summer2027-Internships, vanshb03/Summer2027-Internships | already in `fresh.LISTS` |
| zapplyjobs/Internships-2027 | `LICENSE`: "no resubmission of listings to third-party aggregators or feeds" (reuse terms of 2026-10-06); we are one. 600 rows, 498 kept, 66 new, left unread |
| DereC4/internships-and-newgrad | copies Simplify; 1,451 of its 4,129 rows link through the go.vansh.nyc redirect, i.e. vanshb03's list |
| aplyr/Summer2027-Internships | `data/listings.json` (1,809 open) links to aplyr.ai pages, not the employer; no license |
| flamegrain/Summer2027-Tech-Internships, quant-finance list | 60 rows, 17 new; links go through internping.com; its own lists copy Simplify-style data |
| sonak11/internatlas | its `SOURCES.md` says it reads Simplify and vanshb03 plus ATS boards (Greenhouse, Lever, Ashby) from its `automation/sources.yaml`; derived, MIT |
| zagaris/hardware-internships-2027 | built from OpenHardwareJobs (read directly instead) |
| zshah101/Automated-List-Of-Summer-2027-and-Fall-2026-Tech-Internships, jobright-ai/*, resumax/* | derived or link through their own sites; not measured |

## What could not be done
- USAJOBS was not run live (no key). Its mapping is tested on a response written from the documented schema.
- Handshake, LinkedIn, Indeed, Glassdoor, RippleMatch: not implemented by decision, as asked.
- QuantNet, eFinancialCareers, IEEE, ACM, hiring.cafe: behind bot checks; none bypassed.
- Descriptions: the list sources give none, so `extract` sees only title, place and pay for those rows. The employers' pages are on ATSs the other readers handle; once their boards are added to the watch list (`BOARD_FROM_URL`), the same postings come back with descriptions and the niche copy is merged away as a duplicate.
