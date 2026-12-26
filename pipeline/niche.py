"""Niche, public, no-login sources of student internships that are not an ATS board: a hardware job board, open community
lists that read employers' own career pages (quant, hardware/engineering, software), Hacker News "Who is hiring", and
USAJOBS Pathways (only when a free API key is given). The vetting of each (robots.txt, terms, volume) is in research/sources/NICHE.md.

    import niche
    rows = niche.read(known)        # raw jobs, the shape extract.extract takes; keys are "niche-<source>:<id>"
    niche.SOURCES                   # name -> metadata (label, url, kind, license, attribution, expected volume, delay, enabled)
    niche.LIVE                      # source -> keys the last read() saw listed, for sources whose whole list was read
    niche.STATS                     # source -> {"rows": n, "error": "..."}  for the last read()

Switches: SOURCES[name]["enabled"]; env NICHE_OFF="a,b" turns sources off, NICHE_ONLY="a,b" runs only those.
Politeness: each source has its own pause between requests to one host ("delay", seconds), robots.txt is read once per host and obeyed
(`api` sources, which are asked with a registered key under the provider's API terms, are the exception), and the User-Agent says who we are.
"""

import datetime as dt
import gzip
import hashlib
import html
import json
import os
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser

import extract

UA = "internship-index/1.0 (+https://github.com/kalebtkim/internships)"
RAW = "https://raw.githubusercontent.com"

# expected_us: rows extract.extract kept as US undergraduate internships in the live run of 2026-12-25 (see research/sources/NICHE.md); new: of those, not already in the index.
SOURCES = {
    "openhardware": {"label": "OpenHardwareJobs", "url": "https://openhardwarejobs.com/students", "kind": "html + JSON-LD", "license": "none stated; robots.txt allows /jobs", "attribution": "",
                     "focus": "hardware", "expected_rows": 220, "expected_us": 80, "delay": 1.0, "enabled": True},
    "coawp": {"label": "US Engineering Internships 2027 (coawp-com)", "url": f"{RAW}/coawp-com/US-Engineering-Internships-2027/main/listings.json", "kind": "json", "license": "CC-BY-4.0",
              "attribution": "Listings from github.com/coawp-com/US-Engineering-Internships-2027 (CC BY 4.0)", "focus": "hardware, engineering, all industries", "expected_rows": 2900, "expected_us": 2750, "delay": 1.0, "enabled": True},
    "applyguy": {"label": "ApplyGuy 2027 Internships", "url": f"{RAW}/ApplyGuy/2027-Internships/main/data/internships.json", "kind": "json", "license": "CC-BY-4.0",
                 "attribution": "Listings from github.com/ApplyGuy/2027-Internships (CC BY 4.0)", "focus": "software", "expected_rows": 280, "expected_us": 260, "delay": 1.0, "enabled": True},
    "kevin": {"label": "TrueInterview Summer 2027 Tech Internships", "url": f"{RAW}/kevin-2023-code/Summer-2027-Tech-Internships/main/.github/scripts/listings.json", "kind": "json", "license": "MIT",
              "attribution": "Listings from github.com/kevin-2023-code/Summer-2027-Tech-Internships (MIT)", "focus": "software, data, quant", "expected_rows": 2240, "expected_us": 840, "delay": 1.0, "enabled": True},
    "quantscraper": {"label": "QuantScraper 2027 internship lists", "url": f"{RAW}/quant-scraper/Quant-Internships-New-Grad-2027/main/README.md", "kind": "markdown", "license": "none stated (facts: firm, role, place, employer link)",
                     "attribution": "Listings from github.com/quant-scraper (quant, big tech and AI student role lists)", "focus": "quant, software", "expected_rows": 3350, "expected_us": 380, "delay": 1.0, "enabled": True},
    "speedyapply": {"label": "SpeedyApply 2027 SWE and AI college jobs", "url": f"{RAW}/speedyapply/2027-SWE-College-Jobs/main/README.md", "kind": "markdown", "license": "none stated (facts: company, role, place, pay, employer link)",
                    "attribution": "Listings from github.com/speedyapply (2027-SWE-College-Jobs, 2027-AI-College-Jobs)", "focus": "software, AI, quant", "expected_rows": 1400, "expected_us": 1300, "delay": 1.0, "enabled": True},
    "jobbie": {"label": "Jobbie Summer 2027 Tech Internships", "url": f"{RAW}/jobbie-bot/Summer-2027-Tech-Internships/main/README.md", "kind": "markdown", "license": "MIT",
               "attribution": "Listings from github.com/jobbie-bot/Summer-2027-Tech-Internships (MIT)", "focus": "all industries", "expected_rows": 174, "expected_us": 152, "delay": 1.0, "enabled": True},
    "hn": {"label": "Hacker News: Ask HN: Who is hiring?", "url": "https://hn.algolia.com/api/v1/", "kind": "json (HN Search API)", "license": "public API", "attribution": "", "focus": "startups, software",
           "expected_rows": 15, "expected_us": 8, "delay": 1.0, "enabled": True},
    "usajobs": {"label": "USAJOBS Pathways internships", "url": "https://data.usajobs.gov/api/search", "kind": "json (needs a free API key: env USAJOBS_KEY, USAJOBS_EMAIL)", "license": "US government work, API terms apply",
                "attribution": "", "focus": "government, all fields", "expected_rows": None, "expected_us": None, "delay": 1.0, "enabled": bool(os.environ.get("USAJOBS_KEY")), "api": True},
}

