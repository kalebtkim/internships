"""Is this one posting still open, and when does its own page say it was posted?

Each platform closes a posting in its own way. The rules below were read off live postings and
known-closed ones on 2026-12-22. worker.js has the same rules for the check made when a job is opened.
"""

import datetime as dt
import html
import json
import re
import urllib.error
import urllib.request

UA = "internship-index/1.0 (+https://github.com/kalebtkim/internships)"
GONE = re.compile(r"(?:job|position|posting|opening|requisition|vacancy|role|opportunity)\b[^.<]{0,40}\b(?:is|has been|was)?\s*(?:no longer (?:available|accepting|active|open|posted)|been (?:filled|closed|removed)|expired|closed)|no longer accepting applications|this job (?:is|has) (?:closed|expired)", re.I)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


_direct = urllib.request.build_opener(_NoRedirect)
_follow = urllib.request.build_opener()


def _get(url, follow=False, accept="*/*", limit=600_000):
    """-> (status, body, location)"""
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": accept})
    try:
        with (_follow if follow else _direct).open(req, timeout=20) as r:
            return r.status, r.read(limit).decode("utf8", "replace"), r.geturl()
    except urllib.error.HTTPError as e:
        body = ""
        try:
            body = e.read(4000).decode("utf8", "replace")
        except OSError:
            pass
        return e.code, body, e.headers.get("Location") or ""


def _by_status(status):
    return True if status == 200 else False if status in (404, 410) else None


# schema.org's datePosted, as JSON, as JSON inside a script's string, or as a <meta> tag
STATED = re.compile(r"""datePosted\\?["']?\s*(?::|content=)\s*\\?["']([^"'\\]+)""")
# The whole text of a page element, so "Start date" or a date in a sentence is never taken for it
LABEL = re.compile(r"(?:date|date posted|posted|posted date|posted on|posting date|publication date|date de publication|advertised)\s*(?::|$)\s*", re.I)
MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split()


def _day(text):
    """The day a text starts with, or None. 09/06/2026 is June or September depending on the country, so it is not read."""
    text = re.sub(r"^(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?,?\s+", "", text.strip(), flags=re.I)
    if m := re.match(r"(20\d\d)-(\d\d?)-(\d\d?)\b", text):
        y, mo, d = map(int, m.groups())
    elif m := re.match(r"(\d\d?)([-/.])(\d\d?)\2(20\d\d)\b", text):
        a, b, y = int(m[1]), int(m[3]), int(m[4])
        if a <= 12 and b <= 12 and a != b:
            return None
        mo, d = (b, a) if a > 12 else (a, b)
    elif m := re.match(r"([a-z]{3})[a-z]*\.? (\d\d?)(?:,? | [\d:]+ [A-Z]+ )(20\d\d)\b", text, re.I) or re.match(r"(?P<d>\d\d?)[- ](?P<m>[a-z]{3})[a-z]*\.?[- ](?P<y>20\d\d)\b", text, re.I):
        name, d, y = (m["m"], m["d"], m["y"]) if "m" in m.groupdict() else m.groups()
        if name.lower() not in MONTHS:
            return None
        mo, d, y = MONTHS.index(name.lower()) + 1, int(d), int(y)
    else:
        return None
    try:
        return int(dt.datetime(y, mo, d, tzinfo=dt.timezone.utc).timestamp())
    except ValueError:
        return None


def _when(text):
    """Epoch seconds. Midnight UTC stands for a day without an hour."""
    if re.match(r"\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:?\d\d)$", text):
        try:
            return int(dt.datetime.fromisoformat(text).timestamp())
        except ValueError:
            return None
    return _day(text)


def posted(body):
    """When a posting's page says it was posted, or None. A page that names several dates may be listing other jobs too, so it settles nothing."""
    found = {_when(x) for x in STATED.findall(body)} - {None}
    if not found:
        text = re.sub(r"<(script|style)\b.*?</\1>", " ", body, flags=re.S | re.I)
        lines = [s for s in (re.sub(r"\s+", " ", html.unescape(x)).strip() for x in re.split(r"<[^>]+>", text)) if s]
        for line, below in zip(lines, lines[1:] + [""]):
            if m := LABEL.match(line):
                found.add(_day(line[m.end():] or below))
        found.discard(None)
    if len({t // 86400 for t in found}) != 1:
        return None
    return max(found, key=lambda t: t % 86400 > 0)


def look(url):
    """-> (open, posted). Open is True, False, or None when the site does not say. Posted is epoch seconds or None."""
    m = re.search(r"greenhouse\.io/([\w-]+)/jobs/(\d+)", url)
    if m:
        return _by_status(_get(f"https://boards-api.greenhouse.io/v1/boards/{m[1]}/jobs/{m[2]}", limit=100)[0]), None
    m = re.search(r"jobs\.(eu\.)?lever\.co/([^/?#]+)/([0-9a-f-]{36})", url)
    if m:
        return _by_status(_get(f"https://api.{m[1] or ''}lever.co/v0/postings/{m[2]}/{m[3]}", limit=100)[0]), None
    m = re.search(r"jobs\.ashbyhq\.com/([^/?#]+)/([0-9a-f-]{36})", url)
    if m:
        return _by_status(_get(f"https://jobs.ashbyhq.com/{m[1]}/{m[2]}", limit=100)[0]), None
    m = re.search(r"https://(([\w-]+)\.wd\d+\.myworkdayjobs\.com)/(?:[a-z]{2}-[A-Z]{2}/)?([^/?#]+)(/job/[^?#]+)", url)
    if m:
        status, body, _ = _get(f"https://{m[1]}/wday/cxs/{m[2]}/{m[3]}{re.sub('/apply.*$', '', m[4])}", accept="application/json")
        if status == 200:
            try:
                info = json.loads(body).get("jobPostingInfo") or {}
            except ValueError:
                return None, None
            return not (info.get("canApply") is False or info.get("posted") is False), _day(info.get("startDate") or "")
        return False if status == 404 or (status == 403 and '"S22"' in body) else None, None
    m = re.search(r"https://([\w.-]+oraclecloud\.com)/.*?/sites/([^/?#]+)/(?:job|requisitions/preview)/(\w+)", url)
    if m:
        status, body, _ = _get(f"https://{m[1]}/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails?onlyData=true&finder=ById;Id=%22{m[3]}%22,siteNumber={m[2]}", accept="application/json")
        if status != 200:
            return None, None
        try:
            return bool(json.loads(body)["items"]), None
        except (ValueError, KeyError):
            return True if '"items" : [ {' in body[:200] else None, None
    if "smartrecruiters.com" in url:
        return None, None  # closed and open pages look the same, and robots.txt asks tools to stay out of the API
    status, body, where = _get(url, follow=not re.search(r"workable\.com|paylocity\.com", url))
    if status in (404, 410):
        return False, None
    if "workable.com" in url:
        return False if "not_found=true" in where else True if status in (200, 301, 302) else None, None
    if "paylocity.com" in url:
        return False if "JobNotFound" in where else True if status == 200 else None, None
    if status != 200:
        return None, None
    if re.search(r"ultipro\.com|\.ukg\.net", url):
        return "CandidateOpportunityDetail(" in body, None
    if '"JobPosting"' in body or "schema.org/JobPosting" in body:
        return True, posted(body)
    return False if GONE.search(re.sub(r"<script.*?</script>", " ", body, flags=re.S | re.I)) else None, posted(body)
