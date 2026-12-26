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
build.ROOT, build.FACETS, build.POLLED, build.REJECTED = tmp, tmp / "work" / "facets.json", tmp / "work" / "polled.json", tmp / "work" / "rejected.json"
build.FACETS_SEED = tmp / "seed.json"

real_read_niche, build.read_niche = build.read_niche, lambda records, rejected: (0, 0)   # the community lists are read over the network: tested below with a stand-in
real_seeds = build.seeds.boards_from_seeds
build.seeds.boards_from_seeds = lambda path=None: (collections.Counter(), {})            # the real seed list is large: tested below with a small one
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

fresh.boards_from_lists = lambda lists=None: (collections.Counter(), {}) if lists else (collections.Counter({WD: 1, GH: 1, "ashby:down": 1}), {})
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
fresh.boards_from_lists = lambda lists=None: (collections.Counter(), {}) if lists else (collections.Counter({LOUD: 5, CHIP: 1, CHIP2: 1, "greenhouse:aero": 1}), {CHIP: "Chip"})
fresh.poll = lambda boards, known, deadline: asked.append(list(boards)) or []
build.refresh(two, 1)
assert sorted(asked[-1]) == sorted([LOUD, CHIP2, "greenhouse:aero"]), asked[-1]
assert [w[2] for w in json.loads((tmp / "work" / "watch.json").read_text())][0] == "Chip"
assert [w[1] for w in json.loads((tmp / "work" / "watch.json").read_text())][1:] == ["aero", "loud"]
# the wider list may spell a board the way no record does; it is still named by the spelling the list used
WIDE, WIDE2 = "workday:wide.wd1.myworkdayjobs.com/Jobs", "workday:wide.wd1.myworkdayjobs.com/jobs"
fresh.boards_from_lists = lambda lists=None: (collections.Counter({WIDE2: 1}), {WIDE2: "Wide"}) if lists else (collections.Counter(), {})
build.refresh({"w": row("w", WIDE)}, 1)
fresh.boards_from_lists, fresh.poll = kept
build.POLLED.write_text(json.dumps({WD: build.NOW, GH: build.NOW}))

# doubt is settled by the posting's own page; no answer settles nothing
for answer, kept, doubt in ((None, True, True), (True, True, False), (False, False, False)):
    r = {"wd-left": dict(recs["wd-left"])}
    check.look = lambda url, a=answer: (a, None)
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

# a Workday board says how old each posting is, which dates the ones that came without a date
listed = {"/job/nine": "Posted 9 Days Ago", "/job/now": "Posted Today", "/job/day": "Posted Yesterday", "/job/old": "Posted 30+ Days Ago", "/job/has": "Posted Today", "/job/mum": None}
fresh.getj = lambda url, data=None, **kw: {"total": len(listed), "jobPostings": [{"title": "Pharmacy Intern", "externalPath": p, "postedOn": on} for p, on in listed.items()]}
fresh.AGES.clear()
wd = {k: row(k, WD, post=None, seen=build.NOW) for k in ("workday:acme.wd1.myworkdayjobs.com" + p for p in listed)}
named = {k.rsplit("/", 1)[1]: r for k, r in wd.items()}
named["has"]["post"] = 86400
fresh.poll = lambda boards, known, deadline: [(WD, *fresh.workday(WD.split(":", 1)[1], known))]
build.refresh(wd, 1)
today = (build.NOW - 8 * 3600) // 86400 * 86400
assert {n: r["post"] for n, r in named.items()} == {"nine": today - 9 * 86400, "now": today, "day": today - 86400, "old": None, "has": 86400, "mum": None}
assert named["old"]["seen"] == today - 30 * 86400 and named["mum"]["seen"] == build.NOW
# what the email alerts hear about: new, not old, and not from a company the watcher already asks
def fresh_row(k, co, seen=0, post=0):
    return {"k": k, "t": "Intern", "co": co, "loc": "", "url": "u", "seen": build.NOW - seen, "post": post and build.NOW - post}


