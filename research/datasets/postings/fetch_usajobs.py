"""USAJOBS Historic JOA API (open, no key; needs a non-default User-Agent). Metadata only (no duties/qualification text): title, series (jobcategories), hiring paths,
clearance, appointment type, agency. Series relevant to the reviewer's roles, announcements opened 2024-01-01..2026-12-24."""
import json, os, time, urllib.request
D = os.path.expanduser("~/internships/work/datasets/postings/misc/usajobs"); UA = "internship-index research (kaleb@kalebkim.dev)"
SERIES = "2210 0801 0810 0830 0850 0854 0855 0861 0896 1550 1560 1515 0510 0560 1035 1084 1001 0828 0819 0840 0871 1301 1310".split()
def get(url):
    for t in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=120) as r: return json.load(r)
        except Exception: time.sleep(5 * (t + 1))
    raise SystemExit(f"failed {url}")
for s in SERIES:
    out = f"{D}/series_{s}.jsonl"
    if os.path.exists(out): continue
    rows = []; url = f"https://data.usajobs.gov/api/historicjoa?StartPositionOpenDate=2024-01-01&EndPositionOpenDate=2026-12-24&PositionSeries={s}"
    while url:
        j = get(url); rows += j["data"]; nxt = (j.get("paging") or {}).get("next"); url = "https://data.usajobs.gov" + nxt if nxt and j["data"] else None; time.sleep(0.3)
    open(out, "w").write("\n".join(json.dumps(r) for r in rows)); print(s, len(rows), flush=True)
