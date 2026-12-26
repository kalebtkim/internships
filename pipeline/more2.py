"""Live readers for company-site platforms: Eightfold, ADP Workforce Now (myjobs.adp.com), JazzHR (applytojob.com), Amazon, SAP SuccessFactors career sites and Jobvite.

more.py imports this and calls install(fresh) at the end of its own install, so nothing here imports fresh. Readers follow fresh's contract: (live keys or None, raw jobs
for keys not in `known`). Every one reads only what the platform serves to a logged-out browser and its robots.txt allows (checked for each: Eightfold allows /api/pcsx, Amazon
allows /en/search.json, ADP and JazzHR and Jobvite and SuccessFactors have no rule against the pages read, whose sitemap.xml they publish).
"""

import html
import json
import re
import urllib.error
import urllib.parse
import urllib.request

F = None  # the fresh module, set by install()
M = None  # more.py, for the helpers both files use

MAX_NEW = 60


def _http(url, headers):
    """A GET with headers of its own (fresh.get has none), under the same per-host limit as fresh.get."""
    host = urllib.parse.urlparse(url).netloc
    req = urllib.request.Request(url, headers={"User-Agent": F.UA, "Accept": "application/json", **headers})
    with F._slots[host]:
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (404, 410, 422):
                raise F.Gone(url) from e
            raise


def _page(url, **kw):
    return M._page(url, **kw)


def _soft(fn, *a, **kw):
    return M._soft(fn, *a, **kw)


def _text(x):
    return M._text(x)


def _iso_us(country):
    c = (country or "").strip().upper()
    return "US" if c in ("US", "USA", "UNITED STATES", "UNITED STATES OF AMERICA") else c or None


# ------------------------------------------------------------------ Eightfold (careers sites on <company>.eightfold.ai)

def eightfold(host, known, max_new=MAX_NEW, pages=40):
    """The public search the careers page itself uses, /api/pcsx (robots.txt allows it), ten postings a page. Its domain is named in the careers page."""
    page = _page(f"https://{host}/careers")
    m = re.search(r"(?:&#34;|\")domain(?:&#34;|\")\s*:\s*(?:&#34;|\")([\w.-]+)(?:&#34;|\")", page)
    if not m:
        return None, []
    domain = m[1]
    api = f"https://{host}/api/pcsx"
    rows, seen = [], set()
    for n in range(pages):
        r = F.getj(f"{api}/search?domain={domain}&query=intern&start={n * 10}&num=10&sort_by=relevance").get("data") or {}
        got = r.get("positions") or []
        rows += [p for p in got if p.get("id") not in seen and not seen.add(p.get("id"))]
        if not got or (n + 1) * 10 >= (r.get("count") or 0):
            break
    live, out = set(), []
    for p in rows:
        if not (p.get("id") and F.wanted(p.get("name"))):
            continue
        key = f"eightfold:{host}:{p['id']}"
        live.add(key)
        places = p.get("standardizedLocations") or p.get("locations") or []
        if key in known or len(out) >= max_new or not any(F.in_us(x, _tail_iso(x)) for x in places):
            continue
        d = _soft(F.getj, f"{api}/position_details?position_id={p['id']}&domain={domain}&hl=en", tries=1)
        d = (d or {}).get("data")
        if not d:
            continue
        std = d.get("standardizedLocations") or places
        pay = next((x[0] for k, x in d.items() if k.startswith("efcust") and "pay" in k.lower() and isinstance(x, list) and x), None)
        out.append({"key": key, "source": "eightfold", "title": d.get("name") or p["name"], "location": "; ".join(d.get("locations") or p.get("locations") or []),
                    "country_iso": "US" if any(_tail_iso(x) == "US" for x in std) else None, "description": d.get("jobDescription"),
                    "posted_at": _epoch(d.get("postedTs") or p.get("postedTs")), "url": d.get("publicUrl") or f"https://{host}{p.get('positionUrl') or '/careers/job/' + str(p['id'])}",
                    "department": d.get("department") or p.get("department"), "workplace_type": {"remote": "remote", "hybrid": "hybrid", "onsite": "onsite"}.get(d.get("workLocationOption")),
                    "salary_summary": pay})
    return live, out


def _tail_iso(place):
    """Eightfold's standardized places end in the ISO country: 'Lexington, KY, US'."""
    m = re.search(r",\s*([A-Z]{2})$", place or "")
    return m[1] if m else None


def _epoch(t):
    if not isinstance(t, (int, float)):
        return None
    import datetime
    return datetime.datetime.fromtimestamp(t, datetime.timezone.utc).strftime("%Y-%m-%d")


