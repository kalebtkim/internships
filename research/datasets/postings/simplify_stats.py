"""SimplifyJobs Summer20xx-Internships and New-Grad-Positions listing JSON (GitHub, community curated; each file = same 18,550 / 17,694 listings posted 2026-04-29..2026-12-25).
Degree lists are Simplify's own classification of the posting. Writes prep/simplify_intern.jsonl, simplify_newgrad.jsonl (role-mix via match.mjs) and out/simplify.md/json."""
import json, os, re, collections, math
W = os.path.expanduser("~/internships/work/datasets/postings"); HERE = os.path.dirname(os.path.abspath(__file__))
def wil(k, n, z=1.96):
    p = k / n; c = (p + z*z/(2*n)) / (1 + z*z/n); h = z * math.sqrt(p*(1-p)/n + z*z/(4*n*n)) / (1 + z*z/n); return f"{100*p:.0f}% [{100*(c-h):.0f}-{100*(c+h):.0f}]"
CAT = {"Software Engineering": "Software", "Data Science, AI & Machine Learning": "AI/ML/Data", "Product Management": "Product"}
md = ["# SimplifyJobs listings\n"]; out = {}
for name, f, intern in [("intern", "Summer2026-Internships.json", True), ("newgrad", "New-Grad-Positions.json", False)]:
    d = json.load(open(f"{W}/misc/simplify/{f}")); seen = {}
    for x in d: seen[(x["company_name"], x["title"])] = x      # one per company+title, like the other corpora
    d = list(seen.values())
    with open(f"{W}/prep/simplify_{name}.jsonl", "w") as o:
        for x in d: o.write(json.dumps({"co": re.sub("[^a-z0-9]", "", x["company_name"].lower()), "t": re.sub(r"\b\d{3,}\b", "", re.sub(r"[^a-z0-9+#/&]+", " ", x["title"].lower())).strip(), "intern": intern, "d": "x"}) + "\n")
    md.append(f"\n## {name}: {len(d):,} unique company+title listings ({len({x['company_name'] for x in d}):,} companies)\n")
    by = collections.defaultdict(list)
    for x in d: by[CAT.get(x["category"], x["category"])].append(x)
    md.append("| Category | listings | share | with a degree list | Bachelor's in list | Master's | PhD | only PhD or Master's+PhD (no Bachelor's) |\n|---|---|---|---|---|---|---|---|")
    out[name] = {}
    for c, xs in sorted(by.items(), key=lambda kv: -len(kv[1])):
        have = [x for x in xs if x.get("degrees")]; n = len(have)
        k = lambda deg: sum(deg in x["degrees"] for x in have)
        nob = sum("Bachelor's" not in x["degrees"] for x in have)
        md.append(f"| {c} | {len(xs):,} | {100*len(xs)/len(d):.1f}% | {n:,} ({100*n/len(xs):.0f}%) | {wil(k(chr(66)+'achelor'+chr(39)+'s'), n)} | {wil(k(chr(77)+'aster'+chr(39)+'s'), n)} | {wil(k('PhD'), n)} | {wil(nob, n)} |")
        out[name][c] = {"listings": len(xs), "with_degrees": n, "bachelors": k("Bachelor's"), "masters": k("Master's"), "phd": k("PhD")}
    sp = collections.Counter(x["sponsorship"] for x in d); md.append("\nSponsorship field: " + ", ".join(f"{k} {v}" for k, v in sp.most_common()) + " (almost all 'Other', so it cannot check the citizenship/export-control shares)")
json.dump(out, open(f"{HERE}/out/simplify.json", "w")); open(f"{HERE}/out/simplify.md", "w").write("\n".join(md) + "\n"); print("\n".join(md))
