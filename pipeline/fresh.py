"""Ask employers' own job boards what is open right now.

Only public job-board endpoints that need no login are used. A Greenhouse, Ashby or Lever board that answers
lists everything it has, so postings it no longer lists are closed. Workday only lists what the employer tagged
as an internship, which many forget to do, so a posting missing there is merely in doubt (see build.py).
A board that errors changes nothing.
"""

import collections
import concurrent.futures as cf
import csv
import gzip
import io
import json
import re
import threading
import time
import urllib.error
import urllib.request
from urllib.parse import urlparse

from extract import IS_INTERN, NOT_INTERN, in_us

UA = "internship-index/1.0 (+https://github.com/kalebtkim/internships)"
HOST_LIMIT = {"boards-api.greenhouse.io": 6, "api.ashbyhq.com": 6, "api.lever.co": 1, "api.eu.lever.co": 1, "api.smartrecruiters.com": 4}
PAUSE = {"api.lever.co": 1.0, "api.eu.lever.co": 1.0, "api.smartrecruiters.com": 0.25}  # Lever's robots.txt asks for one second
# Boards asked at once, per platform. Each has its own queue, so a slow one never holds up the rest.
WORKERS = {"workday": 4, "greenhouse": 6, "ashby": 6, "lever": 1, "lever-eu": 1, "smartrecruiters": 4, "bamboohr": 6}
REFUSALS = 12  # this many "too many requests" in a row and a platform is left alone until the next run
_slots = collections.defaultdict(lambda: threading.Semaphore(2))
for _h, _n in HOST_LIMIT.items():
    _slots[_h] = threading.Semaphore(_n)


FACETS = {}  # "workday:host/site" -> [parameter, id, count]: which filter means "intern" on that career site
SIZE = {}    # board -> bytes it answered with
AGES = {}    # posting -> (days since it was posted, whether that is exact), as its Workday board lists it


class Gone(Exception):
    pass


def get(url, data=None, timeout=40, tries=3):
    host = urlparse(url).netloc
    headers = {"User-Agent": UA, "Accept": "application/json", "Accept-Encoding": "gzip"}
    body = None
    if data is not None:
        body = json.dumps(data).encode()
        headers["Content-Type"] = "application/json"
    for attempt in range(tries):
        wait = 2.0 * (attempt + 1)
        with _slots[host]:
            try:
                with urllib.request.urlopen(urllib.request.Request(url, data=body, headers=headers), timeout=timeout) as r:
                    raw = r.read()
                    if r.headers.get("Content-Encoding") == "gzip":
                        raw = gzip.decompress(raw)
                time.sleep(PAUSE.get(host, 0))
                return raw
            except urllib.error.HTTPError as e:
                if e.code in (404, 410, 422):
                    raise Gone(url) from e
                if e.code not in (429, 500, 502, 503, 504) or attempt == tries - 1:
                    raise
                wait = min(float(e.headers.get("Retry-After") or wait * 2), 30)
            except (urllib.error.URLError, TimeoutError, ConnectionError):
                if attempt == tries - 1:
                    raise
        time.sleep(wait)


def getj(url, data=None, **kw):
    return json.loads(get(url, data, **kw))


def wanted(title, *labels):
    return not NOT_INTERN.search(title or "") and bool(IS_INTERN.search(title or "") or any(re.search(r"\bintern", x or "", re.I) for x in labels))


# Each reader returns (live keys, raw jobs for keys not in `known`, company name)

