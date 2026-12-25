"""Per-check pass rates on the real web, from the HTTP Archive / Web Almanac Lighthouse audit tables.

Inputs (downloaded by fetch_all.sh): the Web Almanac 2024 and 2025 results workbooks converted to CSV
(xlsx_to_csv.py) under work/datasets/portfolio/almanac/sheets/. Output: pass_rates.csv next to this script.

pct_applicable = pages passing / pages where the audit applied (Lighthouse 'not applicable' removed; e.g. image-alt only
applies to pages with images). pct_all = pages passing / all pages crawled. Homepage rows are used because a portfolio is
a home page; Secondarypage rows are kept for comparison.
"""
import csv, os, sys
BASE = os.path.expanduser("~/internships/work/datasets/portfolio/almanac/sheets")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "pass_rates.csv")
CHECKS = {  # audit id -> reviewer check
    "meta-description": "meta description present",
    "link-text": "descriptive link text (Lighthouse)",
    "document-title": "<title> present",
    "image-alt": "every <img> has alt",
    "html-has-lang": "<html lang> present",
    "html-lang-valid": "<html lang> value valid (of pages applicable)",
    "viewport": "meta viewport with width/initial-scale",
    "is-crawlable": "not blocked from indexing (noindex / X-Robots-Tag)",
    "color-contrast": "text contrast >= WCAG AA",
    "link-name": "links have discernible name",
    "font-size": "legible font sizes (mobile only)",
    "canonical": "valid rel=canonical",
}
rows = []
def f(x):
    try: return float(x)
    except Exception: return None
# 2025 (July 2025 crawl): header client,is_root_page,id,num_pages,sites,total_applicable,pct,title...
p = f"{BASE}/2025-seo_csv/Lighthouse_SEO_Stats_2025.csv"
for r in csv.DictReader(open(p, encoding="utf-8")):
    if r["id"] in CHECKS and r["is_root_page"] in ("Homepage", "Secondarypage", "Inner page"):
        npg, sites, app = f(r["num_pages"]), f(r["sites"]), f(r["total_applicable"])
        if not sites or npg is None or not app: continue
        rows.append(dict(check=CHECKS[r["id"]], audit=r["id"], crawl="2025-07", client=r["client"], page=r["is_root_page"].replace("Inner page", "Secondarypage"),
                         pass_pct_applicable=round(100*npg/app, 2), pass_pct_all_pages=round(100*npg/sites, 2), pages_crawled=int(sites), applicable=int(app),
                         source="Web Almanac 2025 results sheet 'Lighthouse Seo Stats 2025' (docs.google.com/spreadsheets/d/1MoWoxogYWH6fv5r485EttvVgJuw7dMzzcot66X3MWu4)"))
# 2024 (June 2024 crawl): header client,id,is_root_page,num_pages_pass_audit,total_pages,total_applicable,...
p = f"{BASE}/2024-seo_csv/lighthouse_seo_stats.csv"
rd = csv.reader(open(p, encoding="utf-8")); next(rd)  # header has duplicate 'client' columns, so read by position
for c in rd:
    if len(c) < 6 or c[1] not in CHECKS or c[2] not in ("Homepage", "Secondarypage"): continue
    npg, sites, app = f(c[3]), f(c[4]), f(c[5])
    if not sites or npg is None or not app: continue
    rows.append(dict(check=CHECKS[c[1]], audit=c[1], crawl="2024-06", client=c[0], page=c[2],
                     pass_pct_applicable=round(100*npg/app, 2), pass_pct_all_pages=round(100*npg/sites, 2), pages_crawled=int(sites), applicable=int(app),
                     source="Web Almanac 2024 results sheet 'lighthouse_seo_stats' (docs.google.com/spreadsheets/d/1lAQKcOF7l6xz9v7yvnI9I1F8yiSqcz3Xx6u-5ady1DQ)"))
rows.sort(key=lambda r: (r["audit"], r["crawl"], r["client"], r["page"]))
with open(OUT, "w", newline="") as fh:
    w = csv.DictWriter(fh, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
print(len(rows), "rows ->", OUT)
for r in rows:
    if r["page"] == "Homepage":
        print(f'{r["audit"]:17} {r["crawl"]} {r["client"]:8} applicable-pass {r["pass_pct_applicable"]:6.2f}%  all-pages-pass {r["pass_pct_all_pages"]:6.2f}%  n={r["pages_crawled"]:,}')
