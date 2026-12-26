"""Live readers for more job platforms: Oracle HCM Candidate Experience, Workable, Paylocity and iCIMS here; Eightfold, ADP, JazzHR, Amazon, SuccessFactors and Jobvite in more2.py.

fresh.py imports this at its bottom and calls install(fresh), so nothing here imports fresh. Readers follow fresh's contract:
(live keys or None, raw jobs for keys not in `known`). A board's silence closes postings, so `live` is None whenever a listing is partial or odd.
"""

import html
import json
import re
import sys
import urllib.error
import urllib.parse

import more2  # noqa: E402  fresh puts pipeline/ on the path

F = None  # the fresh module, set by install()

FAILS = (urllib.error.URLError, TimeoutError, ConnectionError, ValueError)  # one detail that failed: the posting stays new for the next run
MAX_NEW = 60


def _soft(fn, *a, **kw):
    """A detail request that may fail without costing the board its listing."""
    try:
        return fn(*a, **kw)
    except FAILS + (F.Gone,):
        return None


def _page(url, **kw):
    return F.get(url, **kw).decode("utf-8", "replace")


def _text(x):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", x or ""))).strip()


# ------------------------------------------------------------------ Oracle HCM Candidate Experience

def oracle(board, known, max_new=MAX_NEW, size=50, pages=20):
    """board 'host/site'. The listing is a keyword search; its rows carry title, place, country and date, the detail finder carries the text."""
    host, site = board.split("/", 1)
    api = f"https://{host}/hcmRestApi/resources/latest"
    rows, complete = [], False
    for page in range(pages):
        r = F.getj(f"{api}/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList&finder=findReqs;siteNumber={site},limit={size},offset={page * size},keyword=intern,sortBy=POSTING_DATES_DESC")
        top = (r.get("items") or [{}])[0]
        got = top.get("requisitionList") or []
        rows += got
        total = top.get("TotalJobsCount")
        if not isinstance(total, int):
            return None, []
        if page * size + len(got) >= total - 1:    # the count can run a posting ahead of the rows
            complete = True
            break
        if len(got) < size:                        # a page cut short before the count: not the end, so the listing is partial
            break
    live, out = set(), []
    for j in rows:
        title = j.get("Title") or ""
        if not (j.get("Id") and F.wanted(title, j.get("ContractType"), j.get("JobSchedule"), j.get("WorkerType"), j.get("JobType"))):
            continue
        key = f"oracle:{host}:{j['Id']}"
        live.add(key)
        if key in known or len(out) >= max_new or not F.in_us(j.get("PrimaryLocation") or "", j.get("PrimaryLocationCountry")):
            continue
        r = _soft(F.getj, f"{api}/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=ById;Id=%22{urllib.parse.quote(str(j['Id']))}%22,siteNumber={site}", tries=1)
        d = ((r or {}).get("items") or [None])[0]
        if not d:
            continue
        body = "".join(f"<h3>{h}</h3>{d[k]}" if h else d[k] for h, k in (("", "ExternalDescriptionStr"), ("Responsibilities", "ExternalResponsibilitiesStr"), ("Qualifications", "ExternalQualificationsStr")) if d.get(k))
        kind = " ".join(x for x in (d.get("JobSchedule"), d.get("ContractType"), d.get("WorkerType"), d.get("JobType")) if x)
        wt = (d.get("WorkplaceTypeCode") or "").lower()
        out.append({"key": key, "source": "oracle", "title": d.get("Title") or title, "location": d.get("PrimaryLocation") or j.get("PrimaryLocation"),
                    "country_iso": (d.get("PrimaryLocationCountry") or j.get("PrimaryLocationCountry") or "").upper() or None, "description": body,
                    "posted_at": d.get("ExternalPostedStartDate") or j.get("PostedDate"), "application_deadline": d.get("ExternalPostedEndDate") or j.get("PostingEndDate"),
                    "url": f"https://{host}/hcmUI/CandidateExperience/en/sites/{site}/job/{j['Id']}", "department": d.get("Category") or d.get("JobFunction"),
                    "employment_type": "INTERN" if re.search(r"\bintern", kind, re.I) else None,
                    "workplace_type": {"ora_remote": "remote", "ora_hybrid": "hybrid", "ora_onsite": "onsite"}.get(wt)})
    return (live if complete else None), out


# ------------------------------------------------------------------ Workable

