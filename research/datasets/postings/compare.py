"""Compare Stapply-derived site/reviewer/asked.js (via out/asked.json) with independent corpora.
Inputs: out/asked.json plus out/<corpus>.json (match.mjs) and out/<corpus>.table.json (other builders).
Writes out/compare.md (tables) and out/compare.json (all numbers)."""
import json, math, os, sys, statistics, collections
from collections import defaultdict
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = f"{HERE}/out"
Z = 1.96
def wilson(k, n):
    if n == 0: return (0, 1)
    p = k / n; z2 = Z * Z
    c = (p + z2 / (2 * n)) / (1 + z2 / n); h = Z * math.sqrt(p * (1 - p) / n + z2 / (4 * n * n)) / (1 + z2 / n)
    return (max(0, c - h), min(1, c + h))
def spearman(a, b):
    def rank(x):
        o = sorted(range(len(x)), key=lambda i: x[i]); r = [0] * len(x); i = 0
        while i < len(o):
            j = i
            while j + 1 < len(o) and x[o[j + 1]] == x[o[i]]: j += 1
            for t in range(i, j + 1): r[o[t]] = (i + j) / 2
            i = j + 1
        return r
    ra, rb = rank(a), rank(b); ma, mb = statistics.mean(ra), statistics.mean(rb)
    da = math.sqrt(sum((x - ma) ** 2 for x in ra)); db = math.sqrt(sum((x - mb) ** 2 for x in rb))
    return sum((x - ma) * (y - mb) for x, y in zip(ra, rb)) / (da * db) if da and db else float("nan")

asked = json.load(open(f"{OUT}/asked.json"))["roles"]
def load_match(name):
    d = json.load(open(f"{OUT}/{name}.json")); names = d["names"]; ns = d["skills"]; deg = d["degrees"]; roles = {}
    for key, c in d["count"].items():
        roles[key] = {"n": c["n"], "k": {names[i]: c["by"][i] for i in range(ns)}, "deg": {names[ns + j]: c["by"][ns + j] for j in range(len(deg))}, "extra": {names[i]: c["by"][i] for i in range(ns + len(deg), len(names))}, "employers": d["employers"].get(key)}
    return roles
CORPORA = {}
for f in sorted(os.listdir(OUT)):
    if f.endswith(".table.json"):
        t = json.load(open(f"{OUT}/{f}")); CORPORA[t["corpus"]] = t["roles"]
for name in ["li2026", "li2026_4to9k", "li2024", "li2024_4to9k", "tm2021", "tm2021_4to9k", "li2024skills", "li2024ai", "djinni", "wdc2020"]:
    if os.path.exists(f"{OUT}/{name}.json"): CORPORA[name] = load_match(name)

def compare(role, corpus, min_n=30):
    a = asked.get(role); c = CORPORA[corpus].get(role)
    if not a or not c or c["n"] < min_n: return None
    rows = []
    for s, pct in a["skills"].items():
        if s not in c["k"]: continue
        ks = round(pct / 100 * a["n"]); lo_s, hi_s = wilson(ks, a["n"]); k = c["k"][s]; lo, hi = wilson(k, c["n"])
        rows.append(dict(skill=s, stapply=pct, n_s=a["n"], lo_s=lo_s, hi_s=hi_s, corpus=100 * k / c["n"], k=k, n=c["n"], lo=lo, hi=hi, overlap=not (hi < lo_s or lo > hi_s)))
    return rows

def summary(rows):
    d = [r["corpus"] - r["stapply"] for r in rows]
    rho = spearman([r["stapply"] for r in rows], [r["corpus"] for r in rows]) if len(rows) >= 4 else float("nan")
    return dict(skills=len(rows), agree=sum(r["overlap"] for r in rows), mad=statistics.mean(abs(x) for x in d), bias=statistics.mean(d), rho=rho)

FOCUS = [("intern:software", "Software engineering intern"), ("job:software", "Software engineer (full-time)"), ("intern:ml", "ML intern"), ("job:ml", "ML engineer (full-time)"),
         ("intern:analyst", "Data analyst intern"), ("job:analyst", "Data analyst (full-time)"), ("intern:dataeng", "Data engineer intern"), ("job:dataeng", "Data engineer (full-time)"),
         ("intern:embedded", "Embedded intern"), ("job:embedded", "Embedded (full-time)"), ("intern:electrical", "Electrical intern"), ("job:electrical", "Electrical (full-time)"),
         ("intern:mechanical", "Mechanical intern"), ("job:mechanical", "Mechanical (full-time)"), ("intern:ai", "AI intern"), ("job:ai", "AI (full-time)")]
