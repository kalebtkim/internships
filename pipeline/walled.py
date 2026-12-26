"""Sites that put a bot wall in front of their public listings (Indeed, Glassdoor, LinkedIn, IEEE, ACM, SWE Career Center, Citadel, Meta,
eFinancialCareers, HiringCafe), read through the Worker's relay when the runner is refused. The evidence and each verdict are in
research/sources/WALLED.md.

    import walled
    rows = walled.read(known)       # raw jobs, the shape extract.extract takes; keys are "walled-<source>:<id>"
    walled.SOURCES                  # source -> {label, url, kind, focus, delay, enabled, ...}
    walled.LIVE                     # source -> keys the last read() saw, only for a source whose whole list was read (efinancial)
    walled.STATS                    # source -> {"rows": n} or {"rows": 0, "error": "..."}

Switches: SOURCES[source]["enabled"]; env WALLED_OFF="indeed,glassdoor" and WALLED_ONLY="indeed". Requests go through `get`: the Worker relay
(relay.js, fresh.relay) when RELAY_URL and the Actions token are present, else the runner itself; the identified User-Agent, robots.txt read
once and obeyed (LinkedIn's robots.txt disallows every bot; its public guest endpoint is read on purpose - see SOURCES), one request a second
per host. No login and no evading: the relay only changes where the request comes from, not how it looks.
"""

import concurrent.futures as cf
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
import fresh
import niche

UA = niche.UA
BROWSER_ACCEPT = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"

SOURCES = {
    "efinancial": {"label": "eFinancialCareers jobs", "url": "https://www.efinancialcareers.com/jobs/internship", "kind": "json (public job search API)",
                   "focus": "finance, quant, software", "delay": 1.0, "enabled": True, "whole": True, "pages": 25},
    "indeed": {"label": "Indeed internships", "url": "https://www.indeed.com/jobs?q=internship&l=United%20States", "kind": "html listing",
               "focus": "all industries", "delay": 1.0, "enabled": True, "pages": 3},
    "glassdoor": {"label": "Glassdoor internships", "url": "https://www.glassdoor.com/Job/intern-jobs-SRCH_KO0,6.htm", "kind": "html listing",
                  "focus": "all industries", "delay": 2.0, "enabled": True, "pages": 3},
    "ieee": {"label": "IEEE Job Site", "url": "https://jobs.ieee.org/jobs/internship/", "kind": "html + JSON-LD", "focus": "engineering, hardware, CS",
             "delay": 1.0, "enabled": True, "keywords": ("internship", "intern"), "pages": 2},
    "acm": {"label": "ACM Career & Job Center", "url": "https://jobs.acm.org/jobs/internship/", "kind": "html + JSON-LD", "focus": "computing", "delay": 1.0, "enabled": True,
            "keywords": ("internship", "intern"), "pages": 2},
    "swe": {"label": "SWE Career Center", "url": "https://careers.swe.org/jobs/?keywords=internship", "kind": "html + JSON-LD", "focus": "engineering", "delay": 1.0, "enabled": True,
            "pages": 5},
    "citadel": {"label": "Citadel careers", "url": "https://www.citadel.com/careers/open-opportunities/?experience-filter=Internships", "kind": "html + embedded JSON",
                "focus": "quant, trading, software", "delay": 1.0, "enabled": True},
    "citadelsec": {"label": "Citadel Securities careers", "url": "https://www.citadelsecurities.com/careers/open-opportunities/?experience-filter=Internships",
                   "kind": "html + embedded JSON", "focus": "quant, trading, software", "delay": 1.0, "enabled": True},
    "meta": {"label": "Meta careers", "url": "https://www.metacareers.com/jobsearch/sitemap.xml", "kind": "sitemap + JSON-LD JobPosting", "focus": "software, hardware, AI",
             "delay": 1.0, "enabled": True, "slice": 40},
    "linkedin": {"label": "LinkedIn public job search (guest)", "url": "https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=internship&location=United%20States",
                 "kind": "html (guest endpoint)", "focus": "all industries", "delay": 2.0, "enabled": True, "pages": 4, "robots": "override"},
    "hiringcafe": {"label": "HiringCafe new jobs", "url": "https://hiringcafe.com/", "kind": "html + embedded JSON", "focus": "software, startups", "delay": 1.0, "enabled": True},
}

