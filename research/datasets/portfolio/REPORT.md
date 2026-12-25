# Slice `portfolio`: real-web pass rates for portfolio checks, and hiring-survey claims

Written 25 Dec 2026. Everything below was opened or computed this session. Data: `~/internships/work/datasets/portfolio/` (git-ignored, 238 MB, no personal resumes). Scripts, CSV/JSON outputs and the claim table: this folder.

Read these three caveats before quoting any number:

1. **Population.** HTTP Archive crawls the origins in the Chrome UX Report, so sites with enough real Chrome traffic. WebAIM crawls the Tranco top 1,000,000. A student portfolio with a handful of visitors is mostly absent from both. "X% of sites pass" means popular sites. The per-stack rows (Wix, GitHub Pages, Vercel, ...) are the closest match to a student's stack but are still the traffic-selected subset of that stack.
2. **Only home pages are used** for the page-level checks, because a portfolio is a home page. Home pages and inner pages differ by up to 5 points on some checks (e.g. meta description 66% vs 59%).
3. **Raw data vs summary.** Lighthouse audit counts (millions of pages) and CrUX shares are raw aggregates from the primary tables. Hiring surveys are summaries only (no respondent-level data public) except Stack Overflow 2017, which was tabulated from the raw responses.

---

## 1. Every source looked at (40)

Status key: **D** downloaded and opened; **R** read on the web, no file worth keeping; **M** metadata only; **X** rejected or blocked, with why.

