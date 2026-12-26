"""The niche sources (pipeline/niche.py), against captured answers. python3 tests/test_niche.py"""
import json
import os
import pathlib
import re
import sys
import urllib.error

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "pipeline"))
import extract
import niche

FX = ROOT / "tests" / "fixtures" / "niche"
calls, answers, headers_seen = [], {}, []


def fx(name):
    return (FX / name).read_bytes()


def fake_get(url, headers=None, delay=1.0, timeout=40, tries=3):
    calls.append(url)
    headers_seen.append(headers)
    for rx, a in answers.items():
        if re.search(rx, url):
            a = a(url) if callable(a) else a
            if isinstance(a, Exception):
                raise a
            return a if isinstance(a, bytes) else json.dumps(a).encode()
    if url.endswith("/robots.txt"):
        raise urllib.error.HTTPError(url, 404, "Not Found", {}, None)
    raise AssertionError("unexpected request " + url)


niche.get = fake_get


def reset(**a):
    calls.clear(), headers_seen.clear(), answers.clear(), niche._robots.clear()
    answers.update(a)


def kept(rows):
    return [r for r in (extract.extract(j) for j in rows) if r]


# ---------------------------------------------------------------- JSON lists
reset(**{"coawp-com": fx("coawp.json")})
live, rows = niche.coawp(set())
assert len(live) == 4 and len(rows) == 4, "the student job is not an internship; the rest are"
assert all(r["key"].startswith("niche-coawp:") and r["source"] == "coawp" and r["employment_type"] == "INTERN" for r in rows)
assert not any("Student" in r["title"] for r in rows)
astranis = next(r for r in rows if r["company"] == "Astranis")
assert astranis["url"].startswith("https://") and astranis["posted_at"] and astranis["location"] == "San Francisco, CA"
assert "electrical engineering" in next(r for r in rows if r["title"] == "Electronic Systems, Intern")["description"]
live2, rows2 = niche.coawp({astranis["key"]})
assert len(rows2) == 3 and astranis["key"] in live2, "a stored key is not returned again but is still live"
assert len(kept(rows)) == 4, "US engineering internships pass extract"

reset(**{"ApplyGuy": fx("applyguy.json")})
live, rows = niche.applyguy(set())
assert len(rows) == 2, "a row without the employer's link points to ApplyGuy's own page and is skipped"
assert all("applyguy.ai" not in r["url"] for r in rows)

reset(**{"kevin-2023-code": fx("kevin.json")})
live, rows = niche.kevin(set())
assert len(rows) == 3, "rows without applyUrl point to TrueInterview's page and are skipped"
assert all("trueinterview" not in r["url"] for r in rows)
us = [r for r in rows if r.get("country_iso") == "US"]
assert len(us) == 2 and any(r is not None for r in kept(us))
assert len(kept(rows)) == 2, "the row abroad is dropped by extract"

# ---------------------------------------------------------------- markdown lists
reset(**{"quant-scraper": fx("quantscraper.md")})
live, rows = niche.quantscraper(set())
titles = {r["title"] for r in rows}
assert "Quantitative Researcher, New Grad" not in titles, "graduate roles are not read"
assert len(titles) == 5
assert {r["company"] for r in rows if "Quantitative Trading - Intern (Europe)" == r["title"]} == {"Citadel Securities"}, "↳ is the company above"
five = next(r for r in rows if r["company"] == "Five Rings")
assert five["url"] == "https://job-boards.greenhouse.io/fiveringsllc/jobs/5139668008" and five["location"] == "New York" and five["department"] == "Trading — internships"
point = next(r for r in rows if r["company"] == "Point72")
assert point["url"] == "https://boards.greenhouse.io/point72/jobs/8932943002?gh_jid=8932943002", "tracking parameters go, the job id stays"
assert all("quant-scraper.com" not in r["url"] for r in rows)
got = {r["t"] for r in kept(rows)}
assert "Summer Intern 2027 - Quantitative Trader" in got and "Rates Trading - Intern (Europe)" not in got, "Europe is dropped by extract"