def workable(slug, known, max_new=MAX_NEW, pages=15):
    """The account's search (query 'intern') lists 10 postings a page, with the place and type; the posting's own endpoint has the text."""
    api = f"https://apply.workable.com/api/v3/accounts/{slug}/jobs"
    body = {"query": "intern", "location": [], "department": [], "worktype": [], "remote": []}
    rows, seen, complete = [], set(), False
    for _ in range(pages):
        r = F.getj(api, body)
        for j in r.get("results") or []:
            if j.get("shortcode") and j["shortcode"] not in seen:      # a page may repeat a posting of the page before
                seen.add(j["shortcode"])
                rows.append(j)
        if not r.get("nextPage") or not r.get("results"):
            complete = True
            break
        body = {**body, "token": r["nextPage"]}
    live, out = set(), []

    def places(j):
        return [j.get("location") or {}] + [x for x in j.get("locations") or [] if not x.get("hidden")]

    for j in rows:
        if j.get("state") not in (None, "published") or j.get("isInternal") or not F.wanted(j.get("title"), j.get("type")):
            continue
        key = f"workable:{j['shortcode']}"
        live.add(key)
        if key in known or len(out) >= max_new or not any(F.in_us(", ".join(x for x in (p.get("city"), p.get("region"), p.get("country")) if x), p.get("countryCode")) for p in places(j)):
            continue
        d = _soft(F.getj, f"https://apply.workable.com/api/v2/accounts/{slug}/jobs/{j['shortcode']}", tries=1)
        if not d:
            continue
        loc = next((p for p in places(d) if p.get("countryCode") == "US"), None) or d.get("location") or {}
        out.append({"key": key, "source": "workable", "title": d.get("title") or j["title"], "location": ", ".join(x for x in (loc.get("city"), loc.get("region"), loc.get("country")) if x),
                    "country_iso": (loc.get("countryCode") or "").upper() or None,
                    "description": "".join(x for x in (d.get("description"), f"<h3>Requirements</h3>{d['requirements']}" if d.get("requirements") else "", f"<h3>Benefits</h3>{d['benefits']}" if d.get("benefits") else "") if x),
                    "posted_at": d.get("published") or j.get("published"), "url": f"https://apply.workable.com/j/{j['shortcode']}", "department": ", ".join(d.get("department") or []) or None,
                    "employment_type": "INTERN" if re.search(r"\bintern", d.get("type") or "", re.I) else None,
                    "workplace_type": {"remote": "remote", "hybrid": "hybrid", "on_site": "onsite"}.get(d.get("workplace")), "is_remote": True if d.get("remote") else None})
    return (live if complete else None), out


# ------------------------------------------------------------------ Paylocity

def _ldjson(page):
    """The schema.org JobPosting a page carries, or None."""
    for m in re.finditer(r"""<script[^>]+type=["']application/ld\+json["'][^>]*>(.*?)</script>""", page, re.S | re.I):
        try:
            d = json.loads(m[1], strict=False)
        except ValueError:
            continue
        for x in d if isinstance(d, list) else [d]:
            if isinstance(x, dict) and str(x.get("@type")) == "JobPosting":
                return x
    return None


def _one(x):
    x = x[0] if isinstance(x, list) and x else x
    return x if isinstance(x, dict) else {}


def _jobposting(d, key, source, url):
    """A schema.org JobPosting -> raw job."""
    adr = _one(d.get("jobLocation")).get("address")
    adr = adr if isinstance(adr, dict) else {}
    country = adr.get("addressCountry")
    country = (country.get("name") if isinstance(country, dict) else country) or ""
    iso = {"US": "US", "USA": "US", "UNITED STATES": "US", "UNITED STATES OF AMERICA": "US"}.get(country.strip().upper(), country.strip().upper() or None)
    loc = ", ".join(x for x in (adr.get("addressLocality"), adr.get("addressRegion"), None if iso == "US" else country) if x)
    job = {"key": key, "source": source, "title": _text(d.get("title")), "company": _text(_one(d.get("hiringOrganization")).get("name")) or None, "location": loc, "country_iso": iso,
           "description": d.get("description"), "posted_at": d.get("datePosted"), "application_deadline": d.get("validThrough"), "url": url,
           "employment_type": "INTERN" if re.search(r"\bintern", json.dumps(d.get("employmentType") or ""), re.I) else None,
           "workplace_type": "remote" if str(d.get("jobLocationType") or "").upper() == "TELECOMMUTE" else None}
    pay = d.get("baseSalary")
    if isinstance(pay, dict):
        v = pay.get("value") if isinstance(pay.get("value"), dict) else {}
        lo, hi = v.get("minValue"), v.get("maxValue")
        if isinstance(lo, (int, float)) or isinstance(hi, (int, float)):
            job.update(salary_min=lo, salary_max=hi, salary_currency=pay.get("currency"), salary_period=str(v.get("unitText") or "").lower() or None)
    return job