| # | Source | URL | Measures | N | License | Status | Local path (under `work/datasets/portfolio/`) |
|---|---|---|---|---|---|---|---|
| 1 | HTTP Archive report timeseries (73 metrics, JSON) | https://cdn.httparchive.org/reports/<metric>.json | Monthly % of pages/origins passing Lighthouse a11y/SEO audits; CrUX good LCP/INP/CLS; page weight. Back to 2017-2019 | 12-16M pages/month | CC BY-SA 3.0 (HTTP Archive) [INFERENCE: stated on httparchive.org footer, not re-read] | **D** (8 of the 81 listed metrics returned "File not found", deleted) | `ha/` |
| 2 | Web Almanac 2025 results workbooks: Accessibility (42 sheets), SEO (24), Performance (46) | https://almanac.httparchive.org/en/2025/ ; sheets linked in `almanac/2025-*.md` | July 2025 crawl: per-audit Lighthouse pass counts for home vs inner pages, desktop vs mobile; images with/without alt; robots meta; CrUX CWV; per-CMS audit counts | 12.1M desktop, 15.4M mobile home pages | CC BY-SA 3.0 | **D** | `almanac/sheets/2025-*.xlsx`, `*_csv/` |
| 3 | Web Almanac 2024 results workbooks (same three chapters) | https://almanac.httparchive.org/en/2024/ | June 2024 crawl, same tables | 12.7M desktop, 16.1M mobile home pages | CC BY-SA 3.0 | **D** | `almanac/sheets/2024-*.xlsx` |
| 4 | Web Almanac chapter text 2025, 2024, 2022 (SEO, Accessibility, Performance; Markdown from GitHub) | https://github.com/HTTPArchive/almanac.httparchive.org | Narrative + chart descriptions with the numbers | - | CC BY-SA 3.0 | **D** (2022 kept, unused) | `almanac/*.md` |
| 5 | HTTP Archive Technology Report API (per-technology CWV, Lighthouse medians, page weight, adoption) | https://cdn.httparchive.org/v1/cwv?technology=Wix&start=2026-11-01 (same data as https://httparchive.org/reports/techreport) | Share of origins with good LCP/INP/CLS per technology, latest month 2026-11 | 57 technologies, 216 files; ALL = 8.1M mobile origins | CC BY-SA 3.0 [INFERENCE] | **D**. The `audits` endpoint was fetched but **rejected**: pass counts are inconsistent (WordPress 0.6% pass image-alt against 71% for ALL), so per-audit-per-stack figures come from source 2 instead | `cwvtech/` |
| 6 | WebAIM Million 2019-2026 (WAVE on Tranco top 1M home pages) | https://webaim.org/projects/million/ | % of home pages with each WCAG failure; per CMS, TLD, category | 1,000,000 | Free to cite; no data file (HTML tables only) | **D** (2026 page parsed; 2019-2024 HTML kept) | `webaim/` |
| 7 | GitHub Innovation Graph | https://github.com/github/innovationgraph | Quarterly developers, pushers per language/license/topic per economy, 2020Q1-2026Q2 | 8 CSVs, 5,889-190,247 rows | CC0 1.0 [INFERENCE: repo says "openly accessible"; license file not found at raw URL] | **D** | `innovation_graph/` |
| 8 | GitHub Octoverse 2025 | https://github.blog/news-insights/octoverse/octoverse-a-new-developer-joins-github-every-second-as-ai-leads-typescript-to-1/ | Platform totals: 180M+ developers, 81.5% of contributions in private repos | platform | blog | **R** | - |
| 9 | GH Archive hourly dump | https://data.gharchive.org/2026-12-01-12.json.gz | Raw GitHub public events | one hour fetched: 7,499 events, 30 of 3,939 pushes (0.76%) went to `<user>/<user>` repos | CC-BY-4.0-style (GH Archive terms) [INFERENCE] | **D** (access verified; nothing in it measures a profile README's prevalence, so not used) | `reports/2026-12-01-12.json.gz` |
| 10 | Stack Overflow Developer Survey 2017 raw responses (hiring question) | https://survey.stackoverflow.co/ ; mirror https://huggingface.co/datasets/yeper/stack-overflow-developer-survey | "How important should X be in Globex's hiring process", 10 items incl. open-source contributions, Stack Overflow reputation, education | 51,392 respondents; ~28.6k answered | ODbL | **D** and tabulated | `stackoverflow/survey_2017.csv` |
| 11 | Stack Overflow survey schemas 2016-2025 | same mirror | Used to check whether any survey ever asked hiring managers about portfolios/GitHub | 10 files | ODbL | **D**; answer: no such question exists | `stackoverflow/schema_*.csv` |
| 12 | `emmabostian/developer-portfolios` list (the MyIntro sample's source) | https://github.com/emmabostian/developer-portfolios | Inventory of developer portfolio sites | 2,174 entries, 2,158 unique hosts (page says 2,146) | list: no license file seen | **D** (README only; **no listed site was requested**) | `lists/developer-portfolios.md` |
| 13 | CrUX on BigQuery / CrUX API | https://developers.google.com/web/tools/chrome-user-experience-report | Origin-level CWV | - | CC BY-SA 4.0 | **X** needs a Google Cloud account or API key; the public HTTP Archive aggregates (1, 5) already carry the aggregates | - |
| 14 | HTTP Archive on BigQuery (`httparchive.*`) | https://har.fyi/guides/getting-started/ | Page-level crawl data (could give per-page contrast, alt counts for any subset) | - | CC BY-SA | **X** needs a Google Cloud account; the Almanac sheets hold the aggregates | - |
| 15 | HackerRank Developer Skills Report 2018 | https://www.hackerrank.com/research/developer-skills/2018 | Employers' qualifications; portfolio 80% small / 66% large companies | 39,441 | marketing page | **R** | - |
| 16 | HackerRank Developer Skills Report 2019 | https://www.hackerrank.com/research/developer-skills/2019 | 70,000+ developers; hiring section | 70,000+ | marketing page | **D**, no portfolio/GitHub figure found in the page text | `reports/hackerrank2019.html` |
| 17 | CodePath 2025 Early-Career Hiring Survey | https://www.codepath.org/news/what-do-tech-companies-want-from-new-hires | Readiness signals for early-career engineers | 222 engineering leaders | marketing page | **R** | - |
| 18 | CoderPad State of Tech Hiring 2026 | https://coderpad.io/survey-reports/coderpad-state-of-tech-hiring-2026/ (PDF downloaded, text extraction found no "portfolio", so the web page was used) | Which assessment formats reflect on-the-job ability, developers vs recruiters | 650+ | marketing page | **R**, PDF kept | `reports/coderpad-state-of-tech-hiring-2026.pdf` |
| 19 | CoderPad + CodinGame State of Tech Hiring 2025 | https://coderpad.io/survey-reports/coderpad-and-codingame-state-of-tech-hiring-2025/ | Methods recruiters use; how developers prefer to show skills | "5,000+" | marketing page | **R** | - |
| 20 | Novoresume "The Hiring Landscape" 2025 | https://novoresume.com/career-blog/hr-survey | HR views on personal websites, LinkedIn, online-presence checks | 200+ HR professionals | marketing page | **R** | - |
| 21 | Handshake Class of 2026 outlook (PDF) | https://joinhandshake.com/themes/handshake/dist/assets/downloads/network-trends/class-of-2026-outlook.pdf | Graduate hiring trends | - | marketing | **D**; no mention of portfolio, GitHub or personal website | `reports/class-of-2026-outlook.pdf` |
| 22 | NACE Job Outlook / Internship & Co-op reports | https://www.naceweb.org/ | Skills-based hiring share (reported ~65-70%) | members | paid ($65 non-members) | **X** reports behind payment; free summaries carry no portfolio/GitHub statistic | - |
| 23 | HackerEarth State of Developer Recruitment 2020 | https://www.hackerearth.com/recruit/developer-survey-2020/ | Sourcing channels (LinkedIn 25.7%...) | - | marketing | **X** PDF link 404; web page has no portfolio/GitHub item | - |
| 24 | Dice 2015, "Effectively sourcing talent from GitHub" | https://www.dice.com/recruiting/effectively-sourcing-talent-from-github | Three recruiters' tips: READMEs "more valuable than a resume" | 3 recruiters | article | **D**, quotes not statistics | `reports/dice2015.html` |
| 25 | Marlow & Dabbish CSCW 2013 | https://www.cs.cmu.edu/~xia/resources/Documents/Marlow-cscw13.pdf | GitHub signals employers use | 13 interviews | open PDF | **D** (already used; verified "all 13 interviewees") | `papers/marlow2013.pdf` |
| 26 | Marlow, Dabbish, Herbsleb CSCW 2013 | https://herbsleb.org/web-pubs/pdfs/marlow-impression-2013.pdf | Cues for judging coding ability | 18 | open PDF | **D** | `papers/marlow_impression2013.pdf` |
| 27 | Singer et al. CSCW 2013 | https://leif.me/papers/Singer2013.pdf | Recruiters' use of developer profile sites | 83 questionnaires + 26 interviews (12 recruiters) | open PDF | **D** | `papers/singer2013.pdf` |
| 28 | Oliveira, Souza, Figueiredo IJSEKE 2024 | https://labsoft-ufmg.github.io/publications/2024/ijseke-johnatan-2024.pdf | 15 recruiters think aloud over two GitHub profiles | 15 | open PDF | **D** | `papers/oliveira2024.pdf` |
| 29 | Kuttal et al. 2021, Visual Resume | https://par.nsf.gov/servlets/purl/10357418 | How 10 people compare candidates on GitHub/Stack Overflow | 10 | open PDF | **D** | `papers/kuttal2021_visual_resume.pdf` |
| 30 | Behroozi, Parnin, Barik, "Hiring is Broken", VL/HCC 2019 | https://web.eecs.umich.edu/~weimerw/2025-481F/readings/hiring-is-broken.pdf | What developers say about technical interviews | 46,115 Hacker News comments | open PDF | **D** (context, not portfolios) | `papers/behroozi2019.pdf` |
| 31 | Behroozi et al., "Debugging Hiring", ICSE-SEIP 2020 | https://par.nsf.gov/servlets/purl/10139114 | Technical-interview process | - | open PDF | **D** (context only) | `papers/behroozi2020_debugging_hiring.pdf` |
| 32 | "Impact of generative-AI code tools on software engineer hiring: recruiters' experiences" | https://arxiv.org/pdf/2409.00875 | Recruiter interviews | 32 | open PDF | **D** (context only) | `papers/genai_recruiters_2024.pdf` |
| 33 | Abou El-Komboz & Goldbeck 2023 (job moves and open-source activity) | https://ideas.repec.org/p/rco/dpaper/453.html | ~22,900 developers; movers ~16% more OSS-active while searching | 22,900 | working paper | **M** (abstract only, via Vamo's summary) | - |
| 34 | Vaishampayan et al. SANER 2025, GitHub-supported resume matching | https://conf.researchr.org/details/saner-2025/saner-2025-papers/47/ | Survey of 48 candidates/recruiters on GitHub signals | 48 | - | **M** (abstract only, via Vamo's summary) | - |
| 35 | UXfolio 2026 | https://blog.uxfol.io/how-hiring-managers-review-ux-portfolios | Design-portfolio review habits | 100+ | marketing | **D** (already used) | `reports/uxfolio.html` |
| 36 | Profy.dev 2021 | https://profy.dev/article/portfolio-websites-survey | Recruiters on developer portfolio sites | 60+ | marketing | **X** page did not respond from this machine today (HTTP 000); relies on SOURCES.md reading | - |
| 37 | arXiv 2605.16701, "What's inside a GitHub repository? 10K projects" | https://arxiv.org/pdf/2605.16701 | Repository README present 77.8% (2016) -> 95.3% (2026) | 10,000 repos | arXiv | **M** (figure via search snippet; paper not opened; about repository READMEs, not profile READMEs) | - |
| 38 | "73% of hiring managers: portfolio > resume", "54/62/75% look at GitHub" attributed to Stack Overflow 2024/25 | hakia.com, techtrendi.com | - | - | - | **X untraceable**: Stack Overflow surveys developers, and no schema 2016-2025 has such a question | - |
| 39 | "86% of employers visit portfolio site", "3x callbacks", "50% higher chance (CareerBuilder)", "Behance recruiters spend 18 minutes", "Hover: 71% of 121 hiring managers" | various blogs | - | - | - | **X untraceable** (no original survey or method found) | - |
| 40 | GitHub profile-README prevalence study; Hired/Karat/Greenhouse/Wellfound/TripleByte reports | searched | Would give profile README share / portfolio use | - | - | **X** nothing open found | - |

---

## 2. The per-check pass-rate table (what the reviewer can say)

"Pass" = the page passes. Home pages. Lighthouse audits applied by HTTP Archive to the whole crawl. "Of pages where it applies" removes pages where the audit is not applicable (an image-alt audit does not apply to a page with no images); "of all pages" keeps them. Computed by `pass_rates.py` (output `pass_rates.csv`, 92 rows incl. inner pages and 2024), headline file `benchmarks.json`.

| Reviewer check (`portfolio.js` id) | Lighthouse audit | **July 2025, desktop** (12.1M pages) | **July 2025, mobile** (15.4M pages) | June 2024 d / m | Cross-check, other tool | Exact table |
|---|---|---|---|---|---|---|
| `title`: page has a title | document-title | 98.77% (all pages 97.37%) | 98.62% (96.26%) | 98.79 / 98.65 | Almanac SEO Stats: has `<title>` 98.46% d / 98.39% m (home); WebAIM does not test it | Web Almanac 2025 SEO workbook, sheet **Lighthouse Seo Stats 2025**; sheet **SEO Stats 2025** |
| `description`: meta description | meta-description | **66.08%** (all pages 65.17%) | **66.31%** (64.74%) | 65.27 / 65.48 | Almanac element-presence count 70.6% d / 70.7% m (home pages; counts empty tags); inner pages only 58.9% / 57.6% | same sheets; sheet **SEO Stats 2025** |
| `lang`: html lang | html-has-lang | **88.03%** (86.78%) | **88.53%** (86.41%) | 86.19 / 86.71 | WebAIM Feb 2026: missing document language on **13.5%** of home pages, so 86.5% have it. Of pages that have it, 99.5% carry a valid value (html-lang-valid) | same sheet; https://webaim.org/projects/million/ |
| `alt`: images have alternative text | image-alt (pages with images) | **67.78%** (63.70% of all pages) | **69.10%** (64.01%) | 65.24 / 66.22 | WebAIM 2026: 53.1% of home pages have at least one image missing alt, so 46.9% have none missing; 16.2% of all images lack alt (not counting `alt=""`). Almanac 2025, all pages: ~13-14% of images have no alt attribute and ~30% an empty alt | same sheet; sheet **Image Alt Stats 2025**; WebAIM 2026 "Images and Alternative Text" |
| `links`: link text says where it goes | link-text | **84.64%** | **86.64%** | 83.53 / 85.80 | WebAIM 2026: 15.2% of home pages have ambiguous link text ("click here", "more"), so 84.8% pass. Two tools, same answer. WebAIM 2020 was 23.2% | same sheet; WebAIM "Links" |
| (not a check yet) links have a name | link-name | 38.18% | 38.44% | 35.76 / 36.11 | WebAIM 2026: empty links on 46.3% of home pages (53.7% pass). The two tools disagree by 15 points; both say fewer than 55% of sites pass | same sheet; WebAIM |
| `crawl`: not noindex | is-crawlable | **97.64%** | **98.12%** | 97.91 / 98.32 | `<meta name=robots content=noindex>` on only 0.83% d / 0.70% m of all home pages (Almanac 2025 robots meta, rendered DOM); the rest of the failures are `X-Robots-Tag` headers and `unavailable_after`. Inner pages fail far more often (is-crawlable 95.8% d / 92.6% m) | sheets **Lighthouse Seo Stats 2025**, **Robots Meta Usage 2025**, **SEO Stats 2025** (total pages). Computed in `make_benchmarks.py` |
| `viewport`: set up for phones | viewport (width or initial-scale) | **92.63%** | **94.93%** | 91.10 / 93.90 | Almanac text: meta viewport on 93.1% d / 95.2% m (pages). WebAIM: not tested | same sheet; `almanac/2025-seo.md` "viewport meta tag" |
| contrast (not computed by reviewer, needs rendering) | color-contrast | **29.36%** | **30.61%** | 27.68 / 29.16 | WebAIM 2026: low-contrast text on **83.9%** of home pages (16.1% pass), up from 79.1% in 2025. Lighthouse and WAVE differ in rules; both say a large majority of sites fail | same sheet; WebAIM "Low Contrast Text" |
| legible font size (mobile only) | font-size | n/a | 92.07% | n/a / 91.10 | - | same sheet |

Trend, same Lighthouse audits, monthly report series (`httparchive_timeseries.csv`): latest month Dec 2026, mobile: image-alt pass 68.33% (65.08% Dec 2025); color-contrast 32.05% (30.31%); link-name 46.83% (37.46%: a 9-point jump in one year, probably an audit/engine change, [INFERENCE] not checked); link-text 88.58% (86.84%). These series count all pages in the monthly crawl without separating home from inner pages and use "percent of pages passing", so they are slightly higher than the home-page rows above.

WebAIM 2019-2026 (`webaim_errors_by_year.csv`), % of home pages that FAIL: low contrast 85.3 / 86.3 / 86.4 / 83.9 / 83.6 / 81 / 79.1 / **83.9**; missing alt 68 / 66 / 60.6 / 55.4 / 58.2 / 54.5 / 55.5 / **53.1**; missing form labels 52.8 ... **51**; empty links 58.1 ... **46.3**; empty buttons 25 ... **30.6**; missing language 33.1 ... **13.5**. Average 56.1 detected errors per home page; 95.9% of home pages have at least one detected WCAG failure. WebAIM site categories, 2026: Careers 46.2 errors/page (17.7% better than average), Technology & Computing 49.0 (12.6% better), Education 48.9, Arts & Entertainment 60.4 (7.7% worse). TLD: .io 34.9, .dev not listed, .com 56.2.

### Core Web Vitals (LCP 2.5 s, INP 200 ms, CLS 0.1 at the 75th percentile)

Share of origins with a **good** experience, CrUX via HTTP Archive, Nov 2026 (`cruxPassesCWV`, `cruxFastLcp`, `cruxFastInp`, `cruxSmallCls`; https://cdn.httparchive.org/reports/<metric>.json):

| | all three good | LCP | INP | CLS |
|---|---|---|---|---|
| mobile | **54.4%** (50.0% Nov 2025) | 67.4% | 79.0% | 83.7% |
| desktop | **62.1%** (57.5%) | 79.9% | 97.5% | 75.3% |

The Web Almanac 2025 performance workbook, sheet **Core Web Vitals 2025** has the same at July 2025 (phone 48.5%, desktop 56.1%), and the 2025 chapter text gives the monthly series since 2019. Median page weight Dec 2026: 2,565 KB mobile, 2,900 KB desktop; median images 792 KB / 951 KB; median requests 67 / 72.

### By stack (the rows a student portfolio actually lives on)

HTTP Archive Technology Report, month 2026-11, CrUX origins (`tech_rates.csv`; script `tech_report.py`; API https://cdn.httparchive.org/v1/cwv?technology=<name>&start=2026-11-01). m = mobile, d = desktop.

| Stack | Origins (mobile) | Share of all origins | All three good m / d | LCP good m / d | INP good m / d | CLS good m / d | Median page KB (m) |
|---|---|---|---|---|---|---|---|
| **All sites** | 8,095,300 | 100% | **54.4 / 62.1** | 67.4 / 79.9 | 79.0 / 97.4 | 83.7 / 75.3 | 2,482 |
| Wix | 156,757 | 1.94% | **82.2 / 88.8** | 86.5 / 92.3 | 92.0 / 99.8 | 97.5 / 95.7 | 2,987 |
| Squarespace | 78,301 | 0.99% | 72.8 / 72.5 | 78.7 / 91.7 | 97.0 / 99.8 | 90.6 / 78.9 | 3,625 |
| Webflow | 54,108 | 0.67% | 74.8 / 83.3 | 82.8 / 95.0 | 88.0 / 99.2 | 93.8 / 87.5 | 3,327 |
| Framer Sites | 10,802 | 0.13% | 72.8 / 88.2 | 85.2 / 95.9 | 80.8 / 98.4 | 94.3 / 92.5 | 2,770 |
| WordPress | 2,398,535 | 29.68% | 50.6 / 55.2 | 57.9 / 70.4 | 90.2 / 99.2 | 87.9 / 75.5 | 2,669 |
| Weebly | 15,312 | 0.19% | 41.0 / 54.7 | 44.9 / 68.3 | 69.5 / 92.4 | 48.4 / 56.2 | 3,018 |
| GitHub Pages | 17,244 | 0.21% | **69.7 / 80.1** | 84.5 / 94.9 | 74.9 / 95.6 | 91.5 / 85.7 | 887 |
| Vercel | 181,151 | 2.26% | 47.6 / 67.7 | 62.4 / 82.0 | 65.1 / 94.2 | 83.6 / 82.3 | 1,480 |
| Netlify | 44,344 | 0.55% | 47.0 / 62.6 | 60.2 / 79.2 | 70.8 / 93.9 | 81.5 / 77.0 | 1,409 |
| Next.js | 441,773 | 5.48% | **41.1 / 60.9** | 58.7 / 78.2 | 62.0 / 94.2 | 77.0 / 76.0 | 1,908 |
| React | 1,279,393 | 15.85% | 46.0 / 57.1 | 60.5 / 74.7 | 69.6 / 94.2 | 77.9 / 73.1 | 2,774 |
| Vue.js | 591,289 | 7.28% | 37.0 / 52.5 | 55.4 / 76.3 | 60.5 / 96.0 | 64.6 / 66.1 | 3,063 |
| Gatsby | 8,364 | 0.10% | 44.9 / 60.1 | 67.3 / 84.0 | 75.2 / 92.2 | 70.6 / 72.4 | 2,394 |
| Svelte | 94,494 | 1.17% | 56.7 / 67.0 | 74.9 / 86.0 | 74.5 / 96.7 | 83.6 / 76.7 | 3,828 |
| Astro | 61,659 | 0.78% | 74.5 / 85.6 | 84.5 / 93.7 | 85.1 / 97.0 | 94.2 / 90.9 | 1,183 |
| Hugo | 5,884 | 0.07% | 78.9 / 84.1 | 89.2 / 96.1 | 90.3 / 99.2 | 91.9 / 87.2 | 1,278 |
| Jekyll | 1,763 | 0.02% | 77.1 / 84.9 | 86.9 / 94.7 | 85.1 / 98.2 | 94.0 / 90.6 | 838 |
| Eleventy | 174 | <0.01% | 85.6 / 86.7 | 89.7 / 97.0 | 91.9 / 99.2 | 97.8 / 90.6 | 865 |
| Elementor (WP page builder) | 796,415 | 9.89% | 39.2 / 45.3 | 44.2 / 57.1 | 87.8 / 99.1 | 89.3 / 75.5 | 2,884 |
| Notion | 260 | <0.01% | 72.7 / 54.4 | 75.6 / 58.9 | 81.7 / 90.9 | 92.2 / 89.4 | 2,621 |

(Also in `tech_rates.csv`: Jimdo 93.5/86.3, Substack 85.4/97.0, GoDaddy builder 82.0/77.6, Ghost 74.5/65.8, Medium 50.2/69.0, Blogger 27.1/59.4, Firebase 30.6/41.0, Angular 17.8/27.8, Tailwind 42.8/63.2, Vite 9.9/59.7. The Vite mobile figure (INP good 13.2%) looks like a detection artefact on a small class of sites; treat as unreliable. Rows with fewer than about 1,000 origins are noise.)

What the stack table can honestly say: on mobile, **a site made with Next.js passes all three Core Web Vitals about 41% of the time, with Vercel 48%, against 82% for Wix, 70% for GitHub Pages and 75% for Astro**; mobile INP is where React-family sites fall behind (62-70% good against 90%+ on WordPress/Squarespace). Page weight explains much of it: GitHub Pages median 887 KB vs Wix 2,987 KB, yet Wix passes more, so server speed and image handling matter as much as bytes.

Per-stack accessibility audits (Web Almanac 2025 accessibility workbook, sheet **lighthouse_a11y_audits_by_cms**, all pages of the crawl, pass = 1 - share of pages with the issue; `cms_audits.csv`, script `cms_audits.py`):

| CMS / builder | image-alt | color-contrast | link-name | html-has-lang |
|---|---|---|---|---|
| WordPress | 79.2% | 23.5% | 29.3% | 98.1% |
| Wix | 97.3% | 79.1% | 58.7% | 100% |
| Squarespace | 91.8% | 50.0% | 52.5% | 100% |
| Webflow | 93.8% | 33.9% | 26.7% | **68.0%** |
| Framer Sites | 95.8% | 38.9% | 28.2% | 86.9% |
| Shopify | 70.8% | 29.6% | 47.0% | 95.7% |
| Weebly | 65.6% | 33.0% | 67.1% | 98.7% |
| Google Sites | 13.6% | 87.3% | 50.7% | 100% |
| GoDaddy builder | 16.4% | 57.7% | 20.5% | 100% |
| Tilda | 87.5% | 16.3% | 22.4% | **21.7%** |
| Jimdo | 88.8% | 22.9% | 9.5% | 100% |

(Google Sites and GoDaddy rows rest on few pages; see the sheet for `pages_total`.) Web Almanac 2025 also ranks builders by average Lighthouse accessibility: Wix 94.2, Squarespace 93.1, WebNode 91.4, Google Sites 90.1, WordPress 85.6; frameworks: Astro 89.2, Next.js 88.1, React 87.6, Angular 85.6; `.edu` TLD 89.1, `.io` 85.8. WebAIM 2026 average errors per home page: Squarespace 33.0, Wix 33.3, WordPress 52.8, Next.js 40.9, React 43.5, Vue 64.6, Astro 9.0.

**Where portfolios sit on stacks (this list, 2,174 entries of `emmabostian/developer-portfolios`, host names only):** 1,235 (56.8%) own domain, 474 (21.8%) `*.vercel.app`, 281 (12.9%) `*.github.io`, 131 (6.0%) `*.netlify.app`, 22 `web.app`, 14 `pages.dev`, 10 `onrender.com`, 6 Framer, 1 Webflow. Of the own-domain sites the TLDs are .com 464, .dev 274, .me 92, .in 81. So 40% of listed developer portfolios run on Vercel, GitHub Pages or Netlify hosting subdomains alone, and that is exactly the stack group with below-average mobile Core Web Vitals (Vercel/Netlify/Next.js) or above-average (GitHub Pages). Output: `work/.../lists/inventory.json` via `list_inventory.py`.

---

## 3. Dataset-by-dataset: schema, size, numbers

**HTTP Archive report timeseries (`ha/`, 73 JSON files, 2.4 MB).** `[ {timestamp, date "YYYY_MM_DD", client desktop|mobile, percent | p10..p90} ]`. Example: `a11yImageAlt` mobile 2026_12_01 = 68.33. Metrics used: a11yImageAlt, a11yColorContrast, a11yLinkName, a11yLabel, a11yButtonName, linkText, canonical, legible, cruxPassesCWV, cruxFast{Lcp,Inp}, cruxSmallCls, a11yScores (p50 89, p10 72, p90 98 Dec 2026), bytes*, req*. Script: `httparchive_timeseries.py`.

**Web Almanac workbooks (`almanac/sheets/*.xlsx` + CSV per sheet).** 2025 SEO sheet **SEO Stats 2025**: columns `client,total,is_root_page,pct_has_title_tag,pct_has_meta_description,pct_has_h1,...,pct_has_canonical,...` (e.g. home, desktop, 12,155,025 pages: title 98.46%, meta description 70.64%, h1 66.35%). Sheet **Lighthouse Seo Stats 2025**: `client,is_root_page,id,num_pages,sites,total_applicable,pct,title,description`; 118 audit ids. Sheet **Robots Meta Usage 2025**: per bot and report, share of pages with each directive. Sheet **Core Web Vitals 2025**: monthly phone/desktop good-LCP/INP/CLS/all-three since 2019. Sheet **web_vitals_by_technology**: 2025-07 per-technology CWV (limited to 999 rows when exported; the Technology Report API above supersedes it). Accessibility: `lighthouse_a11y_audits`, `lighthouse_a11y_audits_by_cms` (21,503 rows), `color_contrast`, `valid_html_lang`, `page_title`, `viewport_zoom_scale` (15% desktop / 13% mobile of all pages disable pinch zoom; 21% / 19% either disable it or cap scale at 1), `lighthouse_score_by_cms`. Converter: `xlsx_to_csv.py` (cap 5,000 rows per sheet; `lighthouse_a11y_audits_by_cms` was read in full straight from the xlsx by `cms_audits.py`). A parsing caveat found while computing: the 2024 sheet has two columns both called `client`; `pass_rates.py` reads it by position.

**Technology Report API (`cwvtech/`, 216 JSON files).** Per technology: `cwv` (monthly good/tested counts for overall, LCP, CLS, FID, FCP, TTFB, INP; desktop and mobile; 2020-10..2026-11), `lighthouse` (median category scores), `page-weight` (median bytes), `adoption` (origins). `audits` files exist for 2025-07 and 2025-08 only and were rejected (see source 5).

**WebAIM Million (`webaim/`).** HTML only. 2026 text extracted to `million2026_text.txt`; yearly table in `webaim_errors_by_year.csv` (`webaim_parse.py`).

**GitHub Innovation Graph (`innovation_graph/`).** `developers.csv` (5,888 rows: `developers,iso2_code,year,quarter`), `languages.csv` (190,246 rows: `num_pushers,language,language_type,iso2_code,year,quarter`), `licenses.csv`, `git_pushes.csv`, `topics.csv`, ... 2020Q1-2026Q2, economies with 100+ developers. Latest quarter 2026Q2: US 35.06M accounts with activity, India 29.01M, UK 5.95M. US unique pushers by repository language: HTML 979,203; JavaScript 831,629; CSS 761,983; Python 746,215; TypeScript 447,003. US licenses by pushers: MIT 368,904; Apache-2.0 119,522. It shows that HTML/CSS/JavaScript are the languages of the most US pushers, which is why the reviewer's tool detection should include them; it measures nothing about profiles or hiring. (The `developers` column is accounts with any activity and the language columns are unique pushers in the quarter, so do not divide one by the other.)

**Stack Overflow 2017 hiring question (`stackoverflow/survey_2017.csv`, 51,392 rows).** `ImportantHiring*` columns, values `Very important | Important | Somewhat important | Not very important | Not at all important | NA`. Results `other_stats.py` -> `other_stats.out.txt`. % rating important or very important, hypothetical "you are in charge of recruiting":

| Item | all (n≈28.6k) | professional developers (n≈21k) | students (n≈3.8k) |
|---|---|---|---|
| Communication skills | 80.0% | 80.9% | 75.6% |
| Track record of getting things done | 79.4% | 79.5% | 77.4% |
| Knowledge of algorithms and data structures | 63.9% | 60.9% | 76.3% |
| Experience with employer's tools/frameworks | 53.4% | 51.8% | 61.3% |
| Contributions to open source projects | **24.2%** | 21.2% | **36.9%** |
| Educational credentials | 22.5% | 20.3% | 32.4% |
| Previous companies / job titles | 22.8% / 21.7% | 22.1% / 20.9% | 25.5% / 26.3% |
| Stack Overflow reputation | **11.3%** | 9.6% | 17.2% |

Only 24% rate open-source contributions as important, and 39% rate them not very or not at all important. Respondents answered as imagined recruiters, not as hiring managers, and the survey is from 2017, but it is a raw 28.6k-person count, and students, the reviewer's audience, rate public contributions higher (37%) than professionals do.

**Octoverse 2025.** 180M+ developers; 630M repositories; 395M public repositories; **81.5% of all contributions were in private repositories** (63% of repositories are public). Quote for the GitHub check: a public profile shows at most about a fifth of a developer's activity. Source: https://github.blog/news-insights/octoverse/octoverse-a-new-developer-joins-github-every-second-as-ai-leads-typescript-to-1/

---

## 4. Hiring-survey claim table

`hiring_claims.csv` (24 rows; columns claim, N, population, method, sponsor, year, url, status, note; written by `hiring_claims.py`). Headline rows, all read in the primary source:

| Claim | N | Population | Sponsor | Year | URL |
|---|---|---|---|---|---|
| Portfolio valued by 80% of small and 66% of large companies | 39,441 (employers 7,000+) | hiring managers + developers | HackerRank | 2018 | https://www.hackerrank.com/research/developer-skills/2018 |
| Early-career readiness signals: side projects/portfolios 38%, internships 35%, public code like GitHub 34%; degree type 23%, school prestige 17% | 222 engineering leaders | employers hiring early career | CodePath (nonprofit) | 2025 | https://www.codepath.org/news/what-do-tech-companies-want-from-new-hires |
| Recruiters: 11% say portfolio review best reflects on-the-job ability (developers 23%); technical discussion 60%, live coding 60% | 650+ | recruiters + developers | CoderPad | 2026 | https://coderpad.io/survey-reports/coderpad-state-of-tech-hiring-2026/ |
| 20.5% of recruiters use portfolio review to assess technical skills; 71.6% resume review; developers: 33.2% choose portfolio review as best showcase | 5,000+ (recruiter N not given) | recruiters/developers | CoderPad + CodinGame | 2025 | https://coderpad.io/survey-reports/coderpad-and-codingame-state-of-tech-hiring-2025/ |
| Personal websites/blogs viewed positively 28.8%, neutral 67.3%; 86.1% check candidates' online presence at least sometimes (27.2% always) | 200+ HR professionals, all industries | HR | Novoresume | 2025 | https://novoresume.com/career-blog/hr-survey |
| 24.2% rate open-source contributions important; 11.3% Stack Overflow reputation (hypothetical recruiting) | 28,596 | developers/students | Stack Overflow | 2017 | https://survey.stackoverflow.co/ (tabulated here) |
| All 13 interviewees (7 employers, 6 job seekers) said GitHub shows ability more reliably than a resume; 5 of 7 employers: active participation in others' projects is the most reliable signal | 13 | GitHub users | CMU (CSCW) | 2013 | https://www.cs.cmu.edu/~xia/resources/Documents/Marlow-cscw13.pdf |
| 15 recruiters (3 countries): 13 valued seeing languages used, 12 commit frequency, 3 said emoji/icon clutter hurts profiles; for juniors with clean GitHub they look elsewhere | 15 | recruiters | UFLA/UFMG | 2024 | https://labsoft-ufmg.github.io/publications/2024/ijseke-johnatan-2024.pdf |
| Only 1 of 10 evaluators opened candidates' committed code | 10 | mixed | academic | 2021 | https://par.nsf.gov/servlets/purl/10357418 |
| 81.5% of GitHub contributions are in private repos | platform | all | GitHub | 2025 | Octoverse URL above |
| Designers: 65% under 4 min on first pass; 75% stop at broken link | 100+ | UX hiring managers | UXfolio | 2026 | https://blog.uxfol.io/how-hiring-managers-review-ux-portfolios |

Rejected as untraceable (kept in the CSV, `status = untraceable`, so nobody re-adds them): "73% of hiring managers say a portfolio beats a perfect resume" and "54/62/75% look at GitHub" attributed to Stack Overflow 2024/2025 (Stack Overflow surveys developers, and none of the 2016-2025 schemas contains the question); "86% of employers visit a portfolio site", "3x more callbacks", "50% higher chance (CareerBuilder)", "Behance recruiters spend 18 minutes", "83%/87% prefer GitHub", and "Hover: 71% of 121 hiring managers" (original not opened).

Consistency worth stating: every recruiter/hiring study found says the same thing in different words: portfolios and GitHub get opened by a minority-to-majority depending on the question, rarely read in depth (1 of 10 opened code), and are valued below live technical discussion by the recruiters CoderPad asked. None measures interview or offer rates.

---

## 5. Recommended integration (read-only look at `~/internships/site/reviewer/`)

`portfolio.js` `review()` emits `checks[]` with ids `title`, `description`, `lang`, `alt`, `links`, `crawl`, `viewport` and `assess()` adds `linksWork`, `noscript`; `portfolio-page.js` shows PSI field data (LCP/INP/CLS) in "Load speed". `SOURCES.md` section 4 lists the standards but gives no pass share. Add a `base_rate` field per check from `benchmarks.json` and render "X% of popular sites pass; you are in the Y%":

| Reviewer id | `benchmarks.json` key | Sentence the data supports |
|---|---|---|
| `title` | `title` | "98.8% of home pages have a title" (so missing is rare) |
| `description` | `description` | "66% of home pages have a meta description (Lighthouse, 2025); 34% do not" |
| `lang` | `lang` | "88% of home pages declare a language; WebAIM 2026 says 86.5%" |
| `alt` | `alt` | "68-69% of home pages with images give every image alt text (Lighthouse); WebAIM: 47% of home pages have no image missing alt" |
| `links` | `links` | "85-87% avoid 'click here'-style links" |
| `crawl` | `crawl` | "97.6-98.1% of home pages are not blocked; 0.7-0.8% carry a meta noindex" |
| `viewport` | `viewport` | "93-95% set a viewport" |
| contrast (if added) | `contrast` | "Only 29-31% pass Lighthouse; WebAIM 16%" |
| PSI field results | `web_vitals`, `web_vitals_by_stack` | "54% of origins pass all three on phones (62% on desktop); sites on Next.js pass 41%, Wix 82%, GitHub Pages 70%". Also the stack's pass rate can be named when `crawl.js`/`page.js` detects the stack (a `<meta name=generator>` or `*.vercel.app` / `*.github.io` host) |

Also useful: the GitHub check can add "81.5% of contributions happen in private repositories (Octoverse 2025), so a quiet public graph says little"; the open-source-importance line can quote SO 2017 (24% of 28.6k, 37% of students). Always print the population ("popular sites crawled by HTTP Archive in July 2025") next to the number. `SOURCES.md` section 4 should then cite the exact sheet names in the table of section 2.

---

## 6. Still missing

- **Student/small-site pass rates.** No dataset restricts to low-traffic personal sites. Closest: per-stack rows and the `*.github.io`/`*.vercel.app` mix. Could be built by crawling the 2,174 listed portfolios (not done here: instruction was at most one request per site and robots.txt checks; a 2k-request crawl was not requested).
- **Interview/callback outcomes for portfolio or GitHub use.** No open dataset. All hiring evidence is stated opinion.
- **Profile README prevalence and GitHub-profile eye tracking.** None found. GH Archive cannot show prevalence by itself.
- **Raw hiring-survey data** (CodePath, CoderPad, HackerRank): summaries only.
- **WAVE/Lighthouse per-site contrast for small sites** needs BigQuery (`httparchive.*`, blocked without a Google Cloud login).
- **Recruiter N for CoderPad 2025/2026 sub-questions** is not published.

## 7. Files

`pass_rates.py/.csv`, `tech_report.py` + `fetch_techreport.py` / `tech_rates.csv`, `cms_audits.py/.csv`, `httparchive_timeseries.py/.csv`, `webaim_parse.py` / `webaim_errors_by_year.csv`, `other_stats.py` / `other_stats.out.txt`, `list_inventory.py`, `hiring_claims.py/.csv`, `make_benchmarks.py` / `benchmarks.json`, `xlsx_to_csv.py`, `fetch_all.sh` (re-downloads everything; needs a venv with `openpyxl`).
