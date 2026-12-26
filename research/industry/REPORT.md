# Employer industry labels

`pipeline/industry.py` + `pipeline/industries.json`. `industry.label(company, domain=None) -> str` (no network, never raises, unknown -> `Other`); `industry.info(...)` also gives `public` and `ticker`. `python3 pipeline/industry.py --rebuild [--no-sites] [--refresh]` regenerates the table from the published `meta.json` + `us-<stamp>.json` (network only there; caches in `/tmp/industry-cache`). Tests: `python3 tests/test_industry.py`.

## Taxonomy (27)
Software & internet · Semiconductors & hardware · Quant & trading · Banking & asset management · Fintech & payments · Insurance · Healthcare & hospitals · Biotech & pharma · Medical devices · Aerospace & defense · Automotive & mobility · Energy & utilities · Retail & e-commerce · Telecom & networking · Consumer goods · Food & agriculture · Media & games · Consulting & professional services · Engineering & construction · Real estate · Government & nonprofit · Education · Logistics & transportation · Industrial & manufacturing · Chemicals & materials · Hospitality & travel · Other.

## Sources, in precedence order
1. Curated overrides (~4.5k names written from knowledge, in `CURATED`; includes ~250 quant/trading firms, and well-known employers not yet in the index). Exact match on the normalised name (career-site noise and legal forms stripped), or a >=14-char prefix for truncated names.
2. SEC SIC code of an exact-name EDGAR match (`sic_label`). **Not exercised live**: sec.gov answered 403 to every request from this host all session (an early request before the User-Agent was set tripped the rate limit; the required UA was then refused too). The code path is unit-tested with stubs only; run `--rebuild` from another network to enable it.
3. Keyword rules on name, then domain (`.edu`, `.gov`, bank, insurance...).
4. Homepage title/description/headings of employers still `Other` that have a domain (robots.txt respected, 1 page + robots per host, cached) - `SITE_RULES`.
5. Internship titles of employers still `Other` (`TITLE_RULES`, needs a clear majority).
6. `Other`.

Tickers/`public` come from the Nasdaq Trader symbol directories (nasdaqlisted/otherlisted, exact normalised name match, no ETFs) - 665 employers; SEC tickers are added when SEC is reachable. Name-only matching, so a private firm sharing a listed company's name is a possible false "public".

## Accuracy (posting-weighted: 150 random postings -> their employer; labelled by hand blind to the predictions; website checked for a few)
| Sample | Accuracy | Predicted Other | Note |
|---|---|---|---|
| 1 (seed 20261225) | 92.7% | 4.7% | first pass was 80.7%; then fixed - **not independent** |
| 2 (seed 7) | 87.3% | 10.7% | first pass 82.7%; partly fixed - **not independent** |
| 3 (seed 2027) | **80.7%** | 12.7% | fresh, never used for tuning - the honest figure |

**Target missed: honest accuracy is ~81%, not >=90%.** "Other" share (12.7% on the sample, 9.1% of all index postings) meets the <=15% goal, but 15 of the 19 sample employers left as Other were employers that do have a real industry. Errors on sample 3: 15 Other-that-should-have-been-labelled (small private firms - consultancies, small engineering firms, startups - with no domain or an unfetchable/JS page), 9 wrong from keyword/title rules (e.g. "Trace Labs" -> software, "Empower" -> energy, "Courier Health" -> healthcare), 5 wrong curated (ambiguous firms). Curated names were mostly right (95/105 curated hits), so every employer added to `CURATED` is a direct accuracy gain; the index grows new small names every day, so ~85% is a realistic steady state without a web-search classifier.

Per-label (sample 3, n=150; precision = correct/predicted, recall = correct/true):

