# Resumes slice: real resume data, audit/rating data, recruiter behaviour

Compiled 25 Dec 2026. Everything below was opened and counted; numbers are what the scripts in this folder print (rerun with `source env.sh` then `~/.venvs/res/bin/python <script>`; `env.sh` only exports a `LD_LIBRARY_PATH` that NixOS needs for numpy). Raw files are in `~/internships/work/datasets/resumes/` (git-ignored, 5.3 GB). Other people's resumes stay there; no report here contains a name, email or phone number.

**Direct answer to the acceptance question.** Yes, one open dataset links randomised resume features to employer outcomes for students: **Kessler, Low & Sullivan 2019 (KLS), raw data downloaded and re-analysed** (6,320 ratings by 151 employers of hypothetical Penn and Pitt student resumes). The outcome is a 1-10 "hiring interest" rating, not a callback. For *callbacks* of new graduates (36,880 applications) only published tables exist (Arellano-Bover et al.; Braun et al.); I transcribed them with 95% intervals (section 2.2). The raw callback data for Nunley, Deming, Kline, Quadlin are behind openICPSR/Dataverse bot walls (section 1, "blocked"). No open dataset ties *portfolio sites or GitHub profiles* to interviews.

---

## 1. Every source looked at

Status: **D** downloaded and opened; **P** paper downloaded, numbers transcribed (raw data not obtainable); **B** blocked; **M** metadata only; **R** rejected (reason given). "Local" paths are under `~/internships/work/datasets/resumes/`.

### 1a. Outcome, rating and decision data

