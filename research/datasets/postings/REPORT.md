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
Civilian workers, all industries. Value = percent of workers in the occupation whose job requires it (days for experience). ORS asks establishments about the job's minimum requirement, so this is the official counterpart to 'postings that name a bachelor's'. Latest year per series shown.

- **151252 Software developers**: Associate's minimum 5.9 (2025); Bachelor's minimum 75.8 (2025); High school minimum 12.6 (2025); License or certification required 1.3 (2025); Mean days of prior experience [datatype 02] 2434.7 (2025); Prior work experience required 76 (2025)
- **172141 Mechanical engineers**: Bachelor's minimum 97.4 (2025)
- **172051 Civil engineers**: Bachelor's minimum 94.5 (2025); Mean days of prior experience [datatype 02] 1809.95 (2025); Median days of prior experience [datatype 02] 1460 (2025)
- **132051 Financial and investment analysts**: Bachelor's minimum 82.1 (2025); Mean days of prior experience [datatype 02] 1172.9 (2025); Median days of prior experience [datatype 02] 1095 (2025); Prior work experience required 76.5 (2025)
- **151211 Computer systems analysts**: Bachelor's minimum 71.6 (2025); High school minimum 3.6 (2025); License or certification required 5.9 (2025); Mean days of prior experience [datatype 02] 1125.47 (2025); Median days of prior experience [datatype 02] 730 (2025)
- **271024 Graphic designers**: Bachelor's minimum 30.4 (2025); High school minimum 23.3 (2025); Mean days of prior experience [datatype 02] 967.74 (2025); Median days of prior experience [datatype 02] 730 (2025); No minimum education 8.7 (2025)
- **150000 Computer and mathematical occupations**: Associate's minimum 12.7 (2025); Bachelor's minimum 52.3 (2025); High school minimum 27.2 (2025); License or certification required 7.6 (2025); Master's minimum 1.4 (2025); Mean days of prior experience [datatype 02] 1542.8 (2025); Median days of prior experience [datatype 02] 1095 (2025); No minimum education 6.3 (2025); Prior work experience required 71.6 (2025)
- **170000 Architecture and engineering occupations**: Associate's minimum 9 (2025); Bachelor's minimum 67.1 (2025); High school minimum 15.4 (2025); License or certification required 20.2 (2025); Master's minimum 5.7 (2025); Mean days of prior experience [datatype 02] 1296.13 (2025); Median days of prior experience [datatype 02] 1095 (2025); No minimum education 2.8 (2025); Prior work experience required 56.7 (2025)
- **000000 All civilian workers**: Associate's minimum 5.9 (2025); Bachelor's minimum 17.7 (2025); High school minimum 39.3 (2025); License or certification required 22.9 (2025); Master's minimum 2.6 (2025); Mean days of prior experience [datatype 02] 1047.08 (2025); Median days of prior experience [datatype 02] 730 (2025); No minimum education 32.5 (2025); Prior work experience required 43.4 (2025); Professional degree minimum 1.7 (2025)

- **O*NET 31.1** (`onet_check.py`): incumbents' required education and "Software Skills" workplace examples flagged *Hot Technology* / *In Demand* (O*NET's own posting-derived flag). Education survey sizes are small (n 16-29 per occupation), so treat as ±10-20 pp. Same skill patterns as the reviewer.
762 of 764 reviewer skill patterns compiled in Python `re`; the rest are skipped in the O*NET skill match.


