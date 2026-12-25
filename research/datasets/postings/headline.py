"""Builds out/headline.md: the focus-role agreement tables for REPORT.md from out/compare.json, plus HN, HeadcountLabs and group-level flag rates."""
import json, os, math, collections, statistics
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = f"{HERE}/out"
res = json.load(open(f"{OUT}/compare.json")); asked = json.load(open(f"{OUT}/asked.json"))["roles"]; flags = json.load(open(f"{OUT}/flags.json"))
COLS = ["li2026", "li2026_4to9k", "li2024_4to9k", "tm2021_4to9k", "li2024ai", "datajobs2023", "li2024skills"]
FOCUS = [("intern:software", "Software engineering intern"), ("job:software", "Software engineer"), ("intern:ml", "ML intern"), ("job:ml", "ML engineer"), ("intern:analyst", "Data analyst intern"), ("job:analyst", "Data analyst"),
         ("intern:dataeng", "Data engineer intern"), ("job:dataeng", "Data engineer"), ("intern:embedded", "Embedded intern"), ("job:embedded", "Embedded"), ("intern:electrical", "Electrical intern"), ("job:electrical", "Electrical"),
         ("intern:mechanical", "Mechanical intern"), ("job:mechanical", "Mechanical"), ("intern:ai", "AI intern"), ("job:ai", "AI engineer")]
md = ["### H1. Headline: how many of Stapply's listed skills have a 95% interval that overlaps an independent corpus's\n", "Cell = `n postings; skills whose intervals overlap / skills compared; mean |difference| (pp); mean signed difference (corpus minus Stapply)`. `-` = fewer than 30 postings.\n",
      "| Role list (Stapply n) | " + " | ".join(COLS) + " |", "|---|" + "---|" * len(COLS)]
for role, label in FOCUS:
    cells = []
    for c in COLS:
        r = res.get(role, {}).get(c)
        cells.append("-" if not r else f"{r['rows'][0]['n']}; {r['agree']}/{r['skills']}; {r['mad']:.1f}; {r['bias']:+.1f}")
    md.append(f"| {label} `{role}` ({asked[role]['n']}) | " + " | ".join(cells) + " |")
md.append("\n### H2. Skill-by-skill for the named roles (top 12 skills Stapply lists)\n\nCells: % [95% Wilson] (k/n). **x** = intervals do not overlap Stapply's. Corpus columns: li2026 = LinkedIn Mar-Apr 2026 prose; li2024 4-9k and tm2021 4-9k = LinkedIn Dec 2023-Jan 2024 and Dice/CareerBuilder/Monster Sep 2021, restricted to descriptions of 4,000-9,000 characters; datajobs = Google Jobs 2023 skill lists (all US postings of the title, skill-less postings kept in the denominator).\n")
def cell(rows, skill):
    r = next((x for x in rows if x["skill"] == skill), None)
    return "-" if not r else f"{r['corpus']:.0f} [{100*r['lo']:.0f}-{100*r['hi']:.0f}] ({r['k']}/{r['n']}){'' if r['overlap'] else ' **x**'}"
for role, label in FOCUS:
    if role.split(":")[1] not in ("software", "ml", "embedded", "electrical", "mechanical", "analyst", "dataeng"): continue
    use = [c for c in ("li2026", "li2024_4to9k", "tm2021_4to9k", "li2024ai", "datajobs2023") if c in res.get(role, {})]
    if not use: continue
    a = asked[role]; md.append(f"\n**{label}** (`{role}`, Stapply n={a['n']}, {a['employers']} employers)\n"); md.append("| Skill | Stapply % [95%] | " + " | ".join(use) + " |"); md.append("|---|---|" + "---|" * len(use))
    for s in list(a["skills"])[:12]:
        any_ = next((x for c in use for x in res[role][c]["rows"] if x["skill"] == s), None)
        if not any_: continue
        md.append(f"| {s} | {a['skills'][s]} [{100*any_['lo_s']:.0f}-{100*any_['hi_s']:.0f}] | " + " | ".join(cell(res[role][c]["rows"], s) for c in use) + " |")
# group-level flag rate
cmp_counts = collections.Counter()
for role, v in res.items():
    pass
grp = collections.Counter(asked[f["role"]]["group"] for f in flags)
md.append("\n### H3. Flag counts by role group (pairs where Stapply is >= 8 pp off AND the intervals vs li2026 do not overlap; role lists with >= 100 li2026 postings)\n")
md.append("| Group | flagged (role, skill) pairs |\n|---|---|\n" + "\n".join(f"| {g} | {n} |" for g, n in grp.most_common()))
tech = [f for f in flags if asked[f["role"]]["group"] in ("Software", "Hardware", "Engineering", "Data and AI")]
md.append("\nTech/engineering flags, largest gaps first (Stapply minus li2026, pp):\n\n| Role list | Skill | Stapply % (n) | li2026 % (n) | gap | Verdict |\n|---|---|---|---|---|---|")
for f in sorted(tech, key=lambda f: -abs(f["li2026"] - f["stapply"]))[:40]:
    md.append(f"| `{f['role']}` | {f['skill']} | {f['stapply']} ({f['n_s']}) | {f['li2026']:.0f} ({f['n']}) | {f['stapply']-f['li2026']:+.0f} | {f['verdict']} |")
# HN
hn = json.load(open(f"{OUT}/hn_jobads.json")); ks = ["Python", "JavaScript", "TypeScript", "Java", "C++", "C#", "Rust", "Go", "SQL", "React", "AWS", "Kubernetes", "Machine learning", "Large language models", "intern", "new grad", "remote"]
md.append("\n### H4. Hacker News 'Ask HN: Who is hiring?' (top-level job ads, % of ads naming the skill; same patterns as asked.js)\n\n| Year | ads | " + " | ".join(ks) + " |\n|---|---|" + "---|" * len(ks))
for y in sorted(hn):
    if hn[y]["n"] < 500: continue
    md.append(f"| {y} | {hn[y]['n']:,} | " + " | ".join(f"{round(100*hn[y]['hit'].get(k, 0)/hn[y]['n'])}" for k in ks) + " |")
# Headcount role mix
hc = json.load(open(f"{OUT}/headcount.json")); sm = json.load(open(f"{OUT}/simplify_intern.json"))
md.append("\n### H5. Internship role mix: independent title-only corpora vs Stapply's internship lists\n\nHC = HeadcountLabs US internship/co-op postings (snapshot 2026-10-19; title matched by the same `rolesFor`, <= 3 per employer); Simplify = SimplifyJobs summer-internship listings; Stapply n = postings behind the intern list (cap 3,000; employers cap 3/role/employer, so n is not directly a share). Order = HC n.\n")
md.append("| Role | HC n | HC employers | Simplify n | Simplify employers | Stapply n | Stapply employers |\n|---|---|---|---|---|---|---|")
rows = []
for key, c in hc["count"].items():
    lv, rid = key.split(":")
    if lv != "intern": continue
    rows.append((c["n"], rid, c["n"], hc["employers"].get(key), sm["count"].get(key, {}).get("n"), sm["employers"].get(key), asked.get(key, {}).get("n"), asked.get(key, {}).get("employers")))
for n, rid, hn_, he, sn, se, an, ae in sorted(rows, reverse=True)[:22]:
    md.append(f"| {asked.get('intern:'+rid, {}).get('name', rid)} (`{rid}`) | {hn_} | {he} | {sn or '-'} | {se or '-'} | {an or '-'} | {ae or '-'} |")
open(f"{OUT}/headline.md", "w").write("\n".join(md) + "\n"); print("\n".join(md)[:9000])
