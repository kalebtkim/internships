"""The Oracle, Workable, Paylocity and iCIMS readers, against captured answers. python3 tests/test_more.py"""
import json
import pathlib
import re
import sys
import types
import urllib.error

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "pipeline"))
import more
from extract import IS_INTERN, NOT_INTERN, in_us


class Gone(Exception):
    pass


calls = []        # every address asked, in order
answers = {}      # regex on "url" or "url POST-body" -> answer (a callable of the address, bytes/dict, or an exception to raise)


def get(url, data=None, **kw):
    calls.append(url)
    for rx, a in answers.items():
        if re.search(rx, url + (" " + json.dumps(data, sort_keys=True) if data is not None else "")):
            a = a(url, data) if callable(a) else a
            if isinstance(a, Exception):
                raise a
            return a if isinstance(a, bytes) else json.dumps(a).encode()
    raise AssertionError("unexpected request " + url)


def wanted(title, *labels):
    return not NOT_INTERN.search(title or "") and bool(IS_INTERN.search(title or "") or any(re.search(r"\bintern", x or "", re.I) for x in labels))


fresh = types.SimpleNamespace(get=get, getj=lambda url, data=None, **kw: json.loads(get(url, data, **kw)), wanted=wanted, Gone=Gone, in_us=in_us, NOT_INTERN=NOT_INTERN,
                              READ={}, WORKERS={}, HOST_LIMIT={}, PAUSE={}, BOARD_OF=[], BOARD_FROM_URL=[])
more.install(fresh)


def reset(**new):
    calls.clear()
    answers.clear()
    answers.update(new)


def asked(part):
    return [c for c in calls if part in c]


# ---------------------------------------------------------------- install
assert set(fresh.READ) == {"oracle", "workable", "paylocity", "icims"} and fresh.READ["oracle"] is not more.oracle, "the search-based readers are wrapped"
assert set(fresh.WORKERS) == set(fresh.READ) and all(n == 2 for n in fresh.WORKERS.values())
assert fresh.BOARD_OF == [more.board_of] and fresh.BOARD_FROM_URL == [more.board_from_url]

# ---------------------------------------------------------------- Oracle
HOST, SITE = "ebwg.fa.us2.oraclecloud.com", "CX"


def req(i, title, country, place, **more_):
    return {"Id": str(i), "Title": title, "PostedDate": "2026-12-14", "PrimaryLocationCountry": country, "PrimaryLocation": place, "ContractType": None, "JobSchedule": None, "WorkerType": None, "JobType": None, **more_}


ORA_ROWS = [req(19943, "Technology Internships", "US", "Norcross, GA, United States"), req(20331, "Intern Technical Consultant", "CO", "Colombia"),
            req(20864, "Accountant", "US", "NE, United States"), req(19646, "Sr IT Internal Auditor", "US", "GA, United States"),
            req(20500, "Marketing Intern", "US", "Omaha, NE, United States"), req(20501, "Research Assistant", "US", "Omaha, NE, United States", JobSchedule="Internship")]
ORA_DETAIL = {"items": [{"Id": "19943", "Title": "Technology Internships", "Category": "Product Development", "ExternalPostedStartDate": "2026-12-14T17:54:03+00:00", "ExternalPostedEndDate": None,
                         "JobSchedule": "Intern", "ExternalDescriptionStr": "<div>Launch Your Technology Career</div>", "ExternalResponsibilitiesStr": "", "ExternalQualificationsStr": "<li>Pursuing a degree</li>",
                         "PrimaryLocation": "Norcross, GA, United States", "PrimaryLocationCountry": "US", "WorkplaceTypeCode": "ORA_HYBRID"}]}


def ora_list(rows, total=None):
    def answer(url, data):
        off, lim = (int(re.search(rf"{k}=(\d+)", url)[1]) for k in ("offset", "limit"))
        return {"items": [{"TotalJobsCount": len(rows) if total is None else total, "Offset": off, "Limit": lim, "requisitionList": rows[off:off + lim]}]}
    return answer


reset(**{"findReqs;siteNumber=CX,": ora_list(ORA_ROWS), "ById;Id=%2219943%22,siteNumber=CX": ORA_DETAIL, "ById;Id=%2220500%22": {"items": [{**ORA_DETAIL["items"][0], "Title": "Marketing Intern"}]},
         "ById;Id=%2220501%22": {"items": [{**ORA_DETAIL["items"][0], "Title": "Research Assistant"}]}})
