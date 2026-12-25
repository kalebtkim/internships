# Gaze / attention datasets for web pages, UIs and documents (slice `gaze`)

Everything below was opened and computed on this machine, December 2026. Data: `~/internships/work/datasets/gaze/` (2.3 GB, git-ignored).
Scripts and numbers: this folder (`gaze_load.py` → fixation tables; `analyze.py` → `results.json`; `adserp_scroll.py`, `students_web.py`, `ettac.py`, `load_webpage_task.py`; `search_*.py` are the discovery queries).
Python env needs `LD_LIBRARY_PATH` for zlib/libstdc++ on this NixOS box (`~/gazevenv/env.sh`).

Conventions for every share below: duration-weighted unless marked "count"; each stimulus counts the same (same as `research/reviewer/ueyes.py`); x, y are fractions of the stimulus (0,0 top-left). Intervals are 95% bootstrap over stimuli.

## 1. Every source looked at

| # | Source | Measures | N | License | Status | Local path |
|---|---|---|---|---|---|---|
| 1 | **UEyes** (Jiang et al. CHI 2023), zenodo 8010312 | free viewing 7 s, GP3 60 Hz; web/desktop/mobile/poster | 62 viewers, 1,980 images | CC BY 4.0 | downloaded earlier (web); I added the 1,485 non-web images by ranged read and recomputed all 4 types | `~/.cache/internship-data/ueyes`, `ueyes_other/` |
| 2 | **FiWI** (Shen & Zhao ECCV 2014) | free viewing 5 s, EyeLink 1000; raw EyeLink `.asc` fixations; folders text/mixed/pictorial | 11 viewers, 149 pages 1360x768 | none stated (academic) | **downloaded**, raw fixations | `fiwi/` |
| 3 | **WebSaliency** (Chakraborty et al., IEEE TMM 2022; arXiv 2407.02439) | free viewing 5 s, EyeLink 1000; six page clusters | 41 viewers (14/page), 450 pages 1280x720 | no redistribution, internal use | **downloaded**: scan paths x,y only (no times, no durations) + stimuli + maps | `websaliency/` |
| 4 | **Mobile UI Saliency** (Leiva et al. MobileHCI 2020) | free viewing 3.5 s, SMI RED250; 193 phone screens with element boxes | 30 viewers | stated open on the project page; no explicit license | **downloaded**, raw fixations + 193 XML annotations | `mobile_ui/` |
| 5 | **Task-driven webpage saliency** (Zheng et al. ECCV 2018) | 5 tasks (sign-up, form filling, info browsing, shopping, community join) | 24 people, 10 per page x task, 200 pages, 339 maps | none stated | **downloaded**: aggregated saliency maps only, no raw fixations | `webpage_task/webpage1.mat` |
| 6 | **AdSERP** (Latifzadeh, Gwizdka, Leiva SIGIR 2025), zenodo 15236546 | task: shop on Google SERPs, GP3 60 Hz; fixations already in full-page coordinates; mouse + scroll log; ad boxes | 47 viewers, 2,776 pages (median 2,732 px tall), median 20 s per page | CC BY 4.0 | **downloaded** fixations, mouse/scroll, metadata, ad boxes (screenshots 2 GB, screen recordings 5 GB skipped; one screenshot size checked remotely) | `adserp/` |
| 7 | **Students' open-web research** (Salem et al., figshare 35051584, Dec 2026) | Tobii Pro Fusion 120 Hz, 1920x1080; students search the open web, free scrolling; screen coordinates | 89 students, 155 recordings, 110 h, 1.04 M fixations, 389 pages | CC BY 4.0 | **downloaded** fixations (raw gaze 280 MB skipped) | `students_web/` |
| 8 | **ETTAC 2026 web interaction**, zenodo 20764568 | find-the-info task (≤3 min) then free browsing on 6 multi-page websites; screen coordinates | 121 participants, 672 recordings, 406 k fixations | CC BY 4.0 | **downloaded** | `ettac2026/` |
| 9 | RecGaze (de Leon-Martinez et al. SIGIR 2025), zenodo 15270518 / HF / GitHub | eye tracking on movie carousels | ~ | CC BY-NC-SA | **blocked**: gaze needs an access request on Zenodo; public sample is a 4 KB csv; GitHub has only AOI boxes (`recgaze/aoi_data.csv`, 242 rows) | `recgaze/` |
| 10 | GazeMining (Menges et al., zenodo 5031618) | Tobii 4C on 12 dynamic web sites | 4 participants, 4.6 GB | PD | rejected: N=4, mostly video | - |
| 11 | WebGazer EOTT (Papoutsaki et al. 2016/18) | webcam + Tobii during web tasks | 51 | GPL page | metadata only: 21 GB zip, gaze is webcam-predicted | - |
| 12 | Xu, Sugano, Bulling CHI 2016 (GUI gaze) | text editing in WIMP GUI | 18 | - | rejected: no public download found on the paper's pages; not web | - |
| 13 | GDI / Imp1k importance maps (O'Donovan 2014, Bylinskii 2017, Fosco 2020) | crowd mouse/BubbleView *importance*, not eye tracking | 1,078 designs | - | rejected + dead: `visimportance.mit.edu`, `massvis.mit.edu` returned HTTP 503 during this run | - |
| 14 | MASSVIS fixations (Borkin 2016) | eye tracking on visualisations | 33 | - | blocked (e-mail request form; site 503) | - |
| 15 | WIC640 (Brain Informatics 2025) | 640 web screenshots, 85 viewers | 85 | - | rejected: paper states "No datasets were generated or analysed" | - |
| 16 | Maltese news interfaces (GitHub matthewkenely/framework-attention-news) | Gazepoint, 10 interface pairs, 30 viewers | 30 | repo | metadata only: 610 MB repo, one news site, per-user fixation CSVs exist; not worth it | - |
| 17 | OpenNeuro ds007537 smartphone EEG+eye tracking | naturalistic phone use | 23-30 | CC0 | metadata only (checked via API); no stimulus-position labels | - |
| 18 | Swedish CV vignette + eye tracking (Frontiers Sociol. 2024, PMC10954785) | CV AOIs | ~ | - | rejected: "cannot provide access to the dataset" | - |
| 19 | Pina et al. 2023 (MDPI MAKE 5(3):38) recruiter eye tracking | resumes | 2,043 scans | - | already used by the reviewer; no raw gaze found in this run | - |
| 20 | Ladders 2012 / 2018 | 30 recruiters; 6 s then 7.4 s on first screen of a resume; ~80% of the time on name, title(s), dates, education; profile photo ~19% of time on LinkedIn-style pages | 30 | proprietary | numbers only (press reports of company PDFs), not verified from the original PDF | - |
| 21 | NN/g scrolling & left-bias articles | 130 k fixations, 120 people | 120 | - | already used (published percentages) | - |
| 22 | Milisavljevic 2021 | scrolling 60 s | 139 | - | already used, raw not public | - |
| 23 | UIGaze (arXiv 2604.26352) | VLM vs UEyes | - | - | rejected: derivative of UEyes | - |
| 24 | Zenodo banner/native-ad and e-commerce eye-tracking records (6787128, 7003836, 1045381, 21411468, 24109784, 4415027) | paper PDFs only | - | - | rejected: no raw gaze | - |
| 25 | WEB GAZE (zenodo 24283579), WebQAmGaze, DynamicRead | classroom video / reading text | - | - | rejected: not page viewing | - |
| 26 | TurkerGaze, SALICON, MIT1003, CAT2000, OSIE | natural images | - | - | rejected: not UI | - |
| 27 | Searches: Zenodo (30+ queries), figshare, OSF, Harvard Dataverse, HF (60+ terms), GitHub, arXiv 2018-2026 | - | - | - | nothing else with raw fixations on web UIs found | `search_*.py` |

No eye-tracking dataset of portfolios, GitHub profiles, LinkedIn profiles or resumes with raw fixations exists in open form (rows 9, 18, 19, 20).

## 2. Cross-dataset table: attention by position

Share of fixation time unless noted. "left" = x < 0.5, "l10" = leftmost tenth (NN/g: 6% for the leftmost 192 of 1920 px), "top3" = top third, "UL" = upper-left quarter. "1 s / 3 s" = share among fixations that started by then (left/top third).

| Dataset | viewers x stimuli | viewing | left half | l10 | top third | top half | UL | mean y | 1st fixation in top third | 1 s | 3 s |
|---|---|---|---|---|---|---|---|---|---|---|---|
| UEyes web | 62 x 495 | 7 s free | 63.5% (62.4-64.5) | 4.6% | 45.1% (43.8-46.6) | 66.8% | 43.2% | .39 | 46% | .78 / .57 | .72 / .58 |
| UEyes desktop | 62 x 495 | 7 s free | 62.9% | 9.5% | 44.7% | 68.5% | 44.6% | .39 | 48% | .77 / .57 | .70 / .54 |
| UEyes mobile | 62 x 495 | 7 s free | 69.8% (68.7-71.1) | 8.1% | 48.2% | 69.3% | 49.5% | .38 | 52% | .81 / .63 | .74 / .60 |
| UEyes poster | 62 x 495 | 7 s free | 55.6% | 4.2% | 42.9% | 65.5% | 37.7% | .41 | 49% | .70 / .57 | .62 / .56 |
| FiWI web | 11 x 149 | 5 s free | 66.1% | 2.4% | 33.7% | 61.2% | 42.4% | .45 | 26% | .86 / .53 | .71 / .41 |
| WebSaliency web (count, no times) | 14 x 450 | 5 s free | 71.1% | 4.0% | 39.0% | 63.1% | 45.6% | .43 | 31% | - | - |
| Aalto mobile UI | 30 x 193 | 3.5 s free | 65.5% | 1.6% | 39.0% | 67.1% | 45.0% | .42 | 43% | .70 / .54 | .65 / .39 |
| Task-driven maps, all tasks (aggregated) | 10 per map x 339 | task | 57.6% | - | 40.6% | 66.0% | - | .42 | - | - | - |
| AdSERP (page coords; fractions of page height) | 47 x 2,775 | task, ~20 s | 82.4% | 0.7% | 75.1% | 90.3% | 73.5% | .25 | 99% | .80 / .99 | .82 / .97 |
| Students web (screen, 1920x1080) | 89 x 155 | 36 min median, scrolling | 66.5% (65.5-67.3) | 2.6% | 20.3% (19.5-21.2) | 45.2% | 31.2% | .51 | - | see below | |
| ETTAC (screen) task / after task | 121 x 672 | <=3 min each | 59.4% / 61.2% | 0.4% / 0.9% | 26.9% / 29.7% | 47.8% / 53.7% | 24.5% / 30.3% | .50 / .48 | - | - | - |
| NN/g (published) | 120 | tasks, 1920x1080 | **80%** | **6%** | - | >65% of above-fold time in top half | - | - | - | - | - |

Check of my pipeline against the authors' own numbers: Aalto mobile quadrants, count-weighted, UL 43.7% / UR 22.9% / LL 20.5% / LR 12.9% vs paper 43.3% (Q2) and 13.1% (Q4); fixations on annotated elements 54.5% vs paper 58.6%. UEyes recomputed with the reviewer's own placement rule (left 63.5%).

Vertical decile curves (share of time per tenth of the picture, top to bottom): UEyes web .121 .136 .145 .141 .125 .108 .091 .071 .049 .014; FiWI .062 .101 .123 .160 .166 .118 .101 .085 .057 .028; Aalto mobile .022 .110 .191 .190 .158 .117 .096 .077 .036 .004; WebSaliency (count) .096 .124 .122 .151 .138 .108 .092 .068 .055 .046. UEyes and WebSaliency peak in tenth 3-4; FiWI and Aalto peak in the middle (their first tenth is low; cause not checked).

Reach of a region within T seconds (chance a viewer fixates a given ninth of the picture), rows top→bottom, columns left→right (full tables for all sets in `results.json: reach_3x3`):

| set | 1 s | 3 s |
|---|---|---|
| UEyes web | .44 .47 .07 / .23 .39 .06 / .05 .09 .03 | .68 .72 .24 / .45 .58 .20 / .14 .18 .07 |
| FiWI | .60 .32 .04 / .41 .62 .06 / .04 .04 .01 | .74 .57 .22 / .66 .85 .33 / .22 .28 .12 |
| Aalto mobile | .40 .63 .12 / .28 .61 .12 / .03 .06 .01 | .54 .78 .29 / .55 .81 .33 / .26 .40 .16 |
| UEyes mobile | .50 .37 .07 / .24 .27 .06 / .05 .05 .03 | .72 .68 .25 / .49 .49 .17 / .15 .15 .07 |

### Findings that matter for the reviewer

1. **The left-half share depends on the layout, not just on "web pages".** Three independent labs on free-viewed web pages: 63.5% (UEyes), 66.1% (FiWI), 71.1% (WebSaliency, count). Two screen-based browsing studies with real tasks: 66.5% (students), 59-61% (ETTAC). Only Google SERPs reach NN/g's 80% (AdSERP 82.4%). NN/g's 80% is not reproduced on general pages; the reviewer's `left()` curve (80% on the left half, 6% in leftmost 192 px) over-states left bias for non-SERP pages by about 10-20 points. The leftmost-tenth share is 1.6-4.6% on single-screen free viewing and 2.6% in the screen-based browsing, vs NN/g 6%.
2. **Early attention is higher on the page and further left than later attention** (all timed sets). UEyes web: left half 78% in the first second, 72% by 3 s, 63.5% by 7 s; top third 57% then 45%. FiWI: left 86% → 66%. ETTAC (multi-page sites, screen): top third 51% in the first 3 s, 39% in 3-10 s, 19% in 10-30 s, 27% in 30-90 s (the page scrolls under the gaze).
3. **Task changes the vertical profile strongly.** Aggregated maps from Zheng et al.: top-third share by task — Form 58%, Sign-up 45%, Info 43%, Community 38%, Shopping 18% (left half 52-60%). Task-free viewing of the same kind of page (UEyes web) gives 45%. A resume or portfolio read for "evaluating a person" is closer to the information task than to free viewing; none of these tasks is that.
4. **Content effect.** FiWI text-heavy pages draw more left bias (72.7% left, top third 30%) than pictorial (63.0%, 34.6%) or mixed (62.4%, 36.3%) pages, at the same 17-18 fixations per view (n = 50/49/50 pages; between-category differences of a few points on 50 pages each should be treated as suggestive). Aalto mobile: annotated elements get 54.5% of fixations; per UI, images 12.3% (6.0% of area), text 8.6% (2.8% of area), text groups 8.4% (2.9%), cards 7.3% (3.2%), icons 7.0% (3.1%), text buttons 3.1% (1.7%); median time to first fixation when looked at: card 0.2 s, image 0.39 s, text-group 0.6 s, text 0.91 s, icon 0.84 s, text-button 1.2 s, bottom bar 2.0 s.
5. **Long page, task, real scrolling (AdSERP, shopping SERPs, page coordinates in px).** Share of viewing time above y = 540 / 1,080 / 2,160 / 3,240 px: 47% / 82.6% / 98.9% / 100% (pages ≥ 3,240 px tall, n = 343: 41% / 73.5% / 97.3%). NN/g's 57% above 1,080 px is lower because their pages are longer news/shopping pages. Deepest fixation reached (median, px): 3 s 479, 5 s 597, 10 s 817, 15 s 950, 30 s 1,158, 60 s 1,196. Median time on a page 20 s (p25 11.5, p75 30.6, p90 40.3). Scroll (from the log): 81.7% of trials scrolled; median maximum scroll 600 px (p75 1,200, p90 1,600); viewport bottom reached median 60% of the page; 12.5% reached the page end; viewport bottom by time: median 1,023 px (no scroll) at 5 s, 1,174 at 10 s, 1,324 at 15 s, 1,524 at 30 s; share of trials whose viewport bottom is beyond two screens: 1% (5 s), 6% (10 s), 13% (15 s), 26% (30 s). Viewport-relative gaze (fifths top→bottom, after removing scroll): first 3 s .34 .39 .19 .07 .01; after 10 s .14 .28 .34 .20 .04 — attention sinks to the middle of the screen once scrolling starts. Ads: top direct-display ad boxes (5.3% of page area) get 29.4% of time and are fixated on 99.7% of pages, median first fixation 0.1 s; right-side ads 15.4% of time (6.1% of area), seen on 78.7% of pages, first at 1.85 s; in-list native ads 7.8% (6.1% area), seen on 56.5%, first at 3.1 s.
6. **Screen position while browsing (students, 1.04 M fixations, 110 h).** Screen fifths top→bottom .10 .19 .35 .29 .07; screen tenths left→right .03 .08 .19 .19 .18 .14 .11 .06 .01 .01 (peak in the 3rd-5th tenth, i.e. the content column of 1920-wide pages). Stable by minute of session (top third 19-24%, left half 67-70% after the first minute; first minute left 49%, top third 24%). Page visits (page_id estimate from scroll logs): median dwell 45.5 s (p25 18.5, p75 118), 13.7% of visits under 10 s, 38% under 30 s, 58% under 60 s; visits over 60 s hold 86% of all page time. This is a research task for students, not a hiring screen.

Per-viewer scroll depth exists only in AdSERP (SERP + shopping task). No dataset records gaze on whole portfolio-like pages for 15 s to 2 min with scroll offsets; AdSERP (≤ 60 s, median 20 s) and ETTAC/students (screen coords only, no scroll) are the nearest.

## 3. Datasets: schema, size, caveats

| Dataset | Raw fixations? | Schema | Size | Main caveat |
|---|---|---|---|---|
| UEyes | yes (x, y, start, duration; 62 viewers x ~32 images) | GP3 log csv per viewer | 289 k fixations on 1,980 images | one-screen screenshots, free view, 1920x1200, university participants |
| FiWI | yes (EyeLink EFIX: start, end, dur, x, y) | `.asc` per viewer, `IMAGESTART` markers | 29,217 fixations | 11 viewers, 2013 sites, 5 s; screenshots 1360x768 only first screen |
| WebSaliency | positions only, in order | json: name, subject, X[], Y[], cluster | 135,982 fixations | no time, no duration; viewer ids reset per page; licence forbids redistribution |
| Aalto mobile | yes (BeGaze, µs times, one eye used) | `Events.txt` + `user_events` onset messages + XML boxes | 43,437 fixations | picture is a 540x1080 px block on a 1920x1080 screen; first-fixation time near 0 s is an onset-marker artefact, use windows loosely; Chinese-language stock apps |
| Task-driven | no, maps (1280x720 uint8) per page x task | matlab v7.3: `webpage{i}.Task.TASK/saliency`, `img` | 154 MB | aggregated; page and task are confounded (tasks chosen per page type) |
| AdSERP | yes, in page px (timestamp, FPOGX/Y, FPOGD) | csv per trial; mouse csv with `scroll`/`wheel`; xml viewport; json ad boxes | 234 k fixations | SERPs, shopping task; screenshot scale = 1280 px / window width (0.9; verified on three screenshots) |
| Students web | yes, screen px with page_id | `fixations_<task>.csv.gz` | 1.04 M fixations | screen not page coordinates; page_id estimated from scroll events |
| ETTAC | yes, screen px; saccades too | `Dataset_EyeMovement_Level.csv` (`;`), `UserInputs.xlsx` | 406 k fixations | assumed 1920x1080 (0.14% outside); task end = first right-click |

## 4. Recommended integration (read-only look at `site/reviewer/attention.js`, `attention-data.js`, `content.py`)

- `attention.js` header (lines 7-10) takes **80% left half and 6% in leftmost 192 px from NN/g for the whole-visit model** and **57/17/7% depth segments** (`SEGMENTS`, line 164). Proposed: keep NN/g depth as published, but label the left lean "search-results layouts"; for portfolio-like pages use 66% (screen browsing 66.5%, CI 65.5-67.3; free viewing 63-71%) with leftmost tenth 2.6%. If a single number is wanted, 66% with a 60-71% range covers all non-SERP data here.
- The depth curve from NN/g (57% above 1,080 px) can be cross-checked with AdSERP (73-83% on shorter task pages) and the AdSERP scroll log (`adserp_scroll.json`) replaces the Milisavljevic-derived 111 px/s with a measured scroll: median max scroll 600 px by ~20 s (≈ 30 px/s over the whole viewing time; viewport bottom 1,023 → 1,174 → 1,324 → 1,524 px at 5/10/15/30 s). Use as a second, task-driven (SERP) anchor and state the population.
- First-seconds weights: the 1 s / 3 s shares in the table (top third 53-63% at 1 s across UEyes, FiWI, Aalto) and the ETTAC time curve (top third 51% → 19% across 0-3 s → 10-30 s) support a pronounced top bias for the first seconds that fades; `content.py` fits only UEyes (62 viewers, one lab). Add FiWI and WebSaliency as a held-out check: fit on UEyes, report CC/NSS on FiWI (raw fixations in `_tables/fiwi.parquet`, normalised x, y, t, d).
- `reachK` (1.74 / 4.46 / 10.63 effective fixations at 1/3/7 s in `ueyes-prior.json`) can be sanity-checked with measured fixations per view: UEyes 15.7 in 7 s, FiWI 17.8 in 5 s, Aalto 9.3 in 3.5 s, AdSERP 84 in 20 s; reach grids per set are in `results.json`.
- Task effect (finding 3): if the portfolio view is described as "free viewing", say so; add a line that a task moves the vertical profile (top third 18%-58% depending on task).
- Resume heat map: nothing in this slice measures documents; the Ladders numbers (6 s → 7.4 s, ~80% on a few fields) and Pina 2023 remain the only evidence.

## 5. Still missing

- Raw fixations on portfolio sites, GitHub profiles, resumes/CVs or LinkedIn profiles (none open). The Ladders and Pina figures are the only recruiter data and the raw data are not public.
- Whole-page gaze with scroll offsets for 15 s-2 min on non-SERP pages (Milisavljevic raw data not public; AdSERP is SERPs; students/ETTAC have no scroll position).
- Gaze for a hiring task on any page type; Zheng's maps are the closest to "task changes the profile".
- WebGazer EOTT (21 GB) was skipped; RecGaze (carousels) needs a Zenodo access request; MASSVIS/importance sites were down.
- Population mismatch to remember: all gaze sets are students or university staff (Germany, China, Finland, Singapore/US), 2013-2025, none are recruiters; stimuli are screenshots except AdSERP, students, ETTAC.
