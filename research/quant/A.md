# Quant firms, list A: public routes and verdicts

Probed 2026-12-26 for `pipeline/firms_a.py`. Every request used `User-Agent: internship-index/1.0 (+https://github.com/kalebtkim/internships)`, no login, about one request a second per host, robots.txt read first. "Index" = published `us-6b2f84b0.json` (31,618 postings); `watch.json` = the published list of watched boards (4,128 entries).

## Result

| firm | verdict | route / reason |
|---|---|---|
| Wolverine Trading | **implemented** (`firms_a.wolverine`) | Pinpoint list `https://careers.wolve.com/postings.json` on the firm's own careers domain |
| Citadel | skipped: bot wall | every page 403 Cloudflare challenge |
| Citadel Securities | skipped: bot wall | robots.txt and careers page 403 Cloudflare challenge |
| Quantlab | skipped: refused | 403 AccessDenied on robots.txt and /careers/ |
| SIG (Susquehanna) | skipped: platform down / unreachable | careers.sig.com did not answer; sig.com says the recruitment platform is in an outage |
| Aragon | skipped: no careers page | Aragon Global has none |
| Hudson River Trading | already covered | greenhouse `wehrtyou`, `hrttalentcommunity` |
| Optiver (US) | already covered | greenhouse `optiverus` |
| Radix Trading | covered in part | greenhouse `radixexperienced`; **`radixuniversity` (3 jobs) is not watched** |
| Akuna Capital | already covered | greenhouse `akunacapital` |
| Old Mission | already covered | ashby `old-mission-capital` |
| Belvedere Trading | already covered | lever `belvederetrading` |
| Flow Traders | already covered | greenhouse `flowtraders`, `flowtradersuspartners` |
| Maven Securities | **not covered, but on Greenhouse** | `mavensecuritiesholdingltd` (35 jobs) is not in watch.json: add it as a Greenhouse board, no reader needed |
| PEAK6 | already covered | workday `peak6group.wd1.myworkdayjobs.com/PEAK6` |
| Chicago Trading Company | already covered | greenhouse `chicagotrading`, `chicagotradingcampus`, `ctccampusboard` |
| Geneva Trading | already covered | greenhouse `genevatrading` |
| Headlands Technologies | already covered | greenhouse `headlandstechnologiesllc` |
| Gelber Group | already covered | greenhouse `gelbergroup` |
| Cboe | already covered | workday `cboe.wd1.myworkdayjobs.com/External_Career_CBOE` |
| CME Group | already covered | workday `cmegroup.wd1.myworkdayjobs.com/cme_careers` |

Recommendation for the lead: add Greenhouse boards `mavensecuritiesholdingltd` and `radixuniversity` to the watched list (both answer 200 on `boards-api.greenhouse.io/v1/boards/<token>/jobs`, no reader code needed).

## Implemented

### Wolverine Trading: https://careers.wolve.com/postings.json
- The firm's site `www.wolve.com/open-positions` embeds a Pinpoint widget (`data-pinpoint-subdomain="wolve"`); the Apply links go to `https://careers.wolve.com/en/postings/<uuid>`. `www.wolverinetrading.com` is a parked domain for sale (not the firm).
- robots.txt of `careers.wolve.com` (200):
  ```
  User-Agent: *
  Disallow: /mydata
  Disallow: /admin
  Disallow: /companies
  Sitemap: https://careers.wolve.com/sitemap
  ```
  `/postings.json` is allowed. **Not used:** `wolve.pinpointhq.com` has `User-Agent: *` / `Disallow: /`, so the reader only asks the firm's own domain. (One request to `wolve.pinpointhq.com/postings.json` was made while locating the route, before its robots.txt was read; nothing from it is used, and the module never asks that host.)
