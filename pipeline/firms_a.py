"""Quant and trading firms that run their own careers site (list A). Only a firm whose site can be read politely is read; for each of the others
`SKIPPED` holds the verdict (blocked, down, or already on a job board the index reads). The evidence is in research/quant/A.md.

    import firms_a
    rows = firms_a.read(known)      # raw jobs, the shape extract.extract takes; keys are "firm-<slug>:<id>"
    firms_a.SOURCES                 # source -> {label, url, kind, firm, enabled, expected_rows}
    firms_a.LIVE                    # source -> keys listed by the last read(), only for a source whose whole list was read
    firms_a.STATS                   # source -> {"rows": n} or {"rows": 0, "error": "..."}
    firms_a.SKIPPED                 # firm -> why it is not read here

Switches: env FIRMS_OFF="a,b" turns sources off, FIRMS_ONLY="a,b" runs only those. Requests go through niche.get: identified User-Agent,
one request a second per host, robots.txt of the host read first (niche.allowed) and obeyed.
"""

import json
import os
import re

import niche

# expected_rows: postings listed in the live read of 2026-12-26 (research/quant/A.md).
SOURCES = {
    "wolverine": {"label": "Wolverine Trading careers", "url": "https://careers.wolve.com/postings.json", "kind": "json (Pinpoint postings list of the firm's own careers site)",
                  "firm": "Wolverine Trading", "enabled": True, "expected_rows": 17, "delay": 1.0},
}

# Firms of the assignment that are not read here, and why. "board": the index already reads a board of the firm (watch.json); "blocked": the site answers a polite request with a bot challenge or refusal.
SKIPPED = {
    "Citadel": {"verdict": "blocked", "why": "www.citadel.com answers every page, sitemap.xml included, 403 with a Cloudflare 'Just a moment...' challenge (robots.txt itself is 200: 'Crawl-delay: 10 / User-agent: * / Disallow: /cdn-cgi/')."},
    "Citadel Securities": {"verdict": "blocked", "why": "www.citadelsecurities.com answers 403 with the same Cloudflare challenge on robots.txt and on /careers/open-opportunities/."},
    "Quantlab": {"verdict": "blocked", "why": "quantlab.com answers 403 AccessDenied (S3/CDN XML) on robots.txt and /careers/."},
    "SIG (Susquehanna)": {"verdict": "unreadable", "why": "jobs are on careers.sig.com (career.page); the host did not answer from here (connection timeouts, career.page itself too) and sig.com/careers/interns-co-ops/ says "
                          "'26 December 2026: The recruitment platform we use is currently experiencing an outage.' Nothing could be verified, so nothing is implemented."},
    "Hudson River Trading": {"verdict": "board", "why": "greenhouse wehrtyou (and hrttalentcommunity) are watched."},
    "Optiver": {"verdict": "board", "why": "greenhouse optiverus is watched."},
    "Radix Trading": {"verdict": "board", "why": "greenhouse radixexperienced is watched; the campus board greenhouse radixuniversity (3 jobs) is not and should be added."},
    "Akuna Capital": {"verdict": "board", "why": "greenhouse akunacapital is watched."},
    "Old Mission": {"verdict": "board", "why": "ashby old-mission-capital is watched."},
    "Belvedere Trading": {"verdict": "board", "why": "lever belvederetrading is watched."},
    "Flow Traders": {"verdict": "board", "why": "greenhouse flowtraders and flowtradersuspartners are watched."},
    "Maven Securities": {"verdict": "board", "why": "careers page embeds greenhouse mavensecuritiesholdingltd (35 jobs, 2 European intern roles); not in watch.json, should be added to the Greenhouse boards."},
    "PEAK6": {"verdict": "board", "why": "workday peak6group.wd1.myworkdayjobs.com/PEAK6 is watched."},
    "Chicago Trading Company": {"verdict": "board", "why": "greenhouse chicagotrading, chicagotradingcampus, ctccampusboard are watched."},
    "Geneva Trading": {"verdict": "board", "why": "greenhouse genevatrading is watched."},
    "Headlands Technologies": {"verdict": "board", "why": "greenhouse headlandstechnologiesllc is watched."},
    "Gelber Group": {"verdict": "board", "why": "greenhouse gelbergroup is watched."},
    "Cboe": {"verdict": "board", "why": "workday cboe.wd1.myworkdayjobs.com/External_Career_CBOE is watched."},
    "CME Group": {"verdict": "board", "why": "workday cmegroup.wd1.myworkdayjobs.com/cme_careers is watched."},
    "Aragon": {"verdict": "no careers page", "why": "aragonglobal.com (Aragon Global Management) has no careers or jobs page or link; aragon.capital is a wealth adviser, not a trading firm."},
}

LIVE, STATS = {}, {}


def fetch(name, url):
    src = SOURCES[name]
    if not niche.allowed(url, src["delay"]):
        raise PermissionError("robots.txt disallows " + url)
    return niche.get(url, delay=src["delay"])


def pinpoint(name, slug, company, known):
    """A Pinpoint careers site (`/postings.json` of the firm's own domain): the whole list with each posting's full text, so no page is fetched."""
    rows = json.loads(fetch(name, SOURCES[name]["url"]))["data"]
    live, out = set(), []
    for p in rows:
        key = f"firm-{slug}:{p['id']}"
        live.add(key)
        if key in known:
            continue
        text = "\n".join(p.get(k) or "" for k in ("description", "key_responsibilities", "skills_knowledge_expertise", "benefits"))
        place = p.get("location") or {}
        comp = (p.get("compensation") or "").strip()
        out.append({
            "key": key, "source": f"firm-{slug}", "title": p["title"], "company": company, "location": place.get("name") or place.get("city"), "description": text, "posted_at": None,
            "url": niche.clean_url(p["url"]), "application_deadline": (p.get("deadline_at") or "")[:10] or None, "department": ((p.get("job") or {}).get("department") or {}).get("name"),
            "workplace_type": p.get("workplace_type") if p.get("workplace_type") in ("remote", "hybrid", "onsite") else None,
            "employment_type": "INTERN" if re.search(r"intern", p.get("employment_type_text") or "", re.I) else None,
            "salary_summary": comp or None,
        })
    return live, [{k: v for k, v in j.items() if v is not None} for j in out]


def wolverine(known):
    return pinpoint("wolverine", "wolverine", "Wolverine Trading", known)


READERS = {"wolverine": wolverine}


def enabled():
    only = {x for x in os.environ.get("FIRMS_ONLY", "").replace(" ", "").split(",") if x}
    off = {x for x in os.environ.get("FIRMS_OFF", "").replace(" ", "").split(",") if x}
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
        if live is not None:
            LIVE[name] = live
        out.extend(rows)
        STATS[name] = {"rows": len(rows)}
    return out