#### software: 15-1252.00 Software Developers (Job Zone 4, survey n=22)
- 15-1252.00 required education (% of incumbents): High School Diploma or the equivalent 3, Associate's Degree or other 2-year degree 5, Bachelor's Degree 85, Master's Degree 5  -> bachelor's 85%, master's 5%, doctoral+ 0%, bachelor's or higher 90%
- asked.js intern:software (n=787) names bachelor's/master's/PhD/HS: [62, 30, 13, 2]
- asked.js job:software (n=3000) names bachelor's/master's/PhD/HS: [53, 17, 5, 3]
- job:software: of 24 listed skills, 24 have a skill pattern; 15 appear as O*NET workplace software examples for these SOCs (REST APIs, Python, SQL, AWS, Java, Git, TypeScript, C++, Docker, React, Kubernetes, JavaScript, Linux, AI tools, C#); 13 flagged Hot Technology; 13 In Demand (REST APIs, Python, SQL, AWS, Java, Git, TypeScript, C++, Docker, Kubernetes, JavaScript, Linux, C#).
  O*NET 'In Demand' software that asked.js does NOT list for job:software: Angular, Azure, HTML and CSS, Jenkins, Jira, Kafka, NoSQL, Node.js, PostgreSQL, Spring Boot, Terraform
- intern:software: of 24 listed skills, 24 have a skill pattern; 14 appear as O*NET workplace software examples for these SOCs (Python, C++, Java, Git, JavaScript, REST APIs, SQL, TypeScript, React, C#, Linux, C, AWS, AI tools); 11 flagged Hot Technology; 11 In Demand (Python, C++, Java, Git, JavaScript, REST APIs, SQL, TypeScript, C#, Linux, AWS).
  O*NET 'In Demand' software that asked.js does NOT list for intern:software: Angular, Azure, Docker, HTML and CSS, Jenkins, Jira, Kafka, Kubernetes, NoSQL, Node.js, PostgreSQL, Spring Boot, Terraform

#### embedded: 15-1252.00 Software Developers (Job Zone 4, survey n=22), 17-2061.00 Computer Hardware Engineers (Job Zone 4, survey n=29)
- 15-1252.00 required education (% of incumbents): High School Diploma or the equivalent 3, Associate's Degree or other 2-year degree 5, Bachelor's Degree 85, Master's Degree 5  -> bachelor's 85%, master's 5%, doctoral+ 0%, bachelor's or higher 90%
- 17-2061.00 required education (% of incumbents): Some College Courses 7, Bachelor's Degree 48, Master's Degree 34, Doctor's Degree - Professional Practice 3, Doctor's Degree - Research/Scholarship 7  -> bachelor's 48%, master's 34%, doctoral+ 7%, bachelor's or higher 93%
- asked.js intern:embedded (n=137) names bachelor's/master's/PhD/HS: [70, 41, 15, 0]
- asked.js job:embedded (n=1677) names bachelor's/master's/PhD/HS: [69, 29, 7, 2]
- job:embedded: of 24 listed skills, 24 have a skill pattern; 11 appear as O*NET workplace software examples for these SOCs (Embedded C or C++, C++, C, Debugging, Firmware, Linux, Python, RTOS, Git, Schematics, Control systems); 4 flagged Hot Technology; 5 In Demand (C++, Firmware, Linux, Python, Git).
  O*NET 'In Demand' software that asked.js does NOT list for job:embedded: AWS, Angular, Azure, C#, Circuit design, Docker, HTML and CSS, Java, JavaScript, Jenkins, Jira, Kafka, Kubernetes, MATLAB, NoSQL, Node.js, PCIe, Perl, PostgreSQL, REST APIs, SPICE simulation, SQL, Simulation, Spring Boot, SystemVerilog, Tcl, Terraform, TypeScript, VHDL, Verilog
- intern:embedded: of 24 listed skills, 24 have a skill pattern; 12 appear as O*NET workplace software examples for these SOCs (C++, Python, Embedded C or C++, Firmware, C, Debugging, RTOS, Linux, Git, Signal processing, Control systems, Computer architecture); 4 flagged Hot Technology; 5 In Demand (C++, Python, Firmware, Linux, Git).
  O*NET 'In Demand' software that asked.js does NOT list for intern:embedded: AWS, Angular, Azure, C#, Circuit design, Docker, HTML and CSS, Java, JavaScript, Jenkins, Jira, Kafka, Kubernetes, MATLAB, NoSQL, Node.js, PCIe, Perl, PostgreSQL, REST APIs, SPICE simulation, SQL, Simulation, Spring Boot, SystemVerilog, Tcl, Terraform, TypeScript, VHDL, Verilog

#### electrical: 17-2071.00 Electrical Engineers (Job Zone 4, survey n=20), 17-2072.00 Electronics Engineers, Except Computer (Job Zone 4, survey n=16)
- 17-2071.00 required education (% of incumbents): Associate's Degree or other 2-year degree 11, Bachelor's Degree 82, Master's Degree 7  -> bachelor's 82%, master's 7%, doctoral+ 0%, bachelor's or higher 89%
- 17-2072.00 required education (% of incumbents): Associate's Degree or other 2-year degree 14, Bachelor's Degree 83  -> bachelor's 83%, master's 3%, doctoral+ 0%, bachelor's or higher 86%
- asked.js intern:electrical (n=444) names bachelor's/master's/PhD/HS: [66, 24, 6, 2]
- asked.js job:electrical (n=3000) names bachelor's/master's/PhD/HS: [79, 21, 5, 2]
- job:electrical: of 24 listed skills, 24 have a skill pattern; 6 appear as O*NET workplace software examples for these SOCs (Schematics, Circuit design, AutoCAD, PCB design, Prototyping, Debugging); 1 flagged Hot Technology; 1 In Demand (AutoCAD).
  O*NET 'In Demand' software that asked.js does NOT list for job:electrical: C++, ETAP or SKM, Excel, Firmware, Hand tools, MATLAB, Microsoft Office, PowerPoint, Python, Revit
- intern:electrical: of 24 listed skills, 24 have a skill pattern; 11 appear as O*NET workplace software examples for these SOCs (Circuit design, Schematics, PCB design, Prototyping, AutoCAD, CAD, Debugging, Simulation, Revit, Firmware, MATLAB); 3 flagged Hot Technology; 4 In Demand (AutoCAD, Revit, Firmware, MATLAB).
  O*NET 'In Demand' software that asked.js does NOT list for intern:electrical: C++, ETAP or SKM, Excel, Hand tools, Microsoft Office, PowerPoint, Python

#### mechanical: 17-2141.00 Mechanical Engineers (Job Zone 4, survey n=24)
- 17-2141.00 required education (% of incumbents): Post-Secondary Certificate 9, Some College Courses 8, Associate's Degree or other 2-year degree 29, Bachelor's Degree 52  -> bachelor's 52%, master's 0%, doctoral+ 0%, bachelor's or higher 53%
- asked.js intern:mechanical (n=491) names bachelor's/master's/PhD/HS: [65, 21, 7, 3]
- asked.js job:mechanical (n=3000) names bachelor's/master's/PhD/HS: [79, 21, 6, 2]
- job:mechanical: of 24 listed skills, 24 have a skill pattern; 6 appear as O*NET workplace software examples for these SOCs (SolidWorks, Prototyping, FEA, AutoCAD, Simulation, 3D modeling); 2 flagged Hot Technology; 3 In Demand (SolidWorks, AutoCAD, Simulation).
  O*NET 'In Demand' software that asked.js does NOT list for job:mechanical: Ansys, Creo, Excel, Microsoft Office, PowerPoint, Python, Revit
- intern:mechanical: of 24 listed skills, 24 have a skill pattern; 8 appear as O*NET workplace software examples for these SOCs (SolidWorks, Prototyping, AutoCAD, FEA, Simulation, 3D modeling, Creo, Revit); 3 flagged Hot Technology; 5 In Demand (SolidWorks, AutoCAD, Simulation, Creo, Revit).
  O*NET 'In Demand' software that asked.js does NOT list for intern:mechanical: Ansys, Excel, Microsoft Office, PowerPoint, Python

#### ml: 15-2051.00 Data Scientists (Job Zone 4, survey n=None), 15-1221.00 Computer and Information Research Scientists (Job Zone 5, survey n=16)
- 15-2051.00 required education (% of incumbents):   -> bachelor's 0%, master's 0%, doctoral+ 0%, bachelor's or higher 0%
- 15-1221.00 required education (% of incumbents): Some College Courses 8, Bachelor's Degree 36, Master's Degree 20, Doctor's Degree - Research/Scholarship 28, Post-Doctoral Training 4  -> bachelor's 36%, master's 20%, doctoral+ 33%, bachelor's or higher 92%
- asked.js intern:ml (n=226) names bachelor's/master's/PhD/HS: [38, 44, 62, 1]
- asked.js job:ml (n=2587) names bachelor's/master's/PhD/HS: [40, 35, 31, 1]
- job:ml: of 24 listed skills, 24 have a skill pattern; 11 appear as O*NET workplace software examples for these SOCs (Python, PyTorch, AWS, TensorFlow, Statistics, Docker, REST APIs, Kubernetes, SQL, Azure, Google Cloud); 9 flagged Hot Technology; 8 In Demand (Python, PyTorch, AWS, TensorFlow, Docker, Kubernetes, SQL, Azure).
  O*NET 'In Demand' software that asked.js does NOT list for job:ml: Airflow, Bash, C++, Excel, Git, Grafana, Hugging Face, Java, JavaScript, Jenkins, LangChain, Linux, Microsoft Office, NumPy, Pandas, Power BI, PowerPoint, Prometheus, Scala, Snowflake, Tableau, Terraform, Vector databases, scikit-learn
- intern:ml: of 24 listed skills, 24 have a skill pattern; 9 appear as O*NET workplace software examples for these SOCs (Python, PyTorch, TensorFlow, Statistics, C++, Git, Simulation, scikit-learn, AI tools); 7 flagged Hot Technology; 6 In Demand (Python, PyTorch, TensorFlow, C++, Git, scikit-learn).
  O*NET 'In Demand' software that asked.js does NOT list for intern:ml: AWS, Airflow, Azure, Bash, Docker, Excel, Grafana, Hugging Face, Java, JavaScript, Jenkins, Kubernetes, LangChain, Linux, Microsoft Office, NumPy, Pandas, Power BI, PowerPoint, Prometheus, SQL, Scala, Snowflake, Tableau, Terraform, Vector databases

#### analyst: 15-2051.01 Business Intelligence Analysts (Job Zone 4, survey n=22)
- 15-2051.01 required education (% of incumbents): Associate's Degree or other 2-year degree 5, Bachelor's Degree 68, Post-Baccalaureate Certificate 5, Master's Degree 23  -> bachelor's 68%, master's 23%, doctoral+ 0%, bachelor's or higher 95%
- asked.js intern:analyst (n=348) names bachelor's/master's/PhD/HS: [64, 27, 5, 1]
- asked.js job:analyst (n=2793) names bachelor's/master's/PhD/HS: [66, 19, 3, 3]
- job:analyst: of 24 listed skills, 24 have a skill pattern; 8 appear as O*NET workplace software examples for these SOCs (SQL, Excel, Statistics, Power BI, Python, Tableau, Data modeling, Data warehousing); 6 flagged Hot Technology; 5 In Demand (SQL, Excel, Power BI, Python, Tableau).
  O*NET 'In Demand' software that asked.js does NOT list for job:analyst: AWS, Azure, Microsoft Office, Oracle ERP, PowerPoint, SAP, Snowflake
- intern:analyst: of 24 listed skills, 24 have a skill pattern; 7 appear as O*NET workplace software examples for these SOCs (Excel, SQL, Power BI, Statistics, Python, Tableau, Data modeling); 6 flagged Hot Technology; 5 In Demand (Excel, SQL, Power BI, Python, Tableau).
  O*NET 'In Demand' software that asked.js does NOT list for intern:analyst: AWS, Azure, Microsoft Office, Oracle ERP, PowerPoint, SAP, Snowflake

#### dataeng: 15-1243.01 Data Warehousing Specialists (Job Zone 4, survey n=23), 15-1243.00 Database Architects (Job Zone 4, survey n=21)
- 15-1243.01 required education (% of incumbents): High School Diploma or the equivalent 4, Post-Secondary Certificate 4, Some College Courses 4, Associate's Degree or other 2-year degree 4, Bachelor's Degree 78, Master's Degree 4  -> bachelor's 78%, master's 4%, doctoral+ 0%, bachelor's or higher 83%
- 15-1243.00 required education (% of incumbents): Post-Secondary Certificate 5, Bachelor's Degree 76, Post-Baccalaureate Certificate 5, Master's Degree 14  -> bachelor's 76%, master's 14%, doctoral+ 0%, bachelor's or higher 95%
- asked.js intern:dataeng (n=104) names bachelor's/master's/PhD/HS: [70, 41, 5, 2]
- asked.js job:dataeng (n=3000) names bachelor's/master's/PhD/HS: [58, 17, 4, 2]
- job:dataeng: of 24 listed skills, 24 have a skill pattern; 14 appear as O*NET workplace software examples for these SOCs (SQL, ETL pipelines, Python, Data cleaning, Data modeling, Data warehousing, AWS, Azure, Spark, Snowflake, Data entry, Git, Airflow, Database design); 8 flagged Hot Technology; 5 In Demand (SQL, Python, AWS, Azure, Snowflake).
  O*NET 'In Demand' software that asked.js does NOT list for job:dataeng: Excel, Microsoft Office, Power BI, PowerPoint, SAP, Tableau
- intern:dataeng: of 24 listed skills, 24 have a skill pattern; 14 appear as O*NET workplace software examples for these SOCs (Python, SQL, ETL pipelines, Data cleaning, Git, Azure, Snowflake, Data modeling, Power BI, Database design, Data warehousing, Spark, AWS, Data entry); 8 flagged Hot Technology; 6 In Demand (Python, SQL, Azure, Snowflake, Power BI, AWS).
  O*NET 'In Demand' software that asked.js does NOT list for intern:dataeng: Excel, Microsoft Office, PowerPoint, SAP, Tableau

#### ai: 15-2051.00 Data Scientists (Job Zone 4, survey n=None), 15-1221.00 Computer and Information Research Scientists (Job Zone 5, survey n=16)
- 15-2051.00 required education (% of incumbents):   -> bachelor's 0%, master's 0%, doctoral+ 0%, bachelor's or higher 0%
- 15-1221.00 required education (% of incumbents): Some College Courses 8, Bachelor's Degree 36, Master's Degree 20, Doctor's Degree - Research/Scholarship 28, Post-Doctoral Training 4  -> bachelor's 36%, master's 20%, doctoral+ 33%, bachelor's or higher 92%
- asked.js intern:ai (n=659) names bachelor's/master's/PhD/HS: [49, 38, 34, 1]
- asked.js job:ai (n=3000) names bachelor's/master's/PhD/HS: [43, 21, 14, 1]
- job:ai: of 24 listed skills, 24 have a skill pattern; 11 appear as O*NET workplace software examples for these SOCs (Python, REST APIs, AI tools, AWS, Azure, SQL, Git, Docker, Vector databases, Kubernetes, Google Cloud); 8 flagged Hot Technology; 8 In Demand (Python, AWS, Azure, SQL, Git, Docker, Vector databases, Kubernetes).
  O*NET 'In Demand' software that asked.js does NOT list for job:ai: Airflow, Bash, C++, Excel, Grafana, Hugging Face, Java, JavaScript, Jenkins, LangChain, Linux, Microsoft Office, NumPy, Pandas, Power BI, PowerPoint, Prometheus, PyTorch, Scala, Snowflake, Tableau, TensorFlow, Terraform, scikit-learn
- intern:ai: of 24 listed skills, 24 have a skill pattern; 12 appear as O*NET workplace software examples for these SOCs (Python, AI tools, PyTorch, SQL, REST APIs, Git, Statistics, TensorFlow, Data visualization, AWS, Simulation, Azure); 9 flagged Hot Technology; 7 In Demand (Python, PyTorch, SQL, Git, TensorFlow, AWS, Azure).
  O*NET 'In Demand' software that asked.js does NOT list for intern:ai: Airflow, Bash, C++, Docker, Excel, Grafana, Hugging Face, Java, JavaScript, Jenkins, Kubernetes, LangChain, Linux, Microsoft Office, NumPy, Pandas, Power BI, PowerPoint, Prometheus, Scala, Snowflake, Tableau, Terraform, Vector databases, scikit-learn

#### scientist: 15-2051.00 Data Scientists (Job Zone 4, survey n=None)
- 15-2051.00 required education (% of incumbents):   -> bachelor's 0%, master's 0%, doctoral+ 0%, bachelor's or higher 0%
- asked.js intern:scientist (n=221) names bachelor's/master's/PhD/HS: [52, 44, 37, 2]
- asked.js job:scientist (n=2321) names bachelor's/master's/PhD/HS: [49, 45, 30, 2]
- job:scientist: of 24 listed skills, 24 have a skill pattern; 8 appear as O*NET workplace software examples for these SOCs (Python, Statistics, SQL, Large datasets, AWS, Tableau, scikit-learn, Azure); 6 flagged Hot Technology; 6 In Demand (Python, SQL, AWS, Tableau, scikit-learn, Azure).
  O*NET 'In Demand' software that asked.js does NOT list for job:scientist: C++, Excel, Git, Microsoft Office, NumPy, Pandas, Power BI, PowerPoint, PyTorch, Snowflake, TensorFlow
- intern:scientist: of 24 listed skills, 24 have a skill pattern; 9 appear as O*NET workplace software examples for these SOCs (Python, Statistics, SQL, Large datasets, Git, Pandas, Power BI, Tableau, AI tools); 7 flagged Hot Technology; 6 In Demand (Python, SQL, Git, Pandas, Power BI, Tableau).
  O*NET 'In Demand' software that asked.js does NOT list for intern:scientist: AWS, Azure, C++, Excel, Microsoft Office, NumPy, PowerPoint, PyTorch, Snowflake, TensorFlow, scikit-learn

#### aero: 17-2011.00 Aerospace Engineers (Job Zone 4, survey n=None)
- 17-2011.00 required education (% of incumbents):   -> bachelor's 0%, master's 0%, doctoral+ 0%, bachelor's or higher 0%
- asked.js intern:aero (n=64) names bachelor's/master's/PhD/HS: [63, 38, 22, 0]
- asked.js job:aero (n=1216) names bachelor's/master's/PhD/HS: [64, 25, 12, 10]
- job:aero: of 24 listed skills, 24 have a skill pattern; 6 appear as O*NET workplace software examples for these SOCs (Python, Simulation, C++, MATLAB, Requirements management, Linux); 4 flagged Hot Technology; 3 In Demand (Python, C++, MATLAB).
  O*NET 'In Demand' software that asked.js does NOT list for job:aero: AutoCAD, CATIA, Excel, Microsoft Office, PowerPoint, Simulink, SolidWorks
- intern:aero: of 24 listed skills, 24 have a skill pattern; 6 appear as O*NET workplace software examples for these SOCs (Python, Simulation, C++, MATLAB, Linux, Simulink); 4 flagged Hot Technology; 4 In Demand (Python, C++, MATLAB, Simulink).
  O*NET 'In Demand' software that asked.js does NOT list for intern:aero: AutoCAD, CATIA, Excel, Microsoft Office, PowerPoint, SolidWorks

#### civil: 17-2051.00 Civil Engineers (Job Zone 4, survey n=21)
- 17-2051.00 required education (% of incumbents): Bachelor's Degree 86, Post-Baccalaureate Certificate 5, Master's Degree 10  -> bachelor's 86%, master's 10%, doctoral+ 0%, bachelor's or higher 100%
- asked.js intern:civil (n=355) names bachelor's/master's/PhD/HS: [65, 19, 2, 5]
- asked.js job:civil (n=2407) names bachelor's/master's/PhD/HS: [70, 13, 4, 5]
- job:civil: of 24 listed skills, 24 have a skill pattern; 8 appear as O*NET workplace software examples for these SOCs (AutoCAD, Stormwater design, Site design, Civil 3D, Estimating, Microsoft Office, Hydraulics, MicroStation); 4 flagged Hot Technology; 4 In Demand (AutoCAD, Civil 3D, Microsoft Office, MicroStation).
  O*NET 'In Demand' software that asked.js does NOT list for job:civil: Excel, PowerPoint, Revit
- intern:civil: of 22 listed skills, 22 have a skill pattern; 9 appear as O*NET workplace software examples for these SOCs (AutoCAD, Microsoft Office, Civil 3D, Site design, Stormwater design, Estimating, MicroStation, GIS, Hydraulics); 4 flagged Hot Technology; 4 In Demand (AutoCAD, Microsoft Office, Civil 3D, MicroStation).
  O*NET 'In Demand' software that asked.js does NOT list for intern:civil: Excel, PowerPoint, Revit

- **ACS 2024 PUMS** (`acs_majors.py`): who holds the jobs. Software developers aged 21-29 (n=4,316 records): 69% bachelor's only, 19% master's, 49% computing field, 24% engineering field, 19% non-citizen. Postings name majors far more broadly than workers hold them: Stapply software-intern postings name Computer science 72%, Computer engineering 29%, Electrical engineering 17%; workers aged 21-29 hold CS 43%, Computer Engineering 11%, Electrical Engineering 5% (same order). The "name vs hold" gap is expected because a posting lists several acceptable majors.
Weights: PWGTP. `n` = unweighted sample records. Bachelor's+ = SCHL >= 21. Field of degree is only asked of bachelor's holders. 'Young' = age 21-29.


#### software (SOC 151252), all ages: n=21,827 records ~ 2,315,771 workers
- Bachelor's only 53%, master's 29%, doctorate/professional 4%; bachelor's or more 86%; less than a bachelor's 10%; non-citizen 22%
- Field of first degree among bachelor's+ holders (n with field=1,987,396 weighted): Computer Science 30% (n=5485); Computer Engineering 10% (n=1797); Electrical Engineering 9% (n=1739); Computer And Information Systems 4% (n=765); Mechanical Engineering 3% (n=573); Mathematics 2% (n=504); Business Management And Administration 2% (n=452); General Engineering 2% (n=351)
- All computing fields (2100-2107) 37%; any engineering field (24xx) 28%

#### software (SOC 151252), age 21-29: n=4,316 records ~ 511,758 workers
- Bachelor's only 69%, master's 19%, doctorate/professional 1%; bachelor's or more 89%; less than a bachelor's 9%; non-citizen 19%
- Field of first degree among bachelor's+ holders (n with field=454,328 weighted): Computer Science 43% (n=1632); Computer Engineering 11% (n=422); Electrical Engineering 5% (n=201); Computer And Information Systems 3% (n=110); Mechanical Engineering 3% (n=110); Mathematics 2% (n=72); Information Sciences 1% (n=57); Finance 1% (n=51)
- All computing fields (2100-2107) 49%; any engineering field (24xx) 24%

#### qa (SOC 151253), all ages: n=899 records ~ 95,213 workers
- Bachelor's only 50%, master's 19%, doctorate/professional 2%; bachelor's or more 71%; less than a bachelor's 20%; non-citizen 15%
- Field of first degree among bachelor's+ holders (n with field=67,433 weighted): Computer Science 11% (n=66); Computer And Information Systems 8% (n=37); Business Management And Administration 7% (n=42); Electrical Engineering 7% (n=49); Computer Engineering 5% (n=29); General Business 4% (n=21); Psychology 3% (n=21); Economics 3% (n=14)
- All computing fields (2100-2107) 22%; any engineering field (24xx) 19%

#### qa (SOC 151253), age 21-29: n=124 records ~ 14,715 workers
- Bachelor's only 60%, master's 8%, doctorate/professional 1%; bachelor's or more 68%; less than a bachelor's 23%; non-citizen 7%
- Field of first degree among bachelor's+ holders (n with field=10,071 weighted): Computer Science 14% (n=10); Computer And Information Systems 12% (n=5); Computer Engineering 7% (n=7); Business Management And Administration 6% (n=4); Electrical Engineering 6% (n=5); Chemical Engineering 6% (n=2); General Business 4% (n=3); Management Information Systems And Statistics 3% (n=4)
- All computing fields (2100-2107) 30%; any engineering field (24xx) 19%

#### embedded/hardware (SOC 172061), all ages: n=572 records ~ 61,354 workers
- Bachelor's only 47%, master's 28%, doctorate/professional 4%; bachelor's or more 79%; less than a bachelor's 15%; non-citizen 19%
- Field of first degree among bachelor's+ holders (n with field=48,557 weighted): Computer Science 22% (n=83); Computer Engineering 20% (n=89); Electrical Engineering 16% (n=83); Computer And Information Systems 7% (n=29); Mechanical Engineering 2% (n=10); Business Management And Administration 2% (n=12); General Engineering 2% (n=10); General Business 2% (n=9)
- All computing fields (2100-2107) 30%; any engineering field (24xx) 43%

#### embedded/hardware (SOC 172061), age 21-29: n=88 records ~ 11,510 workers
- Bachelor's only 55%, master's 16%, doctorate/professional 0%; bachelor's or more 71%; less than a bachelor's 27%; non-citizen 15%
- Field of first degree among bachelor's+ holders (n with field=8,176 weighted): Computer Engineering 28% (n=19); Computer Science 27% (n=17); Electrical Engineering 13% (n=12); Finance 5% (n=1); Biology 3% (n=2); History 3% (n=1); Economics 3% (n=2); Business Management And Administration 2% (n=1)
- All computing fields (2100-2107) 30%; any engineering field (24xx) 43%

#### mechanical (SOC 172141), all ages: n=3,745 records ~ 384,286 workers
- Bachelor's only 59%, master's 20%, doctorate/professional 3%; bachelor's or more 82%; less than a bachelor's 12%; non-citizen 9%
- Field of first degree among bachelor's+ holders (n with field=316,773 weighted): Mechanical Engineering 53% (n=1685); General Engineering 6% (n=164); Electrical Engineering 6% (n=172); General Business 2% (n=50); Mechanical Engineering Related Technologies 2% (n=58); Chemical Engineering 2% (n=56); Industrial And Manufacturing Engineering 2% (n=55); Business Management And Administration 2% (n=42)
- All computing fields (2100-2107) 2%; any engineering field (24xx) 75%

#### mechanical (SOC 172141), age 21-29: n=924 records ~ 104,493 workers
- Bachelor's only 76%, master's 12%, doctorate/professional 1%; bachelor's or more 89%; less than a bachelor's 8%; non-citizen 7%
- Field of first degree among bachelor's+ holders (n with field=93,060 weighted): Mechanical Engineering 60% (n=520); General Engineering 7% (n=39); Electrical Engineering 4% (n=23); General Business 2% (n=10); Aerospace Engineering 1% (n=9); Industrial And Manufacturing Engineering 1% (n=13); Biomedical Engineering 1% (n=15); Materials Science 1% (n=7)
- All computing fields (2100-2107) 2%; any engineering field (24xx) 81%

#### data scientist/ML (SOC 152051, 151221), all ages: n=347 records ~ 36,181 workers
- Bachelor's only 47%, master's 26%, doctorate/professional 18%; bachelor's or more 91%; less than a bachelor's 7%; non-citizen 20%
- Field of first degree among bachelor's+ holders (n with field=32,817 weighted): Computer Science 42% (n=121); Electrical Engineering 7% (n=21); Mechanical Engineering 4% (n=10); Psychology 3% (n=9); Chemical Engineering 2% (n=4); Mathematics 2% (n=9); Economics 2% (n=6); General Business 2% (n=4)
- All computing fields (2100-2107) 45%; any engineering field (24xx) 17%

#### data scientist/ML (SOC 152051, 151221), age 21-29: n=114 records ~ 12,354 workers
- Bachelor's only 70%, master's 16%, doctorate/professional 2%; bachelor's or more 89%; less than a bachelor's 11%; non-citizen 26%
- Field of first degree among bachelor's+ holders (n with field=11,007 weighted): Computer Science 47% (n=49); Electrical Engineering 6% (n=4); Mechanical Engineering 5% (n=4); Accounting 4% (n=1); Finance 4% (n=1); Economics 4% (n=4); Health And Medical Administrative Services 3% (n=1); Computer Engineering 2% (n=2)
- All computing fields (2100-2107) 50%; any engineering field (24xx) 18%

#### analyst (OR+financial+systems) (SOC 152031, 132051, 151211), all ages: n=12,355 records ~ 1,283,460 workers
- Bachelor's only 50%, master's 24%, doctorate/professional 3%; bachelor's or more 77%; less than a bachelor's 16%; non-citizen 7%
- Field of first degree among bachelor's+ holders (n with field=992,313 weighted): Finance 10% (n=924); Business Management And Administration 9% (n=859); Accounting 6% (n=588); Economics 6% (n=539); Computer Science 6% (n=513); General Business 6% (n=544); Psychology 3% (n=304); Political Science And Government 3% (n=280)
- All computing fields (2100-2107) 10%; any engineering field (24xx) 7%

#### analyst (OR+financial+systems) (SOC 152031, 132051, 151211), age 21-29: n=2,338 records ~ 276,582 workers
- Bachelor's only 68%, master's 18%, doctorate/professional 1%; bachelor's or more 87%; less than a bachelor's 10%; non-citizen 9%
- Field of first degree among bachelor's+ holders (n with field=240,970 weighted): Finance 17% (n=364); Economics 9% (n=189); Business Management And Administration 7% (n=157); General Business 6% (n=123); Accounting 5% (n=88); Mathematics 4% (n=58); Computer Science 4% (n=93); Political Science And Government 3% (n=55)
- All computing fields (2100-2107) 7%; any engineering field (24xx) 6%

#### aerospace (SOC 172011), all ages: n=1,924 records ~ 189,114 workers
- Bachelor's only 53%, master's 32%, doctorate/professional 5%; bachelor's or more 90%; less than a bachelor's 6%; non-citizen 4%
- Field of first degree among bachelor's+ holders (n with field=170,734 weighted): Mechanical Engineering 23% (n=426); Aerospace Engineering 17% (n=310); Electrical Engineering 12% (n=211); General Engineering 10% (n=134); Physics 2% (n=45); Computer Engineering 2% (n=39); Business Management And Administration 2% (n=26); Mathematics 2% (n=32)
- All computing fields (2100-2107) 2%; any engineering field (24xx) 71%

#### aerospace (SOC 172011), age 21-29: n=376 records ~ 42,893 workers
- Bachelor's only 73%, master's 19%, doctorate/professional 1%; bachelor's or more 94%; less than a bachelor's 5%; non-citizen 2%
- Field of first degree among bachelor's+ holders (n with field=40,264 weighted): Mechanical Engineering 32% (n=109); Aerospace Engineering 22% (n=83); General Engineering 10% (n=24); Electrical Engineering 8% (n=23); Computer Engineering 3% (n=6); Materials Science 2% (n=6); Chemical Engineering 2% (n=6); Materials Engineering And Materials Science 2% (n=3)
- All computing fields (2100-2107) 2%; any engineering field (24xx) 82%

#### civil (SOC 172051), all ages: n=5,465 records ~ 564,388 workers
- Bachelor's only 60%, master's 24%, doctorate/professional 4%; bachelor's or more 87%; less than a bachelor's 9%; non-citizen 7%
- Field of first degree among bachelor's+ holders (n with field=493,758 weighted): Civil Engineering 41% (n=2028); General Engineering 9% (n=415); Mechanical Engineering 9% (n=443); Electrical Engineering 6% (n=275); Chemical Engineering 2% (n=101); Business Management And Administration 2% (n=79); General Business 1% (n=58); Construction Services 1% (n=65)
- All computing fields (2100-2107) 2%; any engineering field (24xx) 75%

#### civil (SOC 172051), age 21-29: n=1,240 records ~ 145,438 workers
- Bachelor's only 76%, master's 14%, doctorate/professional 1%; bachelor's or more 91%; less than a bachelor's 7%; non-citizen 8%
- Field of first degree among bachelor's+ holders (n with field=132,350 weighted): Civil Engineering 39% (n=445); Mechanical Engineering 12% (n=130); General Engineering 7% (n=76); Electrical Engineering 4% (n=39); Construction Services 4% (n=43); Chemical Engineering 2% (n=20); Miscellaneous Engineering 2% (n=24); General Business 2% (n=16)
- All computing fields (2100-2107) 2%; any engineering field (24xx) 75%

#### web & digital designer (SOC 151255), all ages: n=708 records ~ 73,060 workers
- Bachelor's only 53%, master's 17%, doctorate/professional 1%; bachelor's or more 71%; less than a bachelor's 23%; non-citizen 8%
- Field of first degree among bachelor's+ holders (n with field=52,101 weighted): Commercial Art And Graphic Design 16% (n=80); Computer Science 6% (n=26); Fine Arts 6% (n=35); English Language And Literature 5% (n=27); Communications 4% (n=26); Psychology 4% (n=22); Mass Media 3% (n=19); Journalism 3% (n=18)
- All computing fields (2100-2107) 11%; any engineering field (24xx) 5%

#### web & digital designer (SOC 151255), age 21-29: n=171 records ~ 20,628 workers
- Bachelor's only 54%, master's 8%, doctorate/professional 1%; bachelor's or more 63%; less than a bachelor's 31%; non-citizen 9%
- Field of first degree among bachelor's+ holders (n with field=13,045 weighted): Commercial Art And Graphic Design 19% (n=19); Computer Science 8% (n=6); Computer Administration Management And Security 6% (n=5); Mass Media 5% (n=7); Cognitive Science And Biopsychology 5% (n=4); Communications 4% (n=8); Liberal Arts 3% (n=2); Psychology 3% (n=3)
- All computing fields (2100-2107) 17%; any engineering field (24xx) 4%

#### graphic designer (SOC 271024), all ages: n=3,298 records ~ 339,495 workers
- Bachelor's only 59%, master's 8%, doctorate/professional 1%; bachelor's or more 68%; less than a bachelor's 21%; non-citizen 5%
- Field of first degree among bachelor's+ holders (n with field=231,446 weighted): Commercial Art And Graphic Design 40% (n=901); Fine Arts 11% (n=267); Communications 4% (n=82); Mass Media 2% (n=52); English Language And Literature 2% (n=46); Advertising And Public Relations 2% (n=36); General Business 2% (n=35); Communication Technologies 2% (n=42)
- All computing fields (2100-2107) 2%; any engineering field (24xx) 2%

#### graphic designer (SOC 271024), age 21-29: n=679 records ~ 74,355 workers
- Bachelor's only 66%, master's 6%, doctorate/professional 0%; bachelor's or more 72%; less than a bachelor's 20%; non-citizen 4%
- Field of first degree among bachelor's+ holders (n with field=53,705 weighted): Commercial Art And Graphic Design 50% (n=230); Fine Arts 6% (n=36); Communications 5% (n=23); Mass Media 3% (n=12); Marketing And Marketing Research 2% (n=13); Communication Technologies 2% (n=13); General Business 2% (n=11); General Education 2% (n=3)
- All computing fields (2100-2107) 2%; any engineering field (24xx) 1%

#### financial manager/analyst (SOC 132051), all ages: n=3,633 records ~ 380,057 workers
- Bachelor's only 55%, master's 29%, doctorate/professional 3%; bachelor's or more 87%; less than a bachelor's 10%; non-citizen 7%
- Field of first degree among bachelor's+ holders (n with field=331,782 weighted): Finance 20% (n=637); Accounting 11% (n=379); Business Management And Administration 10% (n=327); Economics 9% (n=282); General Business 7% (n=216); Political Science And Government 3% (n=82); Psychology 2% (n=62); Mathematics 2% (n=65)
- All computing fields (2100-2107) 3%; any engineering field (24xx) 4%

#### financial manager/analyst (SOC 132051), age 21-29: n=846 records ~ 100,603 workers
- Bachelor's only 75%, master's 15%, doctorate/professional 1%; bachelor's or more 92%; less than a bachelor's 7%; non-citizen 8%
- Field of first degree among bachelor's+ holders (n with field=92,591 weighted): Finance 31% (n=255); Economics 11% (n=88); Business Management And Administration 8% (n=68); Accounting 7% (n=57); General Business 5% (n=45); Mathematics 4% (n=20); Political Science And Government 2% (n=15); Biology 2% (n=10)
- All computing fields (2100-2107) 2%; any engineering field (24xx) 4%

- **IPEDS 2022-23** (`ipeds_degrees.py`): new-graduate supply by field. CIP 11 (computer and information sciences) 114,751 bachelor's (5.8% of 1,985,289), computer science (11.0701 only) 42,077, mechanical engineering 33,611 (1.7%), electrical/electronics 15,447, civil 14,300, aerospace 6,126, business 368,308 (18.6%), graphic design 19,503.
| Field | degrees | share of all bachelor's |
|---|---|---|
| Computer and information sciences (CIP 11) | 114,751 | 5.8% |
|   Computer science (11.0701) | 42,077 | 2.1% |
| Computer engineering (14.09) | 11,987 | 0.6% |
| Electrical, electronics & communications eng. (14.10) | 15,447 | 0.8% |
| Mechanical engineering (14.19) | 33,611 | 1.7% |
| Aerospace engineering (14.02) | 6,126 | 0.3% |
| Civil engineering (14.08) | 14,300 | 0.7% |
| All engineering (CIP 14) | 120,262 | 6.1% |
| Mathematics and statistics (27) | 25,300 | 1.3% |
| Data science (30.70) | 1,269 | 0.1% |
| Business (52) | 368,308 | 18.6% |
|   Finance (52.08) | 43,555 | 2.2% |
| Visual and performing arts (50) | 90,348 | 4.6% |
|   Graphic design (50.04) | 19,503 | 1.0% |
| Information science/studies (11.04) | 9,337 | 0.5% |

- **Stack Overflow Developer Survey** (`so_stats.py`, `out/so_summary.md`): professional developers (self-described) with at least a bachelor's: 77% (2019), 76% (2022), 76% (2023), 77% (2025). 2025 language use among professional developers who are early-career (≤2 years): embedded: C 64%, Python 61%, C++ 50% (n=150); ML: Python 89% (n=330); software (all): JavaScript 56%, SQL 48%, Python 36% (all ages n=22,697). Compare Stapply intern lists: embedded C++ 80, Python 73, C 63; ML Python 79. Different construct (usage, self-selected Stack Overflow visitors, not a hiring corpus) but the language order agrees. Full year-by-year tables in `out/so_summary.md`.

- **Hacker News "Who is hiring?"** (`plain.mjs`): ads naming each skill by year (table H4 in section 3). Startups are terse: Python 21-27% across 2015-2026 (Stapply software engineer: 44%, intern 58%), `intern` named in 2-6% of ads, "new grad/junior/entry" 3-5%.

- **USAJOBS** (`fetch_usajobs.py`, `usajobs_stats.py`): metadata only, federal. Share of announcements that need a named security clearance (Secret or higher): see table. This is the upper bound for the "clearance" shares in `asked.js` (federal civil service plus contractors), not a comparison.
| Series | announcements | named clearance (Secret or higher) | open to students | clearance among student-path | open to recent grads | internship-titled (intern/pathways/trainee) |
|---|---|---|---|---|---|---|
| 0510 Accounting | 4,332 | 28% | 13 (0%) | 8% | 79 (2%) | 32 |
| 0560 Budget analysis | 6,846 | 46% | 16 (0%) | 6% | 81 (1%) | 23 |
| 0801 General engineering | 13,996 | 64% | 33 (0%) | 85% | 81 (1%) | 24 |
| 0810 Civil engineering | 6,766 | 23% | 7 (0%) | 43% | 91 (1%) | 12 |
| 0819 Environmental engineering | 2,923 | 33% | 5 (0%) | 60% | 67 (2%) | 1 |
| 0828 Construction analyst | 117 | 1% | 0 (0%) | - | 1 (1%) | 0 |
| 0830 Mechanical engineering | 5,657 | 55% | 19 (0%) | 89% | 47 (1%) | 3 |
| 0840 Nuclear engineering | 613 | 95% | 5 (1%) | 100% | 6 (1%) | 1 |
| 0850 Electrical engineering | 4,993 | 44% | 11 (0%) | 73% | 47 (1%) | 3 |
| 0854 Computer engineering | 2,036 | 90% | 17 (1%) | 88% | 33 (2%) | 2 |
| 0855 Electronics engineering | 3,152 | 81% | 21 (1%) | 100% | 60 (2%) | 6 |
| 0861 Aerospace engineering | 1,514 | 68% | 9 (1%) | 100% | 12 (1%) | 3 |
| 0871 Naval architecture | 352 | 84% | 1 (0%) | 100% | 2 (1%) | 0 |
| 0896 Industrial engineering | 900 | 77% | 8 (1%) | 100% | 13 (1%) | 2 |
| 1001 General arts and information | 1,329 | 11% | 1 (0%) | 0% | 3 (0%) | 27 |
| 1035 Public affairs | 3,262 | 44% | 5 (0%) | 20% | 56 (2%) | 25 |
| 1084 Visual information | 830 | 29% | 3 (0%) | 0% | 5 (1%) | 1 |
| 1301 General physical science | 5,736 | 46% | 19 (0%) | 79% | 126 (2%) | 12 |
| 1310 Physics | 903 | 82% | 5 (1%) | 100% | 7 (1%) | 0 |
| 1515 Operations research | 2,659 | 82% | 17 (1%) | 71% | 47 (2%) | 4 |
| 1550 Computer science | 2,961 | 84% | 28 (1%) | 89% | 56 (2%) | 3 |
| 1560 Data science | 1,375 | 44% | 13 (1%) | 77% | 44 (3%) | 4 |
| 2210 IT management | 28,170 | 63% | 23 (0%) | 61% | 176 (1%) | 114 |

- **SimplifyJobs** (`simplify_stats.py`): Simplify's own degree classification for each listing (a listing can allow several degrees). Among software internships with a degree list (3,566 of 4,477), 93% [92-94] allow a bachelor's, 39% a master's, 10% a PhD; AI/ML/Data 74% / 42% / 28%; Hardware 85% / 47% / 22%. `asked.js` names bachelor's / master's / PhD in 62 / 30 / 13 (software intern), 38 / 44 / 62 (ML intern), 70 / 41 / 15 (embedded intern). `asked.js` ML intern names a PhD in 62% (LinkedIn 2026: 57%) against Simplify's AI/ML/Data internships allowing a PhD in 28% (26% allow no bachelor's at all). The constructs differ (named vs allowed) and Simplify's "AI/ML/Data" category also holds data-analyst and data-engineer internships **[INFERENCE]**, so this is a plausibility check, not a calibration. Sponsorship field is "Other" for 99.9% of listings, so it cannot check the citizenship shares.
## intern: 14,985 unique company+title listings (3,374 companies)

| Category | listings | share | with a degree list | Bachelor's in list | Master's | PhD | only PhD or Master's+PhD (no Bachelor's) |
|---|---|---|---|---|---|---|---|
| AI/ML/Data | 6,384 | 42.6% | 5,045 (79%) | 74% [73-76] | 42% [40-43] | 28% [27-30] | 26% [24-27] |
| Software | 4,477 | 29.9% | 3,566 (80%) | 93% [92-94] | 39% [37-40] | 10% [9-11] | 7% [6-8] |
| Hardware | 2,727 | 18.2% | 2,360 (87%) | 85% [84-87] | 47% [45-49] | 22% [20-24] | 15% [13-16] |
| Product | 815 | 5.4% | 649 (80%) | 89% [87-91] | 35% [31-39] | 4% [2-5] | 11% [9-13] |
| Quant | 582 | 3.9% | 467 (80%) | 72% [67-75] | 52% [48-57] | 32% [28-36] | 28% [25-33] |

Sponsorship field: Other 14969, Does Not Offer Sponsorship 11, U.S. Citizenship is Required 3, Offers Sponsorship 2 (almost all 'Other', so it cannot check the citizenship/export-control shares)

#### newgrad: 13,879 unique company+title listings (4,176 companies)

| Category | listings | share | with a degree list | Bachelor's in list | Master's | PhD | only PhD or Master's+PhD (no Bachelor's) |
|---|---|---|---|---|---|---|---|
| AI/ML/Data | 4,870 | 35.1% | 3,864 (79%) | 79% [78-81] | 30% [29-31] | 21% [19-22] | 21% [19-22] |
| Software | 4,395 | 31.7% | 3,531 (80%) | 95% [94-95] | 30% [29-32] | 7% [6-8] | 5% [5-6] |
| Hardware | 3,334 | 24.0% | 2,691 (81%) | 82% [80-83] | 36% [34-38] | 12% [11-13] | 18% [17-20] |
| Product | 697 | 5.0% | 499 (72%) | 96% [93-97] | 18% [15-21] | 1% [0-2] | 4% [3-7] |
| Quant | 583 | 4.2% | 469 (80%) | 82% [78-85] | 39% [35-44] | 21% [18-25] | 18% [15-22] |

Sponsorship field: Other 13864, U.S. Citizenship is Required 12, Does Not Offer Sponsorship 3 (almost all 'Other', so it cannot check the citizenship/export-control shares)

- **ESCO** (`fetch_esco.py`): expert occupation-skill links, vocabulary of tasks and knowledge ("embedded systems", "electronics", "mechanics"), not tool names, so only coarse support: embedded developer essential skills include *embedded systems, computer programming, Internet of Things*; electronics engineer essentials include *electronics, design electronic systems, electronic test procedures, physics*; mechanical engineer essentials *mechanical engineering, mechanics, technical drawings, use technical drawing software*; data scientist essentials *data quality, data processing applications, visual presentation of data*. Matches the reviewer's embedded/electrical/mechanical lists qualitatively.
- **software** -> software developer: 23 essential, 63 optional skills. Essential (first 12): ICT debugging tools; provide technical documentation; engineering processes; tools for software configuration management; manage engineering project; analyse software specifications; identify customer requirements; integrated development environment software; utilise computer-aided software engineering tools; develop automated migration methods; perform scientific research; engineering principles
- **embedded** -> embedded systems software developer: 16 essential, 58 optional skills. Essential (first 12): develop software prototype; create flowchart diagram; Internet of Things; interpret technical texts; ICT debugging tools; develop ICT device driver; use software libraries; computer programming; debug software; utilise computer-aided software engineering tools; tools for software configuration management; provide technical documentation
- **electrical** -> electrical engineer: 11 essential, 216 optional skills. Essential (first 12): adjust engineering designs; engineering principles; environmental threats; abide by regulations on banned materials; environmental legislation; use technical drawing software; perform scientific research; approve engineering design; design drawings; electricity; electricity principles
- **electronics** -> electronics engineer: 25 essential, 28 optional skills. Essential (first 12): write technical reports; electricity; approve engineering design; develop electronic test procedures; use technical drawing software; engineering principles; perform scientific research; electricity principles; environmental legislation; create technical plans; identify customer's needs; manage budgets
- **mechanical** -> mechanical engineer: 9 essential, 285 optional skills. Essential (first 12): perform scientific research; engineering processes; technical drawings; use technical drawing software; mechanical engineering; approve engineering design; adjust engineering designs; mechanics; engineering principles
- **ml** -> data scientist: 23 essential, 16 optional skills. Essential (first 12): report analysis results; statistics; visual presentation techniques; deliver visual presentation of data; collect ICT data; interpret current data; establish data processes; data mining; query languages; data models; information extraction; online analytical processing
- **analyst** -> data analyst: 28 essential, 17 optional skills. Essential (first 12): establish data processes; integrate ICT data; query languages; statistics; documentation types; data models; collect ICT data; information extraction; interpret current data; apply statistical analysis techniques; define data quality criteria; analyse big data
- **dataeng** -> database developer: 18 essential, 80 optional skills. Essential (first 12): data storage; apply information security policies; database development tools; write database documentation; report analysis results; query languages; data quality assessment; identify customer requirements; balance database resources; data extraction, transformation and loading tools; interpret technical texts; estimate duration of work
- **robotics** -> robotics engineer: 14 essential, 33 optional skills. Essential (first 12): perform scientific research; approve engineering design; mechanics; robotic components; technical drawings; mechanical engineering; design automation components; robotics; engineering processes; adjust engineering designs; execute feasibility study; assess financial viability
- **aero** -> aerospace engineer: 17 essential, 27 optional skills. Essential (first 12): quality standards; production processes; aerospace engineering; technical drawings; engineering processes; engineering principles; ensure aircraft compliance with regulation; manufacturing processes; use technical drawing software; assess financial viability; adjust engineering designs; approve engineering design
- **ai** -> ICT intelligent systems designer: 22 essential, 57 optional skills. Essential (first 12): apply ICT systems theory; database development tools; assess ICT knowledge; task algorithmisation; design application interfaces; resource description framework query language; information structure; design process; develop creative ideas; define technical requirements; systems theory; use markup languages
- **web** -> web developer: 20 essential, 66 optional skills. Essential (first 12): interpret technical texts; integrated development environment software; translate requirement concepts into visual design; implement front-end website design; use markup languages; World Wide Web Consortium standards; use software design patterns; tools for software configuration management; collect customer feedback on applications; analyse software specifications; develop software prototype; create flowchart diagram
- **devops** -> ICT system administrator: 23 essential, 16 optional skills. Essential (first 12): support ICT system users; ICT infrastructure; migrate existing data; implement ICT recovery system; manage changes in ICT system; ICT system programming; software components libraries; manage system testing; provide technical documentation; ICT system user requirements; organisational policies; perform backups
- **security** -> ICT network engineer: 18 essential, 66 optional skills. Essential (first 12): computer programming; ICT debugging tools; implement ICT network diagnostic tools; debug software; use software design patterns; ICT performance analysis methods; develop automated migration methods; design computer network; information security strategy; mobile operating systems; migrate existing data; analyse software specifications
- **hardware** -> computer hardware engineer: 34 essential, 67 optional skills. Essential (first 12): perform data analysis; approve engineering design; use technical drawing software; electricity; computer engineering; record test data; printed circuit boards; abide by regulations on banned materials; hardware components; operate scientific measuring equipment; test hardware; computer technology
- **financial** -> financial analyst: 15 essential, 19 optional skills. Essential (first 12): offer financial services; perform business research; consider economic criteria in decision making; business processes; microeconomics; financial management; perform business analysis; create a financial report; macroeconomics; statistics; advise on financial matters; prepare financial projections
- **product** -> ICT product manager: 22 essential, 26 optional skills. Essential (first 12): manage schedule of tasks; advertising techniques; ICT market; cost management; perform market research; provide cost benefit analysis reports; ICT system user requirements; manage contracts; create project specifications; systems development life-cycle; ICT infrastructure; ICT software specifications
- **ux** -> user experience analyst: 17 essential, 26 optional skills. Essential (first 12): human-computer interaction; assess users' interaction with ICT applications; software interaction design; measure customer feedback; behavioural science; report analysis results; cognitive psychology; measure software usability; analyse business requirements; use experience map; conduct quantitative research; provide technical documentation

## 3. Cross-corpus comparison with Stapply (`asked.js`)

Corpus key: `li2026` LinkedIn Mar-Apr 2026; `li2026_4to9k`, `li2024_4to9k`, `tm2021_4to9k` = the same corpora restricted to 4,000-9,000-character descriptions (so shorter texts do not lower the share); `li2024` LinkedIn Dec 2023-Jan 2024; `li2024ai` LinkedIn Jan 2024 AI/data subset with full text; `li2024skills` and `datajobs2023` = skill-list corpora; `tm2021` Dice/CareerBuilder/Monster 2021; `djinni` Ukraine; `wdc2020` Common Crawl 2020.
Only skills that Stapply lists for the role (top 24 above 8% and above the all-postings base) can be compared, because `asked.js` stores nothing else. Complete tables for all 16 role lists × all corpora, with k/n for every skill, are in `out/compare.md` (`compare.py`).

### 3.1 Agreement by role

### H1. Headline: how many of Stapply's listed skills have a 95% interval that overlaps an independent corpus's

Cell = `n postings; skills whose intervals overlap / skills compared; mean |difference| (pp); mean signed difference (corpus minus Stapply)`. `-` = fewer than 30 postings.

| Role list (Stapply n) | li2026 | li2026_4to9k | li2024_4to9k | tm2021_4to9k | li2024ai | datajobs2023 | li2024skills |
|---|---|---|---|---|---|---|---|
| Software engineering intern `intern:software` (787) | 292; 23/24; 3.2; -0.6 | 176; 24/24; 3.8; +1.2 | - | 41; 15/24; 13.0; -3.1 | - | - | - |
| Software engineer `job:software` (3000) | 3000; 13/24; 3.0; +1.5 | 3000; 13/24; 4.0; +3.1 | 468; 13/24; 6.4; -1.3 | 1537; 10/24; 9.3; -2.4 | 156; 8/24; 10.6; -6.1 | 1786; 0/13; 12.7; -11.8 | 3000; 3/24; 10.1; -6.2 |
| ML intern `intern:ml` (226) | 142; 24/24; 4.8; -0.9 | 98; 24/24; 4.7; -0.6 | - | - | - | - | - |
| ML engineer `job:ml` (2587) | 1598; 14/24; 3.6; +2.0 | 1020; 15/24; 3.8; +3.2 | 64; 18/24; 8.1; -4.6 | 184; 14/24; 10.2; -4.9 | 395; 10/24; 8.6; -6.1 | 906; 4/9; 6.8; -3.5 | 401; 9/24; 13.1; -11.2 |
| Data analyst intern `intern:analyst` (348) | 105; 23/24; 4.8; +1.3 | 56; 22/24; 6.0; +3.3 | - | - | - | 943; 4/6; 9.8; -7.7 | - |
| Data analyst `job:analyst` (2793) | 2042; 19/24; 1.8; +0.9 | 1289; 16/24; 3.6; +3.0 | 158; 22/24; 4.0; -1.7 | 587; 15/24; 5.1; -3.1 | 1134; 9/24; 5.3; -3.8 | 78664; 2/6; 7.1; -6.7 | 1410; 4/24; 11.4; -9.8 |
| Data engineer intern `intern:dataeng` (104) | 52; 23/24; 8.4; -4.2 | 31; 24/24; 9.6; -3.0 | - | - | - | 225; 4/9; 13.9; -13.8 | - |
| Data engineer `job:dataeng` (3000) | 2109; 11/24; 4.1; +1.1 | 1230; 9/24; 5.3; +4.3 | 137; 17/24; 7.2; -0.5 | 591; 5/24; 9.0; -2.0 | 1011; 5/24; 9.3; -6.1 | 44144; 2/9; 6.9; -4.0 | 1070; 5/24; 13.2; -10.6 |
| Embedded intern `intern:embedded` (137) | 35; 22/24; 9.8; -9.2 | - | - | - | - | - | - |
| Embedded `job:embedded` (1677) | 761; 16/24; 4.3; -2.7 | 470; 20/24; 3.9; -0.1 | - | 107; 18/24; 10.2; -9.7 | - | - | 668; 0/24; 14.4; -14.4 |
| Electrical intern `intern:electrical` (444) | 115; 24/24; 2.8; -0.6 | 66; 24/24; 3.3; +0.1 | - | - | - | - | - |
| Electrical `job:electrical` (3000) | 2104; 20/24; 2.0; -1.2 | 1283; 19/24; 2.4; +0.9 | 94; 19/24; 6.7; -3.9 | 256; 16/24; 4.9; -3.4 | - | - | 2111; 0/24; 11.7; -11.1 |
| Mechanical intern `intern:mechanical` (491) | 114; 24/24; 3.5; -1.6 | 70; 23/24; 4.6; -0.9 | - | - | - | - | - |
| Mechanical `job:mechanical` (3000) | 1938; 12/24; 3.1; -1.7 | 1194; 15/24; 3.3; +0.2 | 90; 19/24; 6.4; -3.3 | 204; 19/24; 4.9; -4.0 | - | - | 1753; 2/24; 10.4; -9.3 |
| AI intern `intern:ai` (659) | 310; 19/24; 5.1; +2.1 | 222; 18/24; 5.5; +3.1 | - | - | - | - | - |
| AI engineer `job:ai` (3000) | 3000; 8/24; 6.2; +4.2 | 2114; 8/24; 6.2; +5.3 | 98; 12/24; 11.6; -7.2 | 89; 14/24; 13.3; -10.2 | 142; 10/24; 14.1; -10.4 | - | 406; 5/24; 15.9; -15.7 |

### H2. Skill-by-skill for the named roles (top 12 skills Stapply lists)

Cells: % [95% Wilson] (k/n). **x** = intervals do not overlap Stapply's. Corpus columns: li2026 = LinkedIn Mar-Apr 2026 prose; li2024 4-9k and tm2021 4-9k = LinkedIn Dec 2023-Jan 2024 and Dice/CareerBuilder/Monster Sep 2021, restricted to descriptions of 4,000-9,000 characters; datajobs = Google Jobs 2023 skill lists (all US postings of the title, skill-less postings kept in the denominator).


**Software engineering intern** (`intern:software`, Stapply n=787, 619 employers)

| Skill | Stapply % [95%] | li2026 | tm2021_4to9k |
|---|---|---|---|
| Python | 58 [54-61] | 61 [55-66] (177/292) | 63 [48-76] (26/41) |
| C++ | 37 [34-40] | 32 [27-37] (93/292) | 0 [0-9] (0/41) **x** |
| Debugging | 33 [30-36] | 26 [22-32] (77/292) | 17 [9-31] (7/41) |
| Java | 32 [29-35] | 34 [29-40] (100/292) | 68 [53-80] (28/41) **x** |
| Git | 31 [28-34] | 26 [21-31] (75/292) | 20 [10-34] (8/41) |
| JavaScript | 29 [26-32] | 28 [24-34] (83/292) | 17 [9-31] (7/41) |
| REST APIs | 28 [25-31] | 30 [25-36] (89/292) | 34 [22-49] (14/41) |
| SQL | 27 [24-30] | 29 [24-34] (84/292) | 41 [28-57] (17/41) |
| Code review | 26 [23-29] | 22 [18-27] (65/292) | 7 [3-19] (3/41) **x** |
| TypeScript | 22 [19-25] | 17 [14-22] (51/292) | 5 [1-16] (2/41) **x** |
| Agile or Scrum | 21 [18-24] | 24 [19-29] (70/292) | 39 [26-54] (16/41) **x** |
| React | 20 [17-23] | 20 [15-24] (57/292) | 20 [10-34] (8/41) |

**Software engineer** (`job:software`, Stapply n=3000, 7468 employers)

| Skill | Stapply % [95%] | li2026 | li2024_4to9k | tm2021_4to9k | li2024ai | datajobs2023 |
|---|---|---|---|---|---|---|
| REST APIs | 46 [44-48] | 47 [46-49] (1421/3000) | 42 [37-46] (196/468) | 48 [45-50] (732/1537) | 19 [14-26] (30/156) **x** | - |
| Python | 44 [42-46] | 46 [44-48] (1378/3000) | 33 [29-38] (156/468) **x** | 34 [32-37] (528/1537) **x** | 54 [46-61] (84/156) **x** | 39 [36-41] (688/1786) **x** |
| SQL | 34 [32-36] | 37 [35-39] (1109/3000) | 44 [39-48] (205/468) **x** | 51 [49-54] (786/1537) **x** | 40 [33-48] (63/156) | 40 [38-42] (715/1786) **x** |
| CI/CD | 30 [28-32] | 36 [34-38] (1076/3000) **x** | 29 [25-33] (134/468) | 31 [29-34] (483/1537) | 16 [11-23] (25/156) **x** | - |
| AWS | 30 [28-32] | 36 [35-38] (1089/3000) **x** | 32 [28-36] (148/468) | 33 [31-36] (510/1537) | 36 [29-44] (56/156) | 18 [16-20] (317/1786) **x** |
| Java | 29 [27-31] | 33 [32-35] (1002/3000) **x** | 40 [35-44] (185/468) **x** | 56 [53-58] (859/1537) **x** | 41 [34-49] (64/156) **x** | 20 [19-22] (366/1786) **x** |
| Debugging | 26 [24-28] | 27 [25-29] (807/3000) | 26 [23-31] (124/468) | 24 [22-26] (368/1537) | 12 [8-18] (19/156) **x** | - |
| Troubleshooting | 26 [24-28] | 22 [20-23] (651/3000) **x** | 23 [20-27] (109/468) | 23 [21-26] (359/1537) | 13 [9-20] (21/156) **x** | - |
| Git | 26 [24-28] | 29 [28-31] (877/3000) **x** | 26 [22-30] (123/468) | 27 [25-29] (415/1537) | 17 [12-24] (27/156) **x** | 5 [5-7] (98/1786) **x** |
| Code review | 25 [23-27] | 27 [25-29] (809/3000) | 25 [22-30] (119/468) | 20 [18-23] (314/1537) **x** | 13 [9-20] (21/156) **x** | - |
| TypeScript | 24 [23-26] | 23 [22-25] (698/3000) | 16 [13-20] (76/468) **x** | 10 [8-11] (150/1537) **x** | 3 [1-6] (4/156) **x** | 2 [1-3] (33/1786) **x** |
| Agile or Scrum | 24 [23-26] | 31 [29-32] (917/3000) **x** | 43 [39-48] (203/468) **x** | 51 [49-54] (786/1537) **x** | 22 [17-30] (35/156) | - |

**ML intern** (`intern:ml`, Stapply n=226, 162 employers)

| Skill | Stapply % [95%] | li2026 |
|---|---|---|
| Machine learning | 94 [90-96] | 94 [89-97] (134/142) |
| Python | 79 [73-84] | 87 [81-92] (124/142) |
| PyTorch | 59 [52-65] | 56 [48-64] (80/142) |
| Deep learning | 44 [37-50] | 41 [33-49] (58/142) |
| TensorFlow | 40 [34-46] | 45 [37-53] (64/142) |
| Statistics | 33 [27-40] | 30 [23-38] (42/142) |
| Large language models | 32 [26-38] | 42 [34-50] (59/142) |
| Prototyping | 27 [22-33] | 21 [15-29] (30/142) |
| Computer vision | 26 [21-32] | 25 [19-33] (36/142) |
| C++ | 25 [20-31] | 30 [23-38] (43/142) |
| AI agents | 23 [18-29] | 18 [13-25] (26/142) |
| Reinforcement learning | 23 [18-29] | 13 [9-20] (19/142) |

**ML engineer** (`job:ml`, Stapply n=2587, 1742 employers)

| Skill | Stapply % [95%] | li2026 | li2024_4to9k | tm2021_4to9k | li2024ai | datajobs2023 |
|---|---|---|---|---|---|---|
| Machine learning | 94 [93-95] | 95 [94-96] (1515/1598) | 97 [89-99] (62/64) | 96 [92-98] (176/184) | 94 [91-96] (372/395) | - |
| Python | 74 [72-76] | 78 [76-80] (1254/1598) **x** | 75 [63-84] (48/64) | 71 [64-77] (130/184) | 71 [66-75] (279/395) | 70 [67-73] (635/906) |
| PyTorch | 47 [45-49] | 45 [43-48] (724/1598) | 42 [31-54] (27/64) | 22 [16-28] (40/184) **x** | 44 [39-49] (173/395) | 28 [25-31] (252/906) **x** |
| Large language models | 41 [39-43] | 46 [43-48] (733/1598) **x** | 25 [16-37] (16/64) **x** | 0 [0-2] (0/184) **x** | 20 [16-24] (79/395) **x** | - |
| Deep learning | 33 [31-35] | 30 [28-33] (483/1598) | 50 [38-62] (32/64) **x** | 47 [40-54] (87/184) **x** | 47 [42-52] (184/395) **x** | - |
| AWS | 31 [29-33] | 37 [35-40] (593/1598) **x** | 30 [20-42] (19/64) | 36 [30-44] (67/184) | 26 [22-31] (103/395) | 31 [28-34] (282/906) |
| TensorFlow | 27 [25-29] | 34 [32-36] (544/1598) **x** | 41 [29-53] (26/64) **x** | 27 [21-33] (49/184) | 40 [36-45] (159/395) **x** | 30 [27-33] (269/906) |
| AI agents | 26 [24-28] | 23 [21-25] (370/1598) | 2 [0-8] (1/64) **x** | 0 [0-2] (0/184) **x** | 1 [0-2] (3/395) **x** | - |
| Statistics | 25 [23-27] | 25 [22-27] (392/1598) | 30 [20-42] (19/64) | 39 [32-46] (71/184) **x** | 28 [23-32] (109/395) | - |
| ETL pipelines | 25 [23-27] | 27 [25-30] (437/1598) | 16 [9-26] (10/64) | 27 [21-33] (49/184) | 15 [12-19] (58/395) **x** | - |
| CI/CD | 24 [22-26] | 27 [25-29] (434/1598) | 14 [8-25] (9/64) | 19 [14-25] (35/184) | 15 [12-19] (58/395) **x** | - |
| Docker | 23 [21-25] | 25 [23-27] (402/1598) | 14 [8-25] (9/64) | 21 [16-28] (39/184) | 17 [14-21] (67/395) **x** | 14 [12-16] (124/906) **x** |

**Data analyst intern** (`intern:analyst`, Stapply n=348, 301 employers)

| Skill | Stapply % [95%] | li2026 | datajobs2023 |
|---|---|---|---|
| Data analysis | 79 [74-83] | 79 [70-86] (83/105) | - |
| Excel | 57 [52-62] | 54 [45-63] (57/105) | 42 [39-45] (395/943) **x** |
| Dashboards | 53 [48-58] | 61 [51-70] (64/105) | - |
| SQL | 52 [47-57] | 59 [49-68] (62/105) | 49 [46-52] (463/943) |
| Power BI | 49 [44-54] | 51 [42-61] (54/105) | 17 [15-19] (159/943) **x** |
| Data visualization | 44 [39-49] | 60 [50-69] (63/105) **x** | - |
| Statistics | 41 [36-46] | 49 [39-58] (51/105) | - |
| Python | 40 [35-45] | 44 [35-53] (46/105) | 38 [35-41] (355/943) |
| Stakeholder management | 38 [33-43] | 31 [23-41] (33/105) | - |
| KPIs and metrics | 32 [27-37] | 32 [24-42] (34/105) | - |
| Data cleaning | 32 [27-37] | 34 [26-44] (36/105) | - |
| Tableau | 29 [25-34] | 39 [30-49] (41/105) | 30 [27-33] (283/943) |

**Data analyst** (`job:analyst`, Stapply n=2793, 2171 employers)

| Skill | Stapply % [95%] | li2026 | li2024_4to9k | tm2021_4to9k | li2024ai | datajobs2023 |
|---|---|---|---|---|---|---|
| Data analysis | 67 [65-69] | 67 [65-69] (1362/2042) | 73 [65-79] (115/158) | 65 [61-68] (380/587) | 73 [70-75] (823/1134) **x** | - |
| SQL | 61 [59-63] | 63 [61-65] (1295/2042) | 57 [49-64] (90/158) | 59 [55-63] (344/587) | 56 [53-59] (635/1134) **x** | 53 [53-53] (41792/78664) **x** |
| Stakeholder management | 53 [51-55] | 58 [56-60] (1178/2042) **x** | 58 [50-65] (91/158) | 46 [42-50] (271/587) **x** | 42 [39-45] (477/1134) **x** | - |
| Dashboards | 51 [49-53] | 51 [49-53] (1039/2042) | 47 [39-55] (74/158) | 34 [30-38] (198/587) **x** | 34 [31-37] (386/1134) **x** | - |
| Data cleaning | 42 [40-44] | 41 [39-43] (832/2042) | 34 [27-41] (53/158) | 29 [26-33] (172/587) **x** | 28 [25-30] (313/1134) **x** | - |
| Excel | 41 [39-43] | 41 [39-43] (840/2042) | 45 [37-53] (71/158) | 44 [40-48] (257/587) | 40 [37-43] (457/1134) | 40 [39-40] (31137/78664) |
| Statistics | 40 [38-42] | 40 [38-42] (813/2042) | 41 [34-49] (65/158) | 43 [39-47] (255/587) | 45 [42-48] (513/1134) **x** | - |
| Data visualization | 39 [37-41] | 43 [41-45] (873/2042) | 33 [26-41] (52/158) | 36 [33-40] (214/587) | 41 [38-44] (468/1134) | - |
| Power BI | 38 [36-40] | 40 [38-43] (826/2042) | 34 [27-42] (54/158) | 24 [21-28] (142/587) **x** | 32 [29-34] (358/1134) **x** | 18 [17-18] (13784/78664) **x** |
| KPIs and metrics | 38 [36-40] | 39 [37-42] (806/2042) | 33 [26-41] (52/158) | 40 [36-44] (232/587) | 29 [26-32] (327/1134) **x** | - |
| Python | 37 [35-39] | 40 [38-42] (812/2042) | 33 [26-41] (52/158) | 34 [31-38] (201/587) | 34 [31-36] (381/1134) | 28 [28-29] (22294/78664) **x** |
| Tableau | 33 [31-35] | 38 [36-40] (778/2042) **x** | 33 [26-41] (52/158) | 37 [33-41] (218/587) | 33 [30-36] (375/1134) | 30 [30-30] (23706/78664) **x** |

**Data engineer intern** (`intern:dataeng`, Stapply n=104, 93 employers)

| Skill | Stapply % [95%] | li2026 | datajobs2023 |
|---|---|---|---|
| Python | 81 [72-87] | 83 [70-91] (43/52) | 66 [60-72] (149/225) **x** |
| SQL | 79 [70-86] | 87 [75-93] (45/52) | 55 [48-61] (123/225) **x** |
| ETL pipelines | 72 [63-80] | 77 [64-86] (40/52) | - |
| Data cleaning | 53 [43-62] | 44 [32-58] (23/52) | - |
| Data analysis | 48 [39-58] | 38 [26-52] (20/52) | - |
| Git | 35 [26-44] | 27 [17-40] (14/52) | 10 [7-15] (23/225) **x** |
| Azure | 34 [25-43] | 37 [25-50] (19/52) | 21 [16-27] (48/225) |
| Troubleshooting | 34 [25-43] | 15 [8-28] (8/52) | - |
| Snowflake | 29 [21-38] | 23 [14-36] (12/52) | 18 [14-24] (41/225) |
| Machine learning | 28 [20-37] | 37 [25-50] (19/52) | - |
| Data modeling | 28 [20-37] | 27 [17-40] (14/52) | - |
| Power BI | 27 [19-36] | 10 [4-21] (5/52) | 10 [7-14] (22/225) **x** |

**Data engineer** (`job:dataeng`, Stapply n=3000, 2572 employers)

| Skill | Stapply % [95%] | li2026 | li2024_4to9k | tm2021_4to9k | li2024ai | datajobs2023 |
|---|---|---|---|---|---|---|
| SQL | 77 [75-78] | 80 [78-82] (1689/2109) | 85 [79-90] (117/137) **x** | 82 [78-84] (482/591) | 75 [72-78] (758/1011) | 69 [69-69] (30486/44144) **x** |
| ETL pipelines | 75 [73-77] | 83 [81-84] (1741/2109) **x** | 75 [67-82] (103/137) | 71 [67-74] (418/591) | 65 [62-68] (660/1011) **x** | - |
| Python | 65 [63-67] | 75 [73-77] (1578/2109) **x** | 60 [51-68] (82/137) | 62 [58-66] (369/591) | 58 [55-61] (584/1011) **x** | 66 [66-67] (29305/44144) |
| Data cleaning | 54 [52-56] | 54 [51-56] (1129/2109) | 46 [38-54] (63/137) | 41 [37-45] (242/591) **x** | 34 [31-37] (346/1011) **x** | - |
| Data modeling | 54 [52-56] | 52 [50-54] (1100/2109) | 49 [41-57] (67/137) | 46 [42-50] (271/591) **x** | 45 [42-48] (457/1011) **x** | - |
| Data warehousing | 46 [44-48] | 46 [44-48] (976/2109) | 53 [45-61] (73/137) | 58 [54-62] (344/591) **x** | 54 [51-57] (546/1011) **x** | - |
| Stakeholder management | 46 [44-48] | 41 [39-43] (869/2109) **x** | 42 [34-50] (57/137) | 39 [35-43] (231/591) **x** | 31 [28-33] (309/1011) **x** | - |
| AWS | 40 [38-42] | 48 [46-50] (1009/2109) **x** | 47 [39-56] (65/137) | 51 [47-55] (299/591) **x** | 43 [40-46] (432/1011) | 45 [44-45] (19808/44144) **x** |
| Azure | 35 [33-37] | 39 [37-41] (827/2109) **x** | 46 [38-54] (63/137) **x** | 32 [29-36] (192/591) | 36 [33-39] (360/1011) | 33 [33-34] (14750/44144) |
| CI/CD | 34 [32-36] | 36 [34-38] (752/2109) | 23 [17-31] (32/137) **x** | 24 [21-28] (143/591) **x** | 16 [14-19] (163/1011) **x** | - |
| REST APIs | 33 [31-35] | 29 [27-31] (609/2109) **x** | 21 [15-29] (29/137) **x** | 27 [24-31] (162/591) **x** | 21 [19-24] (214/1011) **x** | - |
| Spark | 32 [30-34] | 39 [37-41] (821/2109) **x** | 39 [32-48] (54/137) | 38 [34-42] (223/591) **x** | 31 [29-34] (317/1011) | 39 [38-39] (17119/44144) **x** |

**Embedded intern** (`intern:embedded`, Stapply n=137, 104 employers)

| Skill | Stapply % [95%] | li2026 |
|---|---|---|
| C++ | 80 [73-86] | 51 [36-67] (18/35) **x** |
| Python | 73 [65-80] | 46 [30-62] (16/35) **x** |
| Embedded C or C++ | 73 [65-80] | 57 [41-72] (20/35) |
| Firmware | 66 [57-73] | 63 [46-77] (22/35) |
| C | 63 [54-70] | 63 [46-77] (22/35) |
| Debugging | 57 [49-65] | 51 [36-67] (18/35) |
| RTOS | 39 [31-47] | 23 [12-39] (8/35) |
| Microcontrollers | 39 [31-47] | 26 [14-42] (9/35) |
| Linux | 35 [28-43] | 29 [16-45] (10/35) |
| I2C, SPI or UART | 34 [27-43] | 17 [8-33] (6/35) |
| Git | 33 [26-41] | 20 [10-36] (7/35) |
| Sensors | 30 [23-38] | 23 [12-39] (8/35) |

**Embedded** (`job:embedded`, Stapply n=1677, 1107 employers)

| Skill | Stapply % [95%] | li2026 | tm2021_4to9k |
|---|---|---|---|
| Embedded C or C++ | 73 [71-75] | 80 [76-82] (605/761) **x** | 64 [55-73] (69/107) |
| C++ | 68 [66-70] | 73 [70-76] (557/761) | 0 [0-3] (0/107) **x** |
| C | 63 [61-65] | 66 [63-70] (505/761) | 46 [37-55] (49/107) **x** |
| Debugging | 63 [61-65] | 60 [57-63] (457/761) | 53 [44-62] (57/107) |
| Firmware | 60 [58-62] | 48 [44-51] (364/761) **x** | 58 [48-67] (62/107) |
| Linux | 48 [46-50] | 46 [42-49] (349/761) | 40 [31-50] (43/107) |
| Python | 43 [41-45] | 44 [41-48] (335/761) | 37 [29-47] (40/107) |
| RTOS | 43 [41-45] | 42 [39-46] (321/761) | 35 [26-44] (37/107) |
| Microcontrollers | 37 [35-39] | 31 [28-34] (236/761) **x** | 23 [16-32] (25/107) **x** |
| I2C, SPI or UART | 35 [33-37] | 29 [25-32] (217/761) **x** | 24 [17-33] (26/107) |
| Oscilloscopes and lab equipment | 33 [31-35] | 23 [20-26] (173/761) **x** | 26 [19-35] (28/107) |
| Sensors | 30 [28-32] | 20 [18-24] (156/761) **x** | 13 [8-21] (14/107) **x** |

**Electrical intern** (`intern:electrical`, Stapply n=444, 342 employers)

| Skill | Stapply % [95%] | li2026 |
|---|---|---|
| Circuit design | 39 [35-44] | 46 [37-55] (53/115) |
| Schematics | 34 [30-39] | 38 [30-47] (44/115) |
| Oscilloscopes and lab equipment | 27 [23-31] | 30 [22-38] (34/115) |
| Power systems | 27 [23-31] | 30 [22-38] (34/115) |
| PCB design | 27 [23-31] | 25 [18-34] (29/115) |
| Troubleshooting | 27 [23-31] | 23 [16-31] (26/115) |
| Prototyping | 23 [19-27] | 19 [13-27] (22/115) |
| AutoCAD | 22 [18-26] | 20 [14-28] (23/115) |
| Lab techniques | 20 [17-24] | 23 [16-31] (26/115) |
| Technical documentation | 18 [15-22] | 21 [14-29] (24/115) |
| CAD | 18 [15-22] | 16 [10-23] (18/115) |
| Power electronics | 17 [14-21] | 13 [8-20] (15/115) |

**Electrical** (`job:electrical`, Stapply n=3000, 2515 employers)

| Skill | Stapply % [95%] | li2026 | li2024_4to9k | tm2021_4to9k |
|---|---|---|---|---|
| Power systems | 47 [45-49] | 45 [43-47] (941/2104) | 32 [23-42] (30/94) **x** | 35 [29-41] (89/256) **x** |
| Schematics | 46 [44-48] | 42 [40-44] (886/2104) | 36 [27-46] (34/94) | 43 [37-49] (110/256) |
| Circuit design | 44 [42-46] | 44 [42-46] (931/2104) | 27 [19-36] (25/94) **x** | 45 [39-51] (115/256) |
| Troubleshooting | 38 [36-40] | 37 [35-39] (771/2104) | 29 [21-39] (27/94) | 36 [30-42] (91/256) |
| AutoCAD | 31 [29-33] | 28 [26-30] (587/2104) | 31 [22-41] (29/94) | 20 [15-25] (50/256) **x** |
| Technical documentation | 27 [25-29] | 26 [24-28] (547/2104) | 23 [16-33] (22/94) | 19 [15-24] (49/256) **x** |
| Reading electrical drawings | 27 [25-29] | 21 [20-23] (452/2104) **x** | 21 [14-31] (20/94) | 20 [15-25] (51/256) **x** |
| National Electrical Code | 26 [24-28] | 22 [20-24] (466/2104) **x** | 29 [21-39] (27/94) | 16 [12-21] (41/256) **x** |
| Regulatory compliance | 26 [24-28] | 28 [26-30] (582/2104) | 33 [24-43] (31/94) | 20 [15-25] (51/256) |
| PCB design | 25 [23-27] | 26 [24-28] (545/2104) | 14 [8-22] (13/94) **x** | 25 [20-31] (64/256) |
| Electrical wiring | 24 [23-26] | 19 [17-21] (399/2104) **x** | 22 [15-32] (21/94) | 17 [13-22] (43/256) **x** |
| Project management | 24 [23-26] | 26 [24-27] (537/2104) | 32 [23-42] (30/94) | 33 [27-39] (84/256) **x** |

**Mechanical intern** (`intern:mechanical`, Stapply n=491, 382 employers)

| Skill | Stapply % [95%] | li2026 |
|---|---|---|
| CAD | 48 [44-52] | 45 [36-54] (51/114) |
| SolidWorks | 35 [31-39] | 38 [29-47] (43/114) |
| Prototyping | 35 [31-39] | 32 [24-41] (36/114) |
| Assembly work | 28 [24-32] | 25 [18-33] (28/114) |
| Reading drawings | 22 [19-26] | 21 [15-29] (24/114) |
| AutoCAD | 19 [16-23] | 26 [19-35] (30/114) |
| Technical documentation | 19 [16-23] | 21 [15-29] (24/114) |
| Troubleshooting | 18 [15-22] | 23 [16-31] (26/114) |
| Robotics | 17 [14-20] | 13 [8-21] (15/114) |
| FEA | 16 [13-20] | 11 [6-18] (12/114) |
| Machining | 15 [12-19] | 10 [5-16] (11/114) |
| Tolerance analysis | 15 [12-19] | 11 [6-18] (12/114) |

**Mechanical** (`job:mechanical`, Stapply n=3000, 2635 employers)

| Skill | Stapply % [95%] | li2026 | li2024_4to9k | tm2021_4to9k |
|---|---|---|---|---|
| CAD | 52 [50-54] | 48 [46-50] (933/1938) | 34 [25-45] (31/90) **x** | 50 [44-57] (103/204) |
| SolidWorks | 39 [37-41] | 36 [34-39] (706/1938) | 26 [18-35] (23/90) **x** | 20 [15-26] (40/204) **x** |
| Assembly work | 37 [35-39] | 29 [27-31] (558/1938) **x** | 26 [18-35] (23/90) | 35 [29-42] (72/204) |
| Prototyping | 35 [33-37] | 33 [31-35] (646/1938) | 22 [15-32] (20/90) **x** | 24 [18-30] (48/204) **x** |
| Tolerance analysis | 29 [27-31] | 24 [23-26] (473/1938) **x** | 22 [15-32] (20/90) | 31 [25-38] (64/204) |
| Reading drawings | 27 [25-29] | 19 [17-21] (365/1938) **x** | 31 [22-41] (28/90) | 22 [17-28] (45/204) |
| Troubleshooting | 26 [24-28] | 21 [19-23] (404/1938) **x** | 20 [13-29] (18/90) | 14 [10-19] (28/204) **x** |
| GD&T | 26 [24-28] | 21 [19-23] (401/1938) **x** | 23 [16-33] (21/90) | 24 [19-30] (49/204) |
| FEA | 26 [24-28] | 25 [24-27] (494/1938) | 22 [15-32] (20/90) | 18 [13-24] (37/204) **x** |
| Technical documentation | 25 [23-27] | 24 [22-26] (466/1938) | 19 [12-28] (17/90) | 18 [13-24] (37/204) |
| AutoCAD | 22 [21-24] | 22 [20-24] (422/1938) | 21 [14-31] (19/90) | 16 [12-22] (33/204) |
| Project management | 21 [20-22] | 22 [21-24] (433/1938) | 23 [16-33] (21/90) | 28 [22-34] (57/204) |

### H3. Flag counts by role group (pairs where Stapply is >= 8 pp off AND the intervals vs li2026 do not overlap; role lists with >= 100 li2026 postings)

| Group | flagged (role, skill) pairs |
|---|---|
| Business | 163 |
| Software | 122 |
| Science and health | 72 |
| Engineering | 70 |
| Data and AI | 60 |
| Hardware | 41 |
| Civil and construction | 32 |
| Office and service | 26 |
| Education, law and government | 20 |
| Trades and technicians | 11 |
| Design and media | 10 |

Tech/engineering flags, largest gaps first (Stapply minus li2026, pp):

| Role list | Skill | Stapply % (n) | li2026 % (n) | gap | Verdict |
|---|---|---|---|---|---|
| `job:biomedical` | Medical devices | 48 (589) | 80 (171) | -32 | Stapply low (length-matched older corpora agree with Stapply: li2026 is the odd one) |
| `job:sharepoint` | Power Automate | 60 (617) | 91 (111) | -31 | Stapply low |
| `job:nuclear` | Nuclear systems | 55 (623) | 81 (101) | -26 | Stapply low |
| `job:dotnet` | CI/CD | 21 (795) | 46 (274) | -25 | Stapply low (length-matched older corpora agree with Stapply: li2026 is the odd one) |
| `job:java` | Microservices | 27 (1534) | 51 (967) | -24 | Stapply low (all length-matched corpora agree with li2026) |
| `job:frontend` | TypeScript | 41 (1463) | 64 (861) | -23 | Stapply low (all length-matched corpora agree with li2026) |
| `job:safety` | Corrective action (CAPA) | 47 (3000) | 24 (377) | +23 | Stapply high |
| `job:sharepoint` | AI tools | 15 (617) | 38 (111) | -23 | Stapply low |
| `job:dotnet` | REST APIs | 46 (795) | 68 (274) | -22 | Stapply low (all length-matched corpora agree with li2026) |
| `job:sharepoint` | Azure | 31 (617) | 53 (111) | -22 | Stapply low |
| `job:sharepoint` | SharePoint | 81 (617) | 59 (111) | +22 | Stapply high |
| `job:nuclear` | Professional Engineer license | 9 (623) | 30 (101) | -21 | Stapply low |
| `job:qctech` | GMP | 17 (3000) | 37 (187) | -20 | Stapply low (all length-matched corpora agree with li2026) |
| `job:grc` | RMF | 37 (1318) | 17 (253) | +20 | Stapply high (all length-matched corpora agree with li2026) |
| `job:operationsresearch` | Simulation | 64 (456) | 45 (152) | +19 | Stapply high |
| `job:biomedical` | FDA regulations | 19 (589) | 38 (171) | -19 | Stapply low (length-matched older corpora agree with Stapply: li2026 is the odd one) |
| `job:energy` | Professional Engineer license | 10 (945) | 29 (191) | -19 | Stapply low (length-matched older corpora agree with Stapply: li2026 is the odd one) |
| `job:aero` | C++ | 14 (1216) | 33 (318) | -19 | Stapply low |
| `job:it` | Zendesk or ticketing | 51 (3000) | 32 (260) | +19 | Stapply high |
| `job:dba` | AWS | 21 (1680) | 39 (276) | -18 | Stapply low (length-matched older corpora agree with Stapply: li2026 is the odd one) |
| `job:dotnet` | Azure | 29 (795) | 47 (274) | -18 | Stapply low (all length-matched corpora agree with li2026) |
| `job:frontend` | REST APIs | 44 (1463) | 62 (861) | -18 | Stapply low (length-matched older corpora agree with Stapply: li2026 is the odd one) |
| `job:golang` | CI/CD | 29 (117) | 47 (112) | -18 | Stapply low |
| `job:devrel` | Mentoring and tutoring | 38 (293) | 20 (106) | +18 | Stapply high |
| `job:energy` | Project management | 29 (945) | 47 (191) | -18 | Stapply low (length-matched older corpora agree with Stapply: li2026 is the odd one) |
| `job:web` | React | 25 (600) | 42 (200) | -18 | Stapply low (length-matched older corpora agree with Stapply: li2026 is the odd one) |
| `job:java` | CI/CD | 34 (1534) | 51 (967) | -17 | Stapply low (all length-matched corpora agree with li2026) |
| `job:fieldeng` | Customer service | 39 (3000) | 22 (770) | +17 | Stapply high (length-matched older corpora agree with Stapply: li2026 is the odd one) |
| `job:java` | AWS | 30 (1534) | 47 (967) | -17 | Stapply low (all length-matched corpora agree with li2026) |
| `job:energy` | Troubleshooting | 26 (945) | 9 (191) | +17 | Stapply high (length-matched older corpora agree with Stapply: li2026 is the odd one) |
| `job:industrial` | Root cause analysis | 39 (1282) | 22 (314) | +17 | Stapply high (length-matched older corpora agree with Stapply: li2026 is the odd one) |
| `job:dotnet` | Git | 25 (795) | 42 (274) | -17 | Stapply low (all length-matched corpora agree with li2026) |
| `job:safety` | Investigations | 45 (3000) | 28 (377) | +17 | Stapply high |
| `job:mobile` | Kotlin | 31 (766) | 48 (612) | -17 | Stapply low (length-matched older corpora agree with Stapply: li2026 is the odd one) |
| `job:vision` | TensorFlow | 22 (282) | 39 (106) | -17 | Stapply low |
| `job:biomedical` | ISO 9001 | 12 (589) | 29 (171) | -17 | Stapply low (length-matched older corpora agree with Stapply: li2026 is the odd one) |
| `job:analyticseng` | Data visualization | 25 (390) | 42 (214) | -17 | Stapply low |
| `job:java` | Spring Boot | 42 (1534) | 58 (967) | -16 | Stapply low (length-matched older corpora agree with Stapply: li2026 is the odd one) |
| `job:biomedical` | Risk management | 10 (589) | 26 (171) | -16 | Stapply low (length-matched older corpora agree with Stapply: li2026 is the odd one) |
| `job:java` | REST APIs | 51 (1534) | 67 (967) | -16 | Stapply low (all length-matched corpora agree with li2026) |

### H4. Hacker News 'Ask HN: Who is hiring?' (top-level job ads, % of ads naming the skill; same patterns as asked.js)

| Year | ads | Python | JavaScript | TypeScript | Java | C++ | C# | Rust | Go | SQL | React | AWS | Kubernetes | Machine learning | Large language models | intern | new grad | remote |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2015 | 2,240 | 21 | 18 | 0 | 11 | 6 | 4 | 0 | 4 | 14 | 9 | 12 | 1 | 6 | 0 | 6 | 3 | 19 |
| 2016 | 6,001 | 23 | 19 | 2 | 12 | 6 | 5 | 0 | 5 | 16 | 16 | 16 | 2 | 8 | 0 | 5 | 5 | 21 |
| 2017 | 8,475 | 24 | 17 | 3 | 12 | 6 | 4 | 1 | 5 | 15 | 20 | 17 | 5 | 10 | 0 | 4 | 4 | 22 |
| 2018 | 8,854 | 26 | 15 | 6 | 12 | 7 | 4 | 1 | 7 | 15 | 24 | 19 | 9 | 11 | 0 | 4 | 4 | 25 |
| 2019 | 7,826 | 27 | 14 | 10 | 11 | 7 | 4 | 2 | 6 | 15 | 26 | 21 | 11 | 11 | 0 | 3 | 4 | 31 |
| 2020 | 6,560 | 22 | 12 | 15 | 9 | 5 | 4 | 3 | 6 | 13 | 26 | 19 | 11 | 11 | 0 | 3 | 3 | 61 |
| 2021 | 9,544 | 21 | 10 | 17 | 8 | 6 | 4 | 3 | 5 | 13 | 27 | 20 | 11 | 10 | 0 | 2 | 3 | 81 |
| 2022 | 7,040 | 23 | 9 | 21 | 7 | 6 | 4 | 4 | 6 | 13 | 25 | 19 | 12 | 11 | 0 | 3 | 4 | 84 |
| 2023 | 3,848 | 23 | 6 | 19 | 6 | 6 | 3 | 4 | 5 | 12 | 19 | 15 | 10 | 14 | 4 | 3 | 3 | 71 |
| 2024 | 3,655 | 22 | 6 | 20 | 5 | 6 | 3 | 5 | 4 | 11 | 18 | 14 | 8 | 13 | 9 | 2 | 3 | 62 |
| 2025 | 3,754 | 25 | 4 | 24 | 3 | 4 | 2 | 5 | 5 | 12 | 20 | 15 | 9 | 14 | 12 | 2 | 4 | 58 |
| 2026 | 3,111 | 26 | 3 | 24 | 4 | 5 | 2 | 6 | 5 | 13 | 20 | 16 | 10 | 13 | 14 | 3 | 4 | 56 |

### H5. Internship role mix: independent title-only corpora vs Stapply's internship lists

HC = HeadcountLabs US internship/co-op postings (snapshot 2026-10-19; title matched by the same `rolesFor`, <= 3 per employer); Simplify = SimplifyJobs summer-internship listings; Stapply n = postings behind the intern list (cap 3,000; employers cap 3/role/employer, so n is not directly a share). Order = HC n.

| Role | HC n | HC employers | Simplify n | Simplify employers | Stapply n | Stapply employers |
|---|---|---|---|---|---|---|
| Marketing (`marketing`) | 1342 | 1044 | 131 | 112 | 1415 | 1151 |
| Software engineer (`software`) | 971 | 709 | 1921 | 1277 | 787 | 619 |
| Sales representative (`sales`) | 789 | 551 | 18 | 15 | 711 | 585 |
| Supply chain (`supply`) | 765 | 541 | 45 | 38 | 471 | 376 |
| Operations analyst or coordinator (`operations`) | 763 | 578 | 132 | 116 | 607 | 487 |
| Financial analyst (`finance`) | 753 | 606 | 33 | 29 | 466 | 403 |
| Mechanical engineer (`mechanical`) | 749 | 508 | 14 | 13 | 491 | 382 |
| Human resources (`hr`) | 742 | 636 | 29 | 27 | 678 | 620 |
| Accountant (`accountant`) | 714 | 603 | 6 | 5 | 507 | 454 |
| Electrical engineer (`electrical`) | 684 | 475 | 241 | 181 | 444 | 342 |
| AI engineer (`ai`) | 587 | 420 | 1310 | 859 | 659 | 495 |
| Engineering, any field (`engineering`) | 553 | 490 | 141 | 128 | 475 | 426 |
| Pharmacist or pharmacy intern (`pharmacist`) | 494 | 291 | 3 | 3 | 215 | 138 |
| Civil engineer (`civil`) | 492 | 308 | 2 | 2 | 355 | 250 |
| IT support and help desk (`it`) | 472 | 407 | 90 | 76 | 452 | 413 |
| Data analyst (`analyst`) | 438 | 355 | 946 | 690 | 348 | 301 |
| Procurement and buying (`procurement`) | 431 | 331 | 14 | 13 | 294 | 240 |
| Construction management (`construction`) | 421 | 307 | 1 | 1 | 330 | 238 |
| Environmental health and safety (`safety`) | 414 | 330 | 10 | 10 | 301 | 251 |
| Manufacturing engineer (`manufacturing`) | 414 | 300 | 12 | 12 | 302 | 223 |
| Audit associate (`audit`) | 410 | 301 | 18 | 12 | 148 | 110 |
| Project manager or coordinator (`project`) | 387 | 310 | 23 | 18 | 307 | 260 |

### 3.2 Reading the tables

- **Software engineering intern (n=787 vs `li2026` 292):** 23 of 24 skills overlap, mean |Δ| 3.2 pp (Python 58 vs 61, C++ 37 vs 32, Java 32 vs 34, SQL 27 vs 29, REST APIs 28 vs 30; Debugging 33 vs 26 and Git 31 vs 26 are the largest gaps, still inside the intervals). In the 4-9k length band the gap is +1.2 pp, 24/24.
- **ML intern:** 24 of 24 overlap, mean |Δ| 4.8 pp; Machine learning 94 vs 94, Python 79 vs 87, PyTorch 59 vs 56. **Electrical intern** 24/24 (|Δ| 2.8), **mechanical intern** 24/24 (|Δ| 3.5), **data analyst intern** 23/24 (|Δ| 4.8), **data engineer intern** 23/24 (|Δ| 8.4; n=52, wide intervals), **embedded intern** 22/24 but 9.2 pp lower in `li2026` on average (n=35: Stapply 137 postings from 104 employers is the larger sample; embedded interns in LinkedIn are a small, query-driven set).
- **Full-time lists:** software 13/24 (|Δ| 3.0, bias +1.5), ML 14/24 (3.6, +2.0), analyst 19/24 (1.8, +0.9), data engineer 11/24 (4.1, +1.1), embedded 16/24 (4.3, −2.7), electrical 20/24 (2.0, −1.2), mechanical 12/24 (3.1, −1.7). With 3,000 postings on each side intervals are ±2 pp, so a 3-5 pp gap is "different" statistically while still small in practice. Shares that are non-overlapping in the software list: CI/CD 30 vs 36, AWS 30 vs 36, Java 29 vs 33, Agile 24 vs 31, Git 26 vs 29, Troubleshooting 26 vs 22.
- **Rank agreement** (Spearman over listed skills) is 0.75-0.93 for intern lists and 0.76-0.97 for full-time lists in `li2026`; across the other corpora it is 0.15-0.95, with the lowest values for AI roles (0.15-0.46) and the skill-list corpora.
- **Data from Google Jobs (`datajobs2023`) disagrees by design:** it is a 2023 search for data roles with a ~250-term vocabulary. Data scientist (US, n=70,472) names Python 73%, SQL 52%, R 44%; Data analyst (n=78,664) SQL 53%, Excel 40%, Tableau 30%, Python 28%; Data engineer (n=44,144) SQL 69%, Python 66%, AWS 45%, Spark 39%. Stapply's analyst intern lists Excel 57, SQL 52, Python 40, Power BI 49; Stapply's data engineer intern lists Python 81, SQL 79. The `job_no_degree_mention` flag gives the share of US postings that name any degree: data scientist 98%, ML engineer 96%, software engineer 76%, data engineer 73%, data analyst 72%; Stapply names a bachelor's in 40% (ML), 53% (software), 58% (data engineer), 66% (analyst) of full-time postings. "Any degree" includes master's/PhD/associate, so it must be larger than "bachelor's"; the ML and data-scientist gap (96-98% vs 40%) says most ML postings name a master's or PhD instead, which Stapply's ML list shows (master's 35, PhD 31).

### 3.3 Degrees, citizenship/export control, clearance

### Degrees, citizenship/export-control and clearance (share of postings naming it)

Stapply: asked.js `degrees` and `elig` (rounded integers). Corpus cells: % [95% Wilson] (n). A posting can name several degrees, so rows do not sum to 100.

| Role list | Measure | Stapply % | li2026 | li2024 | li2024_4to9k | tm2021_4to9k | djinni |
|---|---|---|---|---|---|---|---|
| Software engineering intern (`intern:software`) | bachelor's | 62 | 63 [58-69] (292) | 58 [42-71] (40) | - | 66 [51-78] (41) | - |
| Software engineering intern (`intern:software`) | master's | 30 | 29 [25-35] (292) | 20 [10-35] (40) | - | 32 [20-47] (41) | - |
| Software engineering intern (`intern:software`) | PhD | 13 | 5 [3-8] (292) | 5 [1-17] (40) | - | 10 [4-23] (41) | - |
| Software engineering intern (`intern:software`) | citizenship / export control | 14 | 15 [11-20] (292) | 10 [4-23] (40) | - | 2 [0-13] (41) | - |
| Software engineering intern (`intern:software`) | clearance | 9 | 10 [7-14] (292) | 12 [5-26] (40) | - | 10 [4-23] (41) | - |
| Software engineer (full-time) (`job:software`) | bachelor's | 53 | 57 [55-58] (3000) | 58 [55-61] (1006) | 68 [64-72] (468) | 63 [60-65] (1537) | 16 [14-17] (2165) |
| Software engineer (full-time) (`job:software`) | master's | 17 | 19 [18-21] (3000) | 17 [15-20] (1006) | 23 [20-27] (468) | 21 [19-23] (1537) | 6 [5-7] (2165) |
| Software engineer (full-time) (`job:software`) | PhD | 5 | 6 [5-7] (3000) | 4 [3-6] (1006) | 7 [5-10] (468) | 4 [3-5] (1537) | 1 [1-2] (2165) |
| Software engineer (full-time) (`job:software`) | citizenship / export control | 10 | 9 [8-10] (3000) | 6 [5-8] (1006) | 6 [5-9] (468) | 4 [3-5] (1537) | 0 [0-0] (2165) |
| Software engineer (full-time) (`job:software`) | clearance | 16 | 11 [10-12] (3000) | 7 [6-9] (1006) | 8 [6-10] (468) | 7 [6-9] (1537) | 0 [0-0] (2165) |
| ML intern (`intern:ml`) | bachelor's | 38 | 42 [34-50] (142) | - | - | - | - |
| ML intern (`intern:ml`) | master's | 44 | 46 [38-55] (142) | - | - | - | - |
| ML intern (`intern:ml`) | PhD | 62 | 57 [49-65] (142) | - | - | - | - |
| ML intern (`intern:ml`) | citizenship / export control | 12 | 18 [12-25] (142) | - | - | - | - |
| ML intern (`intern:ml`) | clearance | 5 | 8 [4-13] (142) | - | - | - | - |
| ML engineer (full-time) (`job:ml`) | bachelor's | 40 | 44 [42-47] (1598) | 38 [30-46] (149) | 45 [34-57] (64) | 37 [30-44] (184) | 14 [11-17] (611) |
| ML engineer (full-time) (`job:ml`) | master's | 35 | 38 [35-40] (1598) | 34 [27-42] (149) | 45 [34-57] (64) | 42 [35-50] (184) | 14 [11-17] (611) |
| ML engineer (full-time) (`job:ml`) | PhD | 31 | 28 [26-30] (1598) | 28 [21-35] (149) | 47 [35-59] (64) | 34 [27-41] (184) | 10 [8-13] (611) |
| ML engineer (full-time) (`job:ml`) | citizenship / export control | 9 | 6 [5-8] (1598) | 5 [2-9] (149) | 6 [2-15] (64) | 3 [1-6] (184) | 0 [0-1] (611) |
| ML engineer (full-time) (`job:ml`) | clearance | 12 | 9 [7-10] (1598) | 5 [3-10] (149) | 6 [2-15] (64) | 9 [6-14] (184) | 0 [0-1] (611) |
| Data analyst intern (`intern:analyst`) | bachelor's | 64 | 62 [52-71] (105) | - | - | - | - |
| Data analyst intern (`intern:analyst`) | master's | 27 | 26 [18-35] (105) | - | - | - | - |
| Data analyst intern (`intern:analyst`) | PhD | 5 | 5 [2-11] (105) | - | - | - | - |
| Data analyst intern (`intern:analyst`) | citizenship / export control | 5 | 5 [2-11] (105) | - | - | - | - |
| Data analyst intern (`intern:analyst`) | clearance | 2 | 5 [2-11] (105) | - | - | - | - |
| Data analyst (full-time) (`job:analyst`) | bachelor's | 66 | 70 [68-72] (2042) | 59 [54-64] (361) | 75 [68-81] (158) | 73 [69-76] (587) | 15 [13-18] (832) |
| Data analyst (full-time) (`job:analyst`) | master's | 19 | 19 [17-21] (2042) | 18 [14-22] (361) | 20 [14-27] (158) | 26 [23-30] (587) | 7 [6-9] (832) |
| Data analyst (full-time) (`job:analyst`) | PhD | 3 | 2 [2-3] (2042) | 2 [1-4] (361) | 4 [2-8] (158) | 3 [2-4] (587) | 0 [0-1] (832) |
| Data analyst (full-time) (`job:analyst`) | citizenship / export control | 5 | 4 [3-5] (2042) | 3 [2-6] (361) | 6 [3-10] (158) | 3 [2-5] (587) | 0 [0-1] (832) |
| Data analyst (full-time) (`job:analyst`) | clearance | 11 | 5 [4-6] (2042) | 5 [3-7] (361) | 9 [5-14] (158) | 6 [4-8] (587) | 0 [0-0] (832) |
| Data engineer intern (`intern:dataeng`) | bachelor's | 70 | 60 [46-72] (52) | - | - | - | - |
| Data engineer intern (`intern:dataeng`) | master's | 41 | 33 [22-46] (52) | - | - | - | - |
| Data engineer intern (`intern:dataeng`) | PhD | 5 | 10 [4-21] (52) | - | - | - | - |
| Data engineer intern (`intern:dataeng`) | citizenship / export control | 9 | 10 [4-21] (52) | - | - | - | - |
| Data engineer intern (`intern:dataeng`) | clearance | 2 | 4 [1-13] (52) | - | - | - | - |
| Data engineer (full-time) (`job:dataeng`) | bachelor's | 58 | 54 [52-56] (2109) | 54 [49-59] (398) | 76 [68-82] (137) | 61 [57-64] (591) | 14 [12-16] (1312) |
| Data engineer (full-time) (`job:dataeng`) | master's | 17 | 19 [18-21] (2109) | 18 [15-22] (398) | 28 [21-36] (137) | 21 [18-24] (591) | 7 [6-9] (1312) |
| Data engineer (full-time) (`job:dataeng`) | PhD | 4 | 3 [2-4] (2109) | 1 [0-3] (398) | 1 [0-5] (137) | 2 [1-4] (591) | 1 [1-2] (1312) |
| Data engineer (full-time) (`job:dataeng`) | citizenship / export control | 8 | 5 [4-6] (2109) | 2 [1-4] (398) | 3 [1-7] (137) | 2 [1-3] (591) | 0 [0-1] (1312) |
| Data engineer (full-time) (`job:dataeng`) | clearance | 13 | 8 [7-9] (2109) | 3 [2-5] (398) | 6 [3-11] (137) | 4 [2-5] (591) | 0 [0-0] (1312) |
| Embedded intern (`intern:embedded`) | bachelor's | 70 | 74 [58-86] (35) | - | - | - | - |
| Embedded intern (`intern:embedded`) | master's | 41 | 43 [28-59] (35) | - | - | - | - |
| Embedded intern (`intern:embedded`) | PhD | 15 | 11 [5-26] (35) | - | - | - | - |
| Embedded intern (`intern:embedded`) | citizenship / export control | 23 | 14 [6-29] (35) | - | - | - | - |
| Embedded intern (`intern:embedded`) | clearance | 9 | 6 [2-19] (35) | - | - | - | - |
| Embedded (full-time) (`job:embedded`) | bachelor's | 69 | 75 [72-78] (761) | 62 [53-70] (116) | - | 72 [63-80] (107) | 18 [15-21] (504) |
| Embedded (full-time) (`job:embedded`) | master's | 29 | 34 [31-38] (761) | 29 [22-38] (116) | - | 40 [31-50] (107) | 9 [7-12] (504) |
| Embedded (full-time) (`job:embedded`) | PhD | 7 | 8 [6-10] (761) | 8 [4-14] (116) | - | 4 [1-9] (107) | 0 [0-1] (504) |
| Embedded (full-time) (`job:embedded`) | citizenship / export control | 20 | 20 [17-23] (761) | 9 [5-16] (116) | - | 8 [4-15] (107) | 0 [0-1] (504) |
| Embedded (full-time) (`job:embedded`) | clearance | 16 | 16 [14-19] (761) | 11 [7-18] (116) | - | 12 [7-20] (107) | 0 [0-1] (504) |
| Electrical intern (`intern:electrical`) | bachelor's | 66 | 77 [68-83] (115) | - | - | - | - |
| Electrical intern (`intern:electrical`) | master's | 24 | 18 [12-26] (115) | - | - | - | - |
| Electrical intern (`intern:electrical`) | PhD | 6 | 8 [4-14] (115) | - | - | - | - |
| Electrical intern (`intern:electrical`) | citizenship / export control | 16 | 16 [10-23] (115) | - | - | - | - |
| Electrical intern (`intern:electrical`) | clearance | 7 | 5 [2-11] (115) | - | - | - | - |
| Electrical (full-time) (`job:electrical`) | bachelor's | 79 | 83 [81-84] (2104) | 73 [68-78] (291) | 82 [73-88] (94) | 79 [73-83] (256) | - |
| Electrical (full-time) (`job:electrical`) | master's | 21 | 24 [22-26] (2104) | 16 [13-21] (291) | 28 [20-37] (94) | 22 [18-28] (256) | - |
| Electrical (full-time) (`job:electrical`) | PhD | 5 | 5 [4-6] (2104) | 2 [1-4] (291) | 3 [1-9] (94) | 6 [4-9] (256) | - |
| Electrical (full-time) (`job:electrical`) | citizenship / export control | 16 | 12 [10-13] (2104) | 14 [10-18] (291) | 21 [14-31] (94) | 7 [4-10] (256) | - |
| Electrical (full-time) (`job:electrical`) | clearance | 11 | 10 [9-11] (2104) | 9 [6-13] (291) | 15 [9-23] (94) | 14 [10-18] (256) | - |
| Mechanical intern (`intern:mechanical`) | bachelor's | 65 | 79 [71-85] (114) | - | - | - | - |
| Mechanical intern (`intern:mechanical`) | master's | 21 | 18 [12-27] (114) | - | - | - | - |
| Mechanical intern (`intern:mechanical`) | PhD | 7 | 6 [3-12] (114) | - | - | - | - |
| Mechanical intern (`intern:mechanical`) | citizenship / export control | 15 | 13 [8-21] (114) | - | - | - | - |
| Mechanical intern (`intern:mechanical`) | clearance | 5 | 6 [3-12] (114) | - | - | - | - |
| Mechanical (full-time) (`job:mechanical`) | bachelor's | 79 | 83 [81-85] (1938) | 74 [69-80] (235) | 77 [67-84] (90) | 82 [76-87] (204) | - |
| Mechanical (full-time) (`job:mechanical`) | master's | 21 | 24 [22-26] (1938) | 17 [12-22] (235) | 28 [20-38] (90) | 25 [19-31] (204) | - |
| Mechanical (full-time) (`job:mechanical`) | PhD | 6 | 6 [5-7] (1938) | 3 [1-5] (235) | 3 [1-9] (90) | 4 [2-8] (204) | - |
| Mechanical (full-time) (`job:mechanical`) | citizenship / export control | 18 | 14 [13-16] (1938) | 10 [7-15] (235) | 17 [10-26] (90) | 12 [8-17] (204) | - |
| Mechanical (full-time) (`job:mechanical`) | clearance | 10 | 9 [8-11] (1938) | 7 [4-11] (235) | 10 [5-18] (90) | 12 [8-17] (204) | - |
| AI intern (`intern:ai`) | bachelor's | 49 | 48 [43-54] (310) | - | - | - | - |
| AI intern (`intern:ai`) | master's | 38 | 35 [30-41] (310) | - | - | - | - |
| AI intern (`intern:ai`) | PhD | 34 | 29 [25-35] (310) | - | - | - | - |
| AI intern (`intern:ai`) | citizenship / export control | 9 | 10 [7-13] (310) | - | - | - | - |
| AI intern (`intern:ai`) | clearance | 3 | 4 [2-7] (310) | - | - | - | - |
| AI (full-time) (`job:ai`) | bachelor's | 43 | 42 [41-44] (3000) | 43 [36-50] (181) | 50 [40-60] (98) | 45 [35-55] (89) | 12 [9-16] (341) |
| AI (full-time) (`job:ai`) | master's | 21 | 25 [24-27] (3000) | 34 [28-41] (181) | 43 [34-53] (98) | 40 [31-51] (89) | 7 [5-10] (341) |
| AI (full-time) (`job:ai`) | PhD | 14 | 13 [12-14] (3000) | 22 [17-29] (181) | 33 [24-42] (98) | 22 [15-32] (89) | 5 [3-8] (341) |
| AI (full-time) (`job:ai`) | citizenship / export control | 7 | 6 [5-7] (3000) | 6 [3-10] (181) | 4 [2-10] (98) | 6 [2-12] (89) | 0 [0-1] (341) |
| AI (full-time) (`job:ai`) | clearance | 8 | 6 [5-6] (3000) | 6 [3-11] (181) | 9 [5-17] (98) | 13 [8-22] (89) | 0 [0-1] (341) |

### 3.4 Where Stapply is out of line

Table H3 (inside 3.1) lists the 40 largest tech/engineering gaps against `li2026`; the flag list for all groups is `out/flags.json` (627 pairs). Verdict text: "all length-matched corpora agree with li2026" means `li2024_4to9k` and `tm2021_4to9k` side with the 2026 LinkedIn number, i.e. Stapply is the outlier; "length-matched older corpora agree with Stapply: li2026 is the odd one" means the opposite; no suffix means no length-matched corpus had ≥100 postings for that role.

### 3.5 Broad check: every role list

### Broad check: all role lists with >=50 corpus postings

| Corpus | role lists compared | skill pairs | pairs with overlapping CI | mean abs diff (pp) | mean signed diff |
|---|---|---|---|---|---|
| datajobs2023 | 8 | 65 | 19 (29%) | 9.4 | -7.0 |
| li2026 | 273 | 5574 | 4177 (75%) | 5.2 | +0.2 |
| li2026_4to9k | 242 | 5038 | 3764 (75%) | 5.6 | +1.8 |
| li2024 | 209 | 4091 | 2801 (68%) | 6.0 | -4.0 |
| li2024_4to9k | 141 | 2741 | 2208 (81%) | 5.7 | -0.5 |
| tm2021 | 290 | 5753 | 2535 (44%) | 7.6 | -6.2 |
| tm2021_4to9k | 238 | 4657 | 3150 (68%) | 6.0 | -0.6 |
| li2024skills | 283 | 5655 | 1932 (34%) | 9.8 | -8.1 |
| li2024ai | 23 | 507 | 247 (49%) | 9.5 | -4.4 |
| djinni | 106 | 2287 | 712 (31%) | 11.9 | -7.9 |
| wdc2020 | 28 | 499 | 104 (21%) | 15.9 | -15.7 |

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
