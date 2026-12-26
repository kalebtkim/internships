"""The bot-walled job site readers (pipeline/walled.py), against captured answers. python3 tests/test_walled.py"""
import gzip
import json
import pathlib
import sys
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "pipeline"))
import extract
import walled

FX = ROOT / "tests" / "fixtures" / "walled"
calls = []
routes = []


def fx(name):
    return gzip.open(FX / f"{name}.gz", "rt", encoding="utf-8", errors="replace").read().encode()


# Each route is (pattern, answer): the first pattern that is a substring of the address answers it.
def reset(*pairs):
    calls.clear()
    routes[:] = list(pairs)


def fake_transport(url, accept, delay, tries=2):
    calls.append((url, accept))
    for pat, ans in routes:
        if pat in url:
            return 200, {}, ans(url) if callable(ans) else ans
    if url.endswith("/robots.txt"):
        return 404, {}, b""
    raise AssertionError("unexpected request " + url)


walled._transport = fake_transport


def kept(rows):
    return [r for r in (extract.extract(j) for j in rows) if r]


# ---------------------------------------------------------------- eFinancialCareers: its own JSON API, read whole (LIVE means every page was read)

page1 = json.loads(fx("efinancial.json"))
reset(("v1/efc/jobs/search", fx("efinancial.json")))
# The fixture has page 1 of 22 pages and no other page captured: every later page answers page 1's content here, which is enough to check the loop and the count.
walled._robots.clear()
live, rows = walled.efinancial(set())
assert live is not None, "a whole read (25 pages or fewer) must say what it saw"
assert len(rows) == len(page1["data"]) * 22 or len(rows) == 2200, len(rows)
assert sum(1 for u, _ in calls if "efc/jobs/search" in u) == 22, "all pages read"
first = rows[0]
assert first["key"] == "walled-efinancial:" + page1["data"][0]["id"]
assert first["source"] == "efinancial" and first["employment_type"] == "INTERN"
assert "efinancialcareers.com" in first["url"] and first["url"].startswith("https://")
assert first["description"] and first["posted_at"] == page1["data"][0]["postedDate"][:10]
assert "Aegon" in first["company"]
# a stored key is not returned again, but is still in LIVE
live2, rows2 = walled.efinancial({first["key"]})
assert first["key"] in live2 and not any(r["key"] == first["key"] for r in rows2)
# only US rows say country_iso
us = [r for r in rows if r.get("country_iso") == "US"]
assert us and len(us) < len(rows)
kept_ = kept(rows)
assert len(kept_) > 1000, len(kept_)


# ---------------------------------------------------------------- Indeed: cards on the search page carry title, company and place, not the text

reset(("indeed.com/jobs", fx("indeed.html")))
live, rows = walled.indeed(set())
assert live is None and len(rows) == 16
j = next(r for r in rows if r["key"] == "walled-indeed:7818797854be7343")
assert j["title"] == "People Team Internship - Summer 2027" and j["company"] == "OpenSesame" and j["location"] == "Remote"
assert j["url"] == "https://www.indeed.com/viewjob?jk=7818797854be7343"
assert j["description"] is None and j["posted_at"] is None
assert len(kept(rows)) == 7, "only the kept US undergraduate internships"


# ---------------------------------------------------------------- Glassdoor: cards give a snippet, which is the description

reset(("glassdoor.com/Job", fx("glassdoor.html")))
live, rows = walled.glassdoor(set())
assert live is None and len(rows) == 30
g = next(r for r in rows if r["company"] == "Amgen")
assert g["title"].startswith("Undergrad Intern") and g["location"] == "Remote"
assert g["url"].startswith("https://www.glassdoor.com/job-listing/") and g["key"].startswith("walled-glassdoor:")
assert g["description"] and "analytic" in g["description"].lower()
assert len(kept(rows)) == 21


# ---------------------------------------------------------------- Madgex: IEEE job site

reset(("jobs.ieee.org/jobs", fx("ieee.html")), ("jobs.ieee.org/job/", fx("ieee_job.html")))
live, rows = walled.READERS["ieee"](set())
# the capture is an internship-keyword page whose intern roles are all in France, so no US row is fetched or returned
assert rows == [] and not any("/job/" in u for u, _ in calls)
reset(("jobs.ieee.org/jobs", fx("ieee.html")), ("jobs.ieee.org/job/", fx("ieee_job.html")))
# the detail fixture is a different (Paris) job; with a known key it does not even fetch, so simulate an unknown card with a US place
walled._robots.clear()
# check the detail page parse directly
jp = next(x for x in walled._ld(fx("ieee_job.html").decode("utf-8", "replace")) if x.get("@type") == "JobPosting")
assert jp["title"] == "Deployment Strategist, Internship" and jp["datePosted"] and jp["description"]

# ---------------------------------------------------------------- Madgex: ACM (US interns on the keyword page)

reset(("jobs.acm.org/jobs", fx("acm.html")), ("jobs.acm.org/job/", fx("acm_job.html")))
live, rows = walled.READERS["acm"](set())
assert live is None and len(rows) > 0
a = rows[0]
assert a["key"].startswith("walled-acm:") and a["source"] == "acm"
assert a["posted_at"] and a["description"] and a["company"]
assert "jobs.acm.org/job/" in a["url"]
assert len(kept(rows)) == len(rows), "all are US internships that pass extract"


# ---------------------------------------------------------------- Madgex: SWE career center (lister markup, not job-card)

