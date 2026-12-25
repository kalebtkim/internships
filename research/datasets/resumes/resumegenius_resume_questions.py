"""Scan Resume Genius open survey tabulations (github.com/Resume-Genius-Official/research-data, CC BY 4.0) for questions about resumes,
GPA, internships, portfolios, GitHub, LinkedIn, entry-level / new-grad hiring; prints question, n and overall answer shares. Vendor survey (Pollfish), self-report, not outcomes."""
import json, glob, re, os
R = os.path.expanduser("~/internships/work/datasets/resumes/resumegenius")
pat = re.compile(r"resume|r[eé]sum|gpa|internship|portfolio|github|linkedin|entry.level|new grad|recent grad|degree|cover letter|achievement|one.page|two.page|page", re.I)
seen = set(); rows = []
for f in sorted(glob.glob(R + "/*/**/combined.json", recursive=True)):
    survey = f.split("/resumegenius/")[1].split("/")[0]
    try: c = json.load(open(f))
    except Exception: continue
    qs = c["questions"]; qs = list(qs.values()) if isinstance(qs, dict) else qs
    for q in qs:
        text = q.get("question_prompt", "")
        if not pat.search(text) or (survey, text) in seen: continue
        seen.add((survey, text)); ov = q.get("overall_matrix") or []
        out = []
        for p in ov:
            n = p.get("base", {}).get("n")
            cells = sorted(p.get("cells", []), key=lambda x: -x.get("pct", 0))[:6]
            out.append(f"[{p['panel_id'][-70:]}] n={n}: " + "; ".join(f"{x['answer'][:60]} {x['pct']}%" for x in cells))
        rows.append((survey, text[:260], out[:8]))
for s, t, o in rows:
    print(f"## {s}: {t}")
    for l in o: print("   ", l[:420])
print(len(rows), "questions")
