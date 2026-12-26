# Seed boards

`pipeline/seeds.json` lists employer job boards that were **not** in the published `watch.json` (1,800 boards, fetched 2026-12-26) and were each asked live on 2026-12-26.
`pipeline/seeds.py` loads and re-checks it. Nothing here edits `build.py`, `worker.js` or `site/`; the lead hooks it in (see "Hooking it in").

## Result

- **2277 validated boards** not in `watch.json` (acceptance: 500). Every one answered HTTP 200 with a real jobs array and at least one open job.
  597 of them had an intern-looking title open at that moment (3420 titles in all; the count is of titles in the first page the platform returns, see "Notes").
- Last `--check --update` (2026-12-26, 11 minutes): 2,277 checked, 1,680 answered again with open jobs, **0 dead**, 597 unsure (about 560 are Workday boards that were answered with the maintenance redirect described below, the rest Workable 429s and Workday 500s).
- Distinct employers (company names): 1968. By tag: quant 72 employers, hardware 757, software 1811; 1139 employers carry only the software tag (the "outside tech" set).
- **1395 employers on a platform no reader handles** (`unsupported`), each with a careers address that answered HTTP 200 and whose robots.txt allows reading it.
- Overlap with what the refresh already knows: 196 of the seed boards are already named by the community lists (Simplify and vanshb03 Summer 2027, Simplify New-Grad), so `build.refresh` polls them but they are outside the 1,800-board watch cap; the rest are new to every list we read.
- Measured against `research/coverage/simplify_coverage.py` (3,147 in-scope listings, 908 not found): **86 of the not-found listings sit on 31 seed boards**, so watching/polling these boards closes about 2.7 points of that gap (71% to about 73%). The seeds are mostly boards the Simplify list does not mention, so the larger gain is in listings outside that list, which the script cannot measure.

## By industry

| industry | boards |
|---|---:|
| Healthcare & health IT | 247 |
| Banks & financial services | 231 |
| Telecom, media & games | 188 |
| Asset management | 155 |
| Energy & utilities | 150 |
| Insurance | 132 |
| Aerospace & space | 122 |
| Retail & e-commerce | 121 |
| Tech (missing majors) | 114 |
| Nonprofit, education & government | 102 |
| Networking & telecom equipment | 99 |
| Industrial & energy hardware | 77 |
| Robotics & autonomy | 77 |
| Automotive & EV | 62 |
| Logistics & transportation | 58 |
| Consumer goods, food & construction | 50 |
| Embedded & IoT | 49 |
| Semiconductors | 49 |
| Defense & gov contractors | 45 |
| Quant & trading | 44 |
| Test & measurement | 34 |
| Consumer electronics | 27 |
| Travel & hospitality | 27 |
| Chemicals, materials & packaging | 16 |
| EDA & FPGA | 1 |

## By tag (a board can carry several)

| tag | boards |
|---|---:|
| software | 2101 |
| hardware | 839 |
| quant | 101 |

## By platform

| platform | boards |
|---|---:|
| workday | 855 |
| greenhouse | 587 |
| oracle | 225 |
| ashby | 220 |
| lever | 127 |
| smartrecruiters | 111 |
| bamboohr | 109 |
| workable | 34 |
| paylocity | 9 |

Boards named `reader:ident` exactly as `fresh.READ` / `more.py` do: `greenhouse:slug`, `ashby:slug`, `lever:slug`, `smartrecruiters:Company`, `bamboohr:subdomain`, `workday:host/site`, `workable:slug`, `oracle:host/site`, `paylocity:guid`.

## Unsupported platforms (1395 employers)

| platform | boards |
|---|---:|
| ADP Workforce Now | 300 |
| UKG UltiPro | 224 |
| Dayforce | 222 |
| SAP SuccessFactors | 197 |
| Jobvite | 71 |
| Taleo | 62 |
| Cornerstone | 48 |
| Phenom | 38 |
| Custom career site | 36 |
| Eightfold | 29 |
| NEOGOV / governmentjobs | 29 |
| Avature | 24 |
| Rippling ATS | 23 |
| Teamtailor | 14 |
| JazzHR (applytojob) | 13 |
| Jibe (iCIMS Talent Cloud) | 13 |
| PageUp | 13 |
| Breezy HR | 12 |
| Paycom | 9 |
| IBM BrassRing | 6 |
| TalentBrew (Radancy) | 5 |
| Pinpoint | 4 |
| Recruitee | 2 |
| JobScore | 1 |

By tag: quant 88, hardware 659, software 1277 (an employer may carry several).

Top industries: Banks & financial services (344), Energy & utilities (147), Logistics & transportation (116), Telecom & media (84), Industrial & energy hardware (82), Aerospace & space (72).
The list is the community directory's entries for employers I could name or classify by industry, kept only if the careers page returned 200 and robots.txt allowed our user agent. Platforms
`Phenom`, `SuccessFactors`, `Taleo`, `Jobvite`, `Cornerstone`, `Avature`, `BrassRing`, `NEOGOV` have no reader; `UKG UltiPro`, `ADP`, `Dayforce`, `JazzHR (applytojob)`, `Eightfold` are the platforms
named in the measured coverage gap. Custom career sites (Citadel, D. E. Shaw, Jump, Optiver, IMC, Two Sigma, Millennium, Lockheed, Boeing, Apple, Tesla, ...) are listed as `Custom career site`.