# ------------------------------------------------------------------ ADP (myjobs.adp.com/<site>)

def adp(slug, known, max_new=MAX_NEW, size=100, pages=20):
    """The career site's own public API: /public/staffing/v1/career-site/<site> names the organisation, whose header the requisition list wants."""
    root = "https://myjobs.adp.com/public/staffing/v1"
    site = json.loads(_http(f"{root}/career-site/{urllib.parse.quote(slug)}", {}))
    org = site.get("orgoid")
    if not org:
        return None, []
    head = {"orgoid": org, "rolecode": "candidate"}
    rows, seen, total = [], set(), None
    for n in range(pages):
        r = json.loads(_http(f"{root}/job-requisitions?$top={size}&$skip={n * size}", head))
        total = r.get("count") if isinstance(r.get("count"), int) else total
        got = [j for j in r.get("jobRequisitions") or [] if j.get("reqId") and j["reqId"] not in seen]
        seen.update(j["reqId"] for j in got)
        rows += got
        if not got or (total is not None and len(rows) >= total):
            break
    complete = total is not None and len(rows) >= total
    live, out = set(), []
    for j in rows:
        if not F.wanted(j.get("jobTitle")):
            continue
        key = f"adp:{slug}:{j['reqId']}"
        live.add(key)
        place = next((x.get("address") or {} for x in j.get("requisitionLocations") or [] if x.get("primaryIndicator")), None) or next((x.get("address") or {} for x in j.get("requisitionLocations") or []), {})
        iso = _iso_us((place.get("country") or {}).get("codeValue"))
        where = ", ".join(x for x in (place.get("cityName"), (place.get("countrySubdivisionLevel1") or {}).get("codeValue")) if x)
        if key in known or len(out) >= max_new or not F.in_us(where, iso):
            continue
        r = _soft(_http, f"{root}/job-requisitions/{j['reqId']}", head)
        d = ((json.loads(r) if r else {}).get("jobRequisitions") or [None])[0]
        if not d:
            continue
        units = " ".join(x.get("name") or "" for x in d.get("organizationalUnits") or [])
        out.append({"key": key, "source": "adp", "title": d.get("jobTitle") or j["jobTitle"], "company": site.get("clientName"), "location": where, "country_iso": iso, "description": d.get("jobDescription"),
                    "posted_at": d.get("postingDate"), "application_deadline": d.get("closingDate") if isinstance(d.get("closingDate"), str) else None,
                    "url": f"https://myjobs.adp.com/{slug}/cx/job-details?reqId={j['reqId']}", "department": units or None, "employment_type": "INTERN" if re.search(r"\bintern", units, re.I) else None})
    return (live if complete else None), out


# ------------------------------------------------------------------ JazzHR (<company>.applytojob.com)

JAZZ_ROW = re.compile(r"""<li class=["']list-group-item["']>.*?<a href=["'](https?://[\w-]+\.applytojob\.com/apply/(\w+)/[^"']*)["'][^>]*>(.*?)</a>(.*?)</ul>\s*</li>""", re.S)


JAZZ_OLD = re.compile(r"""<tr class=["']resumator-table-row[^"']*["']>\s*<td class=["']resumator-job-title-column["']><a href=["'](https?://[\w-]+\.applytojob\.com/apply/(\w+)/[^"']*)["'][^>]*>(.*?)</a></td>\s*<td[^>]*>(.*?)</td>\s*<td[^>]*>(.*?)</td>""", re.S)


def _jazz_rows(page):
    """(id, address, title, place, department) of each opening, in either of the two board templates JazzHR serves (a list of cards, the older table)."""
    rows = []
    for m in JAZZ_ROW.finditer(page):
        where = re.search(r"fa-map-marker['\"]></i>\s*([^<]*)", m[4])
        dept = re.search(r"fa-sitemap['\"]></i>\s*([^<]*)", m[4])
        rows.append((m[2], m[1], _text(m[3]), _text(where[1]) if where else "", _text(dept[1]) if dept else ""))
    for m in JAZZ_OLD.finditer(page):
        rows.append((m[2], m[1], _text(m[3]), _text(m[5]), _text(m[4])))
    return rows