res = {}; md = []
md.append("## Summary: role x corpus\n\nEach cell: n postings in corpus; skills compared (those Stapply lists for the role and the corpus's matcher also measures); how many of those have overlapping 95% Wilson intervals; mean |difference| in percentage points; mean signed difference (corpus minus Stapply); Spearman rank correlation of the skill ranking.\n")
md.append("| Role | Stapply n | " + " | ".join(CORPORA) + " |"); md.append("|---|---|" + "---|" * len(CORPORA))
for role, label in FOCUS:
    a = asked.get(role); cells = []
    for cn in CORPORA:
        rows = compare(role, cn)
        if rows is None: cells.append("n/a" if not CORPORA[cn].get(role) else f"n={CORPORA[cn][role]['n']} (<30)"); continue
        s = summary(rows); res.setdefault(role, {})[cn] = dict(rows=rows, **s)
        cells.append(f"n={rows[0]['n']}; {s['agree']}/{s['skills']} overlap; |d|={s['mad']:.1f}pp; bias {s['bias']:+.1f}; rho={s['rho']:.2f}")
    md.append(f"| {label} (`{role}`) | {a['n'] if a else '-'} | " + " | ".join(cells) + " |")
for role, label in FOCUS:
    if role not in res: continue
    md.append(f"\n### {label}: `{role}` (Stapply n={asked[role]['n']})\n")
    cns = list(res[role]); md.append("| Skill | Stapply % [95% CI] | " + " | ".join(f"{c} % [CI] (k/n)" for c in cns) + " |"); md.append("|---|---|" + "---|" * len(cns))
    skills = list(asked[role]["skills"])
    for s in skills:
        cells = []; any_ = False
        for cn in cns:
            r = next((x for x in res[role][cn]["rows"] if x["skill"] == s), None)
            if not r: cells.append("-"); continue
            any_ = True; cells.append(f"{r['corpus']:.0f} [{100*r['lo']:.0f}-{100*r['hi']:.0f}] ({r['k']}/{r['n']}){'' if r['overlap'] else ' **x**'}")
        if not any_: continue
        r0 = next(x for cn in cns for x in res[role][cn]["rows"] if x["skill"] == s)
        md.append(f"| {s} | {r0['stapply']} [{100*r0['lo_s']:.0f}-{100*r0['hi_s']:.0f}] | " + " | ".join(cells) + " |")
    # degrees
    a = asked[role]; names = ["Bachelor's", "Master's", "PhD", "High school"]
    degrows = []
    for cn in cns:
        c = CORPORA[cn][role]
        if not c.get("deg"): continue
        vals = list(c["deg"].values())
        degrows.append(f"{cn}: " + ", ".join(f"{n} {100*v/c['n']:.0f}%" for n, v in zip(names, vals)))
    md.append(f"\nDegree named: Stapply bachelor's/master's/PhD/high school = {a['degrees']}; " + "; ".join(degrows))
json.dump(res, open(f"{OUT}/compare.json", "w"))
# Out-of-line flags: Stapply interval disjoint from the same-era LinkedIn 2026 interval (n>=100), and from the length-matched 2021/2024 corpora
md.append("\n## Flags: skills where Stapply's share is outside the 95% interval of an independent corpus\n\nSame-era check = li2026 (LinkedIn, Mar-Apr 2026, same time as the Stapply snapshot). Length-matched check = li2024_4to9k and tm2021_4to9k (descriptions 4,000-9,000 characters, so a corpus's shorter texts do not lower its shares). Only role lists where the corpus has >= 100 postings.\n")
md.append("| Role list | Skill | Stapply % (n) | li2026 % (n) | li2024_4to9k % (n) | tm2021_4to9k % (n) | Verdict |\n|---|---|---|---|---|---|---|")
verdicts = collections.Counter(); flagged = []
for role in asked:
    cells = {}
    for cn in ("li2026", "li2024_4to9k", "tm2021_4to9k"):
        if cn in CORPORA:
            r = compare(role, cn, 100)
            if r: cells[cn] = {x["skill"]: x for x in r}
    if "li2026" not in cells: continue
    for sk, x in cells["li2026"].items():
        others = [cells[c][sk] for c in ("li2024_4to9k", "tm2021_4to9k") if c in cells and sk in cells[c]]
        bad_now = not x["overlap"] and abs(x["corpus"] - x["stapply"]) >= 8
        bad_old = [o for o in others if not o["overlap"] and abs(o["corpus"] - o["stapply"]) >= 8]
        if bad_now:
            v = "Stapply high" if x["stapply"] > x["corpus"] else "Stapply low"
            if others and len(bad_old) == len(others): v += " (all length-matched corpora agree with li2026)"
            elif others and not bad_old: v += " (length-matched older corpora agree with Stapply: li2026 is the odd one)"
            flagged.append((role, sk, x, others, v)); verdicts[v.split(" (")[0]] += 1
