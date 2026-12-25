"""Pina et al. 2023 recruiter eye tracking (figshare 23582856; local copy ~/resume-gaze/research/data/features.csv; the figshare download is
403 from this machine without a browser, the copy was fetched earlier by the project).
One row = one recruiter x one resume (2,043 rows; 30 resumes shown per recruiter; CS-major resumes; recruiters at STEM career fairs/businesses).
MoveToNext = recruiter decided the resume moves to the next hiring stage. Checks what the gaze says about that decision (aggregates only)."""
import numpy as np, pandas as pd, statsmodels.formula.api as smf, math
import warnings; warnings.filterwarnings('ignore')
d = pd.read_csv("/home/caeroseoul/resume-gaze/research/data/features.csv")
y = d.MoveToNext.astype(int); n = len(d); k = int(y.sum())
def wilson(k, n, z=1.96):
    p = k/n; dd = 1+z*z/n; c = p+z*z/(2*n); h = z*math.sqrt(p*(1-p)/n+z*z/(4*n*n)); return p, (c-h)/dd, (c+h)/dd
L = ["# Pina 2023: what recruiters' gaze says about the move-to-next decision", ""]
p, lo, hi = wilson(k, n); L.append(f"- rows {n}; recruiters {d.SubjectID.nunique()}; resumes {d.ResumeID.nunique()}; MoveToNext rate {p*100:.1f}% (Wilson 95% [{lo*100:.1f}, {hi*100:.1f}]; ignores clustering by recruiter)")
pr = d.groupby("SubjectID").MoveToNext.mean(); pres = d.groupby("ResumeID").MoveToNext.mean()
L.append(f"- per-recruiter approval rate: mean {pr.mean()*100:.1f}%, sd {pr.std()*100:.1f}pp, range {pr.min()*100:.0f}-{pr.max()*100:.0f}%; per-resume approval rate: mean {pres.mean()*100:.1f}%, sd {pres.std()*100:.1f}pp, range {pres.min()*100:.0f}-{pres.max()*100:.0f}%")
L.append(f"- time on resume (s): median {d.stimulusDuration.median():.1f}, mean {d.stimulusDuration.mean():.1f}, p10-p90 {d.stimulusDuration.quantile(.1):.1f}-{d.stimulusDuration.quantile(.9):.1f}; moved-on median {d[y==1].stimulusDuration.median():.1f}s vs rejected {d[y==0].stimulusDuration.median():.1f}s")
from scipy.stats import chi2_contingency
ct = pd.crosstab(d.ResumeID, d.MoveToNext); chi, pv, dof, _ = chi2_contingency(ct)
exp_sd = math.sqrt(p*(1-p)/(n/d.ResumeID.nunique()))*100
L.append(f"- do the 30 resumes differ in approval? chi-square homogeneity across resumes: chi2={chi:.1f}, df={dof}, p={pv:.3f}; observed sd of per-resume rate {pres.std()*100:.1f}pp vs {exp_sd:.1f}pp expected from sampling noise alone")
# permutation test within recruiter for between-resume variance
rng = np.random.default_rng(1); obs = pres.var()
sims = []
for _ in range(2000):
    dd = d[["SubjectID","ResumeID","MoveToNext"]].copy(); dd["MoveToNext"] = dd.groupby("SubjectID").MoveToNext.transform(lambda x: rng.permutation(x.values)); sims.append(dd.groupby("ResumeID").MoveToNext.mean().var())
L.append(f"- permutation (shuffle decisions within recruiter, 2000x): p(between-resume variance >= observed) = {(np.array(sims)>=obs).mean():.3f}")
secs = ["Intro","Address","Education","Experience","Projects","Membership","Skills","Outside"]
dw = d[[f"dwellDuration_{s}" for s in secs]]; share = dw.div(dw.sum(axis=1), axis=0)
L += ["", "Share of dwell time by section, moved-on vs not (mean of per-row shares):", "", "| section | moved on | not moved on | diff (pp) |", "|---|---|---|---|"]
for s in secs: L.append(f"| {s} | {share[f'dwellDuration_{s}'][y==1].mean()*100:.1f}% | {share[f'dwellDuration_{s}'][y==0].mean()*100:.1f}% | {(share[f'dwellDuration_{s}'][y==1].mean()-share[f'dwellDuration_{s}'][y==0].mean())*100:+.1f} |")
d["lt"] = np.log(d.stimulusDuration); d["out_share"] = share.dwellDuration_Outside
for s in ["Education","Experience","Projects","Skills"]: d[f"sh_{s}"] = share[f"dwellDuration_{s}"]
d2 = d.dropna(subset=["lt","out_share","sh_Education","sh_Experience","sh_Projects","sh_Skills"]).copy()
m = smf.logit("MoveToNext ~ lt + out_share + sh_Education + sh_Experience + sh_Projects + sh_Skills", d2).fit(disp=0, cov_type="cluster", cov_kwds={"groups": d2.SubjectID.astype(int).values})
ci = np.exp(m.conf_int())
L += ["", "Logit of MoveToNext on log(time), share of dwell outside the resume content, and dwell shares (SE clustered by recruiter). OR per +1.0 (=100pp) of share is huge; shown per +10pp:", "", "| term | OR | 95% CI |", "|---|---|---|"]
for t in m.params.index[1:]:
    sc = 0.1 if t.startswith(("sh_","out_")) else 1
    L.append(f"| {t}{' (per +10pp)' if sc==0.1 else ' (per log-unit)'} | {math.exp(m.params[t]*sc):.2f} | [{math.exp(m.conf_int().loc[t,0]*sc):.2f}, {math.exp(m.conf_int().loc[t,1]*sc):.2f}] |")
open("pina_decisions.md", "w").write("\n".join(L)); print("\n".join(L))