def applytojob(sub, known, max_new=MAX_NEW):
    """A company's board lists every opening on /apply; the opening's own page carries its attributes and text."""
    page = _page(f"https://{sub}.applytojob.com/apply")
    rows = _jazz_rows(page)
    if not rows and not re.search(r"job-board-list|resumator|no (?:current )?open", page, re.I):
        return None, []                  # not a JazzHR board page
    live, out = set(), []
    for jid, url, title, where, dept in rows:
        if not F.wanted(title):
            continue
        key = f"applytojob:{sub}:{jid}"
        live.add(key)
        if key in known or len(out) >= max_new or (where and not F.in_us(where, None)):
            continue
        d = _soft(_page, url, tries=1)
        if not d:
            continue
        attrs = {m[1]: _text(m[2]) for m in re.finditer(r"""<div(?: id=['"][\w-]+['"])? title=["'](\w+)["']>\s*<i[^>]*></i>(.*?)</div>""", d, re.S)}
        attrs.update({n.capitalize(): _text(m[1]) for n in ("location", "type", "department") if (m := re.search(rf"""id=["']resumator-job-{n}["']>(.*?)</span>""", d, re.S))})     # the older template
        body = re.search(r"""<div[^>]*id=["'](?:resumator-)?job-description["']""", d)
        og = re.search(r"""og:description["'] content=["']Apply to .*? at (.+?) in """, d)
        out.append({"key": key, "source": "applytojob", "title": title, "company": html.unescape(og[1]) if og else None, "location": attrs.get("Location") or where, "country_iso": None,
                    "description": _inner(d, body.start(), "div") if body else None, "posted_at": None, "url": url, "department": attrs.get("Department") or dept or None,
                    "employment_type": "INTERN" if re.search(r"\bintern", attrs.get("Type", ""), re.I) else None})
    return live, out


# ------------------------------------------------------------------ Amazon (amazon.jobs)

def amazon(scope, known, max_new=MAX_NEW, size=100, pages=15):
    """amazon.jobs' own search (robots.txt allows /en/search.json), US only; every row already carries the whole posting, so no detail request."""
    out, seen, hits = [], set(), None
    for n in range(pages):
        r = F.getj(f"https://www.amazon.jobs/en/search.json?base_query=intern&normalized_country_code%5B%5D=USA&result_limit={size}&offset={n * size}&sort=recent")
        hits = r.get("hits") if isinstance(r.get("hits"), int) else hits
        got = r.get("jobs") or []
        for j in got:
            jid = j.get("id_icims")
            if not jid or jid in seen or not F.wanted(j.get("title"), j.get("job_schedule_type")):
                continue
            seen.add(jid)
            key = f"amazon:{jid}"
            if key in known or len(out) >= max_new:
                continue
            posted = None
            if m := re.match(r"([A-Z][a-z]+) (\d+), (\d{4})$", j.get("posted_date") or ""):
                import datetime
                try:
                    posted = datetime.datetime.strptime(" ".join(m.groups()), "%B %d %Y").strftime("%Y-%m-%d")
                except ValueError:
                    pass
            body = "".join(f"<h3>{h}</h3><p>{j[k]}</p>" if h else f"<p>{j[k]}</p>" for h, k in (("", "description"), ("Basic qualifications", "basic_qualifications"), ("Preferred qualifications", "preferred_qualifications")) if j.get(k))
            out.append({"key": key, "source": "amazon", "title": j["title"], "company": "Amazon", "location": j.get("normalized_location") or j.get("location"), "country_iso": _iso_us(j.get("country_code")) if j.get("country_code") == "USA" else None,
                        "description": body, "posted_at": posted, "url": f"https://www.amazon.jobs{j.get('job_path') or '/en/jobs/' + str(jid)}", "department": j.get("job_category"),
                        "employment_type": "INTERN" if re.search(r"\bintern", j.get("job_schedule_type") or "", re.I) else None})
        if not got or hits is None or (n + 1) * size >= hits:
            break
    return None, out


# ------------------------------------------------------------------ SAP SuccessFactors career sites (the Career Site Builder's sitemap.xml)

SF_URL = re.compile(r"^https?://[^/]+(/(?:[a-z]{2}/)?(?:ejm/)?job/([^/?#]+)/(\d{6,})/?)(?:$|[?#])")


def _inner(page, start, tag):
    """The markup inside the <tag> that opens at `start`, to its matching end."""
    gt = page.index(">", start) + 1
    depth = 1
    for m in re.finditer(rf"<(/?){tag}\b[^>]*>", page[gt:]):
        depth += -1 if m[1] else 1
        if depth == 0:
            return page[gt:gt + m.start()]
    return page[gt:]


