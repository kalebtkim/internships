"""O*NET 31.1 (CC BY 4.0) cross-check for the focus roles: (a) required education of incumbents (survey, RL scale) vs the degree shares in asked.js,
(b) O*NET 'Software Skills' workplace examples flagged Hot Technology / In Demand vs the skills asked.js lists, using the SAME skill patterns as the reviewer.
Writes out/onet_check.md. O*NET data: incumbent survey + analyst ratings, not postings; 'In Demand' flag is O*NET's own posting-derived flag."""
import csv, json, os, subprocess, collections
HERE = os.path.dirname(os.path.abspath(__file__)); D = os.path.expanduser("~/internships/work/datasets/postings/onet/db_31_1_text")
asked = json.load(open(f"{HERE}/out/asked.json"))["roles"]
ROLES = {"software": ["15-1252.00"], "embedded": ["15-1252.00", "17-2061.00"], "electrical": ["17-2071.00", "17-2072.00"], "mechanical": ["17-2141.00"], "ml": ["15-2051.00", "15-1221.00"],
         "analyst": ["15-2051.01"], "dataeng": ["15-1243.01", "15-1243.00"], "ai": ["15-2051.00", "15-1221.00"], "scientist": ["15-2051.00"], "aero": ["17-2011.00"], "civil": ["17-2051.00"]}
def rows(f):
    with open(f"{D}/{f}", encoding="utf-8") as fh: yield from csv.DictReader(fh, delimiter="\t")
cats = {r["Category"]: r["Category Description"] for r in rows("Education Categories.txt") if r["Element ID"] == "2.D.1"}
edu = collections.defaultdict(dict); n_edu = {}
for r in rows("Education.txt"):
    if r["Scale ID"] == "RL": edu[r["O*NET-SOC Code"]][int(r["Category"])] = float(r["Data Value"]); n_edu[r["O*NET-SOC Code"]] = int(r["N"])
title = {r["O*NET-SOC Code"]: r["Title"] for r in rows("Occupation Data.txt")}
zone = {r["O*NET-SOC Code"]: r["Job Zone"] for r in rows("Job Zones.txt")}
# skill patterns: dump the reviewer's regexes through node so they match exactly
js = "import {SKILLS} from '../../../site/reviewer/skills.js'; console.log(JSON.stringify(Object.entries(SKILLS).map(([k,v])=>[k,v?v.source:null,v?v.flags:null])))"
pat = json.loads(subprocess.run(["node", "--input-type=module", "-e", js], cwd=HERE, capture_output=True, text=True, check=True).stdout)
import re
def tojs(src, flags):
    # the patterns are JS; the lookbehinds/classes used are also valid in Python's re except possessive/unicode escapes
    return re.compile(src, re.I if flags and "i" in flags else 0)
comp = {}
for k, s, f in pat:
    if s:
        try: comp[k] = tojs(s, f)
        except re.error: pass
soft = collections.defaultdict(list)
for r in rows("Software Skills.txt"): soft[r["O*NET-SOC Code"]].append((r["Workplace Example"], r["Hot Technology"] == "Y", r["In Demand"] == "Y"))
md = ["# O*NET 31.1 cross-check\n", f"{len(comp)} of {len(pat)} reviewer skill patterns compiled in Python `re`; the rest are skipped in the O*NET skill match.\n"]
out = {}
for role, socs in ROLES.items():
    md.append(f"\n## {role}: " + ", ".join(f"{s} {title.get(s)} (Job Zone {zone.get(s)}, survey n={n_edu.get(s)})" for s in socs))
    for s in socs:
        e = edu.get(s, {}); tot = sum(e.values()) or 1
        md.append(f"- {s} required education (% of incumbents): " + ", ".join(f"{cats[str(k)].split(' (')[0]} {v:.0f}" for k, v in sorted(e.items()) if v >= 3) + f"  -> bachelor's {e.get(6, 0):.0f}%, master's {e.get(8, 0):.0f}%, doctoral+ {e.get(11, 0) + e.get(12, 0):.0f}%, bachelor's or higher {sum(v for k, v in e.items() if k >= 6):.0f}%")
    for lvl in ("intern", "job"):
        a = asked.get(f"{lvl}:{role}")
        if not a: continue
        md.append(f"- asked.js {lvl}:{role} (n={a['n']}) names bachelor's/master's/PhD/HS: {a['degrees']}")
    # skill overlap
    ex = {}
    for s in socs:
        for name, hot, dem in soft.get(s, []):
            for k, rx in comp.items():
                if rx.search(name): ex.setdefault(k, [False, False]); ex[k][0] |= hot; ex[k][1] |= dem
    for lvl in ("job", "intern"):
        a = asked.get(f"{lvl}:{role}")
        if not a: continue
        sk = a["skills"]; tools = [k for k in sk if k in comp]
        hit = [k for k in tools if k in ex]; hot = [k for k in tools if k in ex and ex[k][0]]; dem = [k for k in tools if k in ex and ex[k][1]]
        md.append(f"- {lvl}:{role}: of {len(sk)} listed skills, {len(tools)} have a skill pattern; {len(hit)} appear as O*NET workplace software examples for these SOCs ({', '.join(hit)}); {len(hot)} flagged Hot Technology; {len(dem)} In Demand ({', '.join(dem)}).")
        miss = sorted([k for k, v in ex.items() if v[1] and k not in sk], key=lambda k: k)
        md.append(f"  O*NET 'In Demand' software that asked.js does NOT list for {lvl}:{role}: {', '.join(miss) or '-'}")
        out[f"{lvl}:{role}"] = dict(listed=len(sk), software_like=len(tools), in_onet=hit, hot=hot, in_demand=dem, onet_in_demand_not_listed=miss)
json.dump(out, open(f"{HERE}/out/onet_check.json", "w")); open(f"{HERE}/out/onet_check.md", "w").write("\n".join(md) + "\n"); print("\n".join(md)[:6000])
