"""Build benchmarks.json: one 'X% of sites pass this' record per reviewer check, with the exact table it came from.
Reads pass_rates.csv, httparchive_timeseries.csv, webaim_errors_by_year.csv, tech_rates.csv (all produced by the sibling scripts)
and the Web Almanac 2025 SEO 'Robots Meta Usage 2025' sheet CSV for noindex. Numbers are never typed in here."""
import csv, json, os
H = os.path.dirname(os.path.abspath(__file__))
A = os.path.expanduser("~/internships/work/datasets/portfolio/almanac/sheets")
pr = {(r["audit"], r["crawl"], r["client"], r["page"]): r for r in csv.DictReader(open(f"{H}/pass_rates.csv"))}
ts = {(r["metric"], r["client"]): r for r in csv.DictReader(open(f"{H}/httparchive_timeseries.csv"))}
wa = {r["pct_of_home_pages_with_issue"]: r for r in csv.DictReader(open(f"{H}/webaim_errors_by_year.csv"))}
tech = {(r["technology"], r["device"]): r for r in csv.DictReader(open(f"{H}/tech_rates.csv"))}
def lh(audit, key="pass_pct_applicable"):
    g = lambda c: float(pr[(audit, "2025-07", c, "Homepage")][key])
    return dict(desktop=g("desktop"), mobile=g("mobile"))
ALM = "Web Almanac 2025 results sheet 'Lighthouse Seo Stats 2025', https://docs.google.com/spreadsheets/d/1MoWoxogYWH6fv5r485EttvVgJuw7dMzzcot66X3MWu4 (July 2025 crawl, home pages, 12.1M desktop / 15.4M mobile)"
# noindex: share of ALL home pages whose rendered meta robots says noindex
nx = {}
for r in csv.DictReader(open(f"{A}/2025-seo_csv/Robots_Meta_Usage_2025.csv")):
    if r["is_root_page"] == "Homepage" and r["bot"] == "robots" and r["report"] == "main_frame_robots_rendered":
        nx[r["client"]] = (float(r["noindex"]), float(r["sites"]))
tot = {r["client"]: float(r["total"]) for r in csv.DictReader(open(f"{A}/2025-seo_csv/SEO_Stats_2025.csv")) if r["is_root_page"] == "Homepage"}
out = {
 "_note": "pass = share of crawled sites that PASS. Populations are popular sites (HTTP Archive = Chrome UX Report origins; WebAIM = Tranco top 1M), not student portfolios. Say so wherever the number is shown.",
 "title": {"sentence": "pass: page has a <title>", "pct_pass": lh("document-title"), "source": ALM},
 "description": {"sentence": "pass: page has a non-empty meta description (Lighthouse meta-description)", "pct_pass": lh("meta-description"), "source": ALM},
 "lang": {"sentence": "pass: <html lang> present", "pct_pass": lh("html-has-lang"), "also_webaim_2026_pass": round(100 - float(wa["Missing language"]["2026"]), 1), "source": ALM + "; WebAIM Million Feb 2026 https://webaim.org/projects/million/"},
 "alt": {"sentence": "pass: every <img> has an alt attribute, among pages that have images (Lighthouse image-alt)", "pct_pass": lh("image-alt"), "pct_pass_of_all_pages": lh("image-alt", "pass_pct_all_pages"), "also_webaim_2026_pass": round(100 - float(wa["Missing alt text"]["2026"]), 1), "source": ALM + "; WebAIM Million Feb 2026"},
 "links": {"sentence": "pass: no 'click here'-type link text (Lighthouse link-text)", "pct_pass": lh("link-text"), "also_webaim_2026_pass": None, "source": ALM + "; WebAIM 2026 says 15.2% of home pages have ambiguous link text (=> 84.8% pass)"},
 "links_have_name": {"sentence": "pass: every link has an accessible name (Lighthouse link-name)", "pct_pass": lh("link-name"), "also_webaim_2026_pass": round(100 - float(wa["Empty Links"]["2026"]), 1), "source": ALM + "; WebAIM Million Feb 2026"},
 "crawl": {"sentence": "pass: not blocked from indexing (Lighthouse is-crawlable: meta robots or X-Robots-Tag)", "pct_pass": lh("is-crawlable"), "meta_robots_noindex_pct_of_all_home_pages": {c: round(100*nx[c][0]*nx[c][1]/tot[c], 2) for c in nx}, "source": ALM + "; Web Almanac 2025 sheet 'Robots Meta Usage 2025' (noindex) / 'SEO Stats 2025' (totals)"},
 "viewport": {"sentence": "pass: meta viewport with width or initial-scale", "pct_pass": lh("viewport"), "source": ALM},
 "contrast": {"sentence": "pass: Lighthouse color-contrast audit (needs rendering; reviewer does not compute it)", "pct_pass": lh("color-contrast"), "also_webaim_2026_pass": round(100 - float(wa["Low Contrast Text"]["2026"]), 1), "source": ALM + "; WebAIM Million Feb 2026"},
 "web_vitals": {"sentence": "share of origins with GOOD experience at the 75th percentile (Chrome UX Report)", "all_three": {c: float(ts[("cruxPassesCWV", c)]["latest"]) for c in ("desktop", "mobile")}, "lcp": {c: float(ts[("cruxFastLcp", c)]["latest"]) for c in ("desktop", "mobile")}, "inp": {c: float(ts[("cruxFastInp", c)]["latest"]) for c in ("desktop", "mobile")}, "cls": {c: float(ts[("cruxSmallCls", c)]["latest"]) for c in ("desktop", "mobile")}, "month": ts[("cruxPassesCWV", "mobile")]["latest_date"], "source": "https://cdn.httparchive.org/reports/cruxPassesCWV.json (+cruxFastLcp, cruxFastInp, cruxSmallCls)"},
 "web_vitals_by_stack": {t: {"origins_mobile": int(tech[(t, "mobile")]["origins_with_cwv"]), "all_three_mobile": float(tech[(t, "mobile")]["pct_good_all_three"]), "all_three_desktop": float(tech[(t, "desktop")]["pct_good_all_three"]), "month": tech[(t, "mobile")]["cwv_month"]} for t in ["Wix","Squarespace","Webflow","WordPress","Next.js","Vercel","Netlify","GitHub Pages","Astro","Hugo","Jekyll","Gatsby","React","Framer Sites","Weebly"] if (t, "mobile") in tech},
 "web_vitals_by_stack_source": "HTTP Archive Technology Report API https://cdn.httparchive.org/v1/cwv?technology=<name>&start=2026-11-01 (same data as https://httparchive.org/reports/techreport)",
}
json.dump(out, open(f"{H}/benchmarks.json", "w"), indent=1)
print(json.dumps({k: v for k, v in out.items() if k in ("crawl","lang","web_vitals")}, indent=1))
