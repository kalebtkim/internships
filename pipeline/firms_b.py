"""Quant firms that run their own careers pages (batch B): D. E. Shaw, Renaissance Technologies, Capula. The vetting of every firm on the list
(robots.txt, terms, route, counts), including the ones that are NOT read and why, is in research/quant/B.md.

    import firms_b
    rows = firms_b.read(known)       # raw jobs, the shape extract.extract takes; keys are "firm-<slug>:<id>"
    firms_b.SOURCES                  # source -> {label, url, kind, firm, enabled, expected_rows}
    firms_b.LIVE                     # source -> keys listed by the last read(), only for sources whose WHOLE list was read
    firms_b.STATS                    # source -> {"rows": n} or {"rows": 0, "error": "..."}

Switches: SOURCES[source]["enabled"]; env FIRMS_OFF="deshaw,capula" turns firms off, FIRMS_ONLY="deshaw" runs only those (the slug or the full
"firm-<slug>" name). Politeness: User-Agent says who we are, robots.txt of every host is read once and obeyed (longest match, `*` and `$`
as RFC 9309), one request a second per host at most (niche.pace), no login, nothing is asked that the firm's page itself does not ask.
"""

import html
import json
import os
import re
import urllib.error
import urllib.parse

import niche

UA = niche.UA

# expected_rows: rows (not in `known`) a read returned on the live run of 2026-12-26, see research/quant/B.md.
SOURCES = {
    "firm-deshaw": {"label": "D. E. Shaw group careers", "url": "https://www.deshaw.com/careers", "kind": "html + embedded JSON (__NEXT_DATA__)", "firm": "D. E. Shaw",
                    "delay": 1.0, "expected_rows": 99, "enabled": True},
    "firm-renaissance": {"label": "Renaissance Technologies jobs", "url": "https://www.rentec.com/Careers.action?jobs=true", "kind": "html + JSON-LD JobPosting", "firm": "Renaissance Technologies",
                         "delay": 1.0, "expected_rows": 13, "enabled": True},
    "firm-capula": {"label": "Capula Investment Management jobs (Workable)", "url": "https://apply.workable.com/capula-investment-management-ltd/", "kind": "json (Workable public widget API)", "firm": "Capula",
                    "delay": 1.0, "expected_rows": 12, "enabled": True},
}

LIVE, STATS = {}, {}
_robots = {}        # origin -> parsed rules, True (no file: all allowed) or False (unreadable: nothing is asked)


# ---------------------------------------------------------------- polite fetch (robots.txt as RFC 9309: longest match wins, Allow wins a tie)

def _parse_robots(text):
    """-> [(is_allow, compiled pattern, pattern length)] of the groups that name us or `*` (ours alone when there is one)."""
    groups, cur, open_agents = [], None, False
    for line in text.splitlines():
        line = line.split("#", 1)[0].strip()
        if ":" not in line:
            continue
        key, val = (s.strip() for s in line.split(":", 1))
        key = key.lower()
        if key == "user-agent":
            if not open_agents:
                cur = ([], [])
                groups.append(cur)
            cur[0].append(val.lower())
            open_agents = True
        elif key in ("allow", "disallow") and cur is not None:
            open_agents = False
            if val:
                cur[1].append((key == "allow", val))
    me = [g for g in groups if any(a != "*" and a in UA.lower() for a in g[0])] or [g for g in groups if "*" in g[0]]
    out = []
    for _, rules in me:
        for allow, pat in rules:
            rx = re.escape(pat).replace(r"\*", ".*")
            out.append((allow, re.compile(rx[:-2] + "$" if rx.endswith(r"\$") else rx), len(pat)))
    return out