## What could not be done

- **iCIMS: 210 boards matched, 0 validated.** From this machine every `*.icims.com` portal name fails to resolve: the local resolver and Cloudflare DNS-over-HTTPS both return a CNAME to `wildcard.cloud.icims.tools`
  and then no A or AAAA record for it (checked 2026-12-26). So no iCIMS portal could be asked, and none is in `seeds`. The probe exists in `seeds.py` (`icims`) and works wherever the name resolves; the candidates are the community directory's
  entries matched by employer name (banks, insurers, hospitals, utilities, defense contractors).
- **Workday stopped answering partway through.** After roughly two thousand Workday requests from this address (first the curated employers, then keyword matches) every tenant started answering a 303 to
  `community.workday.com/maintenance-page`. Until then 855 Workday boards had been validated with a JSON `total`. 588 more Workday candidates got an HTML page instead of JSON (the maintenance redirect, or a tenant/site name from the stale directory that does not exist; I cannot tell which) and are
  **not** in `seeds` (they are unverified); the same redirect made `--check` report 562 Workday seeds as dead before I changed `seeds.py` to report it as "unsure". Re-running `--check` when Workday answers again restores the counts.
- **Workable answers 429** after a few hundred requests from one address; 58 Workable candidates (aerospace, defense, quant: Atto Trading, Plutra, HedgeServ ...) were not validated and are not in `seeds`.
- **Quant firms**: most big shops are already in `watch.json` (Jane Street, Hudson River, Jump, DRW, Virtu, Five Rings, Tower, Point72, Man, Bridgewater, Voleon, Schonfeld, PDT, Marshall Wace, IMC, WorldQuant ...). Citadel, Citadel Securities, D. E. Shaw, SIG, Two Sigma, Optiver (own site), Millennium, Balyasny, Radix,
  Wolverine, Renaissance, Cubist, Quantlab run their own career sites or a platform with no public job API; those that answered 200 are in `unsupported`. Citadel, Citadel Securities, Hudson River Trading and Quantlab answered 403 to the
  polite request and were skipped. I tried 490 slug variants of about 90 quant firms on Greenhouse, Ashby and Lever: those that were real boards of the firm are in `seeds`, the rest answered 404.
- **Slug-guessed names**: of 1,499 employer names with no directory entry, I tried `greenhouse/ashby/lever:<name>` for the first 2,525 of 4,497 guesses (the names in order of my list: quant, semiconductors, EDA, embedded, robotics, aerospace, defense and part of automotive). 2 hits had jobs
  and a matching board name (Capella Space, Questrade), included. The rest were 404. I stopped because the yield was near zero.
- **Interns column**: counts titles matching `intern|co-op|externs|summer analyst/associate/scholar` among the jobs the platform lists. For Workday, Oracle and SmartRecruiters the platform's own `intern` search is asked and only the first 20-25 titles of it
  are read, so the number is a floor; for iCIMS it would be page size times pages. Boards with 0 interns now are kept: summer programs open and close.

## Method

1. Candidates: the open ATS company directories of kalil0321/ats-scrapers (names and board ids for Greenhouse 7.5k, Ashby 4.5k, Lever 2.3k, SmartRecruiters 12k, BambooHR 15k, Workable 6k, Workday 5.3k, Oracle 1.5k, iCIMS 3.5k, Paylocity 11k boards),
   minus everything already in `watch.json`. 2. Employer names I curated (about 3,500 across industries) matched to directory entries by normalised name or board id; plus keyword classes on directory names (bank, insurance, semiconductor, robotics ...)
   for volume, with tiny shops (fewer than 5 open jobs, 8 on BambooHR/SmartRecruiters/Workable, and no intern title) dropped and a list of ambiguous one-word names (Tower, Jump, Mercury ...) blocked. 3. Each candidate asked once or twice at one request per
   1.1 s per host, hosts in parallel, with the user agent `internship-index/1.0 (+https://github.com/kalebtkim/internships)`; only HTTP 200 with the platform's jobs array and at least one job is kept.
4. Industry and tags come from my list or the keyword class, **not** from the board: a few small-company boards may be misfiled (a one-word name shared with an unrelated firm). `company` for curated matches is my name for the employer.

## Hooking it in

```python
import seeds                                   # pipeline/seeds.py
weights, names = seeds.boards_from_seeds()      # ({board: int}, {board: company}), shape of fresh.boards_from_lists()
```
In `build.refresh`, next to `listed, listed_names = fresh.boards_from_lists()`: add `seeded, seeded_names = seeds.boards_from_seeds()`, `for b, n in seeded.items(): hot[same.get(b, b)] += n` and `names.setdefault(same.get(b, b), seeded_names[b])`
(weights: 1 per seed, +2 quant, +1 hardware, +1 when an intern title was open; `worth = hot*3 + count` ranks them). The `workday`, `oracle`, `workable`, `paylocity` boards need the readers in `fresh.READ` / `more.install(fresh)` as today.
`seeds.json["unsupported"]` rows are `{company, industry, tags, platform, careers_url, verified}`.

`python3 pipeline/seeds.py --check` asks every seed once or twice (one request per 1.1 s per host, hosts in parallel) and prints which died / were unsure; `--update` stores the new counts and date, `--prune` drops the dead.
A full run is about 11 minutes. `python3 pipeline/seeds.py` alone prints the size of the list.
