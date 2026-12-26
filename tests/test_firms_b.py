"""The quant-firm readers of batch B (pipeline/firms_b.py), against captured answers. python3 tests/test_firms_b.py"""
import json
import os
import pathlib
import re
import sys
import urllib.error

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "pipeline"))
import extract
import firms_b
import niche

FX = ROOT / "tests" / "fixtures" / "firms"
calls, answers = [], {}


def fx(name):
    return (FX / name).read_bytes()


def fake_get(url, headers=None, delay=1.0, timeout=40, tries=3):
    calls.append(url)
    for rx, a in answers.items():
        if re.search(rx, url):
            if isinstance(a, Exception):
                raise a
            return a
    if url.endswith("/robots.txt"):
        raise urllib.error.HTTPError(url, 404, "Not Found", {}, None)
    raise AssertionError("unexpected request " + url)


niche.get = fake_get


def reset(**a):
    calls.clear(), answers.clear(), firms_b._robots.clear()
    answers.update(a)


def kept(rows):
    return [r for r in (extract.extract(j) for j in rows) if r]


# ---------------------------------------------------------------- robots.txt: longest match, wildcards, a platform that closes everything but its API
reset(**{"/robots.txt": b"User-agent: *\nDisallow: /\nAllow: /$\nAllow: /api/apply\nAllow: /careers\n"})
assert firms_b.allowed("https://x.example/api/apply/v2/jobs?domain=a.com"), "Allow /api/apply is longer than Disallow /"
assert firms_b.allowed("https://x.example/careers/job/1") and not firms_b.allowed("https://x.example/admin")
reset(**{"/robots.txt": b"User-agent: *\nDisallow: /careers/*qtvc=\nAllow: /careers\nDisallow: *?*=*$\n"})
assert firms_b.allowed("https://x.example/careers/Job/1") and not firms_b.allowed("https://x.example/careers/Job/1?qtvc=3")
assert not firms_b.allowed("https://x.example/p?a=b"), "a wildcard rule that ends in $ matches a query"
reset(**{"/robots.txt": b"User-agent: googlebot\nDisallow: /\n\nUser-agent: internship-index\nDisallow: /private\n"})
assert firms_b.allowed("https://x.example/jobs") and not firms_b.allowed("https://x.example/private/a"), "a group naming us is used instead of googlebot's"
reset(**{"/robots.txt": urllib.error.HTTPError("u", 403, "no", {}, None)})
assert not firms_b.allowed("https://x.example/jobs"), "a robots.txt that is refused means nothing is asked"

# ---------------------------------------------------------------- D. E. Shaw
reset(**{"deshaw.com/careers$": fx("b_deshaw.html")})
live, rows = firms_b.deshaw(set())
assert calls == ["https://www.deshaw.com/robots.txt", "https://www.deshaw.com/careers"], "one page holds the whole list, descriptions included"
assert len(rows) == len(live) == 6, "2 internships + 4 regular jobs; the staff-only `internalJobs` entry is not read"
assert "firm-deshaw:6156" not in live
qr = next(r for r in rows if r["title"] == "Quantitative Researcher Intern (New York) – Summer 2027")
assert qr["key"] == "firm-deshaw:5890" and qr["source"] == "firm-deshaw" and qr["company"] == "D. E. Shaw" and qr["employment_type"] == "INTERN"
assert qr["url"] == "https://www.deshaw.com/careers/Quantitative-Researcher-Intern-New-York-Summer-2027-5890" and qr["location"] == "New York, NY"
assert "12-week program" in qr["description"] and "$25,000" in qr["description"] and qr["department"] == "Quantitative Strategies"
assert next(r for r in rows if r["key"] == "firm-deshaw:9266")["location"] == "London, United Kingdom"
assert "employment_type" not in next(r for r in rows if r["key"] == "firm-deshaw:9266")
good = kept(rows)
assert [r["k"] for r in good] == ["firm-deshaw:5890"], "the Ph.D. internship is graduate-only, the full-time jobs and the London job are not US internships"
live2, rows2 = firms_b.deshaw({"firm-deshaw:5890"})
assert len(rows2) == 5 and "firm-deshaw:5890" in live2, "a stored key is not returned again but is still live"

