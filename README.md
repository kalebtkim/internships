# internships

An internship search engine, served at `intern.kalebkim.dev` behind a password.

It watches thousands of employers' own job boards around the clock (the list is built from community lists, from `pipeline/seeds.json`, a validated set of quant, hardware and software employers across industries, and from the boards behind every posting it has seen), merges that with a daily read of the open [Stapply job dataset](https://github.com/kalil0321/ats-scrapers) (112 sources) and with public community lists of student internships (`pipeline/niche.py`, vetted in `research/sources/NICHE.md`), and turns every posting into searchable facts: field, class year or degree, pay, deadline, season, state, remote, skills, major, visa and clearance rules, GPA, hours and extras. Duplicate postings are merged, and each one is checked against its source so closed jobs fall out.

## Scope

Only internships (and co-ops) in the United States that a college undergraduate (freshman, sophomore, junior or senior) can apply to.

- **Internships only.** A title must name an intern, co-op, extern, summer analyst/associate/scholar/fellow or student engineer/researcher/trainee. Student assistants, student workers and the non-English words for internship (Praktikum, stagiaire, ...) are not read as internships.
- **United States only.** `pipeline/bulk.py` asks the open dataset only for rows whose country is the US or not stated, and skips the EU and German job registries. `extract.extract` then keeps a posting when the source says `US`, or its place names a state, "United States" or a big US city, or it is remote or unplaced and its text talks about the US. Everything else, including a place with no sign of the US, is dropped. Live finds from the watcher have only a title and place, so the page and the email alerts drop those `site/places.js` puts abroad.
- **Undergraduates only.** A posting is dropped when it names only high school or only graduate levels (master's, PhD, MBA, law, pharmacy and other health professions) and no undergraduate year or bachelor's. One that names no level, or is open to undergraduates and others, stays. `extract.keep` is the rule, and it also trims saved records.

## How it runs

- **Every 10 seconds** a Cloudflare Durable Object asks job boards whether anything new has appeared. On the free Workers plan that is 44 boards a time (50 requests is the limit): the first 100 on the list come round every 40 seconds, the rest and Workday (counted apart, 6 a time) about every 15 minutes. On the paid plan the limit is 10,000, so it asks about 300 a time: the first 100 every round, the others about every 3 minutes, Workday about every 4. It tries the paid size and, if the platform answers "Too many subrequests", uses the free one for an hour and tries again, so upgrading needs no change in the code (deploy once afterwards, so the Worker gets the paid CPU limit). Lever's boards go through a lane of their own, one a second as its robots.txt asks, and Workday's through two lanes 0.4 s apart, because Workday refuses more of the requests the more are made at once. Boards answer with an ETag where they can, so an unchanged board costs one small request. The watcher reads Greenhouse, Ashby, Workday, Lever, SmartRecruiters and BambooHR (`READERS` in `worker.js`), and every board with at least one qualifying posting is on the list (`MAX_WATCH` in `pipeline/build.py`).
- **About every 7 minutes** a GitHub Actions run (each one starts the next) refreshes from those boards and from Oracle, Workable, Paylocity and iCIMS (`pipeline/more.py`), re-checks a rotating slice of postings for closure, and republishes the data. **Workday is read through the Worker** (`relay.js`, `/api/relay`): Workday's bot protection answers 429 to GitHub's runners (a probe got 429 to 47 of 56 requests, even one every four seconds, so before this the refresh read almost no Workday boards, and its postings were last confirmed a median 14 hours ago), and answers most requests made from Cloudflare. The runner proves who it is with the OpenID token GitHub gives every run (`id-token: write`), which the Worker checks against GitHub's published keys, so there is no secret to set; only Workday's own job-board API addresses can be asked. Connections are kept open per host (`fresh._pooled`, about 40% faster than a new one each time), and a platform that answers "too many requests" rests a minute, then two, then four and is asked again, instead of being left alone for the rest of the run. `pipeline/probe.py` (the *Probe runner access* workflow, by hand) measures what the runner and the Worker may read.
- **Once a day** (around 15:40 UTC) the full open dataset is read again and the whole index is rebuilt.
- Nothing needs to be left on at home: the refresher is GitHub Actions, the watcher is Cloudflare.
- **Requests are spent only on what can qualify.** The board lists of Greenhouse, Ashby and Lever already say where a posting is, so one abroad costs no request for its page (`extract.in_us`). SmartRecruiters is asked for `country=us`, which for a large employer is a dozen times fewer postings and lets a board be read whole, so closed ones fall out. A posting whose page was read and did not qualify (abroad, graduate-only) is remembered in `work/rejected.json` and not read again for two weeks; before, it was read again every run and, on boards that read only a few new postings at a time, held up the real new ones. The watcher stores and mails only finds whose title and place fit a US undergraduate (`fits` in `worker.js`). A board whose postings all fell out of scope leaves the rotation by itself, so the boards that remain come round sooner.

## Status page

`/status` (behind the same password) shows what the scraper is doing, refreshed every few seconds:

- **Workers**: each lane of the watcher on Cloudflare (fast pool, Lever, Workday), the board it is asking now, its last dozen answers and how many boards it was given this round; the refresh job and the Workday relay beside them.
- **Platforms**: per job-board platform over the last 10 minutes, how many asks were answered, unchanged, refused or failed, the latency, and a last-hour chart.
- **Freshness and coverage**: how long since each watched board answered, and how much of SimplifyJobs' active list the index contains, by platform (`research/coverage/simplify_coverage.py --json`, run daily by the workflow and published as `coverage.json`).
- **Activity, index and refresh job**: new finds and closings per hour, the round time, and what the index holds by field, employer industry, state and platform (`stats.json`, written by `pipeline/build.py` on every run).
- **Cost**: the Durable Object's use against what Workers Standard includes, projected to a month. CPU time cannot be measured inside a Worker, so it is not shown; the Cloudflare dashboard has it.

The counters live in `status.js` and are kept by the `Watcher`; `/api/status` serves a snapshot. Alerts go to `ALERT_EMAIL` (`wrangler.jsonc`) through Resend when a platform fails 80% of its asks for 30 minutes, the watcher stops for 3 minutes, the listings have not been rebuilt for 2 hours, coverage falls by 5 points or the projected bill passes $6; the same problem is mailed at most once every 6 hours and at most 5 a day.

`node tests/status_preview.mjs` runs the real watcher against a simulated network and serves the page at `http://localhost:8932/status`, for working on the page; its traffic is invented.

## Posting dates

A job board's "posted 13 hours ago" is often the day it was edited or listed again. The date shown here is the oldest one there is evidence for:

1. The date the employer's own system gives, not a copy's on another site.
2. If the listing came without one, the age Workday boards list ("Posted 9 Days Ago"), or the date on the posting's own page: `datePosted`, Workday's `startDate`, or a labelled "Posted date".
3. If that date later moves forward, the earlier one is kept. It is also never later than the day the posting was first seen here.
4. If the employer gives no date anywhere, the row says when it was *found*, and "Posted in the last..." leaves it out.

Data files live on this repo's **"data" release**, so the site can be rebuilt without bloating git history.

## Email alerts

People connect their Google account, then add alerts: a role, a list of companies, or both (hardware at Nvidia, AMD and Apple, any role at SpaceX, embedded anywhere). When a match is posted they get an email with the link, place, pay, deadline and who can apply. At most one email per person every 15 minutes; finds in between are sent together. Only the account's name and address are read, never its mail.

Watched boards are noticed within minutes. For every other company the build publishes `new.json`, which the watcher reads every ten minutes, so those arrive after the daily rebuild.

It needs these Cloudflare secrets. Without the first two nobody can connect an account; without the third no email is sent.

- `GOOGLE_ID`, `GOOGLE_SECRET`: a Google OAuth web client with the redirect address `https://intern.kalebkim.dev/auth/callback`
- `RESEND_KEY`: a [Resend](https://resend.com) key, with `kalebkim.dev` verified there. The free plan sends 100 emails a day.

## Reviewer

`/reviewer/` (the old `/resume/` redirects) has two sides, chosen at the top: a resume, and a portfolio or GitHub profile. Both show where eyes land and a few scores, each with its range and its sources. Nothing is a prediction of an interview or an offer.

### Resume

A PDF resume opens in the browser (nothing is uploaded) and shows:

- **Where recruiters look**, as a heatmap. `site/reviewer/heatmap.js` is built from [`packages/resume-heatmap`](packages/resume-heatmap), which explains the model and how accurate it is. To update it, run `npm install` once and then `npm run build:lib` in that folder; it writes `site/reviewer/heatmap.js` directly.
- **Export feedback** (`report.js`): a PDF of the whole review through the browser's print dialog (*Save as PDF*; nothing is uploaded). The resume is drawn again on white at 216 dpi and every problem is boxed and numbered on it (red for the first things to fix, amber for the next, dashed blue for where a missing skill could go, green for what already works), then each problem has its own card with the lines quoted, a close-up of the spot with its box, what is wrong, what to do and, for layout advice from his videos, the video. The cover has the scores and "Do these first"; a page shows the heat map. The same ranking as *Do these first* (`advice.js`) orders it, and skills that are nowhere or only in a skills list share one card each. `tests/test_report.mjs` checks the geometry and the document.
- **Five numbers for the role chosen** (`check.js`, `relevance.js`, `quality.js`):
  - **Requirements**: how much of what postings ask for is on the resume, each skill weighted by how many postings name it, out of what a typical posting names (the most-named N skills, where N is how many of the listed skills a posting names on average), so showing that much scores 100%. Where a skill sits decides how much of it counts (`score.js`): in a bullet under a job or project that is about the role, in full; under one about something else, 20% plus the rest in proportion to how much that job is about the role; only in a skills list, a quarter (employers rating hypothetical student resumes gave no extra interest for four technical skills added to a list: Kessler, Low and Sullivan 2019), scaled down again when the work behind the list is not about the role (where lists count at all: not in his lists, which only count bullets). Only the N skills worth most to the resume are counted against the N most-named, so a long list of skills each worth little cannot add up to a few that are really shown. The share an applicant tracking system would find anywhere on the page is shown beside it.
  - **Visibility**: of the skills that count, the share the simulated recruiters see on the lines they read in the time chosen. A missing skill is held against Requirements, not a second time here.
  - **Clarity**: the share of the layout and wording checks that pass (months on dates, one column, numbers in bullets, openers like "responsible for").
  - **Relevance**: how much of the resume's work is about the role, apart from how many of its skills are named. Each job and project (the newest six, newest counting most) is scored on whether its title says the role's field and on how many of its lines name a skill of that field; a resume that names Python and Git in a cashier's bullets scores well on Requirements and poorly here. A job whose title is in the field counts for at least half on its bullets even when they name no tool, and because the cutoff for full marks is a judgement, Relevance is also worked out under a stricter and a looser one and the range on Fit covers both. An entry that says nothing either way (a project called "Study Planner": no field in its title, none of the field's skills in its lines) is left out of the average rather than counted as unrelated, while one whose title is a job in another field (a cashier) counts against; a line that names four or more of the field's skills reads as a keyword list and counts for half. A role's field is its group in `titles.mjs` (help desk and systems or network administration are their own field, "IT and support", not software): the title patterns of every role in it, and the skills (`research/requirements/fields.mjs` writes `fields.js`) at least a quarter of one role's postings name that no more than three fields do, so generic skills tell nothing. Only the first title line is read for the field's kinds of job, because the next is usually the company.
  - **Fit** (the big number): how well the resume fits the role (Requirements 55%, Visibility 45%), held back by up to a quarter for Clarity problems, in proportion to how little of the work is about the role (Relevance read on a scale where `low` or less counts as none and `high` or more as fully about the role: the two ends read off real resumes, see Calibration below, `score.js`), and by up to 15% when the degree is not one the postings name, so a clean layout or a list of the right keywords cannot make up for missing what the role asks for. The parts are measured; the weights are a judgement, so the page shows a range, the lowest and highest result under seven sets of weights (`WEIGHTS`, `blend.js`).
  - **Resume quality**, which does not depend on the role: layout and wording (his habits, except the two measured more finely below), impact (bullets with numbers, bullets that open with what was done), specificity (bullets that name a tool), the basics (contact line, education, work, skills) and length (one page, under about 700 words). Only the first is from his videos; the others are common resume advice, not measured against interviews or offers, and the page says so. Shown as its own number with a range (`quality.js`). A GPA check is listed as advice and is not in the number: in the one study that varied it (72 employers rating 2,880 hypothetical student resumes, Kessler, Low and Sullivan 2019) GPA moved interest most, but every resume in it listed one, so what leaving it off costs is unknown.
  - **Calibration** (`research/resumes/`, `calibration.js`). The cutoffs that were judgements are read off real resumes where real resumes can tell: 1,297 PDFs of resumes people made (a random 1,257 of the MIT-licensed set `d4rk3r/resumes-raw-pdf` on Hugging Face, 34 IIT Bombay placement resumes and 6 junior developer resumes from public GitHub repositories), kept on the maintainer's machine and not in this repository. 61 are unreadable (scans) and 624 are not in English or not set out as an English resume, so they are left out: 673 count, 443 of them labelled with a field from their own title lines. `bench.mjs` scores them, `calibrate.mjs` writes `calibration.js`: the two ends of the relevance scale (`low`: what three in four resumes reach for roles of fields that are not theirs; `high`: what one in four reach for roles of their own field); a scale per field on Requirements (a posting list is longer and more demanding in some fields, so a field's scale is the 75th percentile of Requirements over all fields divided by that field's, kept between 0.6 and 2.5, left at 1 under 15 resumes); and 21 percentile points of the Fit (per field) and quality real resumes got, so the page says how many real resumes your number beats. `tune.mjs` tries other values of the skill-reading cutoffs (`FULL`, `LISTY`, `MIN`) by how well Relevance, from skills alone, tells a resume's own field from the others (AUC 0.77; no setting tried moved it by more than 0.03 and the ones in use are within 0.004 of the best, so they stay). A resume's field is labelled from its own title lines, so this cannot judge how much a title counts (`TITLE`, a judgement). A second reference group is 109 English one-page resumes from a collection of screenshots, read by OCR (median 385 words; the size of a student resume, though nothing says who made them): on these the best-fitting role is a software one for 34 of 43 software-labelled resumes (79%, against 59% for the first set), and the median Fit for the field is 19% against 2%. The page shows both. Limits: the first set is mostly experienced people, not interns; labels are noisy (the best-fitting role is in the resume's own field for 263 of 443); and nothing here is checked against who got an interview. A skills list can only earn credit for as many skills as the work shows in bullets (at least two), so a list of every keyword over a job that names two adds nothing. Two things the data did settle: the default scan time of 20 seconds is the median of the 2,043 recruiter scans in Pina et al. 2023 (19.8 s; a quarter are under 11.5 s, a quarter over 30 s), and in them recruiters spent 52% of their time on experience and 4.5% on the skills section, which the heatmap's section model is fitted to and which is why a skill only in a list counts for little.
