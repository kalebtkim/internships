"""BLS Occupational Requirements Survey (ORS; public domain): employer-reported minimum requirements for jobs, by detailed occupation (NCS establishment survey, civilian workers).
The only official, non-posting measure of 'what share of these jobs require a bachelor's / prior experience / a license'. Filters or.series to civilian, all industries,
the 'total' job characteristic (000) and the requirement estimates below; reads the latest year in or.data.1.AllData. -> out/ors.md / ors.json"""
import csv, os, json, collections
D = os.path.expanduser("~/internships/work/datasets/postings/bls/ors"); HERE = os.path.dirname(os.path.abspath(__file__))
est = {r["estimate_code"]: r["estimate_text"] for r in csv.DictReader(open(f"{D}/or.estimate"), delimiter="\t")}
WANT = {"01029": "Bachelor's minimum", "00079": "Master's minimum", "00081": "Doctorate minimum", "00080": "Professional degree minimum", "01252": "Associate's minimum", "00076": "High school minimum", "00075": "No minimum education",
        "00107": "Prior work experience required", "00111": "Median days of prior experience", "00108": "Mean days of prior experience", "01290": "License or certification required"}
SOCS = {"151252": "Software developers", "151253": "QA analysts and testers", "152051": "Data scientists", "172061": "Computer hardware engineers", "172071": "Electrical engineers", "172141": "Mechanical engineers", "172011": "Aerospace engineers", "172051": "Civil engineers",
        "132051": "Financial and investment analysts", "151211": "Computer systems analysts", "151255": "Web and digital interface designers", "271024": "Graphic designers", "152031": "Operations research analysts", "151299": "Computer occupations, all other", "172199": "Engineers, all other", "151200": "Computer occupations", "150000": "Computer and mathematical occupations", "170000": "Architecture and engineering occupations", "000000": "All civilian workers"}
series = {}
for r in csv.DictReader(open(f"{D}/or.series"), delimiter="\t"):
    r = {k.strip(): v.strip() for k, v in r.items() if k}
    if r["soc_code"] in SOCS and r["estimate_code"] in WANT and r["ownership_code"] == "1" and r["industry_code"] == "0000" and r["job_characteristic_code"] == "000" and r["datatype_code"] in ("01", "04", "05", "03", "02") : series[r["series_id"]] = r
print(len(series), "series")
data = collections.defaultdict(dict); err = {}
for r in csv.DictReader(open(f"{D}/or.data.1.AllData"), delimiter="\t"):
    r = {k.strip(): v for k, v in r.items()}
    sid = r["series_id"].strip()
    if sid in series and r["value"].strip() not in ("-", ""): data[sid][int(r["year"])] = (float(r["value"]), r["footnote_codes"].strip())
res = {}; md = ["# BLS Occupational Requirements Survey: employer-reported minimum requirements\n", "Civilian workers, all industries. Value = percent of workers in the occupation whose job requires it (days for experience). ORS asks establishments about the job's minimum requirement, so this is the official counterpart to 'postings that name a bachelor's'. Latest year per series shown.\n"]
for soc, name in SOCS.items():
    got = {}
    for sid, s in series.items():
        if s["soc_code"] == soc and sid in data:
            y = max(data[sid]); got[WANT[s["estimate_code"]] + (f" [datatype {s['datatype_code']}]" if s["datatype_code"] not in ("01",) else "")] = (data[sid][y][0], y)
    if got:
        res[soc] = {"name": name, **{k: v for k, v in got.items()}}
        md.append(f"- **{soc} {name}**: " + "; ".join(f"{k} {v[0]:g} ({v[1]})" for k, v in sorted(got.items())))
json.dump(res, open(f"{HERE}/out/ors.json", "w"), indent=1); open(f"{HERE}/out/ors.md", "w").write("\n".join(md) + "\n"); print("\n".join(md))