DAY = 86400
got = build.news([fresh_row("new", "Apple"), fresh_row("dated", "Apple", 60, DAY), fresh_row("known", "Apple", 2 * DAY), fresh_row("stale", "Apple", 60, 9 * DAY), fresh_row("watched", "Nvidia Corp")], ["NVIDIA"])
assert [j["k"] for j in got] == ["new", "dated"] and not got[0]["post"], got
crowd = build.news([fresh_row(f"x{i}", "Apple", 60) for i in range(4000)] + [fresh_row("newest", "Apple", 0)], [])
assert len(crowd) == 4000 and crowd[0]["k"] == "newest"

# when a posting's own page says it was posted
DEC14 = 1797206400
for page, want in (
    ('<meta itemprop="datePosted" content="Mon Dec 14 08:00:00 UTC 2026">', DEC14),
    ('{"@type":"JobPosting","datePosted":"2026-12-14"}', DEC14),
    ('{"datePosted":"2026-12-14 00:00:00"}', DEC14),
    (r'\"datePosted\":\"2026-12-14\" ... "datePosted":"2026-12-14T09:30:00+01:00"', DEC14 + 8 * 3600 + 1800),
    ("<b>Posted Date</b> <i>12/14/2026</i>", DEC14),
    ("<b>Date:</b><i> Monday, December 14, 2026 </i>", DEC14),
    ("<p>Date 1</p><p>Advertised: 14-Dec-2026</p>", DEC14),
    ("<b>Date de publication</b><i>14/12/2026</i>", DEC14),
    ("<b>Posted Date</b><i>09/06/2026</i>", None),                                  # June or September
    ("<b>Start Date</b><i>12/14/2026</i><p>Posted to the Dec 14, 2026 team</p>", None),
    ('"datePosted":"2026-12-14" "datePosted":"2026-11-02"', None),                  # other jobs on the page
    ('"datePosted":"soon" "datePosted":"2026-13-40"', None),
):
    assert check.posted(page) == want, (page, check.posted(page))

# a date only ever moves back, but the hour of the same day is kept
assert build.earliest(None, 5) == 5 and build.earliest(5, None) == 5 and build.earliest(None, None) is None
assert build.earliest(DEC14, DEC14 + 9 * DAY) == DEC14 == build.earliest(DEC14 + 9 * DAY, DEC14)
assert build.earliest(DEC14, DEC14 + 3600) == DEC14 + 3600 and build.earliest(DEC14 + 3600, DEC14 + DAY) == DEC14 + 3600

# a posting without a date is asked about even when its board just listed it, and not again until it is due
NINE = build.NOW - 9 * DAY
asks = []
for answer, post, ask in (((True, NINE), NINE, None), ((True, None), None, 7), ((None, None), None, 1), ((True, build.NOW + DAY), None, 7)):
    check.look = lambda url, a=answer: asks.append(url) or a
    r = {"a": row("a", WD, post=None, seen=build.NOW, live=build.NOW)}
    build.verify(r, 10, 1)
    assert r["a"]["post"] == post and r["a"].get("ask") == (ask and build.NOW + ask * DAY), (answer, r)
    n = len(asks)
    build.verify(r, 10, 1)
    assert len(asks) == n, answer


# the date a row shows: the employer's, not a copy's, and never later than when it was first seen
def shown(*rows):
    base = {"st": [], "loc": "", "dl": None, "lv": [1], "ug": 0, "why": "", "term": [], "seen": build.NOW}
    out = build.group({r["k"]: {**base, **r} for r in rows})
    assert len(out) == 1, out
    return out[0]["post"]


own, copy = lambda **m: row("own", GH, **m), lambda **m: row("copy", "phenom:x", url="https://x/copy", **m)
assert shown(own(post=NINE), copy(post=build.NOW)) == NINE
assert shown(own(post=None), copy(post=NINE)) == NINE
assert shown(own(post=None)) is None
assert shown(own(post=build.NOW, seen=NINE)) == NINE
# SmartRecruiters: the board says who is an intern, a record already made stays open while it is listed, and a long board closes nothing
SR = "smartrecruiters:acme"
listing = [{"id": "1", "name": "Software Developer", "typeOfEmployment": {"id": "intern"}}, {"id": "2", "name": "Marketing Intern", "typeOfEmployment": {"id": "part-time"}},
           {"id": "3", "name": "Senior Engineer", "typeOfEmployment": {"id": "permanent"}}, {"id": "4", "name": "Analyst", "typeOfEmployment": {"id": "permanent"}},
           {"id": "5", "name": "Intern Program Manager", "typeOfEmployment": {"id": "intern"}}]