def paylocity(guid, known, max_new=MAX_NEW):
    """A company's board page embeds every opening as window.pageData; an opening's own page carries the text as JSON-LD."""
    page = _page(f"https://recruiting.paylocity.com/recruiting/jobs/All/{guid}")
    m = re.search(r"window\.pageData\s*=\s*(\{.*?\});\s*</script>", page, re.S)
    try:
        data = json.loads(m[1]) if m else None
    except ValueError:
        data = None
    if not data or not isinstance(data.get("Jobs"), list) or not data.get("ModuleId"):
        return None, []
    live, out = set(), []
    for j in data["Jobs"]:
        if not j.get("JobId") or j.get("IsInternal") or not F.wanted(j.get("JobTitle")):
            continue
        key = f"paylocity:{guid}:{j['JobId']}"
        live.add(key)
        where = j.get("JobLocation") or {}
        country = (where.get("Country") or "").strip().upper()
        iso = "US" if country in ("US", "USA", "UNITED STATES") else country or None
        if key in known or len(out) >= max_new or not F.in_us(j.get("LocationName") or "", iso):
            continue
        d = _ldjson(_soft(_page, f"https://recruiting.paylocity.com/Recruiting/Jobs/Details/{j['JobId']}", tries=1) or "")
        if not d:
            continue
        job = _jobposting(d, key, "paylocity", f"https://recruiting.paylocity.com/Recruiting/Jobs/Apply/{j['JobId']}")
        job["title"] = job["title"] or j["JobTitle"]
        job["company"] = job["company"] or data.get("ModuleTitle")
        job["posted_at"] = job["posted_at"] or j.get("PublishedDate")
        job["department"] = j.get("HiringDepartment")
        job["is_remote"] = True if j.get("IsRemote") else None
        out.append(job)
    return live, out


# ------------------------------------------------------------------ iCIMS (written from the documented page structure; tenants did not resolve when it was built)

ICIMS_JOB = re.compile(r"""href=["'](?:https?://[^"'/]+)?/jobs/(\d+)/([^"'/?#]*)/job[^"']*["'][^>]*>(.*?)</a>""", re.S | re.I)


ICIMS_PLACE = (re.compile(r"(?:Job|Primary|Posting)?\s*Locations?\s*</span>\s*</dt>\s*<dd[^>]*>\s*<span[^>]*>\s*([^<]+?)\s*</span>", re.I),    # beside the other facts of the card
               re.compile(r"field-label[^>]*>\s*(?:Job|Primary|Posting)?\s*Locations?\s*</span>\s*<span[^>]*>\s*([^<]+?)\s*</span>", re.I))      # in the card's header


def _icims_rows(page):
    """(id, title, place) of every posting a search page lists. The title is the link's heading, else the link's own words in its address. A card is one `<div class="row">`;
    a tenant's template puts the place either in the header above the title or among the facts below it."""
    rows = {}
    found = list(ICIMS_JOB.finditer(page))
    card = lambda m: max(page.rfind('<div class="row">', 0, m.start()), 0)
    for n, m in enumerate(found):
        jid, slug, inner = m[1], urllib.parse.unquote(m[2]), m[3]
        head = re.search(r"<h[1-4][^>]*>(.*?)</h[1-4]>", inner, re.S | re.I)
        title = _text(head[1] if head else inner) or slug.replace("-", " ")
        title = re.sub(r"^(?:Job\s+)?Title\s*", "", title)      # iCIMS prefixes a screen-reader label
        if jid not in rows or len(title) > len(rows[jid][0]):
            rows[jid] = [title, ""]
        if not rows[jid][1]:
            text = page[card(m):next((card(o) for o in found[n + 1:] if o[1] != jid), len(page))]
            loc = next((x for rx in ICIMS_PLACE if (x := rx.search(text))), None)
            rows[jid][1] = _text(loc[1]) if loc else ""
    return [(i, *v) for i, v in rows.items()]


