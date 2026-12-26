"""What build.publish_stats writes for the /status page. python3 tests/test_stats.py"""
import json
import pathlib
import sys
import tempfile

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "pipeline"))
import build

tmp = pathlib.Path(tempfile.mkdtemp())
(tmp / "work").mkdir()
build.ROOT, build.DATA, build.RUNS = tmp, tmp / "out", tmp / "work" / "runs.json"
build.DATA.mkdir()
(tmp / "work" / "watch.json").write_text(json.dumps([["greenhouse", "a", "A"], ["greenhouse", "b", "B"], ["workday", "c/x", "C"]]))

H = 3600
def row(i, **more):
    return {"co": f"Co{i % 3}", "cat": "Software" if i % 2 else "Quant & trading", "st": ["TX"] if i % 4 else ["CA", "TX"], "src": "greenhouse" if i < 30 else "workday", "wp": "remote" if i % 5 == 0 else "",
            "hr": 25 if i % 2 else 0, "dl": "2027-01-01" if i % 3 == 0 else None, "post": build.NOW - H, "term": ["summer"] if i % 2 else [], "fl": ["visa_no"] if i % 10 == 0 else [], "gpa": 0,
            "seen": build.NOW - (H if i < 10 else 3 * 86400), "ok": build.NOW - (i % 10) * H, **more}

rows = [row(i) for i in range(40)]
build.STATS_RECORDS.update({str(i): {} for i in range(55)})
build.RUNSTAT.update(kinds={"greenhouse": {"boards": 2, "polled": 2, "ok": 1, "failed": 1, "late": 0, "new": 3, "closed": 1}, "workday": {"boards": 1, "polled": 1, "ok": 1, "failed": 0, "late": 0, "new": 2, "closed": 0}},
                     errors={"greenhouse HTTPError 500": 1}, verify={"asked": 10, "due": 20, "closed": 2})
build.publish_stats(rows, "fresh")
s = json.loads((build.DATA / "stats.json").read_text())

assert s["at"] == build.NOW and s["mode"] == "fresh"
i = s["index"]
assert (i["postings"], i["rows"], i["merged"]) == (55, 40, 15), i
assert i["new_24h"] == 10                                                 # only the first ten were seen in the last day
assert i["by_cat"] == {"Software": 20, "Quant & trading": 20}
assert i["by_state"]["TX"] == 40 and i["by_state"]["CA"] == 10            # a row with two states counts in both
assert i["by_src"] == {"greenhouse": 30, "workday": 10}
assert i["stated"]["pay"] == 0.5 and i["stated"]["gpa"] == 0 and i["stated"]["visa"] == 0.1
assert i["top_companies"][0] == ["Co0", 14]
# a platform's confirmation ages need at least 20 postings to be reported: workday has 10, so it is left out
assert set(i["confirmed"]) == {"greenhouse"} and 0 <= i["confirmed"]["greenhouse"]["median_h"] <= 9
assert s["poll"]["kinds"]["greenhouse"]["failed"] == 1 and s["poll"]["errors"] == {"greenhouse HTTPError 500": 1}
assert s["watch"] == {"total": 3, "by_kind": {"greenhouse": 2, "workday": 1}}
assert s["history"][-1]["new"] == 5 and s["history"][-1]["failed"] == 1 and s["verify"]["closed"] == 2

# the run history keeps 48 runs
for _ in range(60):
    build.publish_stats(rows, "fresh")
assert len(json.loads((build.DATA / "stats.json").read_text())["history"]) == 48

# an industry label, once hooked in, adds a breakdown
build.INDUSTRY = lambda co: "Quant & trading" if co == "Co0" else "Other"
build.publish_stats(rows, "full")
assert json.loads((build.DATA / "stats.json").read_text())["index"]["by_industry"] == {"Other": 26, "Quant & trading": 14}
print("all pass")