def sr_getj(url, data=None, **kw):
    if "/postings?" in url:
        offset = int(url.split("offset=")[1])
        return {"totalFound": len(listing), "content": listing[offset:offset + 100]}
    return {"name": "Software Developer", "company": {"name": "Acme"}, "releasedDate": "2026-12-23T18:10:28.576Z", "postingUrl": "https://jobs.smartrecruiters.com/acme/1-x",
            "location": {"fullLocation": "Austin, TX, United States", "country": "us", "remote": False, "hybrid": True}, "function": {"label": "Engineering"}, "typeOfEmployment": {"id": "intern"},
            "jobAd": {"sections": {"jobDescription": {"title": "Role", "text": "<p>Build things</p>"}, "companyDescription": {"title": "Us", "text": "ignored"}}}}


fresh.getj = sr_getj
live, new = fresh.smartrecruiters("acme", {"smartrecruiters:4"})
assert live == {"smartrecruiters:1", "smartrecruiters:2", "smartrecruiters:4"}, live
job = {j["key"]: j for j in new}
assert set(job) == {"smartrecruiters:1", "smartrecruiters:2"} and job["smartrecruiters:1"]["employment_type"] == "INTERN", job
assert job["smartrecruiters:1"]["country_iso"] == "US" and job["smartrecruiters:1"]["workplace_type"] == "hybrid" and "ignored" not in job["smartrecruiters:1"]["description"]
assert fresh.smartrecruiters("acme", set(), pages=1, max_new=0)[0] == {"smartrecruiters:1", "smartrecruiters:2"}   # all of it fit
listing += [{"id": str(n), "name": "Clerk", "typeOfEmployment": {"id": "permanent"}} for n in range(10, 110)]
assert fresh.smartrecruiters("acme", set(), pages=1)[0] is None                                                       # it did not
for src, url, board in (("smartrecruiters", "https://jobs.smartrecruiters.com/Aumovio/744000168796919-intern?oga=true", "smartrecruiters:Aumovio"),
                        ("smartrecruiters", "https://jobs.smartrecruiters.com/oneclick-ui/company/Acme/publication/1", ""), ("smartrecruiters", "https://example.com/1", "")):
    assert fresh.board_of(src, url) == board, url
# the Cloudflare watcher reads SmartRecruiters, Lever and BambooHR too, so even a board with one qualifying posting goes on its list; a platform it cannot read does not
BH, LV, NOPE = "bamboohr:acme", "lever:acme", "jazzhr:acme"
fresh.boards_from_lists = lambda lists=None: (collections.Counter(), {}) if lists else (collections.Counter({SR: 1}), {SR: "Acme"})
fresh.poll = lambda boards, known, deadline: []
build.refresh({"s": row("s", SR), "b": row("b", BH), "l": row("l", LV), "n": row("n", NOPE)}, 1)
listed = {f"{w[0]}:{w[1]}" for w in json.loads((tmp / "work" / "watch.json").read_text())}
assert {SR, BH, LV} <= listed and NOPE not in listed, listed
# BambooHR: the list says what is an intern, the opening's page says where and when
assert fresh.board_of("bamboohr", "https://Acme-Co.bamboohr.com/careers/47") == "bamboohr:acme-co" and fresh.board_of("bamboohr", "https://example.com/careers/1") == ""
def bamboo_getj(url, data=None, **kw):
    if url.endswith("/careers/list"):
        return {"result": [{"id": "1", "jobOpeningName": "Summer Internship", "employmentStatusLabel": "Full-Time"}, {"id": "2", "jobOpeningName": "Cashier", "employmentStatusLabel": "Intern"},
                           {"id": "3", "jobOpeningName": "Manager", "employmentStatusLabel": "Full-Time"}, {"id": "4", "jobOpeningName": "Data Intern", "employmentStatusLabel": "Part-Time"}]}
    return {"result": {"jobOpening": {"jobOpeningName": "Summer Internship", "location": {"city": "Austin", "state": "Texas", "addressCountry": "United States"}, "datePosted": "2026-12-01",
                                      "description": "<p>Help.</p>", "jobOpeningShareUrl": "https://acme.bamboohr.com/careers/1", "employmentStatusLabel": "Full-Time"}}}