def icims(host, known, max_new=MAX_NEW, pages=12):
    base = f"https://{host}/jobs/search?ss=1&searchKeyword=intern&in_iframe=1"
    rows, complete = {}, False
    for n in range(pages):
        page = _page(base + (f"&pr={n}" if n else ""))
        got = _icims_rows(page)
        if n == 0:
            m = re.search(r"Page\s+1\s+of\s+(\d+)", page, re.I)
            total = int(m[1]) if m else 1 if got and not re.search(r"[?&]pr=1\b", page) else None
            if total is None:
                if got:
                    return None, []          # a list this reader cannot tell the length of
                if not re.search(r"no\s+(?:jobs|results|matching)|0\s+results|did not match", page, re.I):
                    return None, []          # not even a recognisable empty search: the page is not what was expected
                total = 1
        if n and not [r for r in got if r[0] not in rows]:
            return None, []                  # the next page repeats the last one: paging does not work as assumed
        rows.update({r[0]: r for r in got})
        if n + 1 >= total:
            complete = True
            break
    live, out = set(), []
    for jid, title, where in rows.values():
        if not F.wanted(title):
            continue
        key = f"icims:{host}:{jid}"
        live.add(key)
        abroad = re.match(r"^([A-Za-z]{2})\s*-", where or "")
        if key in known or len(out) >= max_new or (abroad and abroad[1].upper() != "US") or (where and not abroad and not F.in_us(where, None)):
            continue
        d = _ldjson(_soft(_page, f"https://{host}/jobs/{jid}/job?in_iframe=1", tries=1) or "")
        if not d:
            continue
        job = _jobposting(d, key, "icims", f"https://{host}/jobs/{jid}/job")
        if job["country_iso"] is None and abroad:
            job["country_iso"] = abroad[1].upper()
        job["title"] = job["title"] or title
        job["location"] = job["location"] or where
        out.append(job)
    return (live if complete else None), out


# ------------------------------------------------------------------ discovery

def board_of(source, url, key=""):
    """The pollable board a posting belongs to, as 'reader:id', or ''. Needs the address to carry the board's name."""
    u = url or ""
    if source in more2.SOURCES:
        return more2.board_of(source, url, key)
    if source == "oracle":
        m = re.search(r"https?://([\w.-]+\.oraclecloud\.com)/hcmUI/CandidateExperience/\w+/sites/([\w-]+)/", u, re.I)
        return f"oracle:{m[1].lower()}/{m[2]}" if m else ""
    if source == "workable":
        m = re.search(r"apply\.workable\.com/(?!j/|api/)([\w-]+)/j/", u, re.I)
        return f"workable:{m[1].lower()}" if m else ""
    if source == "paylocity":
        m = re.search(r"recruiting\.paylocity\.com/recruiting/jobs/\w+/([0-9a-f-]{36})", u, re.I) or re.match(r"paylocity:([0-9a-f-]{36}):\d+$", key or "", re.I)   # a posting's own address has no company in it, its key does
        return f"paylocity:{m[1].lower()}" if m else ""
    if source == "icims":
        m = re.search(r"https?://([\w-]+\.icims\.com)/", u, re.I)
        return f"icims:{m[1].lower()}" if m else ""
    return ""


def board_from_url(url):
    """Any address -> 'reader:id' or ''."""
    u = url or ""
    for source, rx in (("oracle", r"oraclecloud\.com/hcmUI/CandidateExperience/"), ("workable", r"apply\.workable\.com/"), ("paylocity", r"recruiting\.paylocity\.com/"), ("icims", r"\.icims\.com/")):
        if re.search(rx, u, re.I):
            return board_of(source, u)
    return more2.board_from_url(u)


def _search_only(read):
    """A reader that asks the platform's search for interns finds new postings but cannot say what is closed: a posting its search does not return (a co-op, a summer
    analyst, a title without the word) may still be open. So its list of live postings is never reported, and only new ones are taken from it. Closing is left to check.py."""
    def wrapped(ident, known):
        return None, read(ident, known)[1]
    return wrapped


def _never_empty(read):
    """A list with nothing in it closes everything the board had. An empty answer is more likely a page that did not render than a board that emptied, so it closes nothing."""
    def wrapped(ident, known):
        live, out = read(ident, known)
        return (live or None), out
    return wrapped


def install(fresh):
    global F
    F = fresh
    fresh.READ.update({"oracle": _search_only(oracle), "workable": _search_only(workable), "paylocity": _never_empty(paylocity), "icims": _search_only(icims)})
    fresh.WORKERS.update({"oracle": 2, "workable": 2, "paylocity": 2, "icims": 2})
    fresh.HOST_LIMIT.update({"apply.workable.com": 2, "recruiting.paylocity.com": 2})
    fresh.PAUSE.update({"apply.workable.com": 0.5, "recruiting.paylocity.com": 0.5})
    fresh.BOARD_OF.append(board_of)
    fresh.BOARD_FROM_URL.append(board_from_url)
    more2.install(fresh, sys.modules[__name__])
