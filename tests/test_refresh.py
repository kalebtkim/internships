"""What a board's answer may and may not remove. python3 tests/test_refresh.py"""
import collections
import pathlib
import sys
import tempfile
import time

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "pipeline"))
import build
import check
import fresh

tmp = pathlib.Path(tempfile.mkdtemp())
(tmp / "work").mkdir()
build.ROOT, build.FACETS, build.POLLED = tmp, tmp / "work" / "facets.json", tmp / "work" / "polled.json"

WD, GH = "workday:acme.wd1.myworkdayjobs.com/jobs", "greenhouse:acme"


def row(k, board, **more):
    return {"k": k, "board": board, "src": board.split(":")[0], "co": "Acme", "url": f"https://x/{k}", "cc": "US", "post": build.NOW, **more}


def records():
    return {r["k"]: r for r in [row("wd-tagged", WD, live=1), row("wd-untagged", WD), row("wd-left", WD, live=1), row("gh-open", GH), row("gh-left", GH), row("other", "ashby:down", live=1)]}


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
assert recs["wd-left"].get("doubt") and not recs["wd-untagged"].get("doubt") and not recs["wd-tagged"].get("doubt")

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
print("all pass")
