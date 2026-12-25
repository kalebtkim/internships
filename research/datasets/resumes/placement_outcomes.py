"""Outcome rates from two small student-placement tables that are plausibly real (India), plus a 'looks synthetic?' diagnostic on several Kaggle tables.
Real-ish: benroshan/factors-affecting-campus-placement (215 MBA students, one campus, Jain Univ. course data);
          tejashvi14/engineering-placements-prediction (2,966 engineering students, one university, 2013-14 per the uploader).
Neither is US, neither is callbacks: outcome = placed on campus (yes/no). Wilson CIs; logistic ORs with 95% CI."""
import math, json, numpy as np, pandas as pd, statsmodels.formula.api as smf
K = "/home/caeroseoul/internships/work/datasets/resumes/kaggle/"
def wilson(k, n, z=1.96):
    p = k/n; d = 1+z*z/n; c = p+z*z/(2*n); h = z*math.sqrt(p*(1-p)/n+z*z/(4*n*n)); return p, (c-h)/d, (c+h)/d
def rate(df, mask, y): 
    s = df.loc[mask, y]; p, lo, hi = wilson(int(s.sum()), len(s)); return f"{p*100:.1f}% [{lo*100:.1f}, {hi*100:.1f}] (n={len(s)})"
L = []
# ---- benroshan
b = pd.read_csv(K+"benroshan__factors-affecting-campus-placement/Placement_Data_Full_Class.csv")
b["placed"] = (b.status == "Placed").astype(int); b["workex_yes"] = (b.workex == "Yes").astype(int)
L += [f"## benroshan campus placement: n={len(b)}, placed {rate(b, b.index>=0, 'placed')}", ""]
L += ["| group | placed rate (95% CI) |", "|---|---|"]
for name, m in [("work experience: yes", b.workex_yes==1), ("work experience: no", b.workex_yes==0), ("degree % >= 65", b.degree_p>=65), ("degree % < 65", b.degree_p<65), ("MBA % >= 62", b.mba_p>=62), ("MBA % < 62", b.mba_p<62), ("employability-test % >= 75", b.etest_p>=75), ("employability-test % < 75", b.etest_p<75)]:
    L.append(f"| {name} | {rate(b, m, 'placed')} |")
r = smf.logit("placed ~ workex_yes + degree_p + mba_p + etest_p + ssc_p + hsc_p", b).fit(disp=0)
ci = np.exp(r.conf_int()); L += ["", "Logit odds ratios (per unit; workex per yes):", "", "| term | OR | 95% CI |", "|---|---|---|"]
for t in r.params.index[1:]: L.append(f"| {t} | {math.exp(r.params[t]):.2f} | [{ci.loc[t,0]:.2f}, {ci.loc[t,1]:.2f}] |")
# ---- tejashvi14
t = pd.read_csv(K+"tejashvi14__engineering-placements-prediction/collegePlace.csv")
t.rename(columns={"PlacedOrNot": "placed"}, inplace=True)
L += ["", f"## tejashvi14 engineering placements: n={len(t)}, placed {rate(t, t.index>=0, 'placed')}", "", "| group | placed rate (95% CI) |", "|---|---|"]
for k in sorted(t.Internships.unique()): L.append(f"| internships = {k} | {rate(t, t.Internships==k, 'placed')} |")
for name, m in [("CGPA >= 8", t.CGPA>=8), ("CGPA 7", t.CGPA==7), ("CGPA <= 6", t.CGPA<=6), ("history of backlogs", t.HistoryOfBacklogs==1), ("no backlogs", t.HistoryOfBacklogs==0)]:
    L.append(f"| {name} | {rate(t, m, 'placed')} |")
t["intern_any"] = (t.Internships>0).astype(int)
r = smf.logit("placed ~ intern_any + CGPA + HistoryOfBacklogs + C(Gender) + C(Stream)", t).fit(disp=0); ci = np.exp(r.conf_int())
L += ["", "Logit odds ratios:", "", "| term | OR | 95% CI |", "|---|---|---|"]
for k in ["intern_any","CGPA","HistoryOfBacklogs"]: L.append(f"| {k} | {math.exp(r.params[k]):.2f} | [{ci.loc[k,0]:.2f}, {ci.loc[k,1]:.2f}] |")
# ---- synthetic diagnostics: if rows were generated from a formula, uniform marginals and tidy independence show up
L += ["", "## Synthetic-data diagnostics (why these are not used for calibration)", "", "| table | rows | check | result |", "|---|---|---|---|"]
def add(name, rows, chk, res): L.append(f"| {name} | {rows} | {chk} | {res} |")
j = pd.read_csv(K+"likithagedipudi__job-board-effectiveness-for-college-students/job_search_platform_efficacy_100k.csv")
add("likithagedipudi job-board (100k)", len(j), "corr(GPA, first-round interviews); GPA range", f"{j.GPA.corr(j.First_Round_Interviews):+.3f}; GPA {j.GPA.min():.2f}-{j.GPA.max():.2f}, GPA mean {j.GPA.mean():.2f} sd {j.GPA.std():.2f}")
add("likithagedipudi job-board", len(j), "interview rate by Prior_Internships 0/1/2/3+ (first-round per application)", ", ".join(f"{k}:{(g.First_Round_Interviews.sum()/g.Applications_Submitted.sum())*100:.1f}%" for k,g in j.groupby(j.Prior_Internships.clip(upper=3))))
p = pd.read_csv(K+"prince7489__resume-skills-vs-interview-calls-dataset/resume_skills_vs_interview_calls.csv")
add("prince7489 skills-vs-interviews (200)", len(p), "corr(resume_score, interview_calls); score is a deterministic function?", f"{p.resume_score.corr(p.interview_calls):+.3f}; resume_score vs (projects,certs,skills) R2 = {smf.ols('resume_score ~ projects_count+certifications+skills_count+years_experience+C(internship)+C(github_portfolio)', p).fit().rsquared:.3f}")
rh = pd.read_csv(K+"rhythmghai__resume-screening-dataset-200k-candidates/resume_dataset_200k_enhanced.csv")
add("rhythmghai 200k", len(rh), "hired rate; sd of cgpa; skewness", f"hired {rh.hired.mean()*100:.1f}%; cgpa {rh.cgpa.min():.1f}-{rh.cgpa.max():.1f}; corr(cgpa,hired) {rh.cgpa.corr(rh.hired):+.3f}")
q = pd.read_csv(K+"quackquackrp__international-graduates-employment-dataset/dataset.csv")
add("quackquackrp 300k intl grads", len(q), "employed share by internship yes/no", ", ".join(f"{k}: {(g.Employment_Status=='Employed').mean()*100:.1f}%" for k, g in q.groupby("Internship_Experience")))
s = pd.read_csv(K+"sahilislam007__college-student-placement-factors-dataset/college_student_placement_dataset.csv")
add("sahilislam007 placement (10k)", len(s), "placed rate by Internship_Experience; max IQ/CGPA", ", ".join(f"{k}: {(g.Placement=='Yes').mean()*100:.1f}%" for k, g in s.groupby("Internship_Experience")) + f"; CGPA {s.CGPA.min():.1f}-{s.CGPA.max():.1f}")
open("placement_outcomes.md", "w").write("\n".join(L)); print("\n".join(L))