LIVE, STATS = {}, {}
_lock = threading.Lock()
_last = {}
_robots = {}


# ---------------------------------------------------------------- transport

def _direct(url, accept):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": accept, "Accept-Language": "en-US,en;q=0.9"})
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers or {}), e.read() or b""


def _transport(url, accept, delay, tries=2):
    """(status, headers, body): through the Worker relay when it is there (relay.js accepts these hosts), else the runner itself."""
    for attempt in range(tries):
        with _lock:
            wait = _last.get(url.split("/")[2], 0) + delay - time.monotonic()
            _last[url.split("/")[2]] = time.monotonic() + max(wait, 0)
        if wait > 0:
            time.sleep(wait)
        got = fresh.relay(url, timeout=40) if fresh.RELAY and os.environ.get("ACTIONS_ID_TOKEN_REQUEST_URL") else None
        if got:
            status, headers, body = got
        else:
            try:
                status, headers, body = _direct(url, accept)
            except Exception as e:
                if attempt == tries - 1:
                    raise
                time.sleep(2.0)
                continue
        if status in (429, 500, 502, 503, 504) and attempt < tries - 1:
            time.sleep(2.0 * (attempt + 1))
            continue
        return status, headers, body
    raise AssertionError("unreachable")


def _robots_ok(url):
    """robots.txt of the host, read once through the same path, with the project's User-Agent. A missing file allows; a broken one allows (so sites without a robots.txt are not lost)."""
    p = urllib.parse.urlsplit(url)
    origin = f"{p.scheme}://{p.netloc}"
    with _lock:
        cached = _robots.get(origin)
    if cached is None:
        try:
            status, _, body = _transport(origin + "/robots.txt", "text/plain", 0.5, tries=1)
            cached = body.decode("utf-8", "replace") if status == 200 else "<all>"
        except Exception:
            cached = "<all>"
        with _lock:
            _robots[origin] = cached
    if cached == "<all>":
        return True
    rp = urllib.robotparser.RobotFileParser()
    rp.parse(cached.splitlines())
    return rp.can_fetch(UA, url)


def fetch(name, url, accept=BROWSER_ACCEPT):
    src = SOURCES[name]
    if src.get("robots") != "override" and not _robots_ok(url):
        raise PermissionError("robots.txt disallows " + url)
    status, headers, body = _transport(url, accept, src["delay"])
    for _ in range(3):
        if status not in (301, 302, 303, 307, 308):
            break
        loc = (headers or {}).get("location") or (headers or {}).get("Location")
        if not loc:
            break
        url = urllib.parse.urljoin(url, loc)
        status, headers, body = _transport(url, accept, src["delay"])
    if status != 200:
        raise urllib.error.HTTPError(url, status, "unexpected status", None, None)
    return body


def fetchj(name, url):
    return json.loads(fetch(name, url, accept="application/json"))


# ---------------------------------------------------------------- helpers

def job(source, ident, title, company, location, url, description=None, posted=None, **more):
    return {"key": f"walled-{source}:{ident}", "source": source, "title": title, "company": company, "location": location, "description": description, "posted_at": posted, "url": url,
            "department": more.pop("department", None), **{k: v for k, v in more.items() if v is not None}}


def _unesc(s):
    """The encoded spaces Madgex's onclick writes (`\\x20`) and HTML entities."""
    s = re.sub(r"\\x([0-9a-fA-F]{2})", lambda m: chr(int(m.group(1), 16)), s or "")
    return re.sub(r"\s+", " ", html.unescape(s)).strip()