def greenhouse(slug, known):
    raw = get(f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs")
    SIZE[f"greenhouse:{slug}"] = len(raw)
    jobs = json.loads(raw)["jobs"]
    hits = [j for j in jobs if wanted(j["title"])]
    out = []
    for j in hits:
        key = f"greenhouse:{j['id']}"
        # The list already says where it is, so an abroad posting costs no request for its page
        if key in known or not in_us((j.get("location") or {}).get("name") or "", None):
            continue
        d = getj(f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs/{j['id']}?pay_transparency=true")
        rng = (d.get("pay_input_ranges") or [None])[0]
        out.append({"key": key, "source": "greenhouse", "title": j["title"], "company": j.get("company_name"), "location": (j.get("location") or {}).get("name"), "description": d.get("content"),
                    "posted_at": j.get("first_published"), "url": j["absolute_url"], "application_deadline": j.get("application_deadline"),
                    "department": ", ".join(x["name"] for x in d.get("departments") or []),
                    **({"salary_min": rng["min_cents"] / 100, "salary_max": rng["max_cents"] / 100, "salary_currency": rng["currency_type"]} if rng and rng.get("min_cents") else {})})
    return {f"greenhouse:{j['id']}" for j in hits}, out


def ashby(slug, known):
    raw = get(f"https://api.ashbyhq.com/posting-api/job-board/{slug}?includeCompensation=true", timeout=90)
    SIZE[f"ashby:{slug}"] = len(raw)
    jobs = json.loads(raw)["jobs"]
    hits = [j for j in jobs if j.get("isListed", True) and (wanted(j["title"]) or j.get("employmentType") == "Intern")]
    out = []
    for j in hits:
        key = f"ashby:{j['id']}"
        places = [j.get("location")] + [x.get("location") for x in j.get("secondaryLocations") or []]
        country = ((j.get("address") or {}).get("postalAddress") or {}).get("addressCountry") or ""
        if key in known or not in_us("; ".join(p for p in places if p), "US" if re.fullmatch(r"US|USA|United States(?: of America)?", country) else None):
            continue
        out.append({"key": key, "source": "ashby", "title": j["title"], "location": "; ".join(p for p in places if p), "description": j.get("descriptionHtml"), "posted_at": j.get("publishedAt"),
                    "url": j["jobUrl"], "department": j.get("department"), "employment_type": "INTERN" if j.get("employmentType") == "Intern" else None, "is_remote": j.get("isRemote"),
                    "country_iso": "US" if re.fullmatch(r"US|USA|United States(?: of America)?", country) else None, "salary_summary": (j.get("compensation") or {}).get("scrapeableCompensationSalarySummary")})
    return {f"ashby:{j['id']}" for j in hits}, out


def lever(slug, known, host="api.lever.co"):
    raw = get(f"https://{host}/v0/postings/{slug}?mode=json", timeout=60)
    SIZE[f"{'lever-eu' if '.eu.' in host else 'lever'}:{slug}"] = len(raw)
    jobs = json.loads(raw)
    hits = [j for j in jobs if wanted(j["text"], (j.get("categories") or {}).get("commitment"))]
    out = []
    for j in hits:
        key = f"lever:{j['id']}"
        c, s = j.get("categories") or {}, j.get("salaryRange") or {}
        if key in known or not in_us("; ".join(c.get("allLocations") or [c.get("location") or ""]), j.get("country")):
            continue
        period = re.search(r"hour|month|week|year", s.get("interval") or "")
        out.append({"key": key, "source": "lever", "title": j["text"], "location": "; ".join(c.get("allLocations") or [c.get("location") or ""]), "country_iso": j.get("country"),
                    "description": "\n".join([j.get("description") or ""] + [f"{x['text']}\n{x['content']}" for x in j.get("lists") or []] + [j.get("additional") or ""]),
                    "posted_at": time.strftime("%Y-%m-%dT%H:%M:%S+00:00", time.gmtime(j["createdAt"] / 1000)), "url": j["hostedUrl"], "department": c.get("department") or c.get("team"), "employment_type": "INTERN",
                    "workplace_type": {"on-site": "onsite"}.get(j.get("workplaceType"), j.get("workplaceType")), "salary_min": s.get("min"), "salary_max": s.get("max"), "salary_currency": s.get("currency"), "salary_period": period and period.group(0)})
    return {f"lever:{j['id']}" for j in hits}, out


def smartrecruiters(company, known, pages=15, max_new=60):
    """SmartRecruiters lists every posting with its employment type, so an intern is told by the board, not only by its title."""
    base = f"https://api.smartrecruiters.com/v1/companies/{company}/postings"
    posts = []
    for page in range(pages):
        r = getj(f"{base}?limit=100&country=us&offset={page * 100}")     # a big employer has a dozen times more postings abroad
        posts += r["content"]
        if len(r["content"]) < 100 or len(posts) >= r["totalFound"]:
            complete = True
            break
    else:
        complete = False      # more postings than fit: new ones still count, but silence closes nothing

    def is_intern(p):
        return not NOT_INTERN.search(p["name"] or "") and ((p.get("typeOfEmployment") or {}).get("id") == "intern" or wanted(p["name"]))

    live, out = set(), []
    for p in posts:
        key = f"smartrecruiters:{p['id']}"
        hit = is_intern(p)
        if hit or key in known:
            live.add(key)         # what a record already says it is stays open for as long as the board lists it
        if not hit or key in known or len(out) >= max_new:
            continue
        try:
            d = getj(f"{base}/{p['id']}", tries=1)
        except (urllib.error.URLError, TimeoutError, ConnectionError, Gone):
            continue              # still new next time
        sections = ((d.get("jobAd") or {}).get("sections")) or {}
        loc = d.get("location") or {}
        out.append({"key": key, "source": "smartrecruiters", "title": d["name"], "company": (d.get("company") or {}).get("name"), "location": loc.get("fullLocation"),
                    "country_iso": (loc.get("country") or "").upper() or None,
                    "description": "\n".join(f"<h3>{s.get('title') or ''}</h3>{s.get('text') or ''}" for k in ("jobDescription", "qualifications", "additionalInformation") if (s := sections.get(k))),
                    "posted_at": d.get("releasedDate"), "url": d.get("postingUrl"), "department": (d.get("function") or {}).get("label"),
                    "employment_type": "INTERN" if (d.get("typeOfEmployment") or {}).get("id") == "intern" else None,
                    "workplace_type": "remote" if loc.get("remote") else "hybrid" if loc.get("hybrid") else None})
    return (live if complete else None), out


def bamboohr(slug, known):
    """BambooHR lists a company's openings with their employment status, and each opening's page has the date, pay and country."""
    host = f"{slug}.bamboohr.com"
    jobs = getj(f"https://{host}/careers/list")["result"]
    hits = [j for j in jobs if wanted(j["jobOpeningName"], j.get("employmentStatusLabel"))]
    out = []
    for j in hits:
        key = f"bamboohr:{host}:{j['id']}"
        if key in known:
            continue
        try:
            d = getj(f"https://{host}/careers/{j['id']}/detail", tries=1)["result"]["jobOpening"]
        except (urllib.error.URLError, TimeoutError, ConnectionError, Gone):
            continue              # still new next time
        loc = d.get("location") or {}
        out.append({"key": key, "source": "bamboohr", "title": d["jobOpeningName"], "location": ", ".join(x for x in (loc.get("city"), loc.get("state"), loc.get("addressCountry")) if x),
                    "description": d.get("description"), "posted_at": d.get("datePosted"), "url": d.get("jobOpeningShareUrl") or f"https://{host}/careers/{j['id']}", "department": d.get("departmentLabel"),
                    "employment_type": "INTERN" if re.search(r"\bintern", d.get("employmentStatusLabel") or "", re.I) else None, "salary_summary": d.get("compensation"),
                    "is_remote": True if j.get("isRemote") else None})
    return {f"bamboohr:{host}:{j['id']}" for j in hits}, out


def _facet(facets):
    best = None
    for f in facets or []:
        for v in f.get("values") or []:
            if "facetParameter" in v:
                got = _facet([v])
                if got and (not best or got[2] > best[2]):
                    best = got
            elif f.get("facetParameter") in ("workerSubType", "jobFamilyGroup", "jobFamily", "employmentType", "timeType") and re.search(r"\bintern|\bco-?op\b|\bstudent", v.get("descriptor") or "", re.I):
                if not best or f["facetParameter"] == "workerSubType" and best[0] != "workerSubType" or f["facetParameter"] == best[0] and v.get("count", 0) > best[2]:
                    best = (f["facetParameter"], v["id"], v.get("count", 0))
    return best


def workday(board, known, max_new=60):
    host, site = board.split("/", 1)
    tenant = host.split(".")[0]
    base = f"https://{host}/wday/cxs/{tenant}/{site}"

    # Asked once: Workday refuses whoever asks too much, and asking again at once only prolongs that.
    # A refused board is simply due sooner on the next run.
    def listing(query, page=0, limit=20):
        return getj(f"{base}/jobs", {**query, "limit": limit, "offset": page * 20}, tries=1)

    tagged = lambda f: {"appliedFacets": {f[0]: [f[1]]}, "searchText": ""}
    # The filter that means "intern" hardly ever changes, so it is only looked up again when it finds nothing
    facet, first = FACETS.get(f"workday:{board}"), None
    if facet:
        try:
            first = listing(tagged(facet))
        except Gone:
            pass
    if not first or not first["total"]:
        facet, first = _facet(listing({"appliedFacets": {}, "searchText": ""}, limit=1).get("facets")), None
        FACETS[f"workday:{board}"] = facet
    if not facet:
        # Without an intern facet the search is fuzzy, so it can add postings but says nothing about the rest
        query, complete, pages = {"appliedFacets": {}, "searchText": "intern"}, False, 3
    else:
        query, complete, pages = tagged(facet), True, 25
    posts, total = [], None
    for page in range(pages):
        r = first if first and page == 0 else listing(query, page)
        total = r["total"] if page == 0 else total
        posts += r["jobPostings"]
        if len(r["jobPostings"]) < 20 or len(posts) >= total:
            break
    else:
        complete = False
    live, out = set(), []
    for p in posts:
        if not p.get("externalPath") or not (complete or wanted(p.get("title"))) or NOT_INTERN.search(p.get("title") or ""):
            continue
        key = f"workday:{host}{p['externalPath']}"
        live.add(key)
        if m := re.search(r"(today)|(yesterday)|(\d+)(\+?) days? ago", p.get("postedOn") or "", re.I):
            AGES[key] = 0 if m[1] else 1 if m[2] else int(m[3]), not m[4]
        if key in known or len(out) >= max_new:
            continue
        try:
            d = getj(base + p["externalPath"], tries=1)
        except (urllib.error.URLError, TimeoutError, ConnectionError, Gone):
            continue      # still new next time
        i = d["jobPostingInfo"]
        places = [i.get("location")] + (i.get("additionalLocations") or [])
        out.append({"key": key, "source": "workday", "title": i["title"], "company": (d.get("hiringOrganization") or {}).get("name"), "location": " | ".join(x for x in places if x), "description": i.get("jobDescription"),
                    "posted_at": i.get("startDate"), "url": i.get("externalUrl"), "application_deadline": i.get("endDate"), "employment_type": "INTERN" if complete else None,
                    "country_iso": "US" if "United States" in ((i.get("country") or {}).get("descriptor") or "") else None, "is_remote": True if re.search("remote", i.get("remoteType") or "", re.I) else None})
    return (live if complete else None), out


READ = {"greenhouse": greenhouse, "ashby": ashby, "lever": lever, "lever-eu": lambda s, k: lever(s, k, "api.eu.lever.co"), "workday": workday, "smartrecruiters": smartrecruiters, "bamboohr": bamboohr}


def board_of(source, url, key=""):
    """The pollable board a posting belongs to, as 'reader:id', or ''."""
    u = url or ""
    if source == "greenhouse":
        m = re.search(r"greenhouse\.io/(?:embed/job_app\?for=)?([\w-]+)/jobs/", u)
        return f"greenhouse:{m[1].lower()}" if m and m[1] != "embed" else ""
    if source == "ashby":
        m = re.search(r"jobs\.ashbyhq\.com/([^/?#]+)/", u)
        return f"ashby:{m[1]}" if m else ""
    if source == "lever":
        m = re.search(r"jobs(\.eu)?\.lever\.co/([^/?#]+)/", u)
        return f"lever{'-eu' if m[1] else ''}:{m[2]}" if m else ""
    if source == "workday":
        m = re.search(r"https?://([\w-]+\.wd\d+\.myworkdayjobs\.com)/(?:[a-z]{2}-[A-Z]{2}/)?([^/?#]+)/job/", u)
        return f"workday:{m[1].lower()}/{m[2]}" if m else ""
    if source == "smartrecruiters":
        m = re.search(r"smartrecruiters\.com/(?:oneclick-ui/company/)?([\w.-]+)/\d", u)
        return f"smartrecruiters:{m[1]}" if m else ""
    if source == "bamboohr":
        m = re.search(r"https?://([\w-]+)\.bamboohr\.com/careers/\d", u)
        return f"bamboohr:{m[1].lower()}" if m else ""
    return ""


LISTS = ["https://raw.githubusercontent.com/vanshb03/Summer2027-Internships/dev/.github/scripts/listings.json",
         "https://raw.githubusercontent.com/SimplifyJobs/Summer2027-Internships/dev/.github/scripts/listings.json"]


# Employers that hire new graduates, so most also take interns. Their boards go into the slow rotation, never the fast one.
WIDER = ["https://raw.githubusercontent.com/SimplifyJobs/New-Grad-Positions/dev/.github/scripts/listings.json"]


def boards_from_lists(lists=None):
    """Community lists tell us which employers to ask. Only board addresses are taken from them, never their rows."""
    found = collections.Counter()
    names = {}
    for url in lists or LISTS:
        try:
            for x in getj(url, timeout=90):
                if not x.get("active"):
                    continue
                u = x["url"]
                src = "greenhouse" if "greenhouse.io" in u else "ashby" if "ashbyhq" in u else "lever" if "lever.co" in u else "workday" if "myworkdayjobs" in u else ""
                b = src and board_of(src, u.split("?")[0] + "/")
                if b:
                    found[b] += 1
                    names[b] = x["company_name"]
        except Exception as e:
            print("  list failed", url[:70], str(e)[:80])
    return found, names


def greenhouse_directory():
    """Company name -> Greenhouse slug, for employers that hide the board behind their own domain."""
    try:
        text = get("https://raw.githubusercontent.com/kalil0321/ats-scrapers/main/ats-companies/greenhouse.csv").decode()
        return {r["name"].strip().lower(): r["slug"].strip().lower() for r in csv.DictReader(io.StringIO(text)) if r.get("slug")}
    except Exception as e:
        print("  directory failed", str(e)[:80])
        return {}


def poll(boards, known, deadline):
    """boards: iterable of 'reader:id'. Yields (board, live keys or None, new raw jobs)."""
    ok = bad = gone = 0
    refused = collections.Counter()

    def one(b):
        if time.time() > deadline:
            return b, "late", None
        kind, ident = b.split(":", 1)
        if refused[kind] >= REFUSALS:
            return b, "left alone", None
        try:
            answer = READ[kind](ident, known)
            refused[kind] = 0
            return b, "ok", answer
        except Gone:
            return b, "gone", None
        except Exception as e:
            if getattr(e, "code", 0) == 429:
                refused[kind] += 1
            return b, f"{type(e).__name__}: {str(e)[:80]}", None

    results, errors = [], collections.Counter()
    pools = {kind: cf.ThreadPoolExecutor(n) for kind, n in WORKERS.items()}
    for done in cf.as_completed([pools[b.split(":")[0]].submit(one, b) for b in boards]):
        b, status, r = done.result()
        if status == "ok":
            ok += 1
            results.append((b, *r))
        elif status == "gone":
            gone += 1
        else:
            bad += 1
            errors[f"{b.split(':')[0]} {status[:60]}"] += 1
    for pool in pools.values():
        pool.shutdown()
    print(f"boards ok={ok} gone={gone} failed={bad}", dict(errors.most_common(8)))
    return results
