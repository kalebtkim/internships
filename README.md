# internships

An internship search engine, served at `intern.kalebkim.dev` behind a password.

It watches about 1,400 employers' own job boards around the clock, merges that with a daily read of the open [Stapply job dataset](https://github.com/kalil0321/ats-scrapers) (112 sources), and turns every posting into searchable facts: field, class year or degree, pay, deadline, season, state, remote, skills, major, visa and clearance rules, GPA, hours and extras. Duplicate postings are merged, and each one is checked against its source so closed jobs fall out.

## How it runs

- **Every 10 seconds** a Cloudflare Durable Object asks 44 job boards whether anything new has appeared. The first 100 boards on the list come round every 40 seconds, the rest about every 12 minutes. Those 100 are the employers with the most US internships in software, hardware, embedded, chips, robotics, AI and aerospace (`FAST` in `pipeline/build.py`). 44 is what the free plan's limit of 50 requests per wake-up leaves room for.
- **About every 10 minutes** a GitHub Actions run (each one starts the next) refreshes from those boards, re-checks a rotating slice of postings for closure, and republishes the data.
- **Once a day** (around 15:40 UTC) the full open dataset is read again and the whole index is rebuilt.
- Nothing needs to be left on at home: the refresher is GitHub Actions, the watcher is Cloudflare.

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

## Resume check

`/resume/` opens a PDF resume in the browser (nothing is uploaded) and shows two things side by side:

- **Where recruiters look**, as a heatmap. `site/resume/heatmap.js` is built from [resume-heatmap](https://github.com/kalebtkim/resume-heatmap), which explains the model and how accurate it is. To update it, run `npm run build:lib` there and copy `dist-lib/heatmap.js` here.
- **What one recruiter would find missing** for 30 kinds of internship and 105 full-time jobs. The lists in `site/resume/needs.js` (and the words that count for each, in `words.js`) are copied from the requirement panels in [Headless Headhunter](https://www.youtube.com/@HeadlessHeadhunter)'s videos, each linked to its source. By his rule a skill only counts inside a bullet under a job or project, not in a skills list or beside a title.
- **What postings ask for**, for every one of those roles and about 300 more (systems, integration, civil, nursing, accounting, trades, and so on). `research/requirements/` reads 3.5 million US postings with full text from the open Stapply dataset, keeps one per employer and title, sorts them into roles by title (`titles.mjs`), and counts which of 760 skills (`site/resume/skills.js`), degrees and majors (`majors.js`) each role's postings name. The result is `site/resume/asked.js`: a skill's share is how many postings name it, not how many require it. At most 3 postings per employer count, so no single employer decides a role. Where he made a list, the postings' list sits beside it; where he did not, it is the list.
- **What the work involves**, from [O*NET](https://www.onetcenter.org/database.html) 31.1 (CC BY 4.0, U.S. Department of Labor): the closest occupations, the usual education and the tasks workers rate most important (`research/requirements/onet.mjs` writes `site/resume/onet.js`; the credit text is on the page).

The feedback on the page: **Start here** (the three most-asked skills still missing, and any that sit only in a skills list), one card per missing skill with the share of postings that name it, a check of the education section against the majors the postings name, and the layout habits (months on dates, one column, numbers in bullets, openers like "responsible for").

To rebuild the requirement lists (needs `duckdb`, 6 GB of disk, about 20 minutes):

```sh
python3 research/requirements/collect.py titles work/requirements
node research/requirements/mine.mjs pick  work/requirements
python3 research/requirements/collect.py text   work/requirements
node research/requirements/mine.mjs count work/requirements     # writes site/resume/asked.js
node research/requirements/onet.mjs path/to/db_31_1_csv          # writes site/resume/onet.js
```

It matches words, so it can miss a good sentence or credit a weak one. The score is the share of his list that is shown, and how much of it the simulated recruiters land on. It is not a prediction of getting hired.

## Passwords and deploy

- The password is a Cloudflare secret named `SITE_PASSWORD`. It is never in this repo. Changing it signs everyone out.
- Deploys go through Cloudflare **Workers Builds** connected to this repo: every push to `main` updates the Worker and its static assets.
- The custom domain is `intern.kalebkim.dev`.

## Layout

```
worker.js               password gate, /data proxy, /api/live, /api/check, the watcher
accounts.js             Google sign-in and email alerts
wrangler.jsonc          route, Durable Object, cron, rate limits
site/                   the static site (search, filters, rows)
site/resume/            the resume check: page.js, check.js (the rules), needs.js (his lists), words.js, skills.js and majors.js (what postings name),
                        asked.js and onet.js (made by research/requirements/)
research/requirements/  titles.mjs (which title is which role), collect.py, mine.mjs, onet.mjs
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
tests/                  extractor tests and a local preview server
```

## Run it locally

```sh
python3 -m py_compile pipeline/*.py
python3 tests/test_extract.py
python3 tests/test_refresh.py
node tests/test_accounts.mjs
node tests/test_resume.mjs
node tests/serve.mjs          # serves site/ + out/ at http://localhost:8931
```

The extractor's facts come from each posting's own text, so check the posting before you rely on them. Data is read from public job boards and the open dataset; it is not affiliated with any employer or board.
