"""Latest and year-earlier values of selected HTTP Archive report timeseries (files from cdn.httparchive.org/reports/<metric>.json,
downloaded by fetch_all.sh into work/datasets/portfolio/ha). Writes httparchive_timeseries.csv."""
import json, os, csv
H = os.path.expanduser("~/internships/work/datasets/portfolio/ha")
M = ["a11yImageAlt","a11yColorContrast","a11yLinkName","a11yLabel","a11yButtonName","linkText","canonical","legible","cruxPassesCWV","cruxFastLcp","cruxFastInp","cruxSmallCls","a11yScores","bytesTotal","reqTotal","bytesImg","bytesJs"]
rows = []
for m in M:
    d = json.load(open(f"{H}/{m}.json"))
    for c in ("desktop", "mobile"):
        x = sorted((r for r in d if r["client"] == c), key=lambda r: r["date"])
        last = x[-1]; yr = last["date"][:4]; prev = [r for r in x if r["date"] == f"{int(yr)-1}{last['date'][4:]}"]
        key = "percent" if "percent" in last else "p50"
        rows.append(dict(metric=m, client=c, latest_date=last["date"], latest=last[key], year_earlier_date=prev[0]["date"] if prev else "", year_earlier=prev[0][key] if prev else "", unit="% of pages/origins" if key == "percent" else "median (p50); bytes in KB for bytes* metrics, score 0-100 for a11yScores",
                         source=f"https://cdn.httparchive.org/reports/{m}.json"))
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "httparchive_timeseries.csv"), "w", newline="") as fh:
    w = csv.DictWriter(fh, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
for r in rows: print(r["metric"], r["client"], r["latest_date"], r["latest"], "| yr earlier", r["year_earlier_date"], r["year_earlier"])