def _ld(page):
    """Every schema.org object in the page's JSON-LD scripts, @graph members included. Trailing commas (IEEE's own pages have them) are tolerated."""
    out = []
    for m in re.finditer(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>', page, re.S):
        raw = re.sub(r",\s*([}\]])", r"\1", m.group(1))
        try:
            d = json.loads(raw, strict=False)
        except ValueError:
            continue
        for x in d if isinstance(d, list) else [d]:
            if isinstance(x, dict):
                out.append(x)
                if isinstance(x.get("@graph"), list):
                    out.extend(y for y in x["@graph"] if isinstance(y, dict))
    return out


_STRIP = re.compile(r"<[^>]+>")


def _txt(s):
    return re.sub(r"\s+", " ", html.unescape(_STRIP.sub(" ", s or ""))).strip()


# ---------------------------------------------------------------- eFinancialCareers: its own public search API (works from anywhere, no relay needed)

EFIN = "https://job-search-ui.efinancialcareers.com/v1/efc/jobs/search"
EFIN_SITE = "https://www.efinancialcareers.com"


def efinancial(known):
    base = f"{EFIN}?q=internship&countryCode2=US&radius=50&radiusUnit=mi&page=%d&pageSize=100&currencyCode=USD&culture=en&recommendations=false&fj=false&includeRemote=false&includeUnspecifiedSalary=true"
    d = fetchj("efinancial", base % 1)
    meta, rows = d.get("meta") or {}, d.get("data") or []
    pages = int(meta.get("pageCount") or 1)
    whole = pages <= SOURCES["efinancial"]["pages"]
    pages = min(pages, SOURCES["efinancial"]["pages"])
    live, out = set(), []
    for p in range(1, pages + 1):
        if p > 1:
            rows = (fetchj("efinancial", base % p) or {}).get("data") or []
        for j in rows:
            ident = j.get("id") or j.get("jobId")
            if not ident:
                continue
            key = f"walled-efinancial:{ident}"
            live.add(key)
            if key in known:
                continue
            loc = j.get("jobLocation") or {}
            us = 1 if loc.get("country") == "United States" else 0
            path = j.get("detailsPageUrl") or ""
            url = EFIN_SITE + path if path.startswith("/") else (path or EFIN_SITE)
            out.append(job("efinancial", ident, _txt(j.get("title")), j.get("companyName") or j.get("clientBrandName"), loc.get("displayName"), url,
                           j.get("description"), niche.iso_date(j.get("postedDate")),
                           application_deadline=niche.iso_date(j.get("expirationDate")) if j.get("expirationDateType") == "INVENTORY" else None,
                           salary_summary=j.get("salary") or None,
                           employment_type="INTERN" if re.search(r"intern", j.get("title") or "", re.I) else None,
                           country_iso="US" if us else None,
                           department=", ".join(j.get("sectors") or []) or None))
    return (live if whole else None), out


# ---------------------------------------------------------------- Indeed: the intern search page; cards give title, company and place, not the text

INDEED_CARD = re.compile(r'<a[^>]*data-jk="([a-f0-9]{16})"[^>]*aria-label="full details of ([^"]*)"')


def indeed(known):
    live, out, seen = set(), [], set()
    for page in range(1, SOURCES["indeed"]["pages"] + 1):
        url = f"https://www.indeed.com/jobs?q=internship&l=United%20States&page={page}"
        try:
            page_html = fetch("indeed", url).decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            if page == 1:
                raise
            break
        chunks = re.split(r"(?=<a[^>]*data-jk=)", page_html)[1:]
        got = 0
        for c in chunks:
            m = INDEED_CARD.search(c)
            if not m or m.group(1) in seen:
                continue
            jk, title = m.group(1), _txt(m.group(2))
            seen.add(jk)
            got += 1
            co = re.search(r'data-testid="company-name"[^>]*>\s*(?:<a[^>]*>)?\s*([^<]+)', c)
            loc = re.search(r'data-testid="text-location"[^>]*>\s*(?:<span[^>]*>)?\s*([^<]+)', c)
            out.append(job("indeed", jk, title, html.unescape(co.group(1)).strip() if co else None, html.unescape(loc.group(1)).strip() if loc else None,
                           f"https://www.indeed.com/viewjob?jk={jk}", None, None))
        if not got:
            break
    return None, out


# ---------------------------------------------------------------- Glassdoor: the intern search page (cards carry a snippet)

GD_CARD = re.compile(r'(?=<div class="JobCard_jobCardContainer__)')


def glassdoor(known):
    out, seen = [], set()
    for page in range(1, SOURCES["glassdoor"]["pages"] + 1):
        url = f"https://www.glassdoor.com/Job/intern-jobs-SRCH_KO0,6.htm?page={page}"
        try:
            page_html = fetch("glassdoor", url).decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            if page == 1:
                raise
            break
        for c in GD_CARD.split(page_html)[1:]:
            t = re.search(r'data-test="job-title"[^>]*href="([^"]+)"[^>]*>(.*?)</a>', c, re.S)
            if not t or t.group(1) in seen:
                continue
            u = html.unescape(t.group(1))
            seen.add(u)
            ident = re.search(r"job-title-(\d+)", c)
            co = re.search(r"EmployerProfile_compactEmployerName[^>]*>(.*?)</span>", c, re.S)
            loc = re.search(r'data-test="emp-location"[^>]*>(.*?)</div>', c, re.S)
            snip = re.search(r'data-test="descSnippet"[^>]*>(.*?)</div>', c, re.S)
            out.append(job("glassdoor", ident.group(1) if ident else url.rsplit("/", 1)[-1], _txt(t.group(2)), _txt(co.group(1)) if co else None,
                           _txt(loc.group(1)) if loc else None, u, _txt(snip.group(1)) if snip else None, None))
    return None, out


# ---------------------------------------------------------------- Madgex job boards: IEEE, ACM and SWE Career Center (same platform)

MADGEX_CARD = re.compile(r'(?=<div\s+class="job-card)')
SWE_CARD = re.compile(r'(?=<li class="lister__item)')
MADGEX_NEXT = re.compile(r'<a href="([^"]+)"[^>]*aria-label="Page \d+"')
MADGEX_RANGE = re.compile(r'<span class="pg-range">([^<]+)')


def madgex(name, site, keywords=None, pages=None, known=frozenset()):
    src = SOURCES[name]
    live, out, seen = set(), [], set()
    for kw in (keywords or (None,)):
        if name == "swe":
            url = "https://careers.swe.org/jobs/" + (f"?keywords={urllib.parse.quote(kw)}" if kw else "")
        else:
            url = f"https://{site}/jobs/{urllib.parse.quote(kw)}/"
        for page in range(1, (pages or src["pages"]) + 1):
            try:
                page_html = fetch(name, url).decode("utf-8", "replace")
            except urllib.error.HTTPError as e:
                if page == 1:
                    raise
                break
            cards = (SWE_CARD if name == "swe" else MADGEX_CARD).split(page_html)[1:]
            if not cards:
                break
            # The next page's address is in the page's own pager (a query string with a str= offset; ?page= is ignored).
            nxt = None
            for href in MADGEX_NEXT.findall(page_html):
                if "str=" in href or re.search(r"/jobs/\d+/", href):
                    nxt = urllib.parse.urljoin(url, href)
                    break
            for c in cards:
                if name == "swe":
                    jid = re.search(r'id="item-(\d+)"', c)
                    title_m = re.search(r'<h3 class="lister__header">\s*<a[^>]*>\s*<span>(.*?)</span>', c, re.S)
                    if not title_m:
                        title_m = re.search(r'<h3 class="lister__header">\s*<a[^>]*>(.*?)</a>', c, re.S)
                else:
                    jid = re.search(r'data-job-id="([\w-]+)"', c)
                    title_m = re.search(r'class="job-title"[^>]*title="([^"]*)"', c)
                    if not title_m:
                        title_m = re.search(r'class="job-title"[^>]*>.*?<button[^>]*>(.*?)</button>', c, re.S)
                if not jid or not title_m:
                    continue
                ident = jid.group(1)
                title = _txt(title_m.group(1))
                if not extract.IS_INTERN.search(title) or extract.NOT_INTERN.search(title):
                    continue    # the card is cheap; only an intern-looking title is worth a detail page
                key = f"walled-{name}:{ident}"
                if key in seen:
                    continue
                seen.add(key)
                co = re.search(r'class="company-name">([^<]*)<', c) if name != "swe" else re.search(r'alt="([^"]+) logo"', c)
                if name == "swe":
                    loc = re.search(r'lister__meta-item--location">(.*?)</li>', c, re.S)
                    place = html.unescape(_STRIP.sub(" ", loc.group(1))) if loc else None
                else:
                    loc = re.search(r'class="meta-location">(.*?)</span>', c, re.S)
                    place = _txt(_STRIP.sub(" ", loc.group(1))) if loc else None
                place = re.sub(r"\s*\((?:On-Site|Hybrid|Remote)\)\s*$", "", place or "").strip()
                if key in known:
                    continue
                link = re.search(r'<h3 class="lister__header">\s*<a\s+href="\s*([^"]+?)\s*"', c) if name == "swe" else None
                if link:
                    href = "https://careers.swe.org" + link.group(1)
                else:
                    href = f"https://{site}/job/{ident}/"
                    if name == "ieee":
                        href = f"https://{site}/job/{ident}/"   # the id alone resolves; the slug is not needed
                if not niche.likely_us(place or ""):
                    continue    # a detail page in another country costs a request and would be dropped
                post, desc, deadline = None, None, None
                try:
                    detail = fetch(name, href).decode("utf-8", "replace")
                    jp = next((x for x in _ld(detail) if x.get("@type") == "JobPosting"), None)
                    if jp:
                        desc = "\n".join(x for x in (jp.get("description"), jp.get("qualifications"), jp.get("employerOverview")) if x) or None
                        post = niche.iso_date(jp.get("datePosted"))
                        deadline = niche.iso_date(jp.get("validThrough"))
                        org = jp.get("hiringOrganization") or {}
                        if isinstance(org, dict) and org.get("name"):
                            co_name = html.unescape(org["name"])
                        else:
                            co_name = _unesc(co.group(1)) if co else None
                        locs = jp.get("jobLocation") or []
                        locs = locs if isinstance(locs, list) else [locs]
                        addrs = [(l.get("address") if isinstance(l, dict) else {}) or {} for l in locs]
                        countries = {a.get("addressCountry") for a in addrs if isinstance(a, dict)}
                        if countries and countries == {"US"}:
                            place_from = addrs[0]
                            loc_txt = ", ".join(x for x in (place_from.get("addressLocality"), place_from.get("addressRegion")) if x)
                            place = loc_txt or place
                    else:
                        co_name = _unesc(co.group(1)) if co else None
                except Exception:
                    co_name = _unesc(co.group(1)) if co else None
                out.append(job(name, ident, title, co_name, place, href, desc, post, application_deadline=deadline))
            if not nxt or page >= (pages or src["pages"]):
                break
            url = nxt
    return None, out


# ---------------------------------------------------------------- Citadel and Citadel Securities: the whole list is in the page's streamed payload

_CIT_PUSH = re.compile(r'self\.__next_f\.push\((\[1,".*?"\])\)', re.S)
_CIT_JOB = re.compile(r'\{"_id":"career-[^"]+","experience":"[^"]*","href":"[^"]+","locations":\[[^\]]*\],"publishedAt":"[^"]+","sections":\[[^\]]*\],"title":"[^"]+"\}')


def _citadel(name, site, company, known):
    page = fetch(name, SOURCES[name]["url"]).decode("utf-8", "replace")
    blob = ""
    for m in _CIT_PUSH.finditer(page):
        try:
            blob += json.loads(m.group(1))[1]
        except Exception:
            continue
    live, out = set(), []
    for m in _CIT_JOB.finditer(blob):
        try:
            d = json.loads(m.group(0))
        except ValueError:
            continue
        href = d.get("href") or ""
        key = f"walled-{name}:{href.rstrip('/').rsplit('/', 1)[-1]}"
        if key in live:
            continue
        live.add(key)
        if key in known:
            continue
        intern = d.get("experience") == "Internships"
        if not intern:
            continue
        places = "; ".join(f"{l.get('city')}" for l in d.get("locations") or [] if l.get("city"))
        us = any(l.get("country") == "USA" for l in d.get("locations") or [])
        out.append(job(name, key.split(":", 1)[1], html.unescape(d.get("title") or ""), company, places or None, f"https://www.{site}{href}",
                       None, niche.iso_date(d.get("publishedAt")), department=", ".join(d.get("sections") or []) or None,
                       employment_type="INTERN", country_iso="US" if us else None))
    return live, out


def citadel(known):
    return _citadel("citadel", "citadel.com", "Citadel", known)


def citadelsec(known):
    return _citadel("citadelsec", "citadelsecurities.com", "Citadel Securities", known)


# ---------------------------------------------------------------- Meta: its job search is script-only, but the sitemap lists every posting and each page carries a JobPosting

_META_LOC = re.compile(r"<loc>([^<]+)</loc>")


def meta(known):
    sitemap = fetch("meta", "https://www.metacareers.com/jobsearch/sitemap.xml").decode("utf-8", "replace")
    locs = sorted(set(_META_LOC.findall(sitemap)))
    if not locs:
        raise ValueError("empty sitemap")
    # The sitemap has no per-job dates and is too large to read whole in one run: a window of it is read each time, in rotation.
    n = SOURCES["meta"]["slice"]
    start = (int(time.time() // 600) * n) % len(locs)
    window = [locs[(start + i) % len(locs)] for i in range(min(n, len(locs)))]
    out = []
    for url in window:
        ident = re.search(r"/job_details/(\d+)", url)
        if not ident:
            continue
        key = f"walled-meta:{ident.group(1)}"
        if key in known:
            continue
        try:
            page = fetch("meta", url).decode("utf-8", "replace")
        except Exception:
            continue
        jp = next((x for x in _ld(page) if x.get("@type") == "JobPosting"), None)
        if not jp or not re.search(r"\bintern", jp.get("title") or "", re.I):
            continue
        desc = "\n".join(x for x in (jp.get("description"), jp.get("responsibilities"), jp.get("qualifications")) if x) or None
        places = []
        for l in jp.get("jobLocation") or []:
            a = (l.get("address") if isinstance(l, dict) else {}) or {}
            name_ = l.get("name") if isinstance(l, dict) else None
            places.append(name_ or ", ".join(x for x in (a.get("addressLocality"), a.get("addressRegion")) if x))
        places = "; ".join(dict.fromkeys(p for p in places if p))
        out.append(job("meta", ident.group(1), html.unescape(jp.get("title") or ""), "Meta", places or None, url, desc, niche.iso_date(jp.get("datePosted")),
                       employment_type="INTERN"))
    return None, out


# ---------------------------------------------------------------- LinkedIn: the public guest search endpoint (robots.txt says Disallow: / for every bot)

_LI_CARD = re.compile(r'data-entity-urn="urn:li:jobPosting:(\d+)"')


def linkedin(known):
    out, seen = [], set()
    for p in range(SOURCES["linkedin"]["pages"]):
        url = f"https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=internship&location=United%20States&start={p * 25}"
        try:
            page = fetch("linkedin", url).decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            if p == 0:
                raise
            break
        chunks = re.split(r'(?=<li>)', page)
        for c in chunks:
            m = _LI_CARD.search(c)
            if not m or m.group(1) in seen:
                continue
            ident = m.group(1)
            seen.add(ident)
            key = f"walled-linkedin:{ident}"
            if key in known:
                continue
            t = re.search(r'class="base-search-card__title"[^>]*>(.*?)</h3>', c, re.S)
            co = re.search(r'class="base-search-card__subtitle"[^>]*>(.*?)</h4>', c, re.S)
            loc = re.search(r'class="job-search-card__location"[^>]*>(.*?)</span>', c, re.S)
            dt_ = re.search(r'<time[^>]*datetime="([^"]+)"', c)
            if not t:
                continue
            out.append(job("linkedin", ident, _txt(t.group(1)), _txt(_STRIP.sub(" ", co.group(1))) if co else None, _txt(loc.group(1)) if loc else None,
                           f"https://www.linkedin.com/jobs/view/{ident}", None, niche.iso_date(dt_.group(1)) if dt_ else None))
    return None, out


# ---------------------------------------------------------------- HiringCafe: the new-jobs feed on its home page (the search API is private, its page state is enough)

_NEXT = re.compile(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', re.S)


def hiringcafe(known):
    page = fetch("hiringcafe", "https://hiringcafe.com/").decode("utf-8", "replace")
    m = _NEXT.search(page)
    if not m:
        raise ValueError("no __NEXT_DATA__")
    hits = (json.loads(m.group(1)).get("props") or {}).get("pageProps", {}).get("ssrHits") or []
    out = []
    for j in hits:
        info = j.get("job_information") or {}
        title = info.get("title") or ""
        if not re.search(r"\bintern", title, re.I):
            continue
        ident = j.get("objectID") or j.get("id")
        if not ident or f"walled-hiringcafe:{ident}" in known:
            continue
        v5 = j.get("v5_processed_job_data") or {}
        ec = j.get("enriched_company_data") or {}
        out.append(job("hiringcafe", ident, title, ec.get("name"), v5.get("formatted_workplace_location"), f"https://hiringcafe.com/job/{ident}",
                       None, niche.iso_date(v5.get("estimated_publish_date")), employment_type="INTERN"))
    return None, out


READERS = {"efinancial": efinancial, "indeed": indeed, "glassdoor": glassdoor, "ieee": lambda k: madgex("ieee", "jobs.ieee.org", SOURCES["ieee"]["keywords"], known=k),
           "acm": lambda k: madgex("acm", "jobs.acm.org", SOURCES["acm"]["keywords"], known=k), "swe": lambda k: madgex("swe", "careers.swe.org", known=k), "citadel": citadel,
           "citadelsec": citadelsec, "meta": meta, "linkedin": linkedin, "hiringcafe": hiringcafe}


def enabled():
    only = {x for x in os.environ.get("WALLED_ONLY", "").replace(" ", "").split(",") if x}
    off = {x for x in os.environ.get("WALLED_OFF", "").replace(" ", "").split(",") if x}
    return [n for n, s in SOURCES.items() if (n in only if only else s["enabled"]) and n not in off]


def _run(name, known):
    try:
        live, rows = READERS[name](known)
    except Exception as e:
        return name, None, None, {"rows": 0, "error": f"{type(e).__name__}: {str(e)[:120]}"}
    return name, live, rows, {"rows": len(rows)}


def read(known):
    """Raw jobs from every enabled source, for keys not in `known`. One source is read at a time per host; a failing source costs only its own rows."""
    LIVE.clear()
    STATS.clear()
    out = []
    names = enabled()
    if not names:
        return out
    with cf.ThreadPoolExecutor(len(names)) as ex:
        for name, live, rows, stat in ex.map(lambda n: _run(n, known), names):
            STATS[name] = stat
            if live is not None:
                LIVE[name] = live
            if rows:
                out.extend(rows)
    return out
