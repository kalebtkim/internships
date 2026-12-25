"""Pass share per CMS / site builder for the Lighthouse accessibility audits a portfolio check cares about.
Reads the Web Almanac 2025 accessibility workbook, sheet 'lighthouse_a11y_audits_by_cms' (cms, audit_id, num_pages_with_issue,
total_pages, total_applicable, pct_pages_with_issue). Pass = 1 - pct_pages_with_issue (among pages where the audit applied).
Writes cms_audits.csv."""
import openpyxl, os, csv, sys
X = os.path.expanduser("~/internships/work/datasets/portfolio/almanac/sheets/2025-accessibility.xlsx")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cms_audits.csv")
WANT = {"image-alt","color-contrast","link-name","html-has-lang","document-title","html-lang-valid"}
wb = openpyxl.load_workbook(X, read_only=True)
ws = wb["lighthouse_a11y_audits_by_cms"]
rows = []
for i, r in enumerate(ws.iter_rows(values_only=True)):
    if i == 0 or not r[0] or not isinstance(r[2], (int, float)) or r[1] not in WANT: continue
    cms, aud, npi, tot, app, pct = r[:6]
    if not app or app < 1000: continue
    rows.append(dict(cms=cms, audit=aud, pages_total=int(tot), pages_applicable=int(app), pass_pct_of_applicable=round(100*(1-pct), 1)))
rows.sort(key=lambda r: (r["audit"], -r["pages_total"]))
with open(OUT, "w", newline="") as fh:
    w = csv.DictWriter(fh, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
print(len(rows), "rows ->", OUT)
focus = ["WordPress","Wix","Squarespace","Webflow","Shopify","Framer Sites","Weebly","Google Sites","Jimdo","GoDaddy Website Builder","Duda","HubSpot CMS Hub","Drupal","Joomla","Ghost","Tilda"]
for a in sorted(WANT):
    print(a, {r["cms"]: r["pass_pct_of_applicable"] for r in rows if r["audit"]==a and r["cms"] in focus})
