"""Kessler-Low-Sullivan 2019 IRR data (AEA deposit 231422, mirrored at github.com/stats-camp/replication-incentivized-resume-rating).
Employers rated hypothetical student resumes (randomised features) 1-10 for 'Hiring Interest'.
Computes, per sample (Penn, Pitt, pooled): effect of each randomised resume feature on (a) the 1-10 rating and
(b) the probability the rating is >= k ("callback" proxy), OLS linear-probability, SEs clustered by rater (subjid),
subject-round fixed effects (each rater's own scale removed). Writes kls_results.md and kls_results.json."""
import json, sys, numpy as np, pandas as pd, pyreadstat, statsmodels.formula.api as smf
D = "/home/caeroseoul/internships/work/datasets/resumes/kls/repo/data/Data/Raw/IRRData_%s.dta"
def load(s):
    d, m = pyreadstat.read_dta(D % s)
    d = d.copy()
    d["sample"] = s
    d["subj"] = s + d["subjid"].astype(int).astype(str)
    d["srid"] = s + d["subjroundid"].astype(int).astype(str)
    d["gpa"] = d["randgpa"]
    d["female"] = (d["randfirstname_gender"] == "female").astype(int)
    d["white"] = (d["rand_eth"] == 4).astype(int)
    d["nonwhite_male"] = ((d.white == 0) & (d.female == 0)).astype(int)
    d["white_female"] = ((d.white == 1) & (d.female == 1)).astype(int)
    d["nonwhite_female"] = ((d.white == 0) & (d.female == 1)).astype(int)
    d["humss"] = (d["major_type"] == 2).astype(int)
    d["major"] = d["randmajor"].astype(str)
    return d
pen, pit = load("Penn"), load("Pitt")
cols = ["sample","subj","srid","rating_hire","rating_accept","gpa","topemp","secondint","wfm","techskills","white_female","nonwhite_male","nonwhite_female","humss","major","firmid","round"]
pool = pd.concat([pen[cols], pit[cols]], ignore_index=True)
for k in (5, 7, 9):
    pool[f"hi{k}"] = (pool.rating_hire >= k).astype(float)
feat = ["gpa","topemp","secondint","wfm","techskills","white_female","nonwhite_male","nonwhite_female"]
out = {}
def fit(df, y, fe=True):
    f = f"{y} ~ " + " + ".join(feat) + " + humss" + (" + C(srid)" if fe else "")
    r = smf.ols(f, df).fit(cov_type="cluster", cov_kwds={"groups": pd.factorize(df.subj)[0]})
    ci = r.conf_int()
    return {v: (r.params[v], ci.loc[v,0], ci.loc[v,1], r.pvalues[v]) for v in feat} | {"n": int(r.nobs), "raters": int(df.subj.nunique())}
res = {}
for name, df in [("Penn", pool[pool["sample"]=="Penn"]), ("Pitt", pool[pool["sample"]=="Pitt"]), ("Pooled", pool)]:
    res[name] = {y: fit(df, y) for y in ["rating_hire","hi5","hi7","hi9","rating_accept"]}
    res[name]["sd_rating"] = float(df.rating_hire.std())
    res[name]["mean_rating"] = float(df.rating_hire.mean())
    for k in (5,7,9):
        res[name][f"share_hi{k}"] = float(df[f"hi{k}"].mean())
# raw rates
raw = {}
for v in ["topemp","secondint","wfm","techskills"]:
    g = pool.groupby(v).agg(n=("hi7","size"), hi7=("hi7","mean"), mean=("rating_hire","mean"))
    raw[v] = g.round(3).to_dict("index")
pool["gpa_bin"] = pd.cut(pool.gpa, [0,3.2,3.4,3.6,3.8,4.01], labels=["<=3.2","3.2-3.4","3.4-3.6","3.6-3.8",">3.8"])
raw["gpa_bin"] = pool.groupby("gpa_bin", observed=True).agg(n=("hi7","size"), hi7=("hi7","mean"), mean=("rating_hire","mean")).round(3).to_dict("index")
raw["major_type"] = pool.groupby("humss").agg(n=("hi7","size"), hi7=("hi7","mean"), mean=("rating_hire","mean")).round(3).to_dict("index")
raw["gpa_range"] = [float(pool.gpa.min()), float(pool.gpa.max())]
json.dump({"fe_ols_clustered": res, "raw": {k: {str(a): b for a,b in v.items()} if isinstance(v, dict) else v for k,v in raw.items()}}, open("kls_results.json","w"), indent=1, default=str)
L = ["# KLS IRR: effect of randomised resume features on hiring-interest rating (1-10)", "",
 "OLS, subject-round fixed effects + humanities/social-science major indicator, SE clustered by rater. Cells: coefficient [95% CI].", ""]
for name in res:
    r = res[name]; L += [f"## {name} (n={r['rating_hire']['n']} resume ratings, {r['rating_hire']['raters']} raters; mean rating {r['mean_rating']:.2f}, SD {r['sd_rating']:.2f}; share rated >=5/7/9: {r['share_hi5']:.0%}/{r['share_hi7']:.0%}/{r['share_hi9']:.0%})", "",
        "| feature | rating pts | P(rating>=5) | P(rating>=7) | P(rating>=9) | accept rating pts |", "|---|---|---|---|---|---|"]
    for v in feat:
        row = [f"{r[y][v][0]:+.2f} [{r[y][v][1]:+.2f},{r[y][v][2]:+.2f}]" if y in("rating_hire","rating_accept") else f"{r[y][v][0]*100:+.1f}pp [{r[y][v][1]*100:+.1f},{r[y][v][2]*100:+.1f}]" for y in ["rating_hire","hi5","hi7","hi9","rating_accept"]]
        L.append(f"| {v} | " + " | ".join(row) + " |")
    L.append("")
L += ["## Raw group means (pooled; P(rating>=7))", "```", json.dumps(raw, indent=1, default=str), "```"]
open("kls_results.md","w").write("\n".join(L))
print("\n".join(L[:60]))