- Terms: `www.wolve.com/terms` and `/privacy-policy` are 404; the careers site has only a short privacy-policy page (about 300 characters, no mention of automated access). No terms found that forbid reading a public postings list. This is an absence of evidence, not a licence.
- Route: one JSON request returns the whole list with title, location, workplace type, department, employment type and the full description/responsibilities/skills text (no detail pages). No posting date is in the feed (the sitemap's `lastmod` is the edit date, not used). Key `firm-wolverine:<Pinpoint id>`.
- Live counts (2026-12-26): **17** postings listed, **0** with an intern-looking title, **0** kept by `extract.extract` (the 17 are experienced hires plus "Entry Level C++ Software Engineer (December 2026 / Spring 2027 Graduates)", "New Grad C++ Software Engineer" and "Entry-Level Floor Trader", which are not internships). New to the index: n/a (no kept rows). The index has no Wolverine Trading posting today (the two `wolverine*` domains in it are other companies). Wolverine's internships are posted seasonally; the list route is sound and the whole list is read, so closed postings fall out through `LIVE`.

## Skipped (evidence)

### Citadel, Citadel Securities (Cloudflare challenge)
- `https://www.citadel.com/robots.txt` 200: `Crawl-delay: 10` / `User-agent: *` / `Disallow: /cdn-cgi/` / sitemaps of both firms. Robots permits the pages, but:
- `https://www.citadel.com/careers/open-opportunities/students/` and `https://www.citadel.com/sitemap.xml` answered **403**, body `<title>Just a moment...</title>` (Cloudflare managed challenge). `https://www.citadelsecurities.com/robots.txt` and `/careers/open-opportunities/` answered the same 403 challenge.
- Verdict: a bot challenge; not solved or evaded, not implemented. They are already read indirectly through community lists (`niche`: Citadel appears in the quant lists with its apply link).
- Index: 0 Citadel postings from `citadel.com` (the one `citadelmasonry.com` row is another company).

### Quantlab
- `https://www.quantlab.com/robots.txt`, `https://quantlab.com/robots.txt` and `/careers/`: **403** `<Error><Code>AccessDenied</Code>`. Refused; not implemented. Index: 0.

### SIG (Susquehanna International Group)
- `https://sig.com/robots.txt` 200: `User-agent: *` / `Disallow: /404`, `/searchsite/`, `/extra/`, `/documents/`; sitemap lists `/careers/...` marketing pages only (no job list).
- Jobs are on `https://careers.sig.com/jobs` (and `/intern-co-op/jobs`, `/phds-postdocs/jobs`, `/recent-graduate/jobs`), which resolves (162.247.163.x, `careers.sig.com.career.page`, a career.page host) but **never answered**: connect timeouts on :443, :80, IPv4-only, and `https://career.page/` itself, over several tries.
- `https://sig.com/careers/interns-co-ops/`: "**26 December 2026: The recruitment platform we use is currently experiencing an outage. We apologize for the inconvenience. In the meantime, please share your interest in joining Susquehanna by completing this form**" (a Jotform).
- Verdict: unreadable today, no data route verified, so nothing implemented. Worth retrying when the platform is back (the board is probably a career.page tenant; check `https://careers.sig.com/robots.txt` and its sitemap then). Index: 5 rows from `sig.com`, from other pipelines.

### Aragon
- `aragonglobal.com` (Aragon Global Management): robots.txt `Allow: /`, sitemap has four pages (home, terms-of-use, privacy, legal-notice); no careers or jobs page or link. `aragon.capital` is a Miami wealth adviser with no jobs page. Nothing to read.

## Already covered (live counts of the watched boards, 2026-12-26)

Counts from the boards' public APIs (all jobs / titles with intern or co-op), not run through `extract`:

| board | jobs | intern titles | note |
|---|---:|---:|---|
| greenhouse wehrtyou (HRT) | 80 | 5 | 1 is "Data Scientist Intern - 2027", New York; the others London |
| greenhouse hrttalentcommunity | 3 | 1 | FPGA Verification and Developer (Interns), New York |
| greenhouse akunacapital | 31 | 1 | Quantitative Development & Strategy Intern, Chicago |
| greenhouse optiverus | 131 | 10 | the first ones are Shanghai; Optiver's US roles are on this board |
| greenhouse flowtraders / flowtradersuspartners | 42 / 1 | 1 / 0 | Hong Kong |
| greenhouse chicagotradingcampus / ctccampusboard / chicagotrading | 4 / 2 / 20 | 1 / 1 / 0 | Software Engineering Internship, Chicago |
| greenhouse genevatrading | 8 | 2 | Python Developer Intern, Systems Support Analyst Intern |
| greenhouse gelbergroup | 14 | 1 | Infrastructure Internship |
| greenhouse headlandstechnologiesllc | 8 | 0 | |
| greenhouse radixexperienced / radixuniversity | 7 / 3 | 0 / 0 | radixuniversity not watched |
| greenhouse mavensecuritiesholdingltd | 35 | 2 | Amsterdam, London trader internships (not US); not watched |
| ashby old-mission-capital | 36 | 0 | |

In the index today (by employer domain): hudsonrivertrading.com 25, cboe.com 4, genevatrading.com 2, chicagotrading.com 2, cmegroup.com 2, gelbergroup.com 1; 0 for Optiver, Radix, Akuna, Old Mission, Belvedere, Flow Traders, Maven, PEAK6, Headlands, Quantlab (their intern roles are abroad, closed, or off-season).

## Hooking it in

```python
import firms_a
for raw in firms_a.read(known):          # raw jobs, keys "firm-wolverine:<id>"
    rec = extract.extract(raw)
firms_a.LIVE    # {"wolverine": {keys}}   whole list read: a stored key of this source not in it may be closed
firms_a.STATS   # {"wolverine": {"rows": n}} or {"rows": 0, "error": "..."}
firms_a.SOURCES # name -> {label, url, kind, firm, enabled, expected_rows, delay}
firms_a.SKIPPED # firm -> {verdict, why}   (for the dashboard / this document)
```

Switches: `FIRMS_OFF=wolverine`, `FIRMS_ONLY=wolverine`. Cost: 2 requests (robots.txt, list) per run. Test: `python3 tests/test_firms_a.py` (offline, fixtures `tests/fixtures/firms/a_*`).