- **A job posting instead of a role** (the *Job posting* button in the header; also used by the portfolio side). The visitor pastes the posting's text (links are not read: most job sites fill in their text with scripts, and fetching a visitor's links would make the Worker fetch addresses they chose). `/api/posting` (`posting.js`) has an AI model, Cloudflare Workers AI, name the required and preferred skills, the degrees, the field and the title words. The answer is checked against the text: a skill the model made up is dropped, and its choice of field is replaced by the one the text supports (title patterns and the field's own skills) when it points somewhere else. Eligibility (citizenship, clearance) is read from the text by the same patterns as the postings' counts. The visitor sees the list and can take a skill out. Required counts in full and preferred half, out of the posting's whole list. The text is sent to Workers AI and nowhere else, and not stored. It needs the `ai` binding in `wrangler.jsonc`; a visitor can make at most 10 reads a minute (`POSTING_LIMIT`).
- **What postings ask for**, for 590 role and level lists. `research/requirements/` reads 3.5 million US postings with full text from the open Stapply dataset, keeps one per employer and title, sorts them into roles by title (`titles.mjs`), and counts which of about 760 skills (`skills.js`), degrees and majors (`majors.js`) each role's postings name. The result is `asked.js`. A skill is listed only when enough postings name it and, at the low end of what the sample allows (a 90% Wilson bound), clearly more than postings in general do. Fewer than 50 postings of a level are pooled with the other level and the page says so. At most 3 postings per employer count. Eligibility (U.S. citizenship or export control, a clearance) is counted apart from skills.
- **His lists**, for 30 kinds of internship and 105 full-time jobs, copied from [Headless Headhunter](https://www.youtube.com/@HeadlessHeadhunter)'s requirement panels (`needs.js`, `words.js`), each linked to its source. `mine.mjs his` checks every item against the postings of its role (`hisshare.js`) and the page shows what share of postings name it. Many items are bundles ("SQL, APIs, cloud and AI") that no one posting names whole, so a bundle shows each skill's share.
- **What the work involves**, from [O*NET](https://www.onetcenter.org/database.html) 31.1 (CC BY 4.0, U.S. Department of Labor): the closest occupations, the usual education and the tasks workers rate most important (`onet.mjs`; the credit text is on the page).

To rebuild the requirement lists (needs `duckdb`, 6 GB of disk, about 30 minutes), run `research/requirements/rebuild.sh [work-dir] [onet-dir]` every few months. It does the steps below, writes today's date into `asked.js` (the page shows it and warns once it is five months old), regenerates `research/requirements/his-vs-postings.md` (which of his items few postings name; a report, his lists are not changed) and runs the tests. It is not a GitHub Action because the data is 4 GB. The steps:

```sh
python3 research/requirements/collect.py titles work/requirements
node research/requirements/mine.mjs pick  work/requirements
python3 research/requirements/collect.py text   work/requirements
node research/requirements/mine.mjs count work/requirements     # writes site/reviewer/asked.js
node research/requirements/mine.mjs his   work/requirements     # writes site/reviewer/hisshare.js
node research/requirements/fields.mjs                            # writes site/reviewer/fields.js
node research/requirements/onet.mjs path/to/db_31_1_csv          # writes site/reviewer/onet.js
node research/requirements/verify.mjs path/to/db_31_1_csv 25     # skills the postings name that O*NET never mentions
```

A skill pattern that matches too much is the usual way these lists go wrong ("records" for data entry, "state estimation" for cost estimating, "Series C" for the C language), so `tests/test_resume.mjs` pins the ones that did.

### Portfolio and GitHub

An address, or a screenshot, in:

- **A portfolio site**: `/api/page` (`pagefetch.js`) fetches the page once, for the visitor, with limits (public host names only, 4 checked redirects, 2 MB, 8 s). The browser cleans it so nothing can run (`read.js`), shows it 1920 px wide in a frame that cannot run scripts, and measures where things are. Heat can be drawn for 1, 3 or 7 seconds (the eye-tracking range), for 15 seconds to 2 minutes (the one-screen map moved down the page at the speed people scrolled in a study of long web pages, and a dashed line shows how far a viewer gets; an estimate, not eye tracking of portfolios), or a whole visit. Only the first 7 seconds count towards the score. A separate **skim score** asks how many of seven things (name, contact, resume, code or live link, three projects) are on screen within 55 seconds for a median scroller, with the 10th and 90th percentile scrollers as the range (`portfolio.js`). The scroll speeds are AdSERP's measured percentiles (`attention.js`), and `research/reviewer/long_validate.mjs` checks the picture's depth against that study's gaze (mean error 2.0 points over 5 to 45 s; 60 s and 2 minutes are drawn as estimates, because only 11 viewers there were still looking at 60 s). The time choices on both pages are a slider whose ticks are the same distance apart (`timeslider.js`). The resume page has a skim score too (`page.js`): its Fit is always scored at 20 seconds, the median in the one open study of recruiters, whatever the time buttons say. Where the Worker has the Browser Run binding (`screenshot.js`, route `/api/snapshot`), a real browser opens the page first, in a 1920 px window, lets it settle (its scripts run in Cloudflare's browser, not here or in the visitor's) and returns its rendered HTML and a photograph of all of it. The heat is drawn on the photograph, whose contrast and edges feed the glance model, and a page that only fills itself in with scripts is read after it has. The cleaned page stays one click away (*Show the cleaned page*) because the checks and the *Show me where* marks are measured on it. The binding needs no key; on the free plan it allows 10 browser minutes a day and a request every 10 seconds, so the browser sends one page every 10.5 seconds (`pace.js`) and waits out the rest of the gap, saying so; if the service still refuses a page twice (the daily limit) the other pages are read without photographs, and when it is missing the page is read as before. Either way the page says why.
- **A GitHub profile**: read from GitHub's public API in the browser, 7 requests (60 an hour without signing in). GitHub refuses to be shown inside other pages and does not give pinned repositories without signing in, so the same browser photographs the profile (`/api/screenshot`) and the heat is drawn on that photograph; the scores do not use it. The photograph is taken in GitHub's dark theme, since that is what most people who use GitHub see: the browser cannot be told to prefer a dark colour scheme, so `screenshot.js` reads GitHub's own dark stylesheet (two rules of colour variables, kept six hours), rewrites its selectors to hold for the whole page and sends it with the request. Without the browser there is no heat map, and a screenshot of the profile gets one.
- **How the heat is drawn**: blue to purple to red over a light picture; over a dark one (the picture's mean luminance under 0.45) brighter colours added to it, because blue on black does not show. Over a photograph the heat is taken to a reader with a task and laid on what is printed. The grid is a model of free viewing (UEyes); in cells of the page, people browsing for information (Zheng et al., ECCV 2018) look at a blank cell 0.32 times as much as an average one and a densely printed cell 2.27 times, against 0.42 and 1.72 in free viewing, so each cell is multiplied by that difference for how printed it is (`taskRatio` in `attention.js`; `research/reviewer/task_lift.py`). Inside a cell the eye tracking cannot say where, so its share is laid on what is printed there, lines of text and pictures, as a reader's eye follows the lines (`fineHeat` in `portfolio-page.js`); a cell with almost nothing printed in it is left dim. That is only how it looks: the scores do not read it.
- **Watch a scan** (`scan.js`): one simulated viewer going through the page the heat map shows. The eye stays in one spot in short steps, often along a line of text, and moves on every few fixations, so the model does the same: it chooses where to go next from the reader's heat (the nearer, the likelier, and printed places over empty ones), then takes a few short steps there, longer where the heat is higher. The step lengths, the rate and the runs along a line match 47 people on long result pages and 121 on web sites (`research/reviewer/scan_targets.py`, `scan_validate.mjs`, `tests/test_scan.mjs`). It is drawn as the places the eye stayed (`stopsOf`): a dot as big as the stay is long, numbered, joined to the next. For a look over 7 seconds the viewer's screen moves down the page at the speed people scrolled, and looks over 30 seconds are played faster. It illustrates what the map means; it is not a recording of anyone, and nobody has recorded a person hiring.
- **Job description**: the *Paste a job description* button (top bar, each start screen and above each picture) has an AI model read a posting, and the resume or portfolio is then judged against what it asks for, with a Role fit percentage.
- **A screenshot** of any page: stays in the browser.

Scores (`portfolio.js`, `github.js`, blended like the resume's with `blend.js`: fit to what the page is for, held back by polish): for a site, **First seconds** (how well your name, your work and a way to reach you are placed on the home page: the chance a viewer looks at each, as a share of the best spot for something its size), **Projects** (three or more, code and a live demo to open, the tools named, a result stated, what you did yourself), **Reach** (a headline that says what you do, an email, a resume, your profiles, a site that is not abandoned) and **Reliability** (links that open, text without scripts, a phone layout, Lighthouse and WCAG page standards; it only holds the score back); the checks run over the home page and up to four more pages of the site (`crawl.js`: projects, about, contact or resume, writing), each photographed and given its own heat map; links are asked for by the Worker (`links.js`, `/api/links`); every check shows how common it is among 72 real developer homepages where a count exists, and which source it comes from (`SOURCES.md` section 6); for GitHub, **Work** (own work, recent activity, work other projects accepted) and **Repositories** (GitHub's own community health percentage). With a job posting, both sides also get **Role fit**: the weighted share of the posting's skills written on the page (its text and links) or in the profile (bio, README, repository names, descriptions, topics, languages and the READMEs read), and, for a quarter, whether the headline says the posting's field (`target.js`). The weights are a judgement, so each overall shows a range, and Visibility's range includes its own measured error.

Every number traces to a source in `research/reviewer/SOURCES.md`: Nielsen Norman Group's published shares by depth, how 89 students' eyes spread across the screen (NN/g's 80% on the left half is only reproduced on search results: UEyes, FiWI, WebSaliency and two browsing studies give 59 to 71%; `research/datasets/gaze/`), the share of real home pages that pass each page check (HTTP Archive, July 2025, 15 million pages), what surveys of people who hire say, the CMU interviews with employers about GitHub, GitHub's and Google's own documentation, and what we measured from the UEyes eye-tracking dataset (62 viewers, 495 web pages, CC BY 4.0):

```sh
python3 research/reviewer/ueyes.py DIR     # position prior and how well it predicts pages it was not fitted on; reach of a region
python3 research/reviewer/content.py DIR   # does the page's own look add to position? writes site/reviewer/attention-data.js
python3 research/reviewer/golden.py        # the fixture that checks the browser reads the same features as Python
```

DIR holds `image_types.csv`, `images/` and `eyetracker_logs/` from [the dataset](https://zenodo.org/records/8010312). On pages the model had not seen, the position prior matched where people looked with a correlation of 0.45 to 0.49 (a simple left-and-top map: 0.28 to 0.35); the page's contrast, edges and colour raise it to 0.52 at 3 s and 0.51 at 7 s and add nothing at 1 s. Its estimate of the chance a viewer looks at a region is off by about 7, 12 and 17 percentage points at 1, 3 and 7 seconds (8, 13 and 18 for regions with content, which are looked at more: 41% against 30% of the time for blank regions at 7 s, so the page uses a separate setting for them), and the page says so. The viewers had no task, were not recruiters, and looked at screenshots that were not portfolios.

Load speed (`vitals.js`, route `/api/vitals`) comes from Google's PageSpeed Insights and is not part of the scores. It needs a free Google API key as the Worker secret `PSI_KEY` (`npx wrangler secret put PSI_KEY`); without it the page leaves the card out.

## Passwords and deploy

- The password is a Cloudflare secret named `SITE_PASSWORD`. It is never in this repo. Changing it signs everyone out.
- Deploys go through Cloudflare **Workers Builds** connected to this repo: every push to `main` updates the Worker and its static assets.
- The custom domain is `intern.kalebkim.dev`.

## Layout

```
worker.js               password gate, /data proxy, /api/live, /api/check, /api/page, the watcher
accounts.js             Google sign-in and email alerts
wrangler.jsonc          route, Durable Object, cron, rate limits
site/                   the static site (search, filters, rows)
site/reviewer/          the reviewer. Resume: page.js, check.js (the rules), needs.js (his lists), words.js, skills.js, majors.js; made by
                        research/requirements/: asked.js, hisshare.js, onet.js. Portfolio and GitHub: portfolio-page.js, portfolio.js, github.js,
                        read.js, attention.js; made by research/reviewer/: attention-data.js. blend.js and mode.js are shared
research/requirements/  titles.mjs (which title is which role), collect.py, mine.mjs, onet.mjs, verify.mjs
research/reviewer/      SOURCES.md, ueyes.py, content.py, golden.py
research/resumes/       bench.mjs (score a folder of resume PDFs), stats.mjs, tune.mjs, calibrate.mjs (writes site/reviewer/calibration.js)
pagefetch.js            fetches one page for the portfolio reviewer, with limits
screenshot.js           a real browser photographs one page, and returns its rendered HTML (Browser Run binding)
links.js                checks whether up to 25 links of a portfolio open
site/roles.js           role types, shared by the Role filter and the email alerts
site/alerts.js          what an alert is and which postings fit it, shared the same way
site/places.js          which country a new find is in, shared the same way
pipeline/bulk.py        daily read of the open dataset
pipeline/fresh.py       readers for Greenhouse, Lever, Ashby and Workday job boards
pipeline/build.py       extraction, dedupe, verification, the columnar data files
pipeline/extract.py     text facts: year, degree, pay, deadline, term, visa, clearance, skills
pipeline/check.py       is this posting still open, and when was it posted? (worker.js has the same rules for the first)
pipeline/sites.py       which website, and so which logo, belongs to which company
pipeline/sites.json     what it has found; an empty value shows a letter instead
pipeline/publish.sh     put out/ on the "data" release
pipeline/more.py        Oracle, Workable, Paylocity and iCIMS readers; pipeline/more2.py: Eightfold, ADP, JazzHR, Amazon, SuccessFactors and Jobvite
pipeline/niche.py       public community lists and niche boards, with robots.txt and terms checks (research/sources/NICHE.md); rows are ranked below an employer's own board
pipeline/firms_a.py     quant and trading firms' own careers sites (Wolverine; Citadel/Quantlab etc. recorded as skipped in research/quant/A.md)
pipeline/firms_b.py     more quant firms' own careers pages (D. E. Shaw, Renaissance, Capula; research/quant/B.md)
pipeline/walled.py      bot-walled job sites read through the Worker relay (Indeed, Glassdoor, LinkedIn guest, IEEE/ACM/SWE career centres, Citadel, Meta, eFinancialCareers, HiringCafe; research/sources/WALLED.md)
pipeline/seeds.py       validated employer boards (pipeline/seeds.json) and `--check` to re-ask them; research/seeds/REPORT.md
pipeline/industry.py    employer industry labels (pipeline/industries.json); `--rebuild` regenerates it
status.js               the counters behind /status and the alert rules; site/status.html, status.js and status.css draw the page
tests/                  extractor tests and a local preview server
```

## Run it locally

```sh
python3 -m py_compile pipeline/*.py
python3 tests/test_extract.py
python3 tests/test_refresh.py
python3 tests/test_more.py
python3 tests/test_niche.py
python3 tests/test_firms_a.py
python3 tests/test_firms_b.py
python3 tests/test_walled.py
python3 tests/test_industry.py
python3 tests/test_stats.py
node tests/test_status.mjs
node tests/test_watcher.mjs
node tests/test_accounts.mjs
node tests/test_resume.mjs
node tests/test_reviewer.mjs
node tests/serve.mjs          # serves site/ + out/ at http://localhost:8931
```

The extractor's facts come from each posting's own text, so check the posting before you rely on them. Data is read from public job boards and the open dataset; it is not affiliated with any employer or board.