| Label | Predicted | Correct | Precision | True | Recall |
|---|---|---|---|---|---|
| Aerospace & defense | 5 | 5 | 100% | 5 | 100% |
| Automotive & mobility | 3 | 3 | 100% | 4 | 75% |
| Banking & asset management | 7 | 7 | 100% | 9 | 78% |
| Biotech & pharma | 5 | 5 | 100% | 5 | 100% |
| Chemicals & materials | 5 | 4 | 80% | 5 | 80% |
| Consulting & professional services | 5 | 4 | 80% | 7 | 57% |
| Consumer goods | 4 | 3 | 75% | 4 | 75% |
| Education | 7 | 7 | 100% | 8 | 88% |
| Energy & utilities | 7 | 5 | 71% | 6 | 83% |
| Engineering & construction | 18 | 16 | 89% | 18 | 89% |
| Food & agriculture | 5 | 5 | 100% | 5 | 100% |
| Government & nonprofit | 17 | 16 | 94% | 18 | 89% |
| Healthcare & hospitals | 5 | 3 | 60% | 4 | 75% |
| Industrial & manufacturing | 13 | 12 | 92% | 13 | 92% |
| Insurance | 3 | 3 | 100% | 4 | 75% |
| Logistics & transportation | 1 | 1 | 100% | 1 | 100% |
| Media & games | 4 | 4 | 100% | 5 | 80% |
| Medical devices | 1 | 1 | 100% | 1 | 100% |
| Other | 19 | 4 | 21% | 9 | 44% |
| Quant & trading | 1 | 1 | 100% | 1 | 100% |
| Real estate | 0 | 0 | - | 1 | 0% |
| Retail & e-commerce | 2 | 2 | 100% | 4 | 50% |
| Semiconductors & hardware | 7 | 6 | 86% | 6 | 100% |
| Software & internet | 6 | 4 | 67% | 7 | 57% |
(Fintech, Telecom and Hospitality did not occur in this sample; counts are small, so per-label numbers are indicative.)

## Distribution over the published index (stamp 6b2f48ea, 29,543 postings, 7,941 employers)
17.7% of postings are at a publicly traded employer.

| Industry | Employers | Postings | Share |
|---|---|---|---|
| Engineering & construction | 635 | 3316 | 11.2% |
| Other | 2032 | 2685 | 9.1% |
| Government & nonprofit | 652 | 2428 | 8.2% |
| Industrial & manufacturing | 331 | 2094 | 7.1% |
| Semiconductors & hardware | 180 | 1675 | 5.7% |
| Software & internet | 418 | 1582 | 5.4% |
| Banking & asset management | 396 | 1492 | 5.1% |
| Aerospace & defense | 170 | 1270 | 4.3% |
| Energy & utilities | 256 | 1200 | 4.1% |
| Healthcare & hospitals | 389 | 1196 | 4.0% |
| Consulting & professional services | 444 | 1144 | 3.9% |
| Automotive & mobility | 106 | 1017 | 3.4% |
| Chemicals & materials | 171 | 990 | 3.4% |
| Media & games | 213 | 973 | 3.3% |
| Education | 388 | 840 | 2.8% |
| Insurance | 205 | 829 | 2.8% |
| Food & agriculture | 176 | 828 | 2.8% |
| Biotech & pharma | 112 | 794 | 2.7% |
| Retail & e-commerce | 87 | 694 | 2.3% |
| Hospitality & travel | 132 | 621 | 2.1% |
| Consumer goods | 91 | 540 | 1.8% |
| Real estate | 69 | 307 | 1.0% |
| Logistics & transportation | 78 | 276 | 0.9% |
| Fintech & payments | 46 | 237 | 0.8% |
| Medical devices | 61 | 223 | 0.8% |
| Telecom & networking | 69 | 211 | 0.7% |
| Quant & trading | 34 | 81 | 0.3% |

Quant is tiny in the index (34 employers, 81 postings), which supports the friend's request for more quant sources; the rest of the index is heavy on engineering firms and government.

## Facets the lead should add
- `industry` (27 values above) as a filter/facet and a column in `us-<stamp>.json` (vocab list of labels + one small int per row; build with `industry.label(co, domain)` per employer, once per vocab entry).
- `public` (publicly traded) as a boolean facet, plus ticker on the card, via `industry.info`.
- Combine with `cat`: e.g. "software roles at Banking/Insurance/Healthcare/Retail employers" - the non-tech-employer software/hardware use case.
- Quick presets: Quant & trading; Semiconductors & hardware; Aerospace & defense.
- Hide or show `Other` last; keep it selectable.
- Rebuild `industries.json` occasionally (`--rebuild`, ~minutes with warm cache); `label()` also works for brand-new names via curated/keyword fallbacks without a rebuild.