# ---------------------------------------------------------------- Renaissance Technologies
reset(**{"rentec.com/Careers.action\\?jobs=true$": fx("b_renaissance_list.html"), "selectedPosition=researchEngineer": fx("b_renaissance_job.html"),
         "selectedPosition=": b"<html>no JSON-LD here</html>"})
live, rows = firms_b.renaissance(set())
assert len(rows) == 3 and live == {"firm-renaissance:dataProgrammer", "firm-renaissance:researchEngineer", "firm-renaissance:systemsEngineerJrNy"}
re_ = next(r for r in rows if r["key"] == "firm-renaissance:researchEngineer")
assert re_["title"] == "Research Engineer" and re_["location"] == "East Setauket, NY" and re_["company"] == "Renaissance Technologies"
assert re_["url"] == "https://www.rentec.com/Careers.action?jobs=true&selectedPosition=researchEngineer" and re_["posted_at"] == "2026-12-23"
assert "design and build new software" in re_["description"]
assert next(r for r in rows if r["key"].endswith("dataProgrammer"))["description"] is None, "a page without JSON-LD still gives the row"
assert kept(rows) == [], "no internship is listed"
calls.clear()
live2, rows2 = firms_b.renaissance({"firm-renaissance:researchEngineer", "firm-renaissance:dataProgrammer"})
assert len(rows2) == 1 and len(live2) == 3
assert sum("selectedPosition=" in c for c in calls) == 1, "a detail page is asked only for a key that is not stored"
reset(**{"rentec.com/Careers.action": b"<html>moved</html>"})
try:
    firms_b.renaissance(set())
    raise SystemExit("a list page without a single job card is an error, not an empty list")
except ValueError:
    pass

# ---------------------------------------------------------------- Capula (Workable widget)
reset(**{"widget/accounts/capula-investment-management-ltd": fx("b_capula.json")})
live, rows = firms_b.capula(set())
assert len(live) == len(rows) == 3, "a job listed once per location is one job"
pe = next(r for r in rows if r["title"] == "Production Engineer")
assert pe["location"] == "London, United Kingdom; New York, New York, United States" and pe["url"] == "https://apply.workable.com/j/A5A4E29AC9"
intern = next(r for r in rows if r["title"] == "2027 Technology Internship")
assert intern["employment_type"] == "INTERN" and intern["posted_at"] == "2026-10-12" and intern["location"] == "London, United Kingdom"
assert kept(rows) == [], "the only internship is in London"

# ---------------------------------------------------------------- the whole read: switches, one failing firm costs only its own rows
reset(**{"deshaw.com/careers$": fx("b_deshaw.html"), "rentec.com": urllib.error.HTTPError("u", 500, "boom", {}, None), "widget/accounts": fx("b_capula.json")})
rows = firms_b.read(set())
assert firms_b.STATS["firm-renaissance"]["rows"] == 0 and "error" in firms_b.STATS["firm-renaissance"]
assert "firm-renaissance" not in firms_b.LIVE, "a source that failed has no live list, so nothing stored is closed"
assert firms_b.STATS["firm-deshaw"] == {"rows": 6} and firms_b.STATS["firm-capula"] == {"rows": 3} and len(rows) == 9
assert set(firms_b.LIVE) == {"firm-deshaw", "firm-capula"}
os.environ["FIRMS_ONLY"] = "capula"
assert firms_b.enabled() == ["firm-capula"]
os.environ["FIRMS_ONLY"] = ""
os.environ["FIRMS_OFF"] = "firm-deshaw,renaissance"
assert firms_b.enabled() == ["firm-capula"]
del os.environ["FIRMS_ONLY"], os.environ["FIRMS_OFF"]
assert firms_b.enabled() == list(firms_b.SOURCES)

print("firms_b ok")
