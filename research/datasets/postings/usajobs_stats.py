"""USAJOBS Historic JOA metadata (federal postings opened 2024-01-01..2026-12-24) for the series behind the reviewer's engineering/IT/data/finance/design roles.
Per series: announcements, share that require a security clearance, share open to students (Pathways internships) and to recent graduates, and clearance share within those paths.
Population: US federal civil service only (citizenship is a legal requirement for almost all). No duty or qualification text is in this API."""
import json, os, glob, collections
W = os.path.expanduser("~/internships/work/datasets/postings/misc/usajobs"); HERE = os.path.dirname(os.path.abspath(__file__))
NAME = {"2210": "IT management", "0801": "General engineering", "0810": "Civil engineering", "0830": "Mechanical engineering", "0850": "Electrical engineering", "0854": "Computer engineering", "0855": "Electronics engineering",
        "0861": "Aerospace engineering", "0896": "Industrial engineering", "1550": "Computer science", "1560": "Data science", "1515": "Operations research", "0510": "Accounting", "0560": "Budget analysis", "1035": "Public affairs", "1084": "Visual information",
        "1001": "General arts and information", "0828": "Construction analyst", "0819": "Environmental engineering", "0840": "Nuclear engineering", "0871": "Naval architecture", "1301": "General physical science", "1310": "Physics"}
md = ["# USAJOBS announcements by occupational series (2024-01-01 to 2026-12-24)\n", "| Series | announcements | named clearance (Secret or higher) | open to students | clearance among student-path | open to recent grads | internship-titled (intern/pathways/trainee) |", "|---|---|---|---|---|---|---|"]; out = {}
for f in sorted(glob.glob(f"{W}/series_*.jsonl")):
    s = os.path.basename(f)[7:11]; rows = [json.loads(l) for l in open(f) if l.strip()]
    if not rows: continue
    seen = {}
    for r in rows: seen[r["usajobsControlNumber"]] = r
    rows = list(seen.values()); n = len(rows)
    paths = lambda r: {h["hiringPath"].lower() for h in (r.get("hiringpaths") or [])}
    clr = lambda r: (r.get("securityClearance") or "").startswith(("Secret", "Top Secret", "Sensitive", "Confidential", "Q ", "L "))   # a named clearance level; "Other" (public trust, background check) is not counted
    stu = [r for r in rows if any("student" in p for p in paths(r))]; rg = [r for r in rows if any("recent graduate" in p for p in paths(r))]
    it = [r for r in rows if any(w in (r.get("positionTitle") or "").lower() for w in ("intern", "pathways", "trainee"))]
    pc = lambda k, d: f"{100*k/d:.0f}%" if d else "-"
    out[s] = dict(n=n, clearance=sum(map(clr, rows)), students=len(stu), students_clearance=sum(map(clr, stu)), recent_grads=len(rg), intern_titled=len(it))
    md.append(f"| {s} {NAME.get(s, '')} | {n:,} | {pc(out[s]['clearance'], n)} | {len(stu):,} ({pc(len(stu), n)}) | {pc(out[s]['students_clearance'], len(stu))} | {len(rg):,} ({pc(len(rg), n)}) | {len(it):,} |")
json.dump(out, open(f"{HERE}/out/usajobs.json", "w")); open(f"{HERE}/out/usajobs.md", "w").write("\n".join(md) + "\n"); print("\n".join(md))
