"""The firm readers of list A (pipeline/firms_a.py), against captured answers. python3 tests/test_firms_a.py"""
import copy
import json
import os
import pathlib
import re
import sys
import urllib.error

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "pipeline"))
import extract
import firms_a
import niche

FX = ROOT / "tests" / "fixtures" / "firms"
calls, answers = [], {}


def fake_get(url, headers=None, delay=1.0, timeout=40, tries=3):
    calls.append(url)
    for rx, a in answers.items():
        if re.search(rx, url):
            if isinstance(a, Exception):
                raise a
            return a if isinstance(a, bytes) else json.dumps(a).encode()
    raise AssertionError("unexpected request " + url)


niche.get = fake_get
POSTINGS = json.loads((FX / "a_wolverine_postings.json").read_text())
ROBOTS = (FX / "a_wolverine_robots.txt").read_bytes()


def reset(postings=POSTINGS, robots=ROBOTS):
    calls.clear(), answers.clear(), niche._robots.clear()
    for k in ("FIRMS_ONLY", "FIRMS_OFF"):
        os.environ.pop(k, None)
    answers.update({"robots.txt": robots, "postings.json": postings})


# ---------------------------------------------------------------- Wolverine (Pinpoint list of careers.wolve.com)
reset()
rows = firms_a.read(set())
assert calls == ["https://careers.wolve.com/robots.txt", "https://careers.wolve.com/postings.json"], "robots.txt first, then one request for the whole list"
assert firms_a.STATS == {"wolverine": {"rows": 3}} and len(firms_a.LIVE["wolverine"]) == 3
floor = next(r for r in rows if r["title"] == "Entry-Level Floor Trader")
assert floor["key"] == "firm-wolverine:635185" and floor["source"] == "firm-wolverine" and floor["company"] == "Wolverine Trading"
assert floor["url"] == "https://careers.wolve.com/en/postings/31a7d5ae-564a-47de-98ee-11858b627e4d" and floor["location"] == "Chicago, IL"
assert floor["department"] == "Trading" and floor["workplace_type"] in ("onsite", "hybrid") and len(floor["description"]) > 200 and "<" in floor["description"]
assert not [r for r in rows if extract.extract(r)], "no internship among these: entry-level and new-grad roles are not internships"

rows2 = firms_a.read({"firm-wolverine:635185"})
assert len(rows2) == 2 and "firm-wolverine:635185" in firms_a.LIVE["wolverine"], "a stored key is not returned again but is still listed"

# a posting that names an internship is kept by extract (the live list has none in December, so this one is the real row with its title and type changed)
reset()
bumped = copy.deepcopy(POSTINGS)
bumped["data"][2].update(title="Quantitative Trading Intern - Summer 2027", employment_type="internship", employment_type_text="Internship")
answers["postings.json"] = bumped
rows = firms_a.read(set())
intern = next(r for r in rows if r["title"].startswith("Quantitative Trading Intern"))
assert intern["employment_type"] == "INTERN" and [extract.extract(r)["t"] for r in rows if extract.extract(r)] == [intern["title"]]
assert extract.extract(intern)["st"] == ["IL"] and extract.extract(intern)["cc"] == "US"

# robots.txt forbids the list: nothing is asked and the firm reports an error, not rows
reset(robots=b"User-agent: *\nDisallow: /postings.json\n")
assert firms_a.read(set()) == [] and "robots.txt" in firms_a.STATS["wolverine"]["error"] and not any("postings.json" in c for c in calls)
assert "wolverine" not in firms_a.LIVE, "a failed read closes nothing"

# a refused list (403 bot wall) costs only this firm
reset(postings=urllib.error.HTTPError("https://careers.wolve.com/postings.json", 403, "Forbidden", {}, None))
assert firms_a.read(set()) == [] and "403" in firms_a.STATS["wolverine"]["error"] and "wolverine" not in firms_a.LIVE

# switches
reset()
os.environ["FIRMS_OFF"] = "wolverine"
assert firms_a.read(set()) == [] and firms_a.STATS == {} and not calls
os.environ["FIRMS_OFF"], os.environ["FIRMS_ONLY"] = "", "wolverine"
assert len(firms_a.read(set())) == 3
os.environ.pop("FIRMS_ONLY")

# one failing firm does not stop another
firms_a.SOURCES["boom"] = {"label": "x", "url": "", "kind": "", "firm": "Boom", "enabled": True, "expected_rows": 0, "delay": 0}
firms_a.READERS["boom"] = lambda known: (_ for _ in ()).throw(ValueError("bad page"))
reset()
rows = firms_a.read(set())
assert len(rows) == 3 and firms_a.STATS["boom"] == {"rows": 0, "error": "ValueError: bad page"} and firms_a.STATS["wolverine"]["rows"] == 3
del firms_a.SOURCES["boom"], firms_a.READERS["boom"]

assert all(set(s) >= {"label", "url", "kind", "firm", "enabled", "expected_rows"} for s in firms_a.SOURCES.values())
print("ok")