LIVE, STATS = {}, {}
_lock = threading.Lock()
_last = {}          # host -> time of its last request
_robots = {}        # origin -> RobotFileParser or False (unreadable: nothing is asked)


def pace(host, delay):
    """At most one request per `delay` seconds to a host."""
    with _lock:
        wait = _last.get(host, 0) + delay - time.monotonic()
        _last[host] = time.monotonic() + max(wait, 0)
    if wait > 0:
        time.sleep(wait)


def get(url, headers=None, delay=1.0, timeout=40, tries=3):
    host = urllib.parse.urlsplit(url).netloc
    for attempt in range(tries):
        pace(host, delay)
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "gzip", **(headers or {})})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                raw = r.read()
                return gzip.decompress(raw) if r.headers.get("Content-Encoding") == "gzip" else raw
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504) and attempt < tries - 1:
                time.sleep(min(float(e.headers.get("Retry-After") or 0) or 5.0 * (attempt + 1), 60))
                continue
            raise
        except (urllib.error.URLError, TimeoutError):
            if attempt == tries - 1:
                raise
            time.sleep(3.0 * (attempt + 1))


def allowed(url, delay=1.0):
    """robots.txt of the host, read once. No file (404 and the like) allows everything; a file that cannot be read allows nothing."""
    p = urllib.parse.urlsplit(url)
    origin = f"{p.scheme}://{p.netloc}"
    if origin not in _robots:
        rp = urllib.robotparser.RobotFileParser()
        try:
            rp.parse(get(origin + "/robots.txt", delay=delay, tries=1).decode("utf-8", "replace").splitlines())
            _robots[origin] = rp
        except urllib.error.HTTPError as e:
            _robots[origin] = e.code in (404, 410)      # no file: all is allowed; refused or broken: nothing is asked
        except Exception:
            _robots[origin] = False
    rp = _robots[origin]
    return rp is True or (rp is not False and rp.can_fetch(UA, url))


def fetch(name, url, headers=None):
    """One request for a source: robots.txt obeyed (unless the source is a keyed API), paced, retried."""
    src = SOURCES[name]
    if not src.get("api") and not allowed(url, src["delay"]):
        raise PermissionError("robots.txt disallows " + url)
    return get(url, headers=headers, delay=src["delay"])


def fetchj(name, url, headers=None):
    return json.loads(fetch(name, url, headers))


# ---------------------------------------------------------------- shared helpers

_TRACK = re.compile(r"^(utm_\w+|ref|gh_src|source|src|ref_src)$", re.I)