def _sf_posting(page, key, url):
    """A Career Site Builder posting page -> raw job (None when it is not one)."""
    t = re.search(r"""itemprop=["']title["'][^>]*>(.*?)</span>""", page, re.S) or re.search(r"""<meta property=["']og:title["'] content=["'](.*?)["']""", page)
    if not t:
        return None
    d = re.search(r"""<span[^>]+class=["'][^"']*\bjobdescription\b""", page) or re.search(r"""<span[^>]+itemprop=["']description["']""", page)
    meta = lambda name: (re.search(rf"""<meta itemprop=["']{name}["'] content=["']([^"']*)["']""", page) or [None, None])[1]
    where = re.search(r"""class=["']jobGeoLocation["'][^>]*>(.*?)</span>""", page, re.S)
    labelled = {m[1].strip().lower(): m[2] for m in re.finditer(r"""<span[^>]*joblayouttoken-label[^>]*>\s*([^<:]{2,30}):\s*</span>\s*<span[^>]*>\s*([^<]+?)\s*</span>""", page)}
    city = labelled.get("city / province") or labelled.get("city")
    place = _text(where[1]) if where else ", ".join(x for x in (meta("addressLocality"), meta("addressRegion")) if x) or ", ".join(x for x in (city, labelled.get("state"), labelled.get("state / province")) if x)
    country = _iso_us(meta("addressCountry") or labelled.get("country/region") or labelled.get("country"))
    return {"key": key, "source": "successfactors", "title": _text(t[1]), "location": place, "country_iso": country, "description": _inner(page, d.start(), "span") if d else None,
            "posted_at": _sf_date(meta("datePosted")), "url": url}


def _sf_date(s):
    import datetime
    try:
        return datetime.datetime.strptime(re.sub(r" UTC", "", s or ""), "%a %b %d %H:%M:%S %Y").strftime("%Y-%m-%d")
    except ValueError:
        return None


def _sf_slug_title(slug):
    return re.sub(r"\s+", " ", urllib.parse.unquote(slug).replace("-", " ")).strip()


def successfactors(host, known, max_new=MAX_NEW):
    """The site's sitemap.xml lists every posting (an address that names the title, so interns are picked without a request each), or is a Google-jobs feed with the postings in it."""
    xml = _page(f"https://{host}/sitemap.xml")
    if "<sitemapindex" in xml:
        xml = "".join(_page(html.unescape(u)) for u in re.findall(r"<loc>\s*([^<\s]+)", xml)[:8])
    items = re.findall(r"<item>(.*?)</item>", xml, re.S)
    live, out = set(), []
    if items:
        for it in items:
            tag = lambda n: (re.search(rf"<{n}>\s*(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?\s*</{n}>", it, re.S) or [None, ""])[1]
            title, link, jid = html.unescape(tag("title")), tag("link"), tag("g:id") or tag("guid")
            if not (jid and link and F.wanted(re.sub(r"\s*\([^()]*\)\s*$", "", title))):
                continue
            key = f"successfactors:{host}:{jid}"
            live.add(key)
            where = tag("g:location")
            iso = "US" if re.search(r",\s*US(?:,|$)", where) else None
            if key in known or len(out) >= max_new or not F.in_us(where, iso):
                continue
            out.append({"key": key, "source": "successfactors", "title": re.sub(r"\s*\([^()]*,\s*[A-Z]{2},\s*[A-Z]{2}(?:,[^()]*)?\)$", "", title), "company": html.unescape(tag("g:employer")) or None, "location": where,
                        "country_iso": iso, "description": html.unescape(tag("description")), "posted_at": None, "url": link, "department": tag("g:job_function") or None,
                        "application_deadline": tag("g:expiration_date") or None})
        return (live or None), out
    urls = [m for m in (SF_URL.match(html.unescape(u)) for u in re.findall(r"<loc>\s*([^<\s]+)", xml)) if m]
    if not urls:
        return None, []
    failed = 0
    for m in urls:
        if not F.wanted(_sf_slug_title(m[2])):
            continue
        key = f"successfactors:{host}:{m[3]}"
        live.add(key)
        if key in known or len(out) >= max_new or failed >= 3 and not out:      # three pages in a row that read as nothing: a template this reader does not know, so stop asking
            continue
        url = f"https://{host}{m[1]}"
        job = _sf_posting(_soft(_page, url, tries=1) or "", key, url)
        failed = failed + 1 if job is None else 0
        if job and F.in_us(job["location"] or "", job["country_iso"]):
            out.append(job)
    return live, out


# ------------------------------------------------------------------ Jobvite (jobs.jobvite.com/<company>)

JV_ROW = re.compile(r"""<td class=["']jv-job-list-name["']>\s*<a href=["']/[\w-]+/job/(\w+)["'][^>]*>(.*?)</a>\s*</td>\s*<td class=["']jv-job-list-location["']>(.*?)</td>""", re.S)