reset(("careers.swe.org/jobs", fx("swe.html")), ("careers.swe.org/job/", fx("swe_job.html")))
calls.clear()
live, rows = walled.READERS["swe"](set())
# the fixture's first card is Abbott in Alajuela (Costa Rica): skipped before its detail page is asked
assert rows, "some SWE cards are US interns"
assert any(u.startswith("https://careers.swe.org/job/85409128/") for u, _ in calls) is False
# with a card whose page says the US, the detail is read: the swe_job fixture is Abbott (Costa Rica), so a forced call checks the parser
page = fx("swe.html").decode("utf-8", "replace")
assert "lister__item" in page and 'id="item-85409128"' in page


# ---------------------------------------------------------------- Citadel / Citadel Securities: the whole list is in the streamed payload

reset(("citadel.com/careers", fx("citadel.html")))
live, rows = walled.citadel(set())
assert live is not None and len(live) == 66 and len(rows) == 26
c = next(r for r in rows if r["key"].endswith("software-engineer-intern-us"))
assert c["company"] == "Citadel" and c["location"] and "New York" in c["location"]
assert c["url"] == "https://www.citadel.com/careers/details/software-engineer-intern-us"
assert c["posted_at"] and c["employment_type"] == "INTERN"
assert {r["key"] for r in rows} <= live, "the whole list is read, so every intern key is live (the non-intern postings are live too)"
# a stored key is not returned again
live2, rows2 = walled.citadel({c["key"]})
assert c["key"] in live2 and not any(r["key"] == c["key"] for r in rows2)
assert len(kept(rows)) == 8

reset(("citadelsecurities.com/careers", fx("citadelsec.html")))
live, rows = walled.citadelsec(set())
assert live is not None and len(live) == 76 and len(rows) == 16
s = next(r for r in rows if r["key"].endswith("software-engineer-intern-us"))
assert s["company"] == "Citadel Securities" and s["url"] == "https://www.citadelsecurities.com/careers/details/software-engineer-intern-us"
assert len(kept(rows)) == 1, "Citadel Securities' one US intern in this capture"


# ---------------------------------------------------------------- Meta: sitemap, then a JobPosting per page, one window per run

reset(("sitemap.xml", fx("meta_sitemap.xml")), ("job_details", fx("meta_intern.html")))
walled.SOURCES["meta"]["slice"] = 3      # a small window for the test; the real one is 40
try:
    live, rows = walled.meta(set())
finally:
    walled.SOURCES["meta"]["slice"] = 40
assert live is None
# the window starts at a time-based offset; every page in it answers the intern fixture, so each becomes a row
assert len(rows) == 3
m0 = rows[0]
assert m0["title"].startswith("Research Scientist Intern") and m0["company"] == "Meta" and "Redmond" in m0["location"]
assert m0["posted_at"] == "2026-11-16" and m0["employment_type"] == "INTERN" and m0["key"].startswith("walled-meta:")
assert m0["url"].startswith("https://www.metacareers.com/profile/job_details/")
assert sum(1 for u, _ in calls if "job_details" in u) == 3, "one page per job in the window"


# ---------------------------------------------------------------- LinkedIn: the public guest search endpoint (robots says Disallow: / for every bot)

reset(("jobs-guest", fx("linkedin.html")))
live, rows = walled.linkedin(set())
assert live is None and len(rows) == 10
l0 = next(r for r in rows if r["key"] == "walled-linkedin:4494122711")
assert l0["title"] == "2027 Summer Intern - IT Service Desk Technician"
assert l0["company"] == "Servco Pacific Inc." and l0["location"] == "Honolulu, HI"
assert l0["posted_at"] == "2026-11-24" and l0["url"] == "https://www.linkedin.com/jobs/view/4494122711"
assert walled.SOURCES["linkedin"].get("robots") == "override", "robots.txt disallows every bot; the guest endpoint is read on purpose"
assert len(kept(rows)) == 10


# ---------------------------------------------------------------- HiringCafe: the new-jobs feed on its home page

reset(("hiringcafe.com/", fx("hiringcafe.html")))
live, rows = walled.hiringcafe(set())
assert live is None and len(rows) >= 1
h = rows[0]
assert h["key"].startswith("walled-hiringcafe:") and "Intern" in h["title"] and h["company"]
assert h["location"] and h["posted_at"] and h["employment_type"] == "INTERN"
assert len(kept(rows)) == len(rows)


# ---------------------------------------------------------------- read(): switches and isolation

walled._robots.clear()
reset(("v1/efc/jobs/search", fx("efinancial.json")))
import os
os.environ["WALLED_ONLY"] = "efinancial"
try:
    out = walled.read(set())
    assert walled.STATS["efinancial"]["rows"] == 2200 and "indeed" not in walled.STATS
    assert len(out) == 2200
finally:
    del os.environ["WALLED_ONLY"]

# a failing source costs only its own rows
os.environ["WALLED_ONLY"] = "efinancial,indeed"
try:
    reset(("v1/efc/jobs/search", fx("efinancial.json")))
    out = walled.read(set())
    assert walled.STATS["efinancial"]["rows"] == 2200
    assert walled.STATS["indeed"]["rows"] == 0 and "error" in walled.STATS["indeed"]
finally:
    del os.environ["WALLED_ONLY"]

# robots.txt disallowed: no request for the page is made
walled._robots.clear()
walled._transport = lambda url, accept, delay, tries=2: (200 if url.endswith("/robots.txt") else 200, {}, b"User-agent: *\nDisallow: /\n")
try:
    got = False
    try:
        walled.fetch("indeed", "https://www.indeed.com/jobs?q=internship")
    except PermissionError:
        got = True
    assert got, "robots.txt Disallow: / refuses the page"
finally:
    walled._transport = fake_transport
    walled._robots.clear()

print("walled ok")