live, out = more.oracle(f"{HOST}/{SITE}", set())
assert live == {f"oracle:{HOST}:{i}" for i in (19943, 20331, 20500, 20501)}, live       # titles and the schedule field decide what is an intern
assert len(asked("ById")) == 3 and not asked("%2220331%22"), calls                          # the Colombian posting costs no detail request
j = next(x for x in out if x["key"] == f"oracle:{HOST}:19943")
assert j["url"] == f"https://{HOST}/hcmUI/CandidateExperience/en/sites/CX/job/19943" and j["country_iso"] == "US" and j["posted_at"].startswith("2026-12-14")
assert j["location"] == "Norcross, GA, United States" and "Launch Your Technology Career" in j["description"] and "Pursuing a degree" in j["description"]
assert j["employment_type"] == "INTERN" and j["workplace_type"] == "hybrid" and j["department"] == "Product Development" and j["source"] == "oracle"
assert "findReqs;siteNumber=CX,limit=50,offset=0,keyword=intern" in calls[0]

calls.clear()
live, out = more.oracle(f"{HOST}/{SITE}", {f"oracle:{HOST}:19943", f"oracle:{HOST}:20500", f"oracle:{HOST}:20501"})
assert not out and len(live) == 4 and not asked("ById"), calls                             # known postings: no detail request

reset(**{"findReqs;siteNumber=CX,": ora_list(ORA_ROWS[:3] * 17), "ById": ORA_DETAIL})
live, out = more.oracle(f"{HOST}/{SITE}", set(), size=10, pages=2)     # 51 rows, two pages of ten read: partial
assert live is None and len(asked("findReqs")) == 2
reset(**{"findReqs;siteNumber=CX,": ora_list(ORA_ROWS[:3], total=4), "ById": ORA_DETAIL})
live, _ = more.oracle(f"{HOST}/{SITE}", set())                            # the count may run one ahead of the rows
assert live == {f"oracle:{HOST}:19943", f"oracle:{HOST}:20331"}, live
reset(**{"findReqs;siteNumber=CX,": ora_list(ORA_ROWS, total=60), "ById": ORA_DETAIL})
live, _ = more.oracle(f"{HOST}/{SITE}", set())                            # a page cut short well before the count
assert live is None
reset(**{"findReqs;siteNumber=CX,": {"items": [{"Limit": 50}]}})
assert more.oracle(f"{HOST}/{SITE}", set()) == (None, [])                 # no count: not an answer this reader knows

# ---------------------------------------------------------------- Workable
def wk(code, title, cc, city, **x):
    return {"shortcode": code, "title": title, "type": "full", "state": "published", "isInternal": False, "published": "2026-12-09T00:00:00.000Z",
            "location": {"city": city, "country": "United States" if cc == "US" else "Canada", "countryCode": cc, "region": "X"}, "locations": [], **x}


WK_ROWS = [wk("F70F3473E7", "Summer Internship (Gen AI)", "US", "Berkeley", type="temporary"), wk("2E83149865", "Project Engineer", "CA", "Calgary"),
           wk("AAAA000001", "Engineering Intern", "CA", "Calgary"), wk("BBBB000002", "Analyst", "US", "Austin", type="intern"), wk("CCCC000003", "Internal Auditor", "US", "Austin"),
           wk("DDDD000004", "Remote Design Intern", "CA", "Toronto", locations=[{"city": "Austin", "country": "United States", "countryCode": "US", "hidden": False, "region": "Texas"}])]
WK_DETAIL = {"shortcode": "F70F3473E7", "title": "Summer Internship (Gen AI)", "type": "temporary", "published": "2026-05-09T00:00:00.000Z", "workplace": "on_site", "remote": False,
             "location": {"city": "Berkeley", "country": "United States", "countryCode": "US", "region": "California"}, "locations": [], "department": ["Machine Learning"],
             "description": "<p>Paid summer internship</p>", "requirements": "<p>MSc student</p>", "benefits": "<p>Lunch</p>"}


def wk_pages(rows, per=2):
    def answer(url, data):
        start = int(data.get("token") or 0)
        nxt = start + per
        return {"results": rows[start:nxt], "total": len(rows), **({"nextPage": str(nxt)} if nxt < len(rows) else {})}
    return answer


