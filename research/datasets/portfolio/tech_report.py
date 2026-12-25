"""Per-technology Core Web Vitals, Lighthouse medians and page weight
(the API's per-audit pass counts were NOT used: WordPress showed 0.6% passing image-alt against 71% for all sites, so they are inconsistent) from the HTTP Archive Technology Report API
(files fetched by fetch_techreport.py into work/datasets/portfolio/cwvtech). Writes tech_rates.csv next to this script."""
import json, os, csv, glob, sys
D = os.path.expanduser("~/internships/work/datasets/portfolio/cwvtech")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "tech_rates.csv")
def load(ep, t):
    p = f"{D}/{ep}__{t}.json"
    return json.load(open(p)) if os.path.exists(p) else []
techs = sorted({os.path.basename(p).split("__",1)[1][:-5] for p in glob.glob(f"{D}/cwv__*.json")})
rows = []
ALLAD = {r["date"]: r["adoption"] for r in load("adoption", "ALL")}
for t in techs:
    name = t.replace("_"," ")
    cwv = sorted(load("cwv", t), key=lambda r: r["date"])
    if not cwv: continue
    last = cwv[-1]
    v = {x["name"]: x for x in last["vitals"]}
    ad = {r["date"]: r["adoption"] for r in load("adoption", t)}
    lh = {r["date"]: {x["name"]: x for x in r["lighthouse"]} for r in load("lighthouse", t)}
    pw = {r["date"]: {x["name"]: x for x in r["pageWeight"]} for r in load("page-weight", t)}
    for dev in ("mobile", "desktop"):
        def pct(k):
            x = v.get(k, {}).get(dev, {})
            return round(100*x["good_number"]/x["tested"], 1) if x.get("tested") else None
        row = dict(technology=name, device=dev, cwv_month=last["date"], origins_with_cwv=v["overall"][dev]["tested"],
                   pct_good_all_three=pct("overall"), pct_good_lcp=pct("LCP"), pct_good_inp=pct("INP"), pct_good_cls=pct("CLS"))
        d = max(lh) if lh else None
        da = last["date"]
        row["adoption_origins"] = ad.get(da, {}).get(dev)
        row["share_of_all_origins_pct"] = round(100*ad[da][dev]/ALLAD[da][dev], 2) if da in ad and da in ALLAD and ALLAD[da].get(dev) else None
        row["lighthouse_month"] = d
        for k in ("performance", "accessibility", "seo", "best_practices"):
            row[f"median_lh_{k}"] = (lh[d].get(k, {}).get(dev, {}) or {}).get("median_score") if d else None
        d2 = max(pw) if pw else None
        row["pageweight_month"] = d2
        row["median_total_kb"] = round(pw[d2]["total"][dev]["median_bytes"]/1024) if d2 and "total" in pw[d2] and pw[d2]["total"][dev].get("median_bytes") else None
        rows.append(row)
keys = []
for r in rows:
    for k in r:
        if k not in keys: keys.append(k)
with open(OUT, "w", newline="") as fh:
    w = csv.DictWriter(fh, fieldnames=keys); w.writeheader(); w.writerows(rows)
print(len(rows), "rows ->", OUT)
for r in rows:
    if r["device"] == "mobile":
        print(f'{r["technology"]:24} mob n={r["origins_with_cwv"]:>9,} CWV {r["pct_good_all_three"]!s:>5} LCP {r["pct_good_lcp"]!s:>5} INP {r["pct_good_inp"]!s:>5} CLS {r["pct_good_cls"]!s:>5} perf {r["median_lh_performance"]!s:>5} a11y {r["median_lh_accessibility"]!s:>5} KB {r["median_total_kb"]!s:>6}')
