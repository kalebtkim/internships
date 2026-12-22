# internships

An internship search engine, served at `intern.kalebkim.dev` behind a password.

It watches 1,100+ employers' own job boards every 30 seconds, merges that with a daily read of the open [Stapply job dataset](https://github.com/kalil0321/ats-scrapers) (112 sources), and turns every posting into searchable facts: field, class year or degree, pay, deadline, season, state, remote, skills, major, visa and clearance rules, GPA, hours and extras. Duplicate postings are merged, and each one is checked against its source so closed jobs fall out.

## How it runs

- **Every 30 seconds** a Cloudflare Durable Object asks the live job boards (the ones that answer) whether anything new has appeared.
- **Every 10 minutes** a GitHub Actions run refreshes from those boards, re-checks a rotating slice of postings for closure, and republishes the data.
- **Once a day** (around 14:40 UTC) the full open dataset is read again and the whole index is rebuilt.
- Nothing needs to be left on at home: the refresher is GitHub Actions, the 30-second watcher is Cloudflare.

Data files live on this repo's **"data" release**, so the site can be rebuilt without bloating git history.

## Passwords and deploy

- The password is a Cloudflare secret named `SITE_PASSWORD`. It is never in this repo. Changing it signs everyone out.
- Deploys go through Cloudflare **Workers Builds** connected to this repo: every push to `main` updates the Worker and its static assets.
- The custom domain is `intern.kalebkim.dev`.

## Layout

```
worker.js               password gate, /data proxy, /api/live, /api/check, the 30-second watcher
wrangler.jsonc          route, Durable Object, cron, rate limits
site/                   the static site (search, filters, rows)
pipeline/bulk.py        daily read of the open dataset
pipeline/fresh.py       readers for Greenhouse, Lever, Ashby and Workday job boards
pipeline/build.py       extraction, dedupe, verification, the columnar data files
pipeline/extract.py     text facts: year, degree, pay, deadline, term, visa, clearance, skills
pipeline/check.py       is this posting still open? (worker.js has the same rules)
pipeline/publish.sh     put out/ on the "data" release
tests/                  extractor tests and a local preview server
```

## Run it locally

```sh
python3 -m py_compile pipeline/*.py
python3 tests/test_extract.py
node tests/serve.mjs          # serves site/ + out/ at http://localhost:8931
```

The extractor's facts come from each posting's own text, so check the posting before you rely on them. Data is read from public job boards and the open dataset; it is not affiliated with any employer or board.