def allowed(url, delay=1.0):
    """robots.txt of the host, read once. No file (404, 410) allows everything; a file that cannot be read allows nothing."""
    p = urllib.parse.urlsplit(url)
    origin = f"{p.scheme}://{p.netloc}"
    if origin not in _robots:
        try:
            _robots[origin] = _parse_robots(niche.get(origin + "/robots.txt", delay=delay, tries=1).decode("utf-8", "replace"))
        except urllib.error.HTTPError as e:
            _robots[origin] = e.code in (404, 410)
        except Exception:
            _robots[origin] = False
    rules = _robots[origin]
    if isinstance(rules, bool):
        return rules
    path = p.path + ("?" + p.query if p.query else "") or "/"
    best = None
    for allow, rx, n in rules:
        if rx.match(path) and (best is None or n > best[1] or (n == best[1] and allow)):
            best = (allow, n)
    return best is None or best[0]


def fetch(name, url):
    if not allowed(url, SOURCES[name]["delay"]):
        raise PermissionError("robots.txt disallows " + url)
    return niche.get(url, delay=SOURCES[name]["delay"])


def fetchj(name, url):
    return json.loads(fetch(name, url))


# ---------------------------------------------------------------- shared helpers

def job(source, ident, title, company, location, url, description=None, posted=None, **more):
    """A raw job in the shape extract.extract takes. `source` is "firm-<slug>"; the key is "<source>:<id>"."""
    return {"key": f"{source}:{ident}", "source": source, "title": title, "company": company, "location": location, "description": description, "posted_at": posted, "url": url,
            "application_deadline": more.pop("application_deadline", None), "department": more.pop("department", None), **{k: v for k, v in more.items() if v is not None}}