reset(**{"accounts/acme/jobs ": wk_pages(WK_ROWS), "jobs/F70F3473E7": WK_DETAIL, "jobs/BBBB000002": {**WK_DETAIL, "shortcode": "BBBB000002", "type": "intern", "title": "Analyst"},
         "jobs/DDDD000004": {**WK_DETAIL, "shortcode": "DDDD000004", "title": "Remote Design Intern", "location": WK_ROWS[5]["location"], "locations": WK_ROWS[5]["locations"]}})
live, out = more.workable("acme", set())
assert live == {"workable:F70F3473E7", "workable:AAAA000001", "workable:BBBB000002", "workable:DDDD000004"}, live    # a title or the type says intern; "Internal Auditor" is not
assert {j["key"] for j in out} == {"workable:F70F3473E7", "workable:BBBB000002", "workable:DDDD000004"}
assert not asked("jobs/AAAA000001") and not asked("jobs/2E83149865")                                         # abroad: no detail request
assert len([c for c in calls if c.endswith("/acme/jobs")]) == 3
j = next(x for x in out if x["key"] == "workable:F70F3473E7")
assert j["url"] == "https://apply.workable.com/j/F70F3473E7" and j["country_iso"] == "US" and j["location"] == "Berkeley, California, United States"
assert j["posted_at"] == "2026-05-09T00:00:00.000Z" and "Paid summer internship" in j["description"] and "MSc student" in j["description"] and j["department"] == "Machine Learning"
assert next(x for x in out if x["key"] == "workable:BBBB000002")["employment_type"] == "INTERN"
assert next(x for x in out if x["key"] == "workable:DDDD000004")["country_iso"] == "US"                       # one of several places is in the US
calls.clear()
live, out = more.workable("acme", {"workable:F70F3473E7", "workable:BBBB000002", "workable:DDDD000004"})
assert len(live) == 4 and not out and not asked("jobs/F70F")
reset(**{"accounts/acme/jobs ": lambda u, d: {"results": WK_ROWS[:2], "nextPage": "x"}, "jobs/F70F3473E7": WK_DETAIL})
live, _ = more.workable("acme", set(), pages=3)                                                                # never-ending paging: partial
assert live is None
reset(**{"accounts/acme/jobs ": {"results": [], "total": 0}})
assert more.workable("acme", set()) == (set(), [])

# ---------------------------------------------------------------- Paylocity
GUID = "1078af34-40eb-4989-83a3-3a2138324f69"


def pjob(i, title, place, country="USA", **x):
    return {"JobId": i, "JobTitle": title, "LocationName": place, "PublishedDate": "2026-12-23T15:52:57-06:00", "Description": "", "IsInternal": False, "HiringDepartment": None,
            "JobLocation": {"City": place.split(",")[0], "State": "CO", "Country": country}, "IsRemote": False, **x}


def pl_board(jobs, module="16318"):
    return ("<html><script>window.pageData = " + json.dumps({"Jobs": jobs, "ModuleId": module, "ModuleTitle": "Air Squared Manufacturing Inc."}) + ";\n  </script></html>").encode()


def pl_detail(title, country="US"):
    ld = {"@context": "https://schema.org", "@type": "JobPosting", "title": title, "datePosted": "2026-11-06T18:09:05-06:00", "description": "<p>Description</p><p>Summer 2027</p>",
          "hiringOrganization": {"@type": "Organization", "name": "Air Squared Manufacturing, LLC"}, "employmentType": "INTERN",
          "jobLocation": {"@type": "Place", "address": {"@type": "PostalAddress", "addressLocality": "Thornton", "addressRegion": "CO", "addressCountry": country}},
          "baseSalary": {"@type": "MonetaryAmount", "currency": "USD", "value": {"@type": "QuantitativeValue", "minValue": 20, "maxValue": 25, "unitText": "HOUR"}}}
    return f'<html><script type="application/ld+json">\n{json.dumps(ld)}\n</script></html>'.encode()


PL_JOBS = [pjob(4648125, "Mechanical Engineering Intern", "Thornton, CO"), pjob(4743374, "Logistics Manager", "Thornton, CO"), pjob(4700001, "Sales Intern", "Toronto, ON", "CAN"),
           pjob(4700002, "Internal Intern Program", "Denver, CO", IsInternal=True), pjob(4700003, "Co-op Student", "Denver, CO")]