reset(**{"speedyapply|2027-SWE": fx("speedyapply.md"), "2027-AI-College": fx("speedyapply.md")})
live, rows = niche.speedyapply(set())
assert {r["company"] for r in rows} == {"Uber", "NVIDIA"}, "only the USA internships section: not the international table, not the new grad one"
uber = next(r for r in rows if r["company"] == "Uber")
assert uber["url"] == "https://www.uber.com/global/en/careers/list/306243", "the Posting link, not the company's home page"
assert uber["description"] == "Pay: $67/hr." and uber["department"] == "FAANG+"
assert len(live) == 2, "the two files are the same text here, so their rows are one"

reset(**{"jobbie-bot": fx("jobbie.md")})
live, rows = niche.jobbie(set())
assert len(rows) == 2 and all("getajob.now" not in r["url"] for r in rows)
inv = next(r for r in rows if r["company"] == "Invenergy")
assert inv["title"] == "Intern, Electrical Engineering (Thermal)" and inv["description"] == "Pay: $22 – $27/hr." and inv["posted_at"] == "2026-12-25"
assert [r["t"] for r in kept(rows)] == ["Intern, Electrical Engineering (Thermal)"], "a remote role with nothing that says US is dropped by extract"

# ---------------------------------------------------------------- OpenHardwareJobs
reset(**{"openhardwarejobs.com/students": fx("ohj-students.html"), "openhardwarejobs.com/jobs/analog-devices": fx("ohj-job.html")})
live, rows = niche.openhardware(set())
assert len(live) == 2, "the junior role (Early Career) is not an internship; the other two are"
assert len(rows) == 1, "only the US internship's page is read: a place abroad costs no request"
pages = [c for c in calls if "/jobs/" in c]
assert pages == ["https://openhardwarejobs.com/jobs/analog-devices-design-verification-engineer-intern-3306d6"]
r = rows[0]
assert r["key"] == "niche-openhardware:analog-devices-design-verification-engineer-intern-3306d6" and r["url"] == "https://job-boards.greenhouse.io/verkada/jobs/5326620007", "the employer's apply link"
assert r["location"] == "Durham, USA" and r["posted_at"] == "2026-12-18" and "<" in r["description"]
assert kept(rows), "extract keeps it"
reset(**{"openhardwarejobs.com/students": fx("ohj-students.html")})
live, rows = niche.openhardware({"niche-openhardware:analog-devices-design-verification-engineer-intern-3306d6"})
assert rows == [] and not [c for c in calls if "/jobs/" in c], "a stored posting's page is not read again"

# ---------------------------------------------------------------- Hacker News
reset(**{"search_by_date": fx("hn-stories.json"), "story_50716606": fx("hn-comments.json"), "story_50338728": {"nbPages": 1, "hits": []}})
live, rows = niche.hn(set())
assert live is None, "only comments that mention interns are read, so nothing may be closed"
by = {r["key"]: r for r in rows}
assert set(by) == {"niche-hn:50725947", "niche-hn:50723980"}, "a reply (another parent) and a post whose header names no internship role are not postings"
r = by["niche-hn:50723980"]
assert r["company"] == "Robo OI" and r["title"].endswith("Intern") and r["location"] == "San Francisco, CA" and r["posted_at"].startswith("2026-12")
assert len(kept([r])) == 1 and not kept([by["niche-hn:50725947"]]), "London is not in the US"
assert [re.search(r"story_(\d+)", c).group(1) for c in calls if "search?" in c] == ["50716606", "50338728"], "the Who is hiring threads only, not Who wants to be hired"

# ---------------------------------------------------------------- USAJOBS
os.environ.pop("USAJOBS_KEY", None)
reset()
assert niche.usajobs(set()) == (None, []) and not calls, "without a key nothing is asked"
assert not niche.SOURCES["usajobs"]["enabled"] or os.environ.get("USAJOBS_KEY")
os.environ["USAJOBS_KEY"], os.environ["USAJOBS_EMAIL"] = "k", "me@example.com"
reset(**{"data.usajobs.gov": fx("usajobs.json")})
live, rows = niche.usajobs(set())
assert headers_seen[0]["Authorization-Key"] == "k" and headers_seen[0]["User-Agent"] == "me@example.com" and "HiringPath=student" in calls[0]
assert len(rows) == 2 and live == {"niche-usajobs:800000001", "niche-usajobs:800000002"}
a = rows[0]
assert a["company"].startswith("National Aeronautics") and a["country_iso"] == "US" and a["salary_min"] == 36000.0 and a["application_deadline"] == "2027-01-31" and a["posted_at"] == "2026-12-10"
assert a["url"].endswith("RESTAPI") and "avionics" in a["description"]
assert [x["t"] for x in kept(rows)] == ["Student Trainee (Computer Engineering)"], "the one in Berlin is dropped"
del os.environ["USAJOBS_KEY"]