fresh.getj = bamboo_getj
live, new = fresh.bamboohr("acme", {"bamboohr:acme.bamboohr.com:4"})
assert live == {f"bamboohr:acme.bamboohr.com:{i}" for i in "124"} and [j["key"] for j in new] == ["bamboohr:acme.bamboohr.com:1", "bamboohr:acme.bamboohr.com:2"], (live, new)
assert new[0]["location"] == "Austin, Texas, United States" and new[0]["posted_at"] == "2026-12-01" and build.extract.extract({**new[0], "company": "Acme"})

# only US postings: a posting abroad costs no request for its page, and SmartRecruiters is asked for the US alone
pages = []
fresh.get = lambda url, *a, **k: json.dumps({"jobs": [{"id": i, "title": "Software Intern", "location": {"name": loc}, "absolute_url": f"u{i}"} for i, loc in ((1, "Berlin, Germany"), (2, "Austin, TX"), (3, "Remote"))]}).encode()
fresh.getj = lambda url, *a, **k: pages.append(url) or {"content": "", "departments": []}
live, new = fresh.greenhouse("acme", set())
assert live == {"greenhouse:1", "greenhouse:2", "greenhouse:3"} and [j["key"] for j in new] == ["greenhouse:2", "greenhouse:3"] and len(pages) == 2, (live, pages)
asked_urls = []
fresh.getj = lambda url, data=None, **kw: asked_urls.append(url) or sr_getj(url, data, **kw)
fresh.smartrecruiters("acme", set(), pages=1, max_new=0)
assert asked_urls and all("country=us" in u for u in asked_urls), asked_urls
# what was read and did not qualify is not read again
seen_known = []


def reject_poll(boards, known, deadline):
    seen_known.append(set(known))
    yield GH, None, ([{"key": "greenhouse:9", "source": "greenhouse", "title": "Software Intern", "location": "Berlin, Germany", "description": "x", "url": "u"}] if len(seen_known) == 1 else [])


fresh.boards_from_lists = lambda lists=None: (collections.Counter(), {}) if lists else (collections.Counter({GH: 1}), {GH: "Acme"})
fresh.poll = reject_poll
build.refresh({}, 1)
build.refresh({}, 1)
assert "greenhouse:9" not in seen_known[0] and "greenhouse:9" in seen_known[1], seen_known

# community lists: their rows are added and closed by their own list only, they rank below the employer's own board, and they point at boards we did not know
build.read_niche = real_read_niche
(tmp / "work" / "niche_at.txt").unlink(missing_ok=True)


def listed(key, board_url, title="Software Intern"):
    return {"key": key, "source": "coawp", "title": title, "company": "Acme", "location": "Austin, TX", "description": "x", "url": board_url}


stored = {}
ROWS = [listed("niche-coawp:1", "https://boards.greenhouse.io/newco/jobs/5"), listed("niche-coawp:2", "https://example.com/careers/2"), listed("niche-coawp:3", "https://example.com/careers/3", "Plumber")]
# like the real reader: only what the list still has, and only keys not already stored
build.niche.read = lambda known: [j for j in ROWS if j["key"] in build.niche.LIVE.get("coawp", ()) and j["key"] not in known]
for _mod in (build.firms_a, build.firms_b, build.walled):      # the other source modules: no network in this test
    _mod.read = lambda known: []