_LD = re.compile(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>', re.S)


def job_posting(page):
    """The schema.org JobPosting of a page, or None. Raw tabs inside the JSON strings are tolerated."""
    for m in _LD.finditer(page):
        try:
            d = json.loads(m.group(1), strict=False)
        except ValueError:
            continue
        for x in d if isinstance(d, list) else [d]:
            if isinstance(x, dict) and x.get("@type") == "JobPosting":
                return x
    return None


# ---------------------------------------------------------------- D. E. Shaw: the careers page carries the whole public list (with descriptions) as Next.js page data

DESHAW = "https://www.deshaw.com"
_NEXT = re.compile(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', re.S)
_DESHAW_PLACE = {"New York": "New York, NY", "Denver": "Denver, CO", "London": "London, United Kingdom", "Singapore": "Singapore", "Shanghai": "Shanghai, China", "Hyderabad": "Hyderabad, India"}


def deshaw_description(d):
    """The posting text the page shows: summary, responsibilities, what they look for."""
    jd = d.get("jobDescription") or {}
    parts = [jd.get("websiteDescription"), jd.get("responsibilitiesHtml")]
    if jd.get("peopleWeAreLookingForHtml"):
        parts.append(jd["peopleWeAreLookingForHtml"])
    elif jd.get("peopleWeAreLookingFor"):
        parts.append("<ul>" + "".join(f"<li>{x}</li>" for x in jd["peopleWeAreLookingFor"]) + "</ul>")
    text = "\n".join(p for p in parts if p).strip()
    return text or None


def deshaw(known):
    page = fetch("firm-deshaw", DESHAW + "/careers").decode("utf-8", "replace")
    m = _NEXT.search(page)
    if not m:
        raise ValueError("no __NEXT_DATA__ on /careers")
    props = json.loads(m.group(1))["props"]["pageProps"]
    if props.get("jobsFetchingError"):
        raise ValueError("the page reports a jobs fetching error")
    live, out = set(), []
    # `internalJobs` is the firm's list for its own staff and interns; it is not the public listing and is not read.
    for x in (props.get("internships") or []) + (props.get("regularJobs") or []):
        d = x["data"]
        key = f"firm-deshaw:{d['id']}"
        if key in live or not d.get("activeOnJobsListing", True):
            continue
        live.add(key)
        if key in known:
            continue
        places = [_DESHAW_PLACE.get(o["name"], o["name"]) for o in (d.get("jobMetadata") or {}).get("jobLocations") or [] if o.get("name") != "Off-site"]
        intern = d.get("status") == "Intern" or (d.get("jobMetadata") or {}).get("workStatus") == "Intern"
        out.append(job("firm-deshaw", d["id"], html.unescape(d["displayName"]).strip(), "D. E. Shaw", "; ".join(places) or None, f"{DESHAW}/careers/{d['jobUrl']}", deshaw_description(d),
                       department=(d.get("department") or {}).get("name"), employment_type="INTERN" if intern else None))
    return live, out


# ---------------------------------------------------------------- Renaissance Technologies: a static list, one JSON-LD JobPosting per job page

RENTEC = "https://www.rentec.com"
_RT_CARD = re.compile(r'<a [^>]*href="(/Careers\.action\?jobs=true&(?:amp;)?selectedPosition=(\w+))"[^>]*>(.*?)</a>\s*</div>\s*<div>(.*?)</div>', re.S)


def renaissance(known):
    page = fetch("firm-renaissance", RENTEC + "/Careers.action?jobs=true").decode("utf-8", "replace")
    live, out = set(), []
    for m in _RT_CARD.finditer(page):
        path, slug, title, place = (html.unescape(re.sub(r"<[^>]+>", "", x)).replace("\xa0", " ").strip() for x in m.groups())
        key = f"firm-renaissance:{slug}"
        if key in live:
            continue
        live.add(key)
        if key in known:
            continue
        url = RENTEC + html.unescape(m.group(1))
        ld = job_posting(fetch("firm-renaissance", url).decode("utf-8", "replace")) or {}
        out.append(job("firm-renaissance", slug, title, "Renaissance Technologies", place, url, ld.get("description"), niche.iso_date(ld.get("datePosted"))))
    if not live:
        raise ValueError("no job cards on the list page")
    return live, out


# ---------------------------------------------------------------- Capula: Workable's public widget API (what the careers page's own board uses)

CAPULA_ACCOUNT = "capula-investment-management-ltd"


def capula(known):
    r = fetchj("firm-capula", f"https://apply.workable.com/api/v1/widget/accounts/{CAPULA_ACCOUNT}?details=true")
    jobs = {}       # the widget lists a job once per location, under one shortcode
    for j in r["jobs"]:
        jobs.setdefault(j["shortcode"], []).append(j)
    live, out = {f"firm-capula:{c}" for c in jobs}, []
    for code, js in jobs.items():
        j = js[0]
        if f"firm-capula:{code}" in known:
            continue
        places = [", ".join(x for x in (k.get("city"), k.get("state") if k.get("country") == "United States" else None, k.get("country")) if x) for k in js]
        out.append(job("firm-capula", code, j["title"].strip(), "Capula", "; ".join(dict.fromkeys(p for p in places if p)) or None, j.get("url") or j["shortlink"], j.get("description"),
                       niche.iso_date(j.get("published_on")), department=j.get("department") or None, employment_type="INTERN" if j.get("experience") == "Internship" else None))
    return live, out


READERS = {"firm-deshaw": deshaw, "firm-renaissance": renaissance, "firm-capula": capula}


def _names(var):
    return {x if x.startswith("firm-") else "firm-" + x for x in os.environ.get(var, "").replace(" ", "").split(",") if x}


def enabled():
    only, off = _names("FIRMS_ONLY"), _names("FIRMS_OFF")
    return [n for n, s in SOURCES.items() if (n in only if only else s["enabled"]) and n not in off]


def read(known):
    """Raw jobs from every enabled firm, for keys not in `known`; a firm that fails costs only its own rows."""
    LIVE.clear()
    STATS.clear()
    out = []
    for name in enabled():
        try:
            live, rows = READERS[name](known)
        except Exception as e:
            STATS[name] = {"rows": 0, "error": f"{type(e).__name__}: {str(e)[:120]}"}
            continue
        LIVE[name] = live
        STATS[name] = {"rows": len(rows)}
        out.extend(rows)
    return out
