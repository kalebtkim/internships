"""How much of an independent list of internships is in ours. python3 research/coverage/simplify_coverage.py [path to a SimplifyJobs listings.json]

Takes SimplifyJobs' active US listings open to bachelor's students (their own `degrees` field, as ours drops graduate-only roles) and asks whether each is in the published list
(by address, by the job id in it, or by company and title with the season and year taken out). Says how much of it is found, split by whether the board is one the watcher reads
live (`watch.json`) and, for the rest, by platform. It is a floor: Simplify keeps some postings that have closed, merged duplicates (one row for the same title in two places)
can hide, and the match is by text. On 26 Dec 2026: 70% found overall, 86% on boards watched live, 58% elsewhere; iCIMS 6%, Meta's own site 11%.
No data is needed beforehand: the published list and the watch list are fetched from this repo's "data" release.
"""
import collections, json, re, sys, urllib.request
from urllib.parse import urlparse

DATA = "https://github.com/kalebtkim/internships/releases/download/data/"
SIMPLIFY = "https://raw.githubusercontent.com/SimplifyJobs/Summer2027-Internships/dev/.github/scripts/listings.json"
UA = {"User-Agent": "internship-index/1.0 (+https://github.com/kalebtkim/internships)"}


def fetch(url):
    return json.load(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120))


meta = fetch(DATA + "meta.json")
us = fetch(DATA + f"us-{meta['stamp']}.json")
watch = fetch(DATA + "watch.json")
argv = sys.argv[1:]
out_path = None
if "--json" in argv:      # python3 simplify_coverage.py --json out/coverage.json: also write the result, with the last 90 days, for the /status page
    i = argv.index("--json")
    out_path = argv[i + 1]
    del argv[i:i + 2]
simplify = json.load(open(argv[0])) if argv else fetch(SIMPLIFY)
companies = meta["vocab"]["co"]

nrm = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())


def tkey(s):
    s = re.sub(r"\(.*?\)", "", s.lower())
    s = re.sub(r"\b(summer|fall|winter|spring|autumn)\b|\b20\d\d\b|\binternship\b|\bintern\b|\bco-?op\b|\bprogram\b|\bundergraduate\b|\bstudent\b", "", s)
    return " ".join(re.sub(r"[^a-z0-9]+", " ", s).split())


def ukey(u):
    p = urlparse(u)
    return p.netloc.lower().replace("www.", "") + p.path.rstrip("/").lower()


def jid(u):
    xs = re.findall(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d{5,}", u.lower())
    return xs[-1] if xs else None


ours_url = {ukey(u) for u in us["url"]}
ours_id = {jid(u) for u in us["url"] if jid(u)}
ours_ct = {(nrm(companies[c]), tkey(t)) for c, t in zip(us["co"], us["t"])}


def in_scope(x):
    abroad = all(re.search(r"Canada|, (ON|BC|QC|AB)\b|UK|India|Germany|China|Singapore", l) for l in x["locations"])
    us_place = any(re.search(r", [A-Z]{2}\b|Remote|United States|USA|^US$", l) for l in x["locations"])
    return x.get("active") and x.get("is_visible", True) and bool(x["locations"]) and us_place and not abroad and (not x.get("degrees") or "Bachelor's" in x["degrees"])


def found(x):
    u = x["url"]
    return ukey(u) in ours_url or bool(jid(u) and jid(u) in ours_id) or (nrm(x["company_name"]), tkey(x["title"])) in ours_ct


def board(u):
    p = urlparse(u)
    h, parts = p.netloc.lower(), [s for s in p.path.split("/") if s]
    first = parts[0].lower() if parts else ""
    if "myworkdayjobs" in h or "myworkdaysite" in h:
        return "workday", h.split(".")[0]
    if "greenhouse" in h:
        return "greenhouse", first
    if "ashbyhq" in h:
        return "ashby", first
    if h.endswith("lever.co"):
        return "lever", first
    if "smartrecruiters" in h:
        return "smartrecruiters", first
    if "bamboohr" in h:
        return "bamboohr", h.split(".")[0]
    return None


idents = [(w[0], w[1].lower()) for w in watch]


def watched(x):
    b = board(x["url"])
    return b is not None and any(k == b[0] and (n == b[1] or n.split("/")[0] == b[1] or b[1] in n) for k, n in idents)


rows = [(found(x), x) for x in simplify if in_scope(x)]
n, f = len(rows), sum(r[0] for r in rows)
print(f"{n} active US listings open to bachelor's students; {f} found = {100 * f / n:.0f}%")
for label, part in (("on a board the watcher reads live", [r for r in rows if watched(r[1])]), ("everywhere else", [r for r in rows if not watched(r[1])])):
    print(f"  {label}: {len(part)}, found {100 * sum(r[0] for r in part) / max(1, len(part)):.0f}%")
by = collections.defaultdict(lambda: [0, 0])
PLATFORMS = ("icims", "oraclecloud", "metacareers", "ultipro", "avature", "workable", "applytojob", "adp", "jibeapply", "taleo", "successfactors", "dayforce", "eightfold", "phenom", "bytedance", "amazon", "jobvite", "paylocity", "brassring", "paycomonline")
for ok, x in rows:
    if watched(x):
        continue
    k = next((p for p in PLATFORMS if p in urlparse(x["url"]).netloc.lower() or p in x["url"].lower()), "other")
    by[k][0] += 1
    by[k][1] += ok
print("not watched live, by platform (listings, found):")
for k, (a, b) in sorted(by.items(), key=lambda kv: -kv[1][0])[:14]:
    print(f"  {k:14}{a:5}  {100 * b / a:3.0f}%")

if out_path:
    import datetime
    share = lambda part: {"n": len(part), "found": sum(r[0] for r in part), "pct": round(100 * sum(r[0] for r in part) / max(1, len(part)), 1)}
    today = datetime.date.today().isoformat()
    try:
        history = [h for h in fetch(DATA + "coverage.json").get("history", []) if h[0] != today]
    except Exception:
        history = []       # the first run, or the release is unreachable
    history = (history + [[today, share(rows)["pct"]]])[-90:]
    result = {"date": today, "overall": share(rows), "watched": share([r for r in rows if watched(r[1])]), "elsewhere": share([r for r in rows if not watched(r[1])]),
              "platforms": sorted(({"platform": k, "n": a, "found": b, "pct": round(100 * b / a, 1)} for k, (a, b) in by.items() if a >= 5), key=lambda p: p["found"] - p["n"]),
              "history": history}
    with open(out_path, "w") as f:
        json.dump(result, f, separators=(",", ":"))