def clean_url(u):
    p = urllib.parse.urlsplit(html.unescape(u).strip())
    q = [(k, v) for k, v in urllib.parse.parse_qsl(p.query, keep_blank_values=True) if not _TRACK.match(k)]
    return urllib.parse.urlunsplit((p.scheme, p.netloc, p.path, urllib.parse.urlencode(q), ""))


def digest(url):
    p = urllib.parse.urlsplit(url)
    return hashlib.sha1((p.netloc.lower().removeprefix("www.") + p.path.rstrip("/") + "?" + p.query).encode()).hexdigest()[:16]


def iso_date(s):
    m = re.match(r"\d{4}-\d{2}-\d{2}", s or "")
    return m.group(0) if m else None


def job(source, ident, title, company, location, url, description=None, posted=None, **more):
    return {"key": f"niche-{source}:{ident}", "source": source, "title": title, "company": company, "location": location, "description": description, "posted_at": posted, "url": url,
            "application_deadline": more.pop("application_deadline", None), "department": more.pop("department", None), **{k: v for k, v in more.items() if v is not None}}


def likely_us(location):
    """Cheap list-level pruning before a detail page is fetched: a place that plainly is not in the US costs no request."""
    return extract.in_us(location or "", None) or bool(extract.NO_PLACE.fullmatch(location or ""))


# ---------------------------------------------------------------- OpenHardwareJobs (hardware only; the Apply button goes to the employer)

