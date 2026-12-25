"""Resume Genius US Hiring Managers Survey 2026 (Pollfish, n=1,500, fielded 4-6 Jun 2026): Q19 resume red flags, with Wilson 95% intervals (unweighted)."""
import pandas as pd, math, re
d = pd.read_csv("/home/caeroseoul/internships/work/datasets/resumes/resumegenius/us_hiring_managers_survey_2026/us_hiring_managers_survey_2026.csv")
def wilson(k, n, z=1.96):
    p = k/n; dd = 1+z*z/n; c = p+z*z/(2*n); h = z*math.sqrt(p*(1-p)/n+z*z/(4*n*n)); return p, (c-h)/dd, (c+h)/dd
rows = []
for c in d.columns:
    if c.startswith("Q19:"):
        item = c.split("_", 1)[1]; s = d[c].dropna(); k = int((s.astype(str).str.lower().isin(["selected","1","1.0","true","yes"])).sum()); p, lo, hi = wilson(k, len(d)); rows.append((p, lo, hi, item))
out = ["| red flag on a resume (hiring managers, n=%d) | share selecting | 95%% CI |" % len(d), "|---|---|---|"]
for p, lo, hi, item in sorted(rows, reverse=True): out.append(f"| {item[:110]} | {p*100:.1f}% | [{lo*100:.1f}, {hi*100:.1f}] |")
open("resumegenius_redflags.md", "w").write("\n".join(out)); print("\n".join(out))