def jobvite(co, known, max_new=MAX_NEW):
    """The company's job list is one page; an opening's page has its department, place and text."""
    page = _page(f"https://jobs.jobvite.com/{co}/jobs")
    rows = [(m[1], _text(m[2]), _text(m[3])) for m in JV_ROW.finditer(page)]
    if not rows and "jv-job-list" not in page and not re.search(r"no (?:open )?(?:jobs|positions)", page, re.I):
        return None, []
    live, out = set(), []
    for jid, title, where in rows:
        if not F.wanted(title):
            continue
        key = f"jobvite:{co}:{jid}"
        live.add(key)
        if key in known or len(out) >= max_new or (where and not F.in_us(where, None)):
            continue
        d = _soft(_page, f"https://jobs.jobvite.com/{co}/job/{jid}", tries=1)
        if not d:
            continue
        meta = re.search(r"""<p class=["']jv-job-detail-meta["']>(.*?)</p>""", d, re.S)
        parts = [_text(x) for x in re.split(r"<span class=['\"]jv-inline-separator['\"]></span>", meta[1])] if meta else []
        desc = re.search(r"""<div class=["']jv-job-detail-description["'][^>]*>(.*?)</div>\s*(?:<div class=["']jv-job-detail-bottom-actions|</div>\s*</article>|<footer)""", d, re.S) or re.search(r"""<div class=["']jv-job-detail-description["'][^>]*>(.*)""", d, re.S)
        org = re.search(r"""og:title["'] content=["'](.*?) is looking for """, d)
        out.append({"key": key, "source": "jobvite", "title": title, "company": html.unescape(org[1]) if org else None, "location": re.split(r"\s+Salary:", parts[-1] if len(parts) > 1 else where)[0], "department": parts[0] if len(parts) > 1 else None,
                    "country_iso": None, "description": desc[1] if desc else None, "posted_at": None, "url": f"https://jobs.jobvite.com/{co}/job/{jid}"})
    return live, out


# ------------------------------------------------------------------ discovery

def board_of(source, url, key="", strict=False):
    """The pollable board of a posting of a known source. `strict`: the address alone must show the platform (an address from a community list, not one of ours)."""
    u = url or ""
    if source == "eightfold":
        m = re.search(r"https?://([\w-]+\.eightfold\.ai)/(?:[a-z]+/)?careers", u, re.I)
        return f"eightfold:{m[1].lower()}" if m else ""
    if source == "adp":
        m = re.search(r"https?://myjobs\.adp\.com/([\w-]+)/", u, re.I)
        return f"adp:{m[1].lower()}" if m and m[1].lower() not in ("public", "mycareer", "assets") else ""
    if source == "applytojob":
        m = re.search(r"https?://([\w-]+)\.applytojob\.com/", u, re.I)
        return f"applytojob:{m[1].lower()}" if m and m[1].lower() not in ("app", "www") else ""
    if source == "amazon":
        return "amazon:us" if re.search(r"https?://(?:www\.)?amazon\.jobs/(?:[a-z-]+/)?jobs/\d", u, re.I) else ""
    if source == "successfactors":
        m = SF_URL.match(u)
        h = re.match(r"https?://([^/]+)", u)
        return f"successfactors:{h[1].lower()}" if m and h and (not strict or re.search(r"[?&]ats=successfactors", u) or re.search(r"\.(?:hr\.cloud\.sap|successfactors\.(?:com|eu))$", h[1], re.I)) else ""
    if source == "jobvite":
        m = re.search(r"https?://jobs\.jobvite\.com/([\w-]+)/(?:job|jobs|search|apply)\b", u, re.I)
        return f"jobvite:{m[1].lower()}" if m and m[1].lower() not in ("api", "app") else ""
    return ""


SOURCES = ("eightfold", "adp", "applytojob", "amazon", "successfactors", "jobvite")


def board_from_url(url):
    for s in SOURCES:
        if b := board_of(s, url, strict=True):
            return b
    return ""


def install(fresh, more):
    global F, M
    F, M = fresh, more
    fresh.READ.update({"eightfold": more._search_only(eightfold), "adp": more._never_empty(adp), "applytojob": more._never_empty(applytojob), "amazon": amazon,
                       "successfactors": more._never_empty(successfactors), "jobvite": more._never_empty(jobvite)})
    fresh.WORKERS.update({s: 2 for s in SOURCES})
    fresh.HOST_LIMIT.update({"myjobs.adp.com": 2, "www.amazon.jobs": 2, "jobs.jobvite.com": 2})
    fresh.PAUSE.update({"myjobs.adp.com": 0.5, "www.amazon.jobs": 0.5, "jobs.jobvite.com": 0.5})