flagged.sort(key=lambda f: -abs(f[2]["corpus"] - f[2]["stapply"]))
fmt = lambda o: f"{o['corpus']:.0f} ({o['n']})"
for role, sk, x, others, v in flagged[:60]:
    c = {o["n"]: o for o in others}
    md.append(f"| `{role}` | {sk} | {x['stapply']} ({x['n_s']}) | {fmt(x)} | " + " | ".join(next((fmt(o) for o in others if o is not None and o["n"] and cn_of[id(o)] == cn), "-") for cn in ("li2024_4to9k", "tm2021_4to9k")) + f" | {v} |") if False else None
md.append(f"\n{len(flagged)} flagged (role, skill) pairs of {sum(len(compare(r, 'li2026', 100) or []) for r in asked)} compared against li2026; verdict counts: {dict(verdicts)}.\n")
json.dump([dict(role=r, skill=s, stapply=x["stapply"], n_s=x["n_s"], li2026=x["corpus"], n=x["n"], verdict=v) for r, s, x, o, v in flagged], open(f"{OUT}/flags.json", "w"))
# Degrees, majors, citizenship and clearance for the focus roles
md.append("\n## Degrees, citizenship/export-control and clearance (share of postings naming it)\n\nStapply: asked.js `degrees` and `elig` (rounded integers). Corpus cells: % [95% Wilson] (n). A posting can name several degrees, so rows do not sum to 100.\n")
md.append("| Role list | Measure | Stapply % | " + " | ".join(c for c in CORPORA if c in ("li2026", "li2024", "li2024_4to9k", "tm2021_4to9k", "djinni")) + " |"); md.append("|---|---|---|" + "---|" * len([c for c in CORPORA if c in ("li2026", "li2024", "li2024_4to9k", "tm2021_4to9k", "djinni")]))
eligrows = {}
for role, label in FOCUS:
    a = asked.get(role)
    if not a: continue
    for mi, (mname, key, src) in enumerate([("bachelor's", "bachelor", "deg"), ("master's", "master", "deg"), ("PhD", "phd", "deg"), ("citizenship / export control", "citizenship", "elig"), ("clearance", "clearance", "elig")]):
        sv = a["degrees"][["bachelor", "master", "phd"].index(key)] if src == "deg" else a["elig"][["citizenship", "clearance"].index(key)]
        cells = []
        for cn in CORPORA:
            if cn not in ("li2026", "li2024", "li2024_4to9k", "tm2021_4to9k", "djinni"): continue
            c = CORPORA[cn].get(role)
            if not c or c["n"] < 30 or "extra" not in c: cells.append("-"); continue
            k = c["deg"][key] if src == "deg" else c["extra"][key]; lo, hi = wilson(k, c["n"]); cells.append(f"{100*k/c['n']:.0f} [{100*lo:.0f}-{100*hi:.0f}] ({c['n']})")
            eligrows[(role, key, cn)] = (100 * k / c["n"], c["n"])
        md.append(f"| {label} (`{role}`) | {mname} | {sv} | " + " | ".join(cells) + " |")
# Broad: every role present in both, aggregated per corpus
md.append("\n## Broad check: all role lists with >=50 corpus postings\n\n| Corpus | role lists compared | skill pairs | pairs with overlapping CI | mean abs diff (pp) | mean signed diff |\n|---|---|---|---|---|---|")
broad = {}
for cn in CORPORA:
    rl = 0; pairs = []; 
    for role in asked:
        rows = compare(role, cn, 50)
        if rows and len(rows) >= 3: rl += 1; pairs += rows
    if pairs: md.append(f"| {cn} | {rl} | {len(pairs)} | {sum(p['overlap'] for p in pairs)} ({100*sum(p['overlap'] for p in pairs)/len(pairs):.0f}%) | {statistics.mean(abs(p['corpus']-p['stapply']) for p in pairs):.1f} | {statistics.mean(p['corpus']-p['stapply'] for p in pairs):+.1f} |")
open(f"{OUT}/compare.md", "w").write("\n".join(md) + "\n"); print("\n".join(md[:30]))