build.niche.LIVE.clear(); build.niche.LIVE["coawp"] = {"niche-coawp:1", "niche-coawp:2", "niche-coawp:3"}
build.niche.STATS.clear()
rejected = {}
assert build.read_niche(stored, rejected) == (2, 0) and set(stored) == {"niche-coawp:1", "niche-coawp:2"} and "niche-coawp:3" in rejected, (stored, rejected)
assert stored["niche-coawp:1"]["src"] == "coawp" and stored["niche-coawp:1"]["live"] == build.NOW and not stored["niche-coawp:1"]["board"]
assert build.RANK["coawp"] > build.RANK["greenhouse"]
assert build.read_niche(stored, rejected) == (0, 0)          # read again within the hour: nothing is asked
(tmp / "work" / "niche_at.txt").unlink()
build.niche.LIVE["coawp"] = {"niche-coawp:2"}                  # the list dropped posting 1, so only its own source closes it
stored["greenhouse:other"] = row("greenhouse:other", GH)
assert build.read_niche(stored, rejected) == (0, 1) and set(stored) == {"niche-coawp:2", "greenhouse:other"}, set(stored)
(tmp / "work" / "niche_at.txt").unlink()
build.niche.LIVE.clear()                                        # a source that failed this time has no list: nothing is closed
assert build.read_niche(stored, rejected)[1] == 0 and "niche-coawp:2" in stored
# an address in a list names a board the index may not know yet
assert build.board_from_any_url("https://boards.greenhouse.io/newco/jobs/5") == "greenhouse:newco" and build.board_from_any_url("https://example.com/careers/2") == ""
fresh.boards_from_lists = lambda lists=None: (collections.Counter(), {}) if lists else (collections.Counter(), {})
fresh.poll = lambda boards, known, deadline: asked.append(list(boards)) or []
build.read_niche = lambda records, rejected: (0, 0)
# a board with no postings of its own takes its turn in one hour of six, so the clock is set to that hour
import hashlib
real_now, build.NOW = build.NOW, 3600 * (int(hashlib.md5(b"greenhouse:newco").hexdigest(), 16) % 6)
discovered = build.extract.extract(listed("niche-coawp:9", "https://boards.greenhouse.io/newco/jobs/5"))
build.refresh({discovered["k"]: discovered}, 1)
build.NOW = real_now
assert asked[-1] == ["greenhouse:newco"], asked[-1]

# Workday is asked about at most WORKDAY_PER_RUN boards a run, the ones that hold postings first; other platforms are not held back
many = {f"workday:w{i}.wd1.myworkdayjobs.com/s": 1 for i in range(build.WORKDAY_PER_RUN + 60)}
with_posts = list(many)[-5:]                                                          # the last five in list order, which would otherwise be last in the queue
fresh.boards_from_lists = lambda lists=None: (collections.Counter(), {}) if lists else (collections.Counter({**many, "greenhouse:gh1": 1}), {})
recs_wd = {f"p{i}": row(f"p{i}", b) for i, b in enumerate(with_posts)}
build.refresh(recs_wd, 1)
ask = asked[-1]
assert sum(b.startswith("workday:") for b in ask) == build.WORKDAY_PER_RUN and "greenhouse:gh1" in ask, (len(ask),)
assert all(b in ask for b in with_posts), "boards holding postings are asked first"
fresh.boards_from_lists = lambda lists=None: (collections.Counter(), {})

# validated seed boards: a quant board (weight 3) is asked every run; a plain one waits its turn in the rotation but is still watched live
import hashlib
QUANT, PLAIN = "greenhouse:qshop", "greenhouse:plain"
build.seeds.boards_from_seeds = lambda path=None: (collections.Counter({QUANT: 3, PLAIN: 1}), {QUANT: "Q Shop", PLAIN: "Plain Co"})
off_turn = (int(hashlib.md5(PLAIN.encode()).hexdigest(), 16) % 6 + 1) % 6          # an hour in which PLAIN's turn does not come
build.NOW = 3600 * off_turn
build.refresh({}, 1)
build.NOW = real_now
assert asked[-1] == [QUANT], asked[-1]
watch_list = {w[0] + ":" + w[1]: w[2] for w in json.loads((tmp / "work" / "watch.json").read_text())}
assert watch_list[QUANT] == "Q Shop" and watch_list[PLAIN] == "Plain Co", watch_list
assert watch_list and list(watch_list)[0] == QUANT                                    # the heavier board is read first
build.seeds.boards_from_seeds = real_seeds
print("all pass")