# ---------------------------------------------------------------- read(): switches, failures, de-duplication
reset(**{"coawp-com": fx("coawp.json"), "ApplyGuy": fx("applyguy.json"), "kevin-2023-code": fx("kevin.json")})
os.environ["NICHE_ONLY"] = "coawp,applyguy,kevin"
rows = niche.read(set())
assert niche.enabled() == ["coawp", "applyguy", "kevin"]
assert {r["source"] for r in rows} == {"coawp", "applyguy", "kevin"} and all(r["key"].startswith("niche-" + r["source"] + ":") for r in rows)
assert len({r["url"] for r in rows}) == len(rows)
assert set(niche.LIVE) == {"coawp", "applyguy", "kevin"} and niche.STATS["coawp"]["rows"] == 4
os.environ["NICHE_OFF"] = "kevin"
assert niche.enabled() == ["coawp", "applyguy"]
reset(**{"coawp-com": fx("coawp.json"), "ApplyGuy": urllib.error.HTTPError("u", 500, "boom", {}, None)})
rows = niche.read(set())
assert {r["source"] for r in rows} == {"coawp"} and "error" in niche.STATS["applyguy"] and niche.STATS["coawp"]["rows"] == 4, "one source failing costs only its own rows"
assert "applyguy" not in niche.LIVE, "a source that failed closes nothing"
del os.environ["NICHE_ONLY"], os.environ["NICHE_OFF"]

# the same apply link from two sources is one row
reset(**{"jobbie-bot": fx("jobbie.md"), "ApplyGuy": {"jobs": [{"id": "x", "company": "ConnectPrep", "title": "Data Analyst Internship", "location": "Remote", "posted": "2026-12-25",
                                                                  "listingUrl": "https://apply.workable.com/connectprep/j/620BFD5091"}]}})
os.environ["NICHE_ONLY"] = "applyguy,jobbie"
rows = niche.read(set())
assert len([r for r in rows if "620BFD5091" in r["url"]]) == 1 and niche.STATS["jobbie"]["rows"] == 1
del os.environ["NICHE_ONLY"]

# ---------------------------------------------------------------- robots.txt and pacing
reset(**{"robots.txt": b"User-agent: *\nDisallow: /jobs/\n"})
try:
    niche.fetch("openhardware", "https://openhardwarejobs.com/jobs/x")
    raise SystemExit("robots.txt disallowed /jobs/")
except PermissionError:
    pass
assert not [c for c in calls if "/jobs/x" in c]
reset(**{"robots.txt": b"User-agent: *\nDisallow: /jobs/\n", "students": b"ok"})
assert niche.fetch("openhardware", "https://openhardwarejobs.com/students") == b"ok", "an allowed path is read"
reset(**{"robots.txt": urllib.error.HTTPError("u", 403, "no", {}, None), "students": b"ok"})
try:
    niche.fetch("openhardware", "https://openhardwarejobs.com/students")
    raise SystemExit("a robots.txt that is refused means nothing is asked")
except PermissionError:
    pass
reset(**{"robots.txt": urllib.error.HTTPError("u", 403, "no", {}, None), "data.usajobs.gov": b"ok"})
assert niche.fetch("usajobs", "https://data.usajobs.gov/api/search") == b"ok", "a keyed API is asked under its API terms, not by robots.txt"

clock = [100.0]
slept = []
real = niche.time.monotonic, niche.time.sleep
niche.time.monotonic, niche.time.sleep = lambda: clock[0], lambda s: (slept.append(round(s, 3)), clock.__setitem__(0, clock[0] + s))
niche._last.clear()
for _ in range(3):
    niche.pace("h.example", 1.0)
niche.pace("other.example", 1.0)
niche.time.monotonic, niche.time.sleep = real
assert slept == [1.0, 1.0], "one second between requests to a host, none between hosts"

print("niche ok")
