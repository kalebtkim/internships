"""What a board's answer may and may not remove. python3 tests/test_refresh.py"""
import collections
import json
import pathlib
import sys
import tempfile
import time
import urllib.error

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "pipeline"))
import build
import check
import fresh

tmp = pathlib.Path(tempfile.mkdtemp())
(tmp / "work").mkdir()
build.ROOT, build.FACETS, build.POLLED = tmp, tmp / "work" / "facets.json", tmp / "work" / "polled.json"
build.FACETS_SEED = tmp / "seed.json"

WD, GH = "workday:acme.wd1.myworkdayjobs.com/jobs", "greenhouse:acme"
SEEDED = "workday:seeded.wd1.myworkdayjobs.com/jobs"
build.FACETS_SEED.write_text(json.dumps({SEEDED: ["workerSubType", "x", 1]}))


def row(k, board, **more):
    return {"k": k, "board": board, "src": board.split(":")[0], "co": "Acme", "t": "Intern", "cat": "", "url": f"https://x/{k}", "cc": "US", "post": build.NOW, **more}


def records():
    return {r["k"]: r for r in [row("wd-tagged", WD, live=1), row("wd-untagged", WD), row("wd-left", WD, live=1), row("gh-open", GH), row("gh-left", GH), row("other", "ashby:down", live=1)]}


# a platform that keeps refusing is left alone for the rest of the run, and the others carry on
def busy(ident, known):
    tries.append(ident)
    raise urllib.error.HTTPError(ident, 429, "Too Many Requests", {}, None)


tries = []
real = dict(fresh.READ)
fresh.READ.update(workday=busy, greenhouse=lambda ident, known: (set(), []))
got = fresh.poll([f"workday:{i}" for i in range(200)] + [f"greenhouse:{i}" for i in range(20)], set(), time.time() + 30)
assert fresh.REFUSALS <= len(tries) < fresh.REFUSALS + fresh.WORKERS["workday"], len(tries)
assert len(got) == 20
fresh.READ.update(real)

fresh.boards_from_lists = lambda: (collections.Counter({WD: 1, GH: 1, "ashby:down": 1}), {})
fresh.greenhouse_directory = lambda: {}
asked = []


def poll(boards, known, deadline):
    asked.append(list(boards))
    yield WD, {"wd-tagged"}, []
    yield GH, {"gh-open"}, []


fresh.poll = poll
recs = records()
build.refresh(recs, 1)
assert set(recs) == {"wd-tagged", "wd-untagged", "wd-left", "gh-open", "other"}, set(recs)   # only Greenhouse may close by silence
assert SEEDED in fresh.FACETS   # a new machine starts from the filters already known
assert recs["wd-left"].get("doubt") and not recs["wd-untagged"].get("doubt") and not recs["wd-tagged"].get("doubt")

# one board spelled two ways is asked once; the fast places go to boards hiring for the wanted roles, not the biggest
LOUD, CHIP, CHIP2 = "greenhouse:loud", "workday:chip.wd1.myworkdayjobs.com/Jobs", "workday:chip.wd1.myworkdayjobs.com/jobs"
fresh.FACETS[CHIP2] = ["workerSubType", "x", 1]
two = {r["k"]: r for r in [row(f"l{i}", LOUD, t="Pharmacy Intern") for i in range(9)] + [row(f"c{i}", CHIP if i % 2 else CHIP2, t="FPGA Intern") for i in range(4)] + [row("a", "greenhouse:aero", t="Avionics Intern")]}
kept = fresh.boards_from_lists, fresh.poll
fresh.boards_from_lists = lambda: (collections.Counter({LOUD: 5, CHIP: 1, CHIP2: 1, "greenhouse:aero": 1}), {CHIP: "Chip"})
fresh.poll = lambda boards, known, deadline: asked.append(list(boards)) or []
build.refresh(two, 1)
assert sorted(asked[-1]) == sorted([LOUD, CHIP2, "greenhouse:aero"]), asked[-1]
assert [w[2] for w in json.loads((tmp / "work" / "watch.json").read_text())][0] == "Chip"
assert [w[1] for w in json.loads((tmp / "work" / "watch.json").read_text())][1:] == ["aero", "loud"]
fresh.boards_from_lists, fresh.poll = kept
build.POLLED.write_text(json.dumps({WD: build.NOW, GH: build.NOW}))

# doubt is settled by the posting's own page; no answer settles nothing
for answer, kept, doubt in ((None, True, True), (True, True, False), (False, False, False)):
    r = {"wd-left": dict(recs["wd-left"])}
    check.is_open = lambda url, a=answer: a
    build.verify(r, 10, 1)
    assert ("wd-left" in r) == kept and bool(r.get("wd-left", {}).get("doubt")) == doubt, answer

# the board that did not answer goes first next time
build.refresh(recs, 1)
assert asked[-1][0] == "ashby:down", asked[-1]

# a remembered filter saves the lookup; an empty or refused one is looked up again
calls = []


def getj(url, data=None, **kw):
    calls.append(data)
    if data["appliedFacets"].get("workerSubType") == ["old"]:
        raise fresh.Gone(url)
    if data["appliedFacets"]:
        return {"total": 1, "jobPostings": [{"title": "Pharmacy Intern", "externalPath": "/job/a"}]}
    return {"total": 9, "jobPostings": [], "facets": [{"facetParameter": "workerSubType", "values": [{"id": "new", "descriptor": "Intern", "count": 1}]}]}


fresh.getj = getj
key = "workday:acme.wd1.myworkdayjobs.com/job/a"
for facet, n in ((["workerSubType", "new", 1], 1), (["workerSubType", "old", 1], 3), (None, 2)):
    calls.clear()
    fresh.FACETS[WD] = facet
    assert fresh.workday(WD.split(":", 1)[1], {key}) == ({key}, []) and len(calls) == n, (facet, len(calls))
    assert fresh.FACETS[WD][1] == "new"
# what the email alerts hear about: new, not old, and not from a company the watcher already asks
def fresh_row(k, co, seen=0, post=0, cc="US"):
    return {"k": k, "t": "Intern", "co": co, "loc": "", "cc": cc, "url": "u", "seen": build.NOW - seen, "post": post and build.NOW - post}


DAY = 86400
got = build.news([fresh_row("new", "Apple"), fresh_row("dated", "Apple", 60, DAY, ""), fresh_row("known", "Apple", 2 * DAY), fresh_row("stale", "Apple", 60, 9 * DAY), fresh_row("watched", "Nvidia Corp")], ["NVIDIA"])
assert [j["k"] for j in got] == ["new", "dated"] and got[0]["post"] == build.NOW and got[1]["cc"] == "US", got
crowd = build.news([fresh_row(f"x{i}", "Apple", 60, cc="DE") for i in range(4000)] + [fresh_row("us", "Apple", 60), fresh_row("newest", "Apple", 0, cc="DE")], [])
assert len(crowd) == 4000 and [j["k"] for j in crowd[:2]] == ["newest", "us"]
print("all pass")
