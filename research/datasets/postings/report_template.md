# Postings slice: independent checks on "what postings ask for"

Made 2026-12-25. Everything below was opened and counted on this machine; numbers come from the scripts in this folder (run order at the end). Raw data is in
`~/internships/work/datasets/postings/` (git-ignored, ~11 GB after deleting regenerable intermediates: the large `prep/*.jsonl` files and the extracted ACS/WDC copies, which `prep*.py` and `acs_majors.py`/`prep_wdc.py` recreate). Figures that are not from a script or a page I read are marked **[INFERENCE]**.

**What is compared.** `site/reviewer/asked.js` (built by `research/requirements/mine.mjs` from 468,241 US postings in the Stapply ATS dataset, CC0, collected December 2026) gives, per role, the share of postings that name each skill, degree, major, citizenship rule and clearance.
`match.mjs` here re-runs **the same title→role rules (`titles.mjs`), the same boilerplate stripping (`about()`), the same skill/degree/major patterns (`skills.js`, `majors.js`) and the same sampling caps (3 postings per employer per role, 3,000 per role)** on every other corpus, so a difference is a difference in the postings, not in the counter. I checked the port: the parallel matcher reproduces the single-threaded one byte for byte on a 26,480-posting corpus.
Wilson 95% intervals are used for both sides (Stapply's k is rebuilt from its rounded % and its n).

## 0. Findings in ten lines

1. **Same-era replication holds.** On LinkedIn postings scraped 19 Mar-18 Apr 2026 (`li2026`, 216,565 US postings after de-duplication) Stapply's skill shares match closely: over 273 role lists / 5,574 skill pairs (role lists with ≥50 postings there) mean |difference| is 5.2 pp, mean signed difference +0.2 pp (corpus minus Stapply), 75% of pairs have overlapping 95% intervals; Spearman rank correlation of the skill ranking is 0.75-0.97 for every focus role list. Caveat: LinkedIn re-lists many employer ATS postings, so `li2026` is a same-period replication, not a proof of independence (overlap with Stapply not measurable here).
2. **Older corpora read lower, and that is posting length, not Stapply.** Skill shares in 2024 LinkedIn, 2021 Dice/CareerBuilder/Monster, 2020 Common Crawl, Ukrainian IT postings and 2023 Google-Jobs skill lists are 4-16 pp lower on average than Stapply (−4.0, −6.2, −15.7, −7.9, −7.0 pp). Median description length falls in the same order (li2026 5,047 chars → li2024 3,588 → tm2021 2,853 → djinni 1,677 → wdc 1,325). Restricting every corpus to 4,000-9,000-character descriptions removes the gap: li2024 −0.5 pp (81% of pairs overlap), tm2021 −0.6 pp (68%).
3. **Rankings agree everywhere; levels depend on the era and on how long postings are.** So the reviewer's percentages are right for "2026-style long postings" and about 4-8 pp too high for shorter or older ones. It already carries a build date (`BUILT`, `stale()` in `page.js`); the length effect is worth one sentence on the page.
4. **Genuinely new skills are the one large era effect:** "AI tools" / "AI agents" / "Large language models" in software-engineer postings: Stapply 17% / 17% / n.a.; `li2026` 13% (385/3,000) / 10% (311/3,000) / 13% (378/3,000); Dec 2023-Jan 2024 LinkedIn (n=1,006) 0.8% / 0 / 2.2%; 2021 Dice-led corpus (n=3,000) 0.1% / 0 / 0; Djinni 2020-23 (n=2,165) 0.2% / 0 / 0.1%. Hacker News "Who is hiring" shows LLM mentions going 0% (≤2022) → 4% (2023) → 9% → 12% → 14% (2026).
5. **Roles where Stapply is out of line with `li2026`** (≥8 pp apart and non-overlapping intervals, role lists with ≥100 postings there): AI engineer (`job:ai`) and AI intern (`intern:ai`) are lower in Stapply (job: Machine learning 46 vs 61, Python 53 vs 67, AWS 27 vs 37; intern: Python 66 vs 75, ML 55 vs 65); ML engineer: Generative AI 17 vs 26 (Stapply low; every length-matched corpus agrees with li2026); data engineer Python 65 vs 75 (here the older length-matched corpora side with Stapply, so `li2026` may be the high one); embedded (job) Firmware 60 vs 48, Sensors 30 vs 20, Oscilloscopes 33 vs 23 (Stapply high; older length-matched corpora side with Stapply); embedded intern C++ 80 vs 51, Python 73 vs 46 (li2026 n=35, so wide). 627 of 4,459 pairs (14.1%; 212 role lists with ≥100 `li2026` postings) are flagged overall; tech groups: Software 12.2%, Hardware 8.2%, Engineering 11.6%, Data and AI 13.4%; the highest rates are in non-tech groups (Office and service 25%, Science and health 19%). **[INFERENCE]** The AI-role gap is a role-definition effect (`\bai\b` in a title also catches non-engineering "AI" titles; LinkedIn's scrape was driven by queries such as "AI engineer" and "machine learning engineer").
6. **Degrees, citizenship/export control and clearance agree with `li2026` within a few points** for software, ML, analyst, data engineering, embedded and electrical (tables in section 3.3), e.g. embedded (job) citizenship/export 20% vs 20%, clearance 16% vs 16%.
7. **"Names a bachelor's" is not "requires a bachelor's".** BLS ORS (employer-reported minimum requirements, 2025): bachelor's is the minimum for 75.8% of software developers, 97.4% of mechanical engineers, 94.5% of civil engineers, 82.1% of financial analysts, 71.6% of computer systems analysts, 30.4% of graphic designers; Stapply postings *name* a bachelor's in 53%, 79%, 70%, 78%, 71% (IT-analyst list), 44% respectively (job lists). Stack Overflow: 76-77% of professional developers hold at least a bachelor's in every year 2019-2025.
8. **Who actually gets these jobs (ACS 2024):** employed software developers aged 21-29 hold a computing degree 49% of the time (Computer Science 43%, Computer Engineering 11%, Electrical Engineering 5%), 89% have a bachelor's or more, 19% are not US citizens. Mechanical engineers aged 21-29: 60% Mechanical Engineering, 81% any engineering field.
9. **Interns are the thin spot.** Only `li2026` has enough internship prose (7,451 US postings flagged internship before de-duplication; after it 292 software, 142 ML, 105 analyst, 115 electrical, 114 mechanical, 35 embedded). Every other prose corpus has ≤41 internships per focus role. The only other intern data with volume are the Google-Jobs skill lists (US 2023: data analyst 943, data scientist 1,304, data engineer 225, but only ~250 vocabulary terms). SimplifyJobs (14,985 listings) and HeadcountLabs (50,621 US internship titles) give role mix and degree lists, no text.
10. **Not obtainable:** interview/callback outcomes for student resumes; the Kaggle 1.3M LinkedIn dump with text (login); ESCO bulk CSV (e-mail gate; the open API was used); Lightcast/Burning Glass/Handshake aggregates (no open data; only press summaries).

## 1. Every source looked at

Status: **downloaded** (opened, counted), **API** (queried, saved), **read** (page read, numbers quoted), **metadata only**, **blocked**, **rejected** (reason).
Local path root = `~/internships/work/datasets/postings/`.

| # | Source | URL | What it measures | N | License | Status | Local path |
|---|---|---|---|---|---|---|---|
| 1 | **Stapply job postings** (reference, already used) | huggingface.co/datasets/stapply/job-postings | ATS-crawl postings, full text | 468,241 US used | CC0 | reference | (`~/internships/work/`) |
| 2 | **LinkedIn Mar-Apr 2026 role-query scrape** "AI-Era SWE Job Postings 2024-2026" | huggingface.co/datasets/Zenodo-ML/AI-Era-Software-Engineering-Job-Postings-2024-2026-LLM-Labels | LinkedIn postings (title, company, description, level) found by dozens of role queries incl. electrical/mechanical/civil engineer, data scientist, registered nurse | 363,060 (346,716 US-located; 216,565 after company+title de-dup; 7,451 internship-level or -titled) | card says `other` (research release) | **downloaded**, matched (`li2026`) | `hf/Zenodo-ML_*scraped_postings.parquet` (520 MB); `unified_core.parquet` (807 MB, derivative with LLM labels, not used) |
| 3 | **LinkedIn Dec 2023-Jan 2024, Kaggle "arshkon" dump** (HF mirror jmparejaz/mintic_linkedin-job-postings) | huggingface.co/datasets/jmparejaz/mintic_linkedin-job-postings | LinkedIn postings with description | 123,849 (85,925 US de-duped) | not stated on the HF card (Kaggle original not checked) | **downloaded**, matched (`li2024`) | `hf/mintic_linkedin.parquet` |
| 4 | LinkedIn 2023 subset (xanderios/linkedin-job-postings) | huggingface.co/datasets/xanderios/linkedin-job-postings | 33,246 of the same dump (Aug-Nov 2023, with `formatted_work_type`) | 33,246 (228 internships) | MIT | downloaded, matched once as a sanity corpus; **not used in comparisons** (subset of #3) | `hf/xanderios_jobs.parquet` |
| 5 | **LinkedIn Jan 2024 "1.3M jobs & skills"** (pwrpff/linkedin-jobs-skills-2024) | huggingface.co/datasets/pwrpff/linkedin-jobs-skills-2024 | title + extracted skill list per posting (no prose) | 1,348,454 postings; 1,294,374 skill lists; 614,103 US de-duped | ODC-By | **downloaded**, matched with skill lists (`li2024skills`) | `hf/pwrpff_*` (250 MB) |
| 6 | LinkedIn Jan 2024 AI/data subset with full text (everyinfra) | huggingface.co/datasets/everyinfra/linkedin-ai-data-jobs-skills-2026 | summaries for 12k AI/data postings from #5's scrape | 12,235 (7,315 US de-duped) | Apache-2.0 | **downloaded**, matched (`li2024ai`) | `hf/everyinfra_*` |
| 7 | **Dice / CareerBuilder / Monster / AARP, Sep 2021** (techmap "International Job Postings", via 2024-mcm-everitt-ryan) | huggingface.co/datasets/2024-mcm-everitt-ryan/job-postings-english-clean | job-board postings with full text, 2021 | 1,760,394 (682,201 US; 499,780 de-duped) | HF card none; row field says CC BY-NC-ND 4.0 (**non-commercial: internal calibration only**) | **downloaded**, matched (`tm2021`) | `hf/everitt_00..22.parquet` (4.6 GB) |
| 8 | **Web Data Commons schema.org JobPosting, Common Crawl Sept 2020** | webdatacommons.org/structureddata/schemaorgtables/ | JobPosting JSON-LD/microdata from 33,570 sites | 3,061,693 rows (2,970,047 read; 801,981 English-looking; 351,797 de-duped; only 7,234 hit a role) | Common Crawl terms of use (third-party content) | **downloaded**, matched (`wdc2020`); descriptions are short | `wdc/*.zip` (1.3 GB; extracted copy deleted) |
| 9 | **Djinni / dev.ua IT postings (Ukraine), 2020-2024** (lang-uk) | huggingface.co/datasets/lang-uk/recruitment-dataset-job-descriptions-english | English IT job descriptions, mostly Ukrainian employers, published 2020-01..2023-09 | 141,897 (123,261 de-duped English) | MIT | **downloaded**, matched (`djinni`); non-US | `hf/lang-uk_*` |
| 10 | **Google Jobs "data_jobs" 2023** (lukebarousse) | huggingface.co/datasets/lukebarousse/data_jobs | title, schedule type, `job_no_degree_mention`, vocabulary-extracted skills | 785,741 (206,292 US) | Apache-2.0 | **downloaded**, tabulated (`datajobs2023`); search-driven toward data roles | `hf/lukebarousse_data_jobs__data_jobs.csv` |
| 11 | **Hacker News "Ask HN: Who is hiring?"** (brusic) | huggingface.co/datasets/brusic/hacker-news-who-is-hiring-posts | monthly job ads from startups, 2011-2026 | 359 threads, 96,539 comments (94,590 in permanent threads; 71,162 look like ads) | MIT (content © posters) | **downloaded**, counted by year | `hf/brusic_*.parquet` |
| 12 | **Stack Overflow Developer Survey 2017-2026** | github.com/StackExchange/Survey (Git LFS via media.githubusercontent.com) | tools, education, experience of developers | 2025: 49,191 respondents; 2023: 89,184 | ODbL 1.0 / DbCL | **downloaded**, analysed 2019-2025 (2026 has a different schema) | `so/{year}_results.csv`, 1.3 GB |
| 13 | **O*NET 31.1** (Education, Job Zones, Software Skills with Hot Technology / In Demand flags) | onetcenter.org/database.html | incumbent-survey education, analyst ratings, technology examples | 1,000+ occupations; education survey n≈16-29 per occupation | CC BY 4.0 | **downloaded**, analysed for focus roles | `onet/db_31_1_text/` |
| 14 | **BLS Occupational Requirements Survey (ORS) 2025** | download.bls.gov/pub/time.series/or/ | % of jobs whose employer requires bachelor's / prior experience / licence, days of prior experience | national, civilian, by detailed SOC | public domain | **downloaded**, analysed | `bls/ors/` |
| 15 | BLS Employment Projections (education.xlsx, occupation.xlsx) and OEWS May 2024 national | bls.gov/emp/ind-occ-matrix/ ; bls.gov/oes/ | typical entry-level education, experience, training; wages and employment | ~830 occupations | public domain | **downloaded**, not analysed beyond one OOH page check (software developers: bachelor's, no experience, no OJT) | `bls/*.xlsx`, `bls/oesm24nat.zip` |
| 16 | **ACS 2024 1-year PUMS** | census.gov/programs-surveys/acs/microdata.html | occupation (SOC), degree level, field of degree, citizenship, age of employed people | 1,608,021 employed records (~168.7M workers) | public domain | **downloaded**, analysed | `acs/csv_pus_2024.zip` (extract `psam_pus{a,b}.csv` before running `acs_majors.py`) |
| 17 | **IPEDS Completions 2022-23** | nces.ed.gov/ipeds/datacenter | bachelor's degrees awarded by field | 1,985,289 bachelor's (first major) | public domain | **downloaded**, analysed | `ipeds/` |
| 18 | **USAJOBS Historic JOA API** | data.usajobs.gov/api/historicjoa | federal announcements: series, clearance, hiring path (no duty text) | 2024-2026, 23 engineering/IT/data/finance/design series | public domain | **API** (needs a non-default User-Agent; default curl gets Akamai 403) | `misc/usajobs/` |
| 19 | **ESCO v1.2 occupation→skill links** | ec.europa.eu/esco/api | expert essential/optional skills per occupation | 18 focus occupations | CC BY 4.0 **[INFERENCE: from ESCO's reuse policy; not re-checked]** | **API** (bulk CSV needs an e-mail address) | `esco/esco_focus.json` |
| 20 | **SimplifyJobs Summer20xx-Internships / New-Grad-Positions** | github.com/SimplifyJobs/ | community-curated listings with category and Simplify's degree list | 18,550 internship (14,985 unique) + 17,694 new-grad listings, 2026-04-29..12-25 | none stated (GitHub API returned null) | **downloaded**, analysed | `misc/simplify/` |
| 21 | **HeadcountLabs internships snapshot 2026-10-19** | huggingface.co/datasets/HeadcountLabs/internships | internship/co-op postings from employer hiring systems; titles, no text | 150,057 (50,621 US company+title) | ODbL | **downloaded**, role mix | `hf/HeadcountLabs_*` |
| 22 | spacejobsnow aerospace internships Summer 2027 | huggingface.co/datasets/spacejobsnow/aerospace-internships-summer-2027 | open internships per space employer | 20 employers (ESA 164 ...) | CC BY 4.0 | downloaded; too small to use | `hf/spacejobsnow_*` |
| 23 | theirstack US postings sample | huggingface.co/datasets/theirstack/united-states-job-postings-dataset | 5,000 US postings, metadata only | 5,000 | CC BY 4.0 | downloaded; no text → unusable | `hf/theirstack_*` |
| 24 | jobdatalabs/ats-job-postings; NextGig multi-ATS (112,816); makenomistakesllc tech 9-ATS; wjewell3 career sites (1.67M, no text); minmaxxxer salary postings (5,197) | huggingface.co/datasets/... | employer ATS boards (same family as Stapply) | 0.01-1.7 M | mixed | **rejected**: not independent of Stapply, or no text | - |
| 25 | fact-den Indeed sample; everyinfra LinkedIn+Indeed AI/ML 2025; fliarbi India+US 2026 (no text); JobOpportunitiesAPI (text removed); cyberjobs | huggingface.co/datasets/... | Indeed/LinkedIn samples | 1,000-25,000 | mixed | **metadata only**: too small or no description | - |
| 26 | **Kaggle arshkon LinkedIn 124k and asaniczka 1.3M with descriptions** | kaggle.com/datasets/arshkon/..., asaniczka/... | the originals of #3-#6 | 124k / 1.3M | CC BY-SA / ODC-By **[INFERENCE]** | **blocked** (Kaggle login); #3, #5, #6 are the HF mirrors | - |
| 27 | ESCO bulk CSV (occupationSkillRelations, 126k links) | esco.ec.europa.eu/en/use-esco/download | full occupation-skill table | ~3,000 occupations | CC BY 4.0 | **blocked** (link is e-mailed after a privacy form); API used instead | - |
| 28 | Lightcast Open Skills; Lightcast / Burning Glass Institute reports | lightcast.io; burningglassinstitute.org | skills taxonomy; share of postings requiring degrees | - | account / paywall | **blocked / not open**; one secondary summary found: Lightcast data show 0-3-year-experience engineer postings +47% since Oct 2023 (hackreactor.com; **not verified at the primary**) | - |
| 29 | **NACE Job Outlook 2026 / Internship & Co-op report** | careerhub.ufl.edu/blog/2026/06/30/... (page read; NACE primary is member-only) | employer screening and internship conversion | NACE employer survey | summary quoted | **read (secondary)**: 42% of employers plan to screen GPA in 2026 (73% in 2019); ~70% hire on skills; internship conversion 63.1% for 2024-25 interns (search-engine summary of NACE; not verified at NACE) | `misc/*.html` |
| 30 | **Indeed Hiring Lab, "AI and Job Postings", 2026-07-08** | hiringlab.indeed.com/2026/07/08/... | software-development posting share, AI mentions, seniority | Indeed US postings | free to quote | **read**: page confirms entry-level concerns; the numeric claims in my search summary (4.5% of Q1-2026 software postings entry-level, 69.3% senior) are from a secondary blog, **not verified** | `misc/*.html` |
| 31 | JobHop (aida-ugent), JetBrains State of Developer Ecosystem, Kaggle ML & DS survey, GitHub Octoverse | huggingface.co/datasets/aida-ugent/JobHop etc. | career histories mapped to ESCO / developer surveys | - | - | **metadata only** (JobHop is resume-derived job transitions, not postings; JetBrains and Kaggle raw data not found open/ungated here); Innovation Graph is held by the PortfolioWebData slice | - |
| 32 | Adzuna / Jooble / Indeed / Glassdoor / LinkedIn live | - | - | - | API key or login | **not attempted** (rules) | - |

Count: 32 rows, 40+ distinct sources evaluated; 21 downloaded or queried and analysed.

## 2. What each downloaded dataset contains and supports

### 2.1 Posting corpora (all counted with the reviewer's own patterns)

| Corpus | Schema used | Postings after US filter and company+title de-dup | Matched a role | Median description |
|---|---|---|---|---|
| `li2026` (#2) | uid, title, company, location, job_level (entry level, mid-senior, **internship**...), job_function, description (markdown, unescaped), search_query, scrape_date | 216,565 | 113,270 | 5,047 chars |
| `li2024` (#3) | one text field: Company_Name, Title, Description, Location, Skills_Desc | 85,925 | 50,369 | 3,588 |
| `li2024ai` (#6) | job_link, job_title, company, job_summary | 7,315 | 5,672 | - |
| `li2024skills` (#5) | job_link→job_skills (comma list), job_title, company, first_seen | 614,103 | 222,983 | skill list only |
| `tm2021` (#7) | companyName, position_name, job_posting, source (dice_us 46k of 76k in shard 0, careerbuilder_us, aarp_us, monster2_us, itjobslist_us) | 499,780 | 229,217 | 2,853 |
| `djinni` (#9) | Position, Long Description, Company Name, Exp Years, Primary Keyword (published 2020-2023) | 123,261 | 66,805 | 1,677 |
| `wdc2020` (#8) | title, description (HTML), hiringorganization, host from filename | 351,797 | 7,234 | 1,325 |
| `datajobs2023` (#10) | job_title_short, job_schedule_type, job_no_degree_mention, job_skills list | US only; groups below | - | skill list |

One sample record (li2026, intern): *"Are you a passionate civil engineering student looking for hands-on experience? BKF is a multi-service infrastructure consulting firm ..." (San Jose, CA; job_level internship).*

**Reliability notes.** `li2026`: role-query driven (e.g. 14,482 "electrical engineer", 10,678 "mechanical engineer", 11,826 "software engineer", 17,565 "data analyst" postings), so each role's sample is the set LinkedIn returned for that query, not a random draw of all postings; one platform, one month; US filter by location text. `tm2021` is an IT-board-heavy 2021 mix (Dice dominates; Java 56% vs 29% in Stapply is a population effect), license NC. `li2024skills` and `datajobs2023` only see a fixed vocabulary of skills, so they under-count anything outside it and Stapply-only terms (AI tools, Debugging, Code review, ...) are not measured at all. `wdc2020` descriptions are short (median 1,325 chars) and sites are global; its low shares are mostly truncation. `djinni` is Ukrainian IT, 2020-2023.

### 2.2 Official and survey data

- **BLS ORS 2025** (`ors_check.py`, `out/ors.md`): employer-reported minimum requirements. Software developers (SOC 15-1252): bachelor's minimum **75.8%**, associate's 5.9%, high school 12.6%, prior work experience required **76%**, mean prior experience 2,435 days (6.7 years), licence/certification 1.3%. Computer and mathematical occupations: bachelor's 52.3%, prior experience 71.6%. Architecture and engineering: bachelor's 67.1%, licence 20.2%.
{{ORS}}

- **O*NET 31.1** (`onet_check.py`): incumbents' required education and "Software Skills" workplace examples flagged *Hot Technology* / *In Demand* (O*NET's own posting-derived flag). Education survey sizes are small (n 16-29 per occupation), so treat as ±10-20 pp. Same skill patterns as the reviewer.
{{ONET}}

- **ACS 2024 PUMS** (`acs_majors.py`): who holds the jobs. Software developers aged 21-29 (n=4,316 records): 69% bachelor's only, 19% master's, 49% computing field, 24% engineering field, 19% non-citizen. Postings name majors far more broadly than workers hold them: Stapply software-intern postings name Computer science 72%, Computer engineering 29%, Electrical engineering 17%; workers aged 21-29 hold CS 43%, Computer Engineering 11%, Electrical Engineering 5% (same order). The "name vs hold" gap is expected because a posting lists several acceptable majors.
{{ACS}}

- **IPEDS 2022-23** (`ipeds_degrees.py`): new-graduate supply by field. CIP 11 (computer and information sciences) 114,751 bachelor's (5.8% of 1,985,289), computer science (11.0701 only) 42,077, mechanical engineering 33,611 (1.7%), electrical/electronics 15,447, civil 14,300, aerospace 6,126, business 368,308 (18.6%), graphic design 19,503.
{{IPEDS}}

- **Stack Overflow Developer Survey** (`so_stats.py`, `out/so_summary.md`): professional developers (self-described) with at least a bachelor's: 77% (2019), 76% (2022), 76% (2023), 77% (2025). 2025 language use among professional developers who are early-career (≤2 years): embedded: C 64%, Python 61%, C++ 50% (n=150); ML: Python 89% (n=330); software (all): JavaScript 56%, SQL 48%, Python 36% (all ages n=22,697). Compare Stapply intern lists: embedded C++ 80, Python 73, C 63; ML Python 79. Different construct (usage, self-selected Stack Overflow visitors, not a hiring corpus) but the language order agrees. Full year-by-year tables in `out/so_summary.md`.

- **Hacker News "Who is hiring?"** (`plain.mjs`): ads naming each skill by year (table H4 in section 3). Startups are terse: Python 21-27% across 2015-2026 (Stapply software engineer: 44%, intern 58%), `intern` named in 2-6% of ads, "new grad/junior/entry" 3-5%.

- **USAJOBS** (`fetch_usajobs.py`, `usajobs_stats.py`): metadata only, federal. Share of announcements that need a named security clearance (Secret or higher): see table. This is the upper bound for the "clearance" shares in `asked.js` (federal civil service plus contractors), not a comparison.
{{USAJOBS}}

- **SimplifyJobs** (`simplify_stats.py`): Simplify's own degree classification for each listing (a listing can allow several degrees). Among software internships with a degree list (3,566 of 4,477), 93% [92-94] allow a bachelor's, 39% a master's, 10% a PhD; AI/ML/Data 74% / 42% / 28%; Hardware 85% / 47% / 22%. `asked.js` names bachelor's / master's / PhD in 62 / 30 / 13 (software intern), 38 / 44 / 62 (ML intern), 70 / 41 / 15 (embedded intern). `asked.js` ML intern names a PhD in 62% (LinkedIn 2026: 57%) against Simplify's AI/ML/Data internships allowing a PhD in 28% (26% allow no bachelor's at all). The constructs differ (named vs allowed) and Simplify's "AI/ML/Data" category also holds data-analyst and data-engineer internships **[INFERENCE]**, so this is a plausibility check, not a calibration. Sponsorship field is "Other" for 99.9% of listings, so it cannot check the citizenship shares.
{{SIMPLIFY}}

- **ESCO** (`fetch_esco.py`): expert occupation-skill links, vocabulary of tasks and knowledge ("embedded systems", "electronics", "mechanics"), not tool names, so only coarse support: embedded developer essential skills include *embedded systems, computer programming, Internet of Things*; electronics engineer essentials include *electronics, design electronic systems, electronic test procedures, physics*; mechanical engineer essentials *mechanical engineering, mechanics, technical drawings, use technical drawing software*; data scientist essentials *data quality, data processing applications, visual presentation of data*. Matches the reviewer's embedded/electrical/mechanical lists qualitatively.
{{ESCO}}

## 3. Cross-corpus comparison with Stapply (`asked.js`)

Corpus key: `li2026` LinkedIn Mar-Apr 2026; `li2026_4to9k`, `li2024_4to9k`, `tm2021_4to9k` = the same corpora restricted to 4,000-9,000-character descriptions (so shorter texts do not lower the share); `li2024` LinkedIn Dec 2023-Jan 2024; `li2024ai` LinkedIn Jan 2024 AI/data subset with full text; `li2024skills` and `datajobs2023` = skill-list corpora; `tm2021` Dice/CareerBuilder/Monster 2021; `djinni` Ukraine; `wdc2020` Common Crawl 2020.
Only skills that Stapply lists for the role (top 24 above 8% and above the all-postings base) can be compared, because `asked.js` stores nothing else. Complete tables for all 16 role lists × all corpora, with k/n for every skill, are in `out/compare.md` (`compare.py`).

### 3.1 Agreement by role

{{HEADLINE}}

### 3.2 Reading the tables

- **Software engineering intern (n=787 vs `li2026` 292):** 23 of 24 skills overlap, mean |Δ| 3.2 pp (Python 58 vs 61, C++ 37 vs 32, Java 32 vs 34, SQL 27 vs 29, REST APIs 28 vs 30; Debugging 33 vs 26 and Git 31 vs 26 are the largest gaps, still inside the intervals). In the 4-9k length band the gap is +1.2 pp, 24/24.
- **ML intern:** 24 of 24 overlap, mean |Δ| 4.8 pp; Machine learning 94 vs 94, Python 79 vs 87, PyTorch 59 vs 56. **Electrical intern** 24/24 (|Δ| 2.8), **mechanical intern** 24/24 (|Δ| 3.5), **data analyst intern** 23/24 (|Δ| 4.8), **data engineer intern** 23/24 (|Δ| 8.4; n=52, wide intervals), **embedded intern** 22/24 but 9.2 pp lower in `li2026` on average (n=35: Stapply 137 postings from 104 employers is the larger sample; embedded interns in LinkedIn are a small, query-driven set).
- **Full-time lists:** software 13/24 (|Δ| 3.0, bias +1.5), ML 14/24 (3.6, +2.0), analyst 19/24 (1.8, +0.9), data engineer 11/24 (4.1, +1.1), embedded 16/24 (4.3, −2.7), electrical 20/24 (2.0, −1.2), mechanical 12/24 (3.1, −1.7). With 3,000 postings on each side intervals are ±2 pp, so a 3-5 pp gap is "different" statistically while still small in practice. Shares that are non-overlapping in the software list: CI/CD 30 vs 36, AWS 30 vs 36, Java 29 vs 33, Agile 24 vs 31, Git 26 vs 29, Troubleshooting 26 vs 22.
- **Rank agreement** (Spearman over listed skills) is 0.75-0.93 for intern lists and 0.76-0.97 for full-time lists in `li2026`; across the other corpora it is 0.15-0.95, with the lowest values for AI roles (0.15-0.46) and the skill-list corpora.
- **Data from Google Jobs (`datajobs2023`) disagrees by design:** it is a 2023 search for data roles with a ~250-term vocabulary. Data scientist (US, n=70,472) names Python 73%, SQL 52%, R 44%; Data analyst (n=78,664) SQL 53%, Excel 40%, Tableau 30%, Python 28%; Data engineer (n=44,144) SQL 69%, Python 66%, AWS 45%, Spark 39%. Stapply's analyst intern lists Excel 57, SQL 52, Python 40, Power BI 49; Stapply's data engineer intern lists Python 81, SQL 79. The `job_no_degree_mention` flag gives the share of US postings that name any degree: data scientist 98%, ML engineer 96%, software engineer 76%, data engineer 73%, data analyst 72%; Stapply names a bachelor's in 40% (ML), 53% (software), 58% (data engineer), 66% (analyst) of full-time postings. "Any degree" includes master's/PhD/associate, so it must be larger than "bachelor's"; the ML and data-scientist gap (96-98% vs 40%) says most ML postings name a master's or PhD instead, which Stapply's ML list shows (master's 35, PhD 31).

### 3.3 Degrees, citizenship/export control, clearance

{{DEGREES}}

### 3.4 Where Stapply is out of line

Table H3 (inside 3.1) lists the 40 largest tech/engineering gaps against `li2026`; the flag list for all groups is `out/flags.json` (627 pairs). Verdict text: "all length-matched corpora agree with li2026" means `li2024_4to9k` and `tm2021_4to9k` side with the 2026 LinkedIn number, i.e. Stapply is the outlier; "length-matched older corpora agree with Stapply: li2026 is the odd one" means the opposite; no suffix means no length-matched corpus had ≥100 postings for that role.

### 3.5 Broad check: every role list

{{BROAD}}

Reading: Stapply vs `li2026` is a replication (75% overlap, bias +0.2). Against length-matched older LinkedIn/Dice corpora 68-81% of 2,741-4,657 pairs overlap with bias −0.5/−0.6. Against short or vocabulary-limited corpora the shares are lower and the overlap collapses (21-44%), consistent with the length explanation. **[INFERENCE]** Text length is a proxy; later postings may also simply ask for more.

## 4. Where it would sharpen the reviewer (read-only look at `site/reviewer/`)

`asked.js` → `LISTS[role] = [n, employers, [skill-id, %...], [major-id, %...], [bachelor, master, PhD, school %], role-of-its-own, pooled, [citizenship %, clearance %]]`, decoded by `score.js: askedOf()` (→ `parts[].share`, `majors`, `degrees`, `citizen`, `clearance`) and shown through `page.js` (`BUILT`, `stale()`).

1. **Keep the skill shares; add provenance.** They survive a same-month replication (mean |Δ| 5.2 pp, bias +0.2) and a length-matched replication on 2021/2024 corpora (−0.5/−0.6 pp). Safe sentence: "postings from December 2026; about 4-8 pp lower in shorter or older postings."
2. **Show uncertainty from `n`.** `LISTS[role][0]` is already stored. Wilson 95% half-widths are ±2 pp at n=3,000, ±3.5 at 787, ±8 at 137 (embedded intern), ±13 at 52. Embedded intern (n=137) and data-engineering intern (n=104) deserve "about" language; the 9.2 pp embedded gap vs `li2026` (n=35) is inside that noise except C++ and Python.
3. **AI roles (`job:ai`, `intern:ai`, key `jAi`/`ai`):** Stapply is 8-15 pp low on core ML skills against `li2026`; either narrow the title rule in `titles.mjs` (`ai` role: require an engineer/scientist/researcher noun) or show the list as "AI-titled roles, mixed".
4. **Era-sensitive skills (`AI tools`, `AI agents`, `Large language models`, `Generative AI`)**: 0% before 2024, ~10-17% in software postings now; rebuild `asked.js` at least twice a year (the `stale()` threshold of 5 months is right) and avoid presenting them as stable requirements.
5. **Degrees: label "names" not "requires".** `degrees[0]` says what postings *name*; ORS says what employers *require* (software developers 75.8%, mechanical 97.4%, civil 94.5%, financial analysts 82.1%, systems analysts 71.6%, graphic designers 30.4%). `degreeFit`/`degreeScore` in `score.js` read `a.degrees`; where postings under-name (software 53 vs 75.8, civil 70 vs 94.5, mechanical 79 vs 97.4), the postings list understates how many employers require a degree, so a missing degree may be treated more leniently than employers do **[INFERENCE: I did not read `degreeFit`]**; ORS could set a floor. For graphic designers the postings (44%) name a degree more often than employers require one (30.4%), because "BA/BS or equivalent experience" counts as naming.
6. **Citizenship/export-control and clearance (`LISTS[role][7]`)** agree with `li2026` to a few points; ACS says 19% of software developers aged 21-29 and 22% of all software developers are non-citizens, so a posting list that names citizenship in 10-20% is plausible, not inflated.
7. **Majors (`LISTS[role][3]`)** rank like ACS holdings (CS > Computer Engineering > Electrical Engineering for software; Mechanical Engineering for mechanical). The share *naming* a major is higher than the share *holding* it (72% vs 43% for CS) because postings list alternatives; do not describe the posting share as "how many have this degree".
8. **Intern calibration:** use `li2026` as a second reading (in `out/li2026.json`) when the posting count behind a list is small; there is no independent older intern text corpus (section 5).

## 5. Still missing

- **Interview/callback outcomes for student resumes.** None found open (Kessler/Low/Sullivan replication data still blocked on openICPSR from this machine; no new source found).
- **Independent 2026 posting text that is not an ATS crawl or LinkedIn.** Indeed/Glassdoor/Handshake are login- or terms-gated; the only Indeed sample found has 1,000 rows. So the same-era check is one source (LinkedIn).
- **Internship text before 2026:** `li2024` has 38-40 internships per focus role at best; `tm2021` ≤ 41. HeadcountLabs and Simplify have no descriptions.
- **Required vs named at detailed occupation level for interns:** ORS covers all workers, not interns.
- **Hardware/embedded/aerospace/robotics older corpora:** Dice and LinkedIn 2024 have 107-116 embedded postings and few aerospace/robotics; WDC has almost none. Those roles rest on `li2026` plus ORS/O*NET/ACS.
- **Bulk ESCO, Lightcast Open Skills, Kaggle LinkedIn originals:** gated (e-mail, account, login).
- **Eye tracking on portfolios/GitHub** is outside this slice (see `gaze` and `portfolio` slices).

## 6. Reproduce

All scripts live in this folder; heavy data in `~/internships/work/datasets/postings/`. Python needs `duckdb pyarrow` in a venv (`~/.venvs/post`, and `LD_LIBRARY_PATH` to a 64-bit libstdc++ on NixOS); node is 22+.

```
python prep.py li2026 li2024 li2024ai djinni tm2021 ; python prep_wdc.py ; python prep_skills.py ; python prep_headcount.py   # -> work/.../prep/*.jsonl
node asked_export.mjs                                              # asked.js -> out/asked.json
node match.mjs prep/li2026.jsonl out/li2026.json                   # same for each corpus; MINLEN=4000 MAXLEN=9000 for *_4to9k; RAW=1 for skill lists
node plain.mjs prep/hn.jsonl out/hn_jobads.json '^[^\n]*\|[^\n]*\|'
python build_datajobs.py ; python so_stats.py ; python onet_check.py ; python ors_check.py ; python acs_majors.py ; python ipeds_degrees.py
python fetch_usajobs.py ; python usajobs_stats.py ; python fetch_esco.py ; python simplify_stats.py
python compare.py ; python headline.py ; python build_report.py
```