_OHJ_CARD = re.compile(r'<h3[^>]*><a href="(/jobs/[^"]+)"[^>]*>(.*?)</a></h3>\s*<p[^>]*><span[^>]*>(.*?)</span><span[^>]*>·</span>(.*?)(?:<!--|</p>)', re.S)
_LD = re.compile(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>', re.S)


def openhardware(known):
    site = "https://openhardwarejobs.com"
    page = fetch("openhardware", site + "/students").decode("utf-8", "replace")
    live, out = set(), []
    for m in _OHJ_CARD.finditer(page):
        path, title, company, place = (html.unescape(re.sub(r"<[^>]+>", "", x)).strip() for x in m.groups())
        if not extract.IS_INTERN.search(title) or extract.NOT_INTERN.search(title):       # the page also lists junior roles
            continue
        slug = path.rsplit("/", 1)[1]
        key = f"niche-openhardware:{slug}"
        live.add(key)
        if key in known or not likely_us(place):
            continue
        detail = fetch("openhardware", site + path).decode("utf-8", "replace")
        ld = next((d for x in _LD.findall(detail) if (d := json.loads(x)).get("@type") == "JobPosting"), None)
        if not ld:
            continue
        apply = re.search(r'applyUrl:"([^"]+)"', detail)
        out.append(job("openhardware", slug, ld.get("title") or title, (ld.get("hiringOrganization") or {}).get("name") or company, place, apply.group(1) if apply else site + path,
                       ld.get("description"), iso_date(ld.get("datePosted")), department=ld.get("occupationalCategory"), employment_type="INTERN"))
    return live, out


# ---------------------------------------------------------------- community JSON lists

def coawp(known):
    rows = fetchj("coawp", SOURCES["coawp"]["url"])
    live, out = set(), []
    for j in rows:
        if j.get("type") not in ("internship", "co_op") or not j.get("apply_url"):
            continue
        key = f"niche-coawp:{j['id']}"
        live.add(key)
        if key in known:
            continue
        majors = ", ".join(m.replace("_", " ") for m in j.get("majors") or [])
        out.append(job("coawp", j["id"], j["title"], j["company"], "; ".join(j.get("locations") or []), clean_url(j["apply_url"]),
                       " ".join(x for x in ("Student co-op." if j["type"] == "co_op" else "", f"Majors: {majors}." if majors else "") if x) or None, iso_date(j.get("posted")),
                       employment_type="INTERN", workplace_type=j.get("work_mode") if j.get("work_mode") in ("remote", "hybrid", "onsite") else None))
    return live, out


def applyguy(known):
    jobs = fetchj("applyguy", SOURCES["applyguy"]["url"])["jobs"]
    live, out = set(), []
    for j in jobs:
        if not j.get("listingUrl"):           # without it the link is ApplyGuy's own page
            continue
        key = f"niche-applyguy:{j['id']}"
        live.add(key)
        if key in known:
            continue
        out.append(job("applyguy", j["id"], j["title"], j["company"], j.get("location"), clean_url(j["listingUrl"]), None, iso_date(j.get("posted")), department=j.get("category")))
    return live, out


def kevin(known):
    jobs = fetchj("kevin", SOURCES["kevin"]["url"])["listings"]
    live, out = set(), []
    for j in jobs:
        if not j.get("applyUrl"):             # without it the link is TrueInterview's own page
            continue
        key = f"niche-kevin:{j['id']}"
        live.add(key)
        if key in known:
            continue
        countries = j.get("countries") or []
        out.append(job("kevin", j["id"], j["title"], j["company"], "; ".join(j.get("locations") or []), clean_url(j["applyUrl"]), None, iso_date(j.get("postedAt")),
                       department=j.get("category"), country_iso="US" if countries == ["United States"] else None,
                       workplace_type={"remote": "remote", "hybrid": "hybrid", "onsite": "onsite"}.get(j.get("remote"))))
    return live, out


# ---------------------------------------------------------------- community markdown lists

_AGG = re.compile(r"(^|\.)(imgur\.com|github\.com|githubusercontent\.com|internping\.com|getajob\.now|applyguy\.ai|aplyr\.ai|quant-scraper\.com|openhardwarejobs\.com|trueinterview\.io|"
                  r"simplify\.jobs|shields\.io|discord\.com|discord\.gg|speedyapply\.com|go\.vansh\.nyc|zapplyjobs\.com)$", re.I)
_LINK = re.compile(r"\]\((https?://[^)\s]+)\)|href=\"(https?://[^\"]+)\"")
_CELL = re.compile(r"(?<!\\)\|")


def plain_cell(c):
    c = re.sub(r"<br\s*/?>", " ", c)
    c = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", c)
    c = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", c)
    c = re.sub(r"<[^>]+>", " ", c)
    return re.sub(r"\s+", " ", html.unescape(c.replace("**", "").replace("`", ""))).strip()


def table_rows(text, sections=None):
    """Rows of every markdown table that has company, role and location columns: dicts with company, title, location, pay, url, section.
    A "↳" or empty company is the company above. The link is the first one in the row that is not an aggregator's own page or an image.
    `sections`: wanted(h2) -> bool, to keep only some "## " parts of the file; the nearest "### " heading is the row's section."""
    head, h2, h3, prev, cols = None, "", "", "", None
    for ln in text.splitlines():
        if ln.startswith("## "):
            h2, h3, head = ln[3:].strip(), "", None
            continue
        if ln.startswith("### "):
            h3, head = ln[4:].strip(), None
            continue
        if not ln.startswith("|"):
            continue
        cells = [c.strip() for c in _CELL.split(ln.strip().strip("|"))]
        if all(re.fullmatch(r":?-{2,}:?", c) for c in cells if c):
            continue
        names = [plain_cell(c).lower() for c in cells]
        if "company" in names and ("role" in names or "position" in names) and ("location" in names or "locations" in names):
            head = names
            cols = {n: head.index(n) for n in ("company", "role", "position", "location", "locations", "salary", "disclosed pay", "posted", "date", "posting", "link", "apply") if n in head}
            continue
        if not head or len(cells) < len(head) - 1 or (sections and not sections(h2)):
            continue

        def cell(*ns):
            return next((cells[cols[n]] for n in ns if n in cols and cols[n] < len(cells)), "")
        company = plain_cell(cell("company"))
        if company in ("", "↳"):
            company = prev
        else:
            prev = company
        urls = []
        for c in [cell("posting", "link", "apply"), cell("role", "position"), *(x for i, x in enumerate(cells) if i != cols["company"])]:    # the apply cell, then the role's, never the company's own site
            urls += [clean_url(a or b) for a, b in _LINK.findall(c)]
        urls = [u for u in urls if not _AGG.search(urllib.parse.urlsplit(u).netloc) and not re.search(r"\.(png|svg|jpe?g|gif)$", urllib.parse.urlsplit(u).path)]
        title = plain_cell(cell("role", "position"))
        if not (company and title and urls):
            continue
        yield {"company": company, "title": title, "location": plain_cell(cell("location", "locations")), "pay": plain_cell(cell("salary", "disclosed pay")), "posted": iso_date(plain_cell(cell("posted", "date"))), "url": urls[0], "section": h3 or h2}


def md_jobs(name, files, known, sections=None, split_pay=False):
    live, out, seen = set(), [], set()
    for path in files:
        text = fetch(name, f"{RAW}/{path}").decode("utf-8", "replace")
        for r in table_rows(text, sections):
            title, pay = r["title"], r["pay"]
            if split_pay and " · " in title:            # "Intern, Electrical Engineering (Thermal) · $22 – $27/hr"
                title, pay = (x.strip() for x in title.rsplit(" · ", 1))
            key = f"niche-{name}:{digest(r['url'])}"
            if key in seen:
                continue
            seen.add(key)
            live.add(key)
            if key in known:
                continue
            out.append(job(name, digest(r["url"]), title, r["company"], r["location"], r["url"], f"Pay: {pay}." if pay and pay not in ("—", "-") else None, r["posted"], department=r["section"]))
    return live, out


def quantscraper(known):
    only = lambda h2: h2.strip().lower() == "internships"        # the file goes on with graduate roles and programmes
    files = ["quant-scraper/Quant-Internships-New-Grad-2027/main/README.md", "quant-scraper/Big-Tech-Student-Roles/main/README.md", "quant-scraper/AI-Student-Roles/main/README.md"]
    return md_jobs("quantscraper", files, known, only)


def speedyapply(known):
    files = ["speedyapply/2027-SWE-College-Jobs/main/README.md", "speedyapply/2027-AI-College-Jobs/main/README.md"]
    return md_jobs("speedyapply", files, known, lambda h2: "usa" in h2.lower() and "intern" in h2.lower())


def jobbie(known):
    return md_jobs("jobbie", ["jobbie-bot/Summer-2027-Tech-Internships/main/README.md"], known, lambda h2: "intern" in h2.lower(), split_pay=True)


# ---------------------------------------------------------------- Hacker News "Who is hiring?"

HN = "https://hn.algolia.com/api/v1"
MONTHS = 3


def hn(known):
    stories = fetchj("hn", f"{HN}/search_by_date?tags=story,author_whoishiring&hitsPerPage=12")["hits"]
    threads = [s for s in stories if re.match(r"Ask HN: Who is hiring\?", s.get("title") or "")][:MONTHS]
    out = []
    for s in threads:
        sid = s["objectID"]
        page = 0
        while True:
            r = fetchj("hn", f"{HN}/search?tags=comment,story_{sid}&query=intern&hitsPerPage=200&page={page}")
            for c in r["hits"]:
                if str(c.get("parent_id")) != sid or f"niche-hn:{c['objectID']}" in known:
                    continue
                j = hn_post(c, sid)
                if j:
                    out.append(j)
            page += 1
            if page >= r.get("nbPages", 1):
                break
    return None, out        # whole threads are not read, only what mentions an intern: nothing may be closed from this


def hn_post(c, sid):
    """A top-level comment is "Company | Role | Place | ..." on its first line. Only one that names an internship role in that line is a posting."""
    body = c.get("comment_text") or ""
    first = re.split(r"<p>|\n", body, 1)[0]
    head = [x.strip() for x in extract.plain(first).split("|")]
    if len(head) < 3:
        return None
    roles = [x for x in head[1:] if 3 <= len(x) <= 120 and re.search(r"\b(?:interns?|internships?|co-?ops?)\b", x, re.I) and not re.search(r"\b(?:full[- ]?time|part[- ]?time|visa|remote|onsite|hybrid)\b", x, re.I)]
    if not roles:
        return None
    text = extract.plain(body)
    place = next((x for x in head[1:] if x not in roles and extract.in_us(x, None) and not re.search(r"\b(?:full[- ]?time|visa)\b", x, re.I)), "")
    link = next((u for u in re.findall(r'href="(https?://[^"]+)"', body) if "news.ycombinator.com" not in u), None)
    return job("hn", c["objectID"], roles[0], head[0], place, clean_url(link) if link else f"https://news.ycombinator.com/item?id={c['objectID']}", text, c.get("created_at"), employment_type="INTERN")


# ---------------------------------------------------------------- USAJOBS Pathways (student hiring path); needs a free key from developer.usajobs.gov

def usajobs(known):
    key = os.environ.get("USAJOBS_KEY")
    if not key:
        return None, []
    headers = {"Host": "data.usajobs.gov", "User-Agent": os.environ.get("USAJOBS_EMAIL") or UA, "Authorization-Key": key}
    live, out, page = set(), [], 1
    while True:
        r = fetchj("usajobs", f"https://data.usajobs.gov/api/search?HiringPath=student&Fields=Full&ResultsPerPage=500&Page={page}", headers)["SearchResult"]
        for it in r["SearchResultItems"]:
            d, k = it["MatchedObjectDescriptor"], f"niche-usajobs:{it['MatchedObjectId']}"
            live.add(k)
            if k in known:
                continue
            det = (d.get("UserArea") or {}).get("Details") or {}
            pay = next((p for p in d.get("PositionRemuneration") or [] if p.get("RateIntervalCode") == "PA"), None)
            places = d.get("PositionLocation") or []
            text = "\n".join(x for x in (det.get("JobSummary"), det.get("MajorDuties") if isinstance(det.get("MajorDuties"), str) else " ".join(det.get("MajorDuties") or []), d.get("QualificationSummary"), det.get("Education")) if x)
            out.append(job("usajobs", it["MatchedObjectId"], d["PositionTitle"], d.get("OrganizationName") or d.get("DepartmentName"), d.get("PositionLocationDisplay"),
                           (d.get("ApplyURI") or [d.get("PositionURI")])[0], text, iso_date(d.get("PublicationStartDate")), application_deadline=iso_date(d.get("ApplicationCloseDate")),
                           department=", ".join(c["Name"] for c in d.get("JobCategory") or []),
                           country_iso="US" if places and all(p.get("CountryCode") == "United States" for p in places) else None,
                           **({"salary_min": float(pay["MinimumRange"]), "salary_max": float(pay["MaximumRange"]), "salary_currency": "USD"} if pay else {})))
        if page >= int(r["UserArea"]["NumberOfPages"]):
            return live, out
        page += 1


READERS = {"openhardware": openhardware, "coawp": coawp, "applyguy": applyguy, "kevin": kevin, "quantscraper": quantscraper, "speedyapply": speedyapply, "jobbie": jobbie, "hn": hn, "usajobs": usajobs}


def enabled():
    only = {x for x in os.environ.get("NICHE_ONLY", "").replace(" ", "").split(",") if x}
    off = {x for x in os.environ.get("NICHE_OFF", "").replace(" ", "").split(",") if x}
    return [n for n, s in SOURCES.items() if (n in only if only else s["enabled"]) and n not in off]


def read(known):
    """Raw jobs from every enabled source, for keys not in `known`; a source that fails costs only its own rows. The same apply link from two sources is kept once."""
    LIVE.clear()
    STATS.clear()
    out, urls = [], set()
    for name in enabled():
        try:
            live, rows = READERS[name](known)
        except Exception as e:
            STATS[name] = {"rows": 0, "error": f"{type(e).__name__}: {str(e)[:120]}"}
            continue
        if live is not None:
            LIVE[name] = live
        mine = 0
        for j in rows:
            u = re.sub(r"^https?://(?:www\.)?", "", j["url"].split("#")[0]).rstrip("/").lower()
            if u in urls:
                continue
            urls.add(u)
            out.append(j)
            mine += 1
        STATS[name] = {"rows": mine}
    return out