reset(**{f"jobs/All/{GUID}": pl_board(PL_JOBS), "Jobs/Details/4648125": pl_detail("Mechanical Engineering Intern"), "Jobs/Details/4700003": pl_detail("Co-op Student")})
live, out = more.paylocity(GUID, set())
assert live == {f"paylocity:{GUID}:4648125", f"paylocity:{GUID}:4700003", f"paylocity:{GUID}:4700001"}, live
assert not asked("Details/4700001") and len(asked("Details/")) == 2, calls                      # the Canadian posting costs no detail request
j = next(x for x in out if x["key"] == f"paylocity:{GUID}:4648125")
assert j["url"] == "https://recruiting.paylocity.com/Recruiting/Jobs/Apply/4648125" and j["country_iso"] == "US" and j["location"] == "Thornton, CO"
assert j["company"] == "Air Squared Manufacturing, LLC" and j["posted_at"].startswith("2026-11-06") and "Summer 2027" in j["description"] and j["employment_type"] == "INTERN"
assert (j["salary_min"], j["salary_max"], j["salary_currency"], j["salary_period"]) == (20, 25, "USD", "hour")
calls.clear()
live, out = more.paylocity(GUID, {f"paylocity:{GUID}:4648125", f"paylocity:{GUID}:4700003"})
assert len(live) == 3 and not out and not asked("Details/")                                # known: no further request
reset(**{f"jobs/All/{GUID}": b"<html>JobNotFound</html>"})
assert more.paylocity(GUID, set()) == (None, [])                                                  # not a board page
reset(**{f"jobs/All/{GUID}": pl_board([PL_JOBS[0]]), "Jobs/Details/": urllib.error.URLError("down")})
live, out = more.paylocity(GUID, set())
assert live == {f"paylocity:{GUID}:4648125"} and not out                                          # a failed detail: listed, retried next time
reset(**{f"jobs/All/{GUID}": pl_board([PL_JOBS[0]]), "Jobs/Details/": b"<html>JobNotFound</html>"})
assert more.paylocity(GUID, set())[1] == []

# ---------------------------------------------------------------- iCIMS (hand-made pages: tenants did not resolve from the build machine)
IH = "careers-gdms.icims.com"


def icims_page(rows, of=None, extra=""):
    body = "".join(f'<div class="row"><div class="col-xs-12 title"><a href="https://{IH}/jobs/{i}/{slug}/job?in_iframe=1" class="iCIMS_Anchor" title="{i} - {t}"><h3>{t}</h3></a></div>'
                   f'<div class="header left"><span>Job Locations</span></div><div class="header right"><span>{loc}</span></div></div>' for i, slug, t, loc in rows)
    return f"<html><body><h2>Search Results</h2>{'Page 1 of ' + str(of) if of else ''}{body}{extra}</body></html>".encode()


def icims_detail(title, country="US"):
    ld = {"@context": "http://schema.org", "@type": "JobPosting", "title": title, "datePosted": "2026-12-01", "description": "<p>Intern with us</p>",
          "hiringOrganization": {"@type": "Organization", "name": "General Dynamics"},
          "jobLocation": [{"@type": "Place", "address": {"@type": "PostalAddress", "addressLocality": "Falls Church", "addressRegion": "VA", "addressCountry": country}}]}
    return f'<html><script type="application/ld+json">{json.dumps(ld)}</script></html>'.encode()


P1 = [(72386, "summer-2027-software-intern", "Summer 2027 Software Intern", "US-VA-Falls Church"), (72380, "network-engineer", "Network Engineer", "US-VA-Falls Church"),
      (72381, "engineering-intern", "Engineering Intern", "CA-ON-Toronto")]
P2 = [(72390, "finance-internship", "Finance Internship", "US-TX-Austin")]
reset(**{f"{IH}/jobs/search.*searchKeyword=intern(?!.*pr=)": icims_page(P1, of=2), f"{IH}/jobs/search.*pr=1": icims_page(P2, of=2),
         "jobs/72386/job": icims_detail("Summer 2027 Software Intern"), "jobs/72390/job": icims_detail("Finance Internship")})
