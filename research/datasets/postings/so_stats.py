"""Stack Overflow Developer Survey (ODbL), 2019-2026 raw responses -> out/so_summary.json + out/so_summary.md.
Supply-side cross-check for 'what postings ask for': share of developers of a type who use a language, among all and among early career;
education of working developers. Population: self-selected Stack Overflow visitors; NOT a hiring corpus."""
import duckdb, json, os, collections
W = os.path.expanduser("~/internships/work/datasets/postings/so"); OUT = os.path.dirname(os.path.abspath(__file__)) + "/out"
FILES = {y: f"{W}/{y}_results.csv" for y in range(2019, 2026)}  # 2026 uses a different schema (no MainBranch), left out
TYPES = {"software": ["Developer, full-stack", "Developer, back-end", "Developer, front-end", "Developer, desktop or enterprise applications"],
         "embedded": ["Developer, embedded applications or devices"], "ml": ["Data scientist or machine learning specialist", "Developer, AI"], "dataeng": ["Engineer, data"],
         "analyst": ["Data or business analyst"], "mobile": ["Developer, mobile"], "games": ["Developer, game or graphics"], "devops": ["DevOps specialist", "Engineer, site reliability", "Cloud infrastructure engineer"],
         "hardware": ["Hardware Engineer"], "scientist": ["Academic researcher", "Scientist"]}
LANGS = ["Python", "JavaScript", "TypeScript", "Java", "C++", "C#", "C", "Rust", "Go", "SQL", "MATLAB", "R", "Assembly", "Kotlin", "Swift", "PHP"]
EXP = {"Less than 1 year": 0.5}
def yrs(x):
    if x is None: return None
    x = str(x)
    if x.startswith("Less than"): return 0.5
    if x.startswith("More than"): return 51.0
    try: return float(x)
    except ValueError: return None
con = duckdb.connect(); res = {}; md = ["# Stack Overflow Developer Survey: language use by developer type\n", "Share of respondents of the type that checked the language as 'worked with in the past year'. Pro = main branch 'professional developer' ('I am a developer by profession'). Early = years of professional coding <= 2 (2019-2024: YearsCodePro; 2025-2026: WorkExp if present).\n"]
def wil(k, n, z=1.96):
    import math
    if n == 0: return (0, 0)
    p = k / n; c = (p + z*z/(2*n)) / (1 + z*z/n); h = z * math.sqrt(p*(1-p)/n + z*z/(4*n*n)) / (1 + z*z/n); return (100*(c-h), 100*(c+h))
for y, f in sorted(FILES.items()):
    cols = {d[0] for d in con.execute(f"describe select * from read_csv('{f}', sample_size=-1, ignore_errors=true)").fetchall()}
    L = next((c for c in ("LanguageHaveWorkedWith", "LanguageWorkedWith") if c in cols), None); E = next((c for c in ("YearsCodePro", "WorkExp") if c in cols), None)
    sel = ["MainBranch", "DevType", "EdLevel"] + ([L] if L else []) + ([E] if E else []) + (["UndergradMajor"] if "UndergradMajor" in cols else []) + (["Employment"] if "Employment" in cols else [])
    rows = con.execute(f"select {', '.join(f'\"{c}\"' for c in sel)} from read_csv('{f}', sample_size=-1, ignore_errors=true)").fetchall(); ix = {c: i for i, c in enumerate(sel)}
    pro = [r for r in rows if r[ix["MainBranch"]] == "I am a developer by profession"]
    res[y] = {"respondents": len(rows), "professional_developers": len(pro), "language_col": L, "exp_col": E, "types": {}}
    md.append(f"\n## {y}: {len(rows):,} respondents, {len(pro):,} professional developers\n")
    ed = collections.Counter((r[ix["EdLevel"]] or "n/a") for r in pro); tot = sum(ed.values())
    res[y]["edlevel_pro"] = {k: round(100 * v / tot, 1) for k, v in ed.most_common()}
    bach = sum(v for k, v in ed.items() if k.startswith(("Bachelor", "Master", "Professional", "Other doctoral")))
    md.append(f"Professional developers with at least a bachelor's degree: {100*bach/tot:.0f}% (n={tot:,}). Master's+: {100*sum(v for k,v in ed.items() if k.startswith(('Master','Professional','Other doctoral')))/tot:.0f}%.\n")
    if "UndergradMajor" in ix:
        mj = collections.Counter(r[ix["UndergradMajor"]] for r in pro if r[ix["UndergradMajor"]]); t = sum(mj.values())
        res[y]["major_pro"] = {k: round(100 * v / t, 1) for k, v in mj.most_common(8)}
        md.append("Undergrad major of professional developers who named one: " + "; ".join(f"{k} {100*v/t:.0f}%" for k, v in mj.most_common(6)) + f" (n={t:,})\n")
    if not L: continue
    md.append("| Type | n (all) | n (early) | " + " | ".join(LANGS) + " |\n|---|---|---|" + "---|" * len(LANGS))
    for key, names in TYPES.items():
        grp = [r for r in rows if r[ix["DevType"]] and any(n in r[ix["DevType"]].split(";") for n in names) and r[ix[L]]]
        early = [r for r in grp if E and yrs(r[ix[E]]) is not None and yrs(r[ix[E]]) <= 2]
        if len(grp) < 30: continue
        share = lambda g, l: sum(l in (r[ix[L]] or "").split(";") for r in g)
        res[y]["types"][key] = {"n": len(grp), "n_early": len(early), "all": {l: share(grp, l) for l in LANGS}, "early": {l: share(early, l) for l in LANGS}}
        md.append(f"| {key} | {len(grp):,} | {len(early):,} | " + " | ".join(f"{100*share(grp,l)/len(grp):.0f}" + (f" ({100*share(early,l)/len(early):.0f})" if len(early) >= 30 else "") for l in LANGS) + " |")
json.dump(res, open(f"{OUT}/so_summary.json", "w")); open(f"{OUT}/so_summary.md", "w").write("\n".join(md) + "\n")
print("\n".join(md[:60]))