| # | Source | What it measures | N | Licence | Status | Local |
|---|---|---|---|---|---|---|
| 1 | Kessler, Low, Sullivan 2019 AER, deposit 231422 (mirror github.com/stats-camp/replication-incentivized-resume-rating) | Employer 1-10 hiring-interest and acceptance ratings of hypothetical student resumes with randomised GPA, internship, work, skills, major, name | Penn 2,880 ratings/71 raters; Pitt 3,440/80 | AEA deposit (public) | **D** | `kls/repo/data/Data/Raw/*.dta` |
| 2 | Arellano-Bover, Bussotti, Nunley, Seals, "Unbundling the Effects of College on First-Job Search" (Oct 2025; Labour Econ 2026) | Callbacks to fictitious new-grad resumes: major, minor, internship type, study abroad, computer skills | 36,880 applications, 2016-17 | paper | **P** (data not public) | `papers/unbundling_2510.pdf` |
| 3 | Braun, Nunley, Seals et al., "Hiring Discrimination and the Task Content of Jobs" (arXiv 2604.01933) | Same audit; callback returns incl. GPA listed | 36,880 apps, 9,220 ads, 4,969 firms | arXiv | **P** | `papers/arxiv_2604.01933.pdf` |
| 4 | Nunley, Pugh, Romero, Seals, "College major, internship experience, and employment opportunities" (AUWP 2015-09; Labour Econ 2016) | Interview requests by major and internship, 2013, recent grads | ~2,300 ads | paper | **P**; data page nber.org/resume-audit holds only the randomiser program | `papers/nunley2015_major_internship.pdf`, `nunley_nber/` |
| 5 | Nunley et al., unemployment and underemployment (AUWP 2015-13) | Callbacks vs underemployment, recent grads | same experiment | paper | **P** | `papers/darolia2015.pdf` (file is the 2015-13 paper) |
| 6 | Deming, Yuchtman, Abulafi, Goldin, Katz, AER 2016 | Callbacks by institution type, business/health jobs | not extracted | AEA | **P**; replication data openICPSR 113033 = **B** (Cloudflare 403 to curl; Wayback has no snapshot; ICPSR page 403) | `papers/deming2016_credentials.pdf` |
| 7 | Kline, Rose, Walters, QJE 2022, Harvard Dataverse doi:10.7910/DVN/HLO4XC | Employer contact rate by Black/white name, 108 firms | >83,000 apps | Dataverse | **P**; data **B** (dataverse.harvard.edu answers curl with a JS challenge, then 403 "Access Denied" on every API path) | `papers/kline_rose_walters_2022.pdf` |
| 8 | Quadlin 2018 ASR, "The Mark of a Woman's Record" | Audit of GPA x gender x major, plus a survey experiment | 2,106 apps; 261 hiring decision-makers | paper | **P**; data not found | `papers/quadlin2018.pdf` |
| 9 | Pina et al. 2023 (MAKE 5(3):38), figshare 23582856 | 196 recruiters x 30 CS resumes: eye-tracking features + "move to next stage" decision | 2,043 rows | figshare | **D** (figshare download 403s from here; used the project's copy `~/resume-gaze/research/data/features.csv`) | see 2.4 |
| 10 | Lippens, Vermeiren, Baert 2022 meta-analysis (IZA DP 14966) and Baert's register of correspondence experiments | Register of 306 correspondence experiments 2005-2020 (what grounds, which countries) | 306 studies | paper | **P**; register lists studies, not resume features; OSF mgc4y holds only an extraction template | `papers/lippens_baert_2021_meta.pdf` |
| 11 | Bertrand-Mullainathan 2004 via Kaggle utkarshx27 | Callbacks by name, resume quality | 4,870 | CC0 | **D**, not analysed (already judged not useful: names, 2001, not students) | `kaggle/utkarshx27__...` |
| 12 | Jaeger & Nunley, "The demand for interns" (NBER w26729) | Internship demand audit | n/a | | **M** (nber.org 403 to curl, mirror HTML only) | |
| 13 | Farber, Silverman, von Wachter 2015 (NBER w21689) | Callbacks to the unemployed | n/a | | **M**; not students | |
| 14 | Lahey & Beasley, Resume Randomizer v32 (NBER) | The tool used by Nunley et al. | tool | | **D** | `nunley_nber/` |
| 15 | OSF qdxab, "Impression formation of majority and minority applicants" | Vignette study, impression/invite likelihood | 598 rows | OSF | **D**, **R** (condition = group membership and info type, no resume features) | `osf/qdxab_Data.csv` |
| 16 | OSF c5br4 "Resume Audit AI Study"; OSF cbx2d Wilson & Caliskan 2024 | LLM raters of resumes | LLM runs | OSF | **M**, **R** (model outputs, not humans) | |
| 17 | Zenodo / Dryad / figshare / OSF keyword searches ("resume audit", "recruiter eye", "CV callback", "correspondence experiment") | | | | searched (Zenodo API returned 403 to my script; OSF, Dryad, figshare answered). Nothing new that links features to outcomes; Zenodo search by web search surfaced no resume eye-tracking dataset | `repo_search.py` |
| 18 | GitHub-profile or portfolio callback experiments | | | | none exist in the published literature I could find; industry blogs quote "40% more callbacks" with no method | |

### 1b. Real resume corpora

| # | Source | What | N | Licence | Status | Local |
|---|---|---|---|---|---|---|
| 19 | LiveCareer resumes, Kaggle snehaanbhawal/resume-dataset (same file mirrored on HF opensporks/resumes, BenjAndStr, RitishaAmod123) | US resumes, 24 occupations, text + HTML | 2,484 | CC0 | **D**, analysed | `kaggle/snehaanbhawal__resume-dataset/` |
| 20 | Djinni EN profiles, HF lang-uk/recruitment-dataset-candidate-profiles-english | Ukrainian IT job-board profiles, 2020-23 (position, "more info", highlights, experience years, English level) | 210,250 | MIT | **D**, 40,000 random analysed | `hf/lang-uk__...candidate-profiles-english/` |
| 21 | Djinni job descriptions (same project) | Job ads | 141,897 | MIT | **D** (not analysed; postings slice owns it) | `hf/lang-uk__...job-descriptions-english/` |
| 22 | Jiechieu & Tsopze 2020 / florex resume_corpus (Kaggle amrwael copy; github.com/florex/resume_corpus) | Indeed 2019 resumes with occupation labels, text | 29,783 | unknown | **D**, 6,000 analysed | `kaggle/amrwael__github-florex-resume-corpus/` |
| 23 | HF Mehyaar/Annotated_NER_PDF_Resumes | IT CV PDFs + NER JSON | 5,035 PDFs | MIT | **D**, 800 sampled for page and word counts | `hf/Mehyaar__.../ResumesPDF.zip` |
| 24 | d4rk3r/resumes-raw-pdf, IIT Bombay placement resumes, justinabrahms/junior-dev-resumes | already used by the project (1,297 PDFs) | | MIT / none | not re-done | |
| 25 | ahmedheakl/resume-atlas | Lower-cased resume text, 43 categories | 13,389 | MIT | **D**, not analysed (provenance unstated; category skew) | `hf/ahmedheakl__resume-atlas/` |
| 26 | Kaggle suriyaganesh/resume-dataset-structured = HF subygan/54k-resume | Parsed people / skills / experience tables | 54,933 people | MIT | **D**, not analysed (provenance unstated; no outcomes) | `hf/subygan__54k-resume/` |
| 27 | Kaggle saugataroyarghya/resume-dataset | Structured resumes matched to job-position requirements | 9,544 | CC BY-NC | **D**, **R** (templated fields; provenance unstated, looks generated) | `kaggle/saugataroyarghya__...` |
| 28 | HF datasetmaster/resumes | JSON resumes | 4,817 | MIT | **D**, **R**: card says real and synthetic (Faker) are merged and not flagged | `hf/datasetmaster__resumes/` |
| 29 | HF capitaletech/real-resumes-section-detection-annotations | Resume page images with box labels (photo, contacts, ...) | 1,956 images | none stated | **D** (not analysed; layout labels only) | `hf/capitaletech__...` |
| 30 | HF Akhil-Theerthala/Resume-Analysis-CoTR | Reddit resume images + LLM analysis text | 416 | MIT | **D**, **R** (LLM text, no outcomes) | `hf/Akhil-Theerthala__...` |
| 31 | Kaggle dataturks/resume-entities-for-ner, abneetwats24 spaCy resume NER, extremelysunnyyk/resume-data-with-annotations, jillanisofttech/updated-resume-dataset (962), maitrip/resumes, noorsaeed/resume-datasets | NER-annotated or category-labelled resumes | 220 to 2,484 each | mixed | **D**, not analysed (duplicates of 19/22 or tiny) | `kaggle/` |
| 32 | Kaggle promptcloud/us-resumes-on-indeed-feb-2019 | Indeed resumes sample | 10 rows | CC0 | **D**, **R** (sample) | |
| 33 | HF Careerflow/ResumeBench | Resume PDFs + benchmark | | CC BY 4.0 | **B** (gated repo, needs login) | |
| 34 | HF KSE-RESEARCH-Group/Work_UA_resumes | Ukrainian resumes | 270 MB | CC BY-NC | **M**, skipped (Ukrainian, non-commercial, no outcomes) | |
| 35 | Large PDF/image resume dumps (Kaggle anasahmad25 3.4 GB, youssefkhalil 2.8 GB, abhishekgautam12 1.1 GB; HF md-zain/resume-parser-dataset) | parser benchmarks | | | **M**, skipped: huge, no outcomes, mostly synthetic or duplicate | |
| 36 | GitHub resume repositories (search results in `github_search.py`) | | | | **M**: template/awesome lists; florex/resume_corpus is #22; no further real-resume corpora with licences | |
| 37 | JSON Resume registry / gists | personal profiles | | | **R**: individuals' accounts, privacy | |

### 1c. Resume-vs-job labelled data

| # | Source | Label origin | N | Status |
|---|---|---|---|---|
| 38 | HF cnamuangtoun/resume-job-description-fit | No Fit 3,143 / Potential 1,556 / Good 1,542 (train 6,241); labeller not stated | 8,000 pairs | **D**, **R** for calibration (unknown labeller) |
| 39 | HF 0xnbk/resume-ats-score-v1-en | scores made from #38 | 6,374 | **D**, **R** (derived) |
| 40 | HF netsol/resume-score-details | resumes and scores generated and judged by GPT-4o | 1,031 | **D**, **R** (synthetic) |
| 41 | HF anatiagent/resume-posting-pairs | LLM judge, Florex resumes vs LinkedIn/Dice postings | 16,440 (+747 held-out Reddit resumes) | **D**, **R** (LLM labels) |
| 42 | HF batuhanmtl/job_resume_fit; Kaggle jainishkumar/resume-job-description-matching | model/synthetic match scores | 2,385; 500 | **D**, **R** |
| 43 | HF ZhengQ2/toronto-resume-audit-inputs | synthetic counterfactual resumes for auditing LLMs | ~1k+ | **D**, **R** (inputs only) |
| 44 | HF nghiemhnlp/bias_resume_public | LLM-written summaries, race tags | 923k scores | **D**, **R** |
| 45 | HF prismresume/ats-resume-templates-benchmark | vendor catalogue | tiny | **D**, **R** |

### 1d. Placement/"interview" tables on Kaggle (I tested whether they are believable)

`kaggle_candidates.tsv` lists 583 Kaggle datasets found with 20 search terms (resume, placement, hiring, interview, internship, audit...). I downloaded 34 of the most relevant. Results (script `placement_outcomes.py`):

| # | Source | N | Verdict |
|---|---|---|---|
| 46 | benroshan/factors-affecting-campus-placement | 215 MBA students, one Indian campus (course data, Jain University) | plausible real; used (2.3) |
| 47 | tejashvi14/engineering-placements-prediction | 2,966 | **suspect**: every one of 1,080 students with CGPA >= 8 is "placed" (100%), while CGPA 7 and CGPA <= 6 are both about 30%. That is a rule, not a human process. Not used |
| 48 | prince7489 resume-skills-vs-interview-calls | 200 | synthetic: resume_score is 89% explained by three columns (R2 0.887) |
| 49 | likithagedipudi job-board-effectiveness ("Handshake or Heartbreak") | 100,000 | synthetic: GPA vs interviews r = +0.012; interview rate 3.9, 4.0, 4.1, 4.3% for 0..3 internships |
| 50 | rhythmghai 200k; quackquackrp 300k; sahilislam007 10k; aiexplorer77 10k; adilshamim8 400; sridipbasu bias 5k; mdtalhask 1k; jessmatth talent-acquisition | | synthetic or uniform-random marginals (hired r(cgpa) = +0.012 on 200k; placement 16.8% vs 16.3% with/without internship on 10k). Rejected |
| 51 | vingkan/strategeion-resume-skills (fictional Princeton case study); ictinstitute utrecht-fairness (simulated) | | rejected, stated as synthetic by their own cards |

Do not feed 47-51 into calibration. They look like data and are not.

### 1e. Surveys and benchmarks (what employers or platforms say; not outcomes)

| # | Source | N / method | Status |
|---|---|---|---|
| 52 | Resume Genius open surveys (github.com/Resume-Genius-Official/research-data, CC BY 4.0, vendor Pollfish) | 625 hiring managers (Jan 2024), 1,000 (2025, 2026 Q1), 1,500 (Jun 2026, raw CSV), job seekers 1,000 and 900 | **D** (256 MB), analysed 2.6 |
| 53 | NACE Job Outlook 2025 Spring Update | 216 employers (176 NACE members), 18 Feb-21 Mar 2025: under 40% screen by GPA for a third straight year; 11% use AI to screen resumes | **P** (page read) |
| 54 | NACE 2025 Internship & Co-op Report | 247 organisations: offer rate 62%, conversion under 51% (2023-24 interns); in-person 72% vs hybrid 56% offer rate | **P** (exec summary PDF read) |
| 55 | NACE 2026 Internship & Co-op Report | 284 organisations (Oct 2025-Jan 2026): offer 71.8%, acceptance 88.3%, conversion 63.1% (2024-25 interns) | **P** (conversion and acceptance read on naceweb.org; offer 71.8% from a secondary page, not NACE's own page) |
| 56 | Handshake Internships Index 2025 | platform data: applications per internship 43 (2022-23), 62, 109 (2024-25); tech 273, financial services 192, professional services 187 | **D** (PDF, read the appendix table) |
| 57 | Trackr Summer Internships Season Report 2024/25 | 213 UK students, 30 universities, finance and consulting: 66 applications each, interview rate 7.2% (9.3% the year before), 1 offer per 75 applications, top 10% of candidates took 35% of interviews and 44% of offers, 51% got no offer | **D** (PDF); self-selected users of a tracker |
| 58 | Ladders eye-tracking "7.4 seconds" (2018) | the release does not give the number of recruiters or roles (ERE called it a "vacuum metric") | **M** (secondary pages only; I did not find the original report text) |
| 59 | Gem 2025 recruiting benchmarks (165M applications 2021-25; ~5-6% of inbound applicants reach a pre-onsite interview; ~240 applicants per hire), Ashby, Greenhouse, Workable | vendor ATS data | **M**, numbers come from secondary blog posts that quote them, I did not open the vendor reports |
| 60 | Jobscan (384 recruiters), Resume Now/Zety (18.4M resumes, "1 in 10 include measurable results"), Zety new-grad study (450k resumes) | vendor | **M**; the Resume Now page returned no text to curl, so unverified |
| 61 | Resume-parser accuracy claims (0.817 F1 on 13,100 resumes; template benchmark 75.8%-94.8%) | quoted by vendor blogs | **M**, unverified; I did not read the underlying paper (arXiv 2510.09722 is the likely one) |

---

## 2. What the downloaded data supports

### 2.1 KLS raw data (rows 1): ratings of hypothetical student resumes

Files `IRRData_Penn.dta` (2,880 rows x 52 cols; 71 raters, 57 firms; Wharton, engineering and arts students) and `IRRData_Pitt.dta` (3,440 x 39; 80 raters, 67 firms; resume bullets withheld by the authors). One row = one rater's evaluation of one resume. Fields include `rating_hire` (1-10), `rating_accept` (1-10), `randgpa` (2.9-4.0), `topemp` (prestigious internship), `secondint`, `wfm` (work for money), `techskills`, name-implied race and sex, major type, rater age/years hiring. Script: `kls_effects.py` (OLS, rater x round fixed effects, humanities/social-science indicator, SE clustered by rater). Full tables: `kls_results.md`.

Headline (pooled Penn + Pitt, 6,320 ratings, 151 raters; mean rating 4.28, SD 2.75; 26% of ratings are 7 or higher):

| feature (randomised) | rating points [95% CI] | P(rating >= 7), pp [95% CI] |
|---|---|---|
| +0.1 GPA | +0.11 [+0.07, +0.15] | +1.5 [+0.9, +2.1] |
| prestigious internship | +0.55 [+0.40, +0.71] | +7.6 [+5.2, +10.0] |
| second internship vs none | +0.32 [+0.19, +0.45] | +4.7 [+2.2, +7.2] |
| work for money vs none | +0.11 [-0.03, +0.24] | +1.6 [-0.9, +4.2] |
| technical skills added to the skills list | +0.07 [-0.07, +0.20] | -0.6 [-2.9, +1.8] |
| non-white man / white woman / non-white woman (vs white man) | -0.11 / -0.04 / +0.00, all CIs include 0 | |

By school the picture is **not** uniform, which the reviewer's present text (Penn only) hides:

| | Penn (2,880) | Pitt (3,440) |
|---|---|---|
| +0.1 GPA, rating points | +0.21 [+0.16, +0.26] | +0.03 [-0.02, +0.08] |
| prestigious internship | +0.92 [+0.68, +1.15] | +0.22 [+0.06, +0.38] |
| GPA point in internships (GPA slope / internship) | 2.3 | 1.3 (GPA CI includes 0) |
| technical skills added | -0.08 [-0.29, +0.13] | +0.16 [0.00, +0.33] |

My Penn replication matches the reviewer's cited figures (prestigious internship +0.90 in `score.js`; "one point of GPA ~ 2.4 prestigious internships" in `quality.js`; mine 2.3, within noise). Pooling across both schools gives ratio 2.0, and Pitt alone gives no clear GPA effect.

Limits: employers know the resumes are hypothetical (incentive: matched to real candidates); rating, not callback; two selective-to-mid public/private universities in 2016-17; employers who volunteered to recruit there; Pitt bullet text was withheld by the authors; GPA range is 2.9-4.0 only, so it says nothing about a missing GPA (every resume listed one).

### 2.2 Published callback effects for new graduates (rows 2, 3), with intervals

Audit of 36,880 resumes (June-July 2016 and 2017) to online postings for business-type jobs, 12 public flagship universities, 8 majors. Overall callback rate 14.95%. Transcribed from the paper tables by `audit_published_effects.py`; CI = estimate +/- 1.96 SE (SE clustered by job ad).

| feature | vs | effect (pp) | 95% CI | relative to baseline |
|---|---|---|---|---|
| Major: Economics | Philosophy (13.56%) | +1.90 | [+0.74, +3.06] | +14% |
| Major: Biology | Philosophy | +1.97 | [+0.79, +3.15] | +15% |
| Major: Chemistry | Philosophy | +1.34 | [+0.18, +2.50] | +10% |
| Major: Marketing | Philosophy | +1.10 | [-0.06, +2.26] | +8% |
| Major: Finance | Philosophy | -0.09 | [-1.27, +1.09] | -1% |
| Minor: History / Math | none | +0.14 / +0.01 | CI roughly +/-0.7 | ~0 |
| Internship: social / sales | none (14.80%) | +1.15 | [+0.44, +1.86] | +8% |
| Internship: quantitative / research | none | +0.02 | [-0.65, +0.69] | 0 |
| Study abroad | none (14.76%) | +0.78 | [+0.19, +1.37] | +5% |
| Programming + data analysis (listed together) | none (14.46%) | +1.39 | [+0.47, +2.31] | +10% |
| Programming alone / data analysis alone / basic | none | +0.51 / +0.42 / +0.68 | all include 0 | |
| **GPA listed (3.0-4.0 random; 25% unlisted)** | not listed | **+0.10** | **[-0.49, +0.69]** | ~0 |

Older audit, same group (Nunley et al. 2015/2016, 2013 data): an internship raised the interview-request rate by about 14 percent; business majors did not do better than others; underemployment cut callbacks by about 30 percent. Deming et al. 2016: a business BA from a large online for-profit was about 22% (2 percentage points) less likely to get a callback than the same BA from a non-selective public school. Quadlin 2018: of 2,106 applications, men were called back for 14.0% of openings and women 11.9% (p = .15); GPA mattered little for men. Kline, Rose, Walters 2022: >83,000 applications to 108 large employers, 24% contacted, Black names -2.1 pp.

Reading these next to KLS: employers who *rate* resumes say GPA is the strongest lever (rating +0.21 per 0.1 GPA at Penn); in actual callbacks a listed GPA of 3.0-4.0 moves nothing measurable (+0.1 pp, CI -0.5 to +0.7) on business postings. The sales-type internship and a programming + data pair of skills are the two things that moved real callbacks. A stated preference is not a revealed one, and the two samples differ (selective-school hypothetical raters vs flagship-university resumes to open postings), so neither overrides the other.

### 2.3 Real resume corpora: structure statistics (`resume_structure_stats.py`, `reviewer_targets.py`)

Aggregates only. Intervals are Wilson 95%. Important: LiveCareer text and the IT-CV PDFs appear to have contact details scrubbed (only 0.8% of LiveCareer resumes show an email), so email, URL, LinkedIn and GitHub rates there are **lower bounds**, not rates. Jiechieu GitHub and LinkedIn figures are more believable but come from IT resumes posted online in 2019.

| statistic | LiveCareer (US, 24 occupations, n=2,484) | IT CV PDFs (n=795 of 5,035 sampled) | Jiechieu/Indeed 2019 IT (n=6,000 of 29,783) | Djinni IT profile text, entry level (Experience Years <= 1; n=11,058) |
|---|---|---|---|---|
| words, median (p10-p90) | 757 (400-1,179) | 473 (195-1,132) | 700 (260-2,264) | 96 (44-231), free-text only |
| pages: 1 / 2 / 3+ | not available | 15.6% [12.9, 18.7] / 38.2% [34.4, 42.2] / 46.2% [42.2, 50.2] (n=591 with text) | | |
| GPA mentioned | 18.5% [17.0, 20.1] | 9.3% [7.5, 11.5] | 0.5% | 0.1% |
| any % / $ / "Nk" style figure | 56.7% [54.7, 58.6] | 48.3% [44.8, 51.8] | 34.0% [32.8, 35.2] | 5.1% [4.7, 5.5] |
| mentions internship | 13.7% [12.3, 15.0] | 9.7% [7.8, 11.9] | 11.8% | 5.4% [5.0, 5.9] |
| mentions a project | 61.3% | 65.4% | 72.2% | 56.1% |
| GitHub mentioned | 0.4% (scrubbed) | 0.4% (scrubbed) | 19.2% [18.2, 20.2] | 8.5% [8.0, 9.0] |
| LinkedIn mentioned | 2.4% (scrubbed) | 1.8% | 15.4% [14.5, 16.3] | 2.0% |
| has a summary/objective word | 87.8% | 79.1% | | |
| has "skills" | 99.0% | 77.9% | | |

Djinni by experience bucket (n=40,000): share with a metric 4.4% (<1 y), 7.7% (1-2), 13.6% (3-5), 19.0% (6-10), 23.3% (>10); GitHub mentioned 8.9%, 6.2%, 3.8%, 3.1%, 2.6%. Juniors mention GitHub about 3x as often as seniors (8.5% vs 3.0%) and quantify about a quarter as often (5.1% vs 20.4%).

Against the reviewer's own rules (definitions from `site/reviewer/quality.js`; "numbered bullet" = any digit):

* LiveCareer, 2,366 resumes with at least 5 bullets of 3+ words: share of bullets with a digit has median 11.4%, p25 4.2%, p75 22.2%, p90 36.8%, mean 15.4%. `TARGET.numbers = 0.4` is met by **8.7% [7.7, 10.0]** of these resumes; 29.5% [27.7, 31.4] reach 0.2. By a stricter metric (percent, dollar, or "10k users"-type figure) only 4.1% of the 97,321 bullets carry one, 50.0% [48.0, 51.9] of resumes have at least one such bullet and 21.6% [20.0, 23.3] have three or more. This is a corpus of mostly experienced, many-occupation resumes, not students, so it says the 0.4 target is a high bar, not that students reach it.
* IT CV PDFs: 15.6% one page. Words per page median 191 (p90 390) and 99.2% are at or under 700 words a page, so the "perPage" part of the length score almost never binds; the page-count part does all the work. (Words per page is understated where PDFs are image-heavy; treat as indicative.)
* Hiring-manager view of length (Resume Genius 2024, n=625): expected resume length is 2 pages for 54.1%, 1 page for 30.4%, 3 or more for 15.5%. In the 2026 survey (n=1,000), 33.2% agree and 10.1% strongly agree "I don't read resumes longer than 2 pages". Nothing found tests length against outcomes.

### 2.4 Pina et al. 2023: recruiter decisions (`pina_decisions.py`, aggregates)

2,043 resume views by 196 recruiters of 30 CS-major resumes; `MoveToNext` is the recruiter's yes/no for the next hiring stage. The resumes' content is not in the file, only gaze per section (Intro, Address, Education, Experience, Projects, Membership, Skills) and the decision.

* Move-on rate 61.5% [59.4, 63.6] (ignores clustering). Per-recruiter rate has SD 23.2 pp (range 0-100%): recruiters differ far more than resumes do.
* **The 30 resumes do not differ in approval beyond chance**: per-resume approval SD 5.6 pp against 5.9 pp expected from sampling noise; chi-square p = 0.59; permutation within recruiter p = 0.49. With this stimulus set the decision cannot be tied to anything on the resume.
* Time on a resume: median 19.8 s (p10-p90 5.7-43.4); moved-on median 21.4 s vs rejected 17.0 s. Logit with SE clustered by recruiter: time OR 2.04 per natural-log unit [1.65, 2.51] (about 1.6 per doubling of time); dwell outside the resume's content area OR 1.79 per +10 pp [1.26, 2.54]. Dwell shares on Education, Experience, Projects, Skills are each indistinguishable from no effect (ORs 0.97-1.07 per +10 pp, all CIs include 1).

So gaze does not say which sections push a CS resume over the line; it says how long a recruiter stays. Useful for the time-on-resume number; not a basis for "recruiters care most about X".

### 2.5 Resume Genius hiring-manager surveys (`resumegenius_*`)

Pollfish panels, self-reported, vendor-sponsored (resume tools company), not weighted here. Selected numbers:
* 2024, n=625: time to read a resume: under 30 s 6.4%, 30-60 s 16.2%, 1-2 min 30.9%, 2-3 min 25.9%, over 3 min 20.6%. (Eye tracking shows 7-20 s; self-report overstates.)
* 2026, n=1,500, resume red flags: frequent short tenures 65.4% [63.0, 67.8]; heavily AI-generated 48.8%; vague or generic responsibilities 42.4% [39.9, 44.9]; no measurable achievements 30.4% [28.1, 32.8] (table in `resumegenius_redflags.md`).
* 2026 Q1, n=1,000, what stops a resume in ATS review: lack of relevant keywords 27.6%; poor formatting 25.8%; generic/AI text 28.0%; too long or dense 19.5%.

### 2.6 Placement tables (`placement_outcomes.py`)

Only benroshan (n=215) is usable, and only as a loose "plausible direction" check: placed 68.8% [62.4, 74.7]; with work experience 86.5% [76.9, 92.5] (n=74) vs without 59.6% [51.3, 67.3] (n=141); logit OR for work experience 9.6 [2.7, 34.2]. One Indian MBA campus, outcome is campus placement, wide intervals; does not transfer to US internship screening. See 1d for why the larger tables are not used.

### 2.7 Platform benchmarks usable as context

Applications per internship on Handshake 109 in 2024-25 (43 in 2022-23); tech 273. UK finance/consulting students (Trackr, n=213) averaged 66 applications and an interview rate of 7.2%, 1 offer per 75 applications; the top 10% of students took 44% of offers. NACE: under 40% of employers screen by GPA; intern conversion 63.1% (2024-25) vs under 51% a year earlier.

---

## 3. Recommended integration (read-only look at `site/reviewer/`)

1. **`quality.js`, check `gpa` (`why` text).** Replace "2,880 hypothetical student resumes that 72 employers rated" with the pooled figure (6,320 ratings, 151 employers, two schools) and the school split: Penn: one GPA point is worth 2.3 prestigious internships; Pitt: no GPA effect distinguishable from zero. Add the real-callback counterpoint: in a 36,880-resume audit of new graduates, listing a GPA of 3.0-4.0 changed callbacks by +0.1 pp [-0.5, +0.7]. Keep it advisory (already is).
2. **`score.js` `TUNE.LISTED` comment.** The "technical skills added to the list: -0.07 to +0.05" comes from Penn. Pitt gives +0.16 [0.00, +0.33] and pooled is +0.07 [-0.07, +0.20]. State the pooled interval. The real-callback audit adds that *programming and data-analysis skills listed together* gave +1.39 pp [+0.47, +2.31] on business postings while either alone did not clear zero (programming alone +0.51 [-0.41, +1.43]), so "listed skills do nothing" is only supported for ratings of resumes, not for callbacks.
3. **`quality.js` `TARGET.numbers = 0.4`.** Mark as a judgement with a real reference: only 8.7% of 2,366 LiveCareer resumes reach 0.4 of bullets with a digit (median 11.4%; p75 22.2%). Either keep 0.4 and show "reached by about 1 in 12 resumes", or move full marks to 0.2 (reached by 29.5%). No outcome data says either is right. Resume Genius 2026: 30.4% of hiring managers list "no measurable achievements" as a red flag.
4. **`quality.js` length rule (1 page = 1.0, 2 pages = 0.4, 3+ = 0.1).** Real IT CVs are 15.6% one page, 38.2% two, 46.2% three or more, and hiring managers say 2 pages (54.1%) more often than 1 page (30.4%). No outcome data on length for students exist in anything found. Present it as "most advice for students" (as it does) and cite the 30.4% / 54.1% split rather than implying a measured penalty.
5. **Majors and internship kinds (e.g. `majors.js`; I did not read it, so check where major or internship signals live).** The new-grad audit gives a concrete, interval-bearing ordering for business-type postings (Biology, Economics, Chemistry, Marketing above Philosophy; Finance not). Internship *type* matters (sales/client +1.15 pp; research/analytics +0.02 pp) which a raw "has internship" check cannot see.
6. **Recruiter time and decisions (`packages/resume-heatmap/research/fit_sections.py`).** Add the decision rate (61.5% move on) and the null between-resume result (p = 0.59) as limits; add "recruiters who moved a resume on looked longer (median 21.4 s vs 17.0 s)".
7. **Posting panel / "how many applicants" context.** Handshake 109 applications per internship (273 tech) and the Trackr funnel (7.2% interview rate, 1 in 75 offers) are the only sourced, primary-document numbers I found for student internship competition; use with the stated samples.

Do not integrate: any item in 1d rows 47-51, any LLM-labelled resume/job pairs (rows 38-44).

## 4. Still missing

* **Raw callback data for students** (Nunley 2013 and 2016-17 audits, Deming, Quadlin): openICPSR is behind Cloudflare, Harvard Dataverse behind a JS challenge. Not circumvented. A person with an ordinary browser can fetch openICPSR 113033 (Deming) and Dataverse doi:10.7910/DVN/HLO4XC (Kline); the KLS deposit (231422) is already here through the GitHub mirror. Arellano-Bover et al. state no data location that I found.
* Any experiment on **portfolio sites, GitHub profiles or LinkedIn** and callbacks: none found. Marlow & Dabbish (interviews) remains the only academic source.
* **Resume features with real outcomes for US interns**: none open. The only paired features-to-outcome data are KLS (ratings) and the published audit tables.
* **Resume text of students specifically**: LiveCareer, Indeed-IT and Djinni are mostly experienced workers; the project's own 1,297 PDFs (IIT Bombay placement resumes, junior-dev) are the nearest student set.
* Gem/Ashby/Greenhouse/Workable benchmark numbers were not verified against the vendors' own reports; Ladders 7.4 s has no stated N; resume-parser accuracy figures are unverified.
* Primary NACE Job Outlook (fall) resume-attribute table (problem solving 88.3% etc.) was not opened; the figure appears only in a secondary page.

## Files in this folder

`kls_effects.py` (+ `kls_results.md/json`), `audit_published_effects.py/.md`, `resume_structure_stats.py/.json/.md`, `reviewer_targets.py/.json`, `pina_decisions.py/.md`, `placement_outcomes.py/.md`, `resumegenius_resume_questions.py/.txt`, `resumegenius_redflags.py/.md`, `hfdl.py`, `hfmeta.py`, `kagglelist.py` (+ `kaggle_candidates.tsv`), `kagdl.sh`, `repo_search.py`, `github_search.py`, `profile_tabular.py`, `env.sh`.