live, out = more.icims(IH, set())
assert live == {f"icims:{IH}:{i}" for i in (72386, 72381, 72390)}, live
assert not asked("jobs/72381/") and not asked("jobs/72380/") and len(asked("in_iframe=1")) == 4, calls   # abroad and non-intern: no detail request
j = next(x for x in out if x["key"] == f"icims:{IH}:72386")
assert j["url"] == f"https://{IH}/jobs/72386/job" and j["country_iso"] == "US" and j["location"] == "Falls Church, VA" and j["company"] == "General Dynamics" and j["posted_at"] == "2026-12-01"
calls.clear()
live, out = more.icims(IH, {f"icims:{IH}:72386", f"icims:{IH}:72390"})
assert len(live) == 3 and not out and not asked("/job?"), (live, out, calls)
reset(**{f"{IH}/jobs/search.*searchKeyword=intern(?!.*pr=)": icims_page(P1, of=3), f"{IH}/jobs/search.*pr=": icims_page(P1, of=3)})
assert more.icims(IH, set()) == (None, [])                                                         # page two repeats page one: paging is not working
reset(**{f"{IH}/jobs/search": icims_page(P1), "jobs/72386/job": icims_detail("Summer 2027 Software Intern")})
live, _ = more.icims(IH, set())                                                                    # one page, no pager
assert len(live) == 2
reset(**{f"{IH}/jobs/search": icims_page(P1, extra=f'<a href="https://{IH}/jobs/search?pr=1&ss=1">2</a>')})
assert more.icims(IH, set()) == (None, [])                                                         # a pager with no page count
reset(**{f"{IH}/jobs/search": b"<html>Oops</html>"})
assert more.icims(IH, set()) == (None, [])                                                         # not a search page
reset(**{f"{IH}/jobs/search": b"<html>Your search did not match any jobs</html>"})
assert more.icims(IH, set()) == (set(), [])
reset(**{f"{IH}/jobs/search": icims_page(P2), "jobs/72390/job": b"<html>no data</html>"})
assert more.icims(IH, set()) == ({f"icims:{IH}:72390"}, [])                                       # no JSON-LD: still listed, retried next time

# ---------------------------------------------------------------- addresses
B = more.board_of
assert B("oracle", "https://ebwg.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1/job/19943") == "oracle:ebwg.fa.us2.oraclecloud.com/CX_1"
assert B("oracle", "https://EBWG.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/requisitions") == "oracle:ebwg.fa.us2.oraclecloud.com/CX_1001"
assert B("oracle", "https://example.com/x") == "" and B("oracle", "") == "" and B("oracle", None) == ""
assert B("workable", "https://apply.workable.com/j/F70F3473E7") == ""                              # the dataset's own address has no account
assert B("workable", "https://apply.workable.com/Eluvio/j/F70F3473E7/") == "workable:eluvio"
assert B("workable", "https://apply.workable.com/api/v2/accounts/eluvio/jobs") == ""
assert B("paylocity", "https://recruiting.paylocity.com/Recruiting/Jobs/Apply/4648125") == ""
assert B("paylocity", f"https://recruiting.paylocity.com/recruiting/jobs/All/{GUID.upper()}/Air-Squared") == f"paylocity:{GUID}"
assert B("icims", "https://careers-gdms.icims.com/jobs/72386/job?mobile=true&needsRedirect=false") == "icims:careers-gdms.icims.com"
assert B("greenhouse", "https://boards.greenhouse.io/acme/jobs/1") == ""
FU = more.board_from_url
assert FU("https://ebwg.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX/job/19943") == "oracle:ebwg.fa.us2.oraclecloud.com/CX"
assert FU("https://apply.workable.com/acme-inc/") == "" and FU("https://apply.workable.com/acme-inc/j/ABC123/") == "workable:acme-inc"
assert FU(f"https://recruiting.paylocity.com/recruiting/jobs/All/{GUID}/Air-Squared-Manufacturing-Inc") == f"paylocity:{GUID}"
assert FU("https://recruiting.paylocity.com/Recruiting/Jobs/Details/4648125") == ""
assert FU("https://careers-gdms.icims.com/jobs/search?ss=1") == "icims:careers-gdms.icims.com"
assert FU("https://boards.greenhouse.io/acme/jobs/1") == "" and FU("") == "" and FU(None) == ""
# a search-based reader never reports what is live (it cannot tell a closed posting from one its search did not return); an empty list closes nothing
assert more._search_only(lambda i, k: ({"a", "b"}, [{"key": "c"}]))("x", set()) == (None, [{"key": "c"}])
assert more._never_empty(lambda i, k: (set(), []))("x", {"known"}) == (None, [])
assert more._never_empty(lambda i, k: ({"a"}, [1]))("x", set()) == ({"a"}, [1])
# a Paylocity posting's address has no company in it but its key does
assert more.board_of("paylocity", "https://recruiting.paylocity.com/Recruiting/Jobs/Apply/3578134", f"paylocity:{GUID}:3578134") == f"paylocity:{GUID}"
assert more.board_of("paylocity", "https://recruiting.paylocity.com/Recruiting/Jobs/Apply/3578134") == ""
print("all pass")
