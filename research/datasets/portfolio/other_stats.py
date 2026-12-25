"""Headline numbers from three small open datasets: GitHub Innovation Graph, Stack Overflow 2017 survey hiring question, WebAIM Million.
Prints JSON-ish text; the REPORT quotes these outputs."""
import csv, os, collections, re
W = os.path.expanduser("~/internships/work/datasets/portfolio")
# --- GitHub Innovation Graph
ig = f"{W}/innovation_graph"
dev = list(csv.DictReader(open(f"{ig}/developers.csv")))
last = max((int(r["year"]), int(r["quarter"])) for r in dev)
print("Innovation Graph latest quarter", last)
d = {r["iso2_code"]: int(r["developers"]) for r in dev if (int(r["year"]), int(r["quarter"])) == last}
print(" developers (accounts with activity) in latest quarter: US", d.get("US"), "IN", d.get("IN"), "GB", d.get("GB"), "all-economies(EU row excluded) sum", sum(v for k, v in d.items() if k != "EU"))
lang = [r for r in csv.DictReader(open(f"{ig}/languages.csv")) if (int(r["year"]), int(r["quarter"])) == last and r["iso2_code"] == "US"]
lang.sort(key=lambda r: -int(r["num_pushers"]))
print(" 'developers' = accounts with any activity (location carried forward); language/license rows count unique developers who pushed in the quarter, so the two are NOT a ratio.")
print(" US unique pushers by repository language, latest quarter:")
for r in lang[:12]: print("   %-16s %9s" % (r["language"], f'{int(r["num_pushers"]):,}'))
lic = [r for r in csv.DictReader(open(f"{ig}/licenses.csv")) if (int(r["year"]), int(r["quarter"])) == last and r["iso2_code"] == "US"]
lic.sort(key=lambda r: -int(r["num_pushers"]))
print(" US licenses (pushers):", [(r["spdx_license"], r["num_pushers"]) for r in lic[:5]])
# --- Stack Overflow 2017 ImportantHiring*
rows = list(csv.DictReader(open(f"{W}/stackoverflow/survey_2017.csv", encoding="utf-8", errors="replace")))
print("SO 2017 respondents", len(rows))
labels = {"ImportantHiringOpenSource":"Contributions to open source projects","ImportantHiringRep":"Stack Overflow reputation","ImportantHiringTechExp":"Experience with tools/frameworks the employer uses","ImportantHiringEducation":"Educational credentials (schools, field, grades)","ImportantHiringAlgorithms":"Knowledge of algorithms and data structures","ImportantHiringPMExp":"Project-management tools & techniques","ImportantHiringCompanies":"Previous companies worked at","ImportantHiringTitles":"Previous job titles held","ImportantHiringCommunication":"Communication skills","ImportantHiringGettingThingsDone":"Track record of getting things done"}
def seg(name, pred):
    sub = [r for r in rows if pred(r)]
    print(f" segment: {name} (n respondents in segment={len(sub)})")
    for c, lab in labels.items():
        ans = [r[c] for r in sub if r[c] not in ("NA", "")]
        hi = sum(a in ("Very important", "Important") for a in ans)
        print("   %-48s n=%5d  important or very important %5.1f%%   (not very / not at all: %4.1f%%)" % (lab, len(ans), 100*hi/len(ans), 100*sum(a.startswith("Not") for a in ans)/len(ans)))
seg("all who answered", lambda r: True)
print(" Professional values:", collections.Counter(r["Professional"] for r in rows).most_common(6))
seg("Professional developers", lambda r: r["Professional"] == "Professional developer")
seg("Students (Professional=Student)", lambda r: r["Professional"] == "Student")
# --- WebAIM Million year table
t = open(f"{W}/webaim/million2026_text.txt").read()
i = t.index("Percentage of pages with most common errors over time")
blk = [l.strip(" |") for l in t[i:].split("\n")[1:60]]
print("WebAIM 2019-2026 table text lines:", len(blk))
