"""Is this one posting still open? True, False, or None when the site does not say.

Each platform closes a posting in its own way. The rules below were read off live postings and
known-closed ones on 2026-12-22. worker.js has the same rules for the check made when a job is opened.
"""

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


def is_open(url):
    m = re.search(r"greenhouse\.io/([\w-]+)/jobs/(\d+)", url)
    if m:
        return _by_status(_get(f"https://boards-api.greenhouse.io/v1/boards/{m[1]}/jobs/{m[2]}", limit=100)[0])
    m = re.search(r"jobs\.(eu\.)?lever\.co/([^/?#]+)/([0-9a-f-]{36})", url)
    if m:
        return _by_status(_get(f"https://api.{m[1] or ''}lever.co/v0/postings/{m[2]}/{m[3]}", limit=100)[0])
    m = re.search(r"jobs\.ashbyhq\.com/([^/?#]+)/([0-9a-f-]{36})", url)
    if m:
        return _by_status(_get(f"https://jobs.ashbyhq.com/{m[1]}/{m[2]}", limit=100)[0])
    m = re.search(r"https://(([\w-]+)\.wd\d+\.myworkdayjobs\.com)/(?:[a-z]{2}-[A-Z]{2}/)?([^/?#]+)(/job/[^?#]+)", url)
    if m:
        status, body, _ = _get(f"https://{m[1]}/wday/cxs/{m[2]}/{m[3]}{re.sub('/apply.*$', '', m[4])}", accept="application/json")
        if status == 200:
            try:
                info = json.loads(body).get("jobPostingInfo") or {}
            except ValueError:
                return None
            return False if info.get("canApply") is False or info.get("posted") is False else True
        return False if status == 404 or (status == 403 and '"S22"' in body) else None
    m = re.search(r"https://([\w.-]+oraclecloud\.com)/.*?/sites/([^/?#]+)/(?:job|requisitions/preview)/(\w+)", url)
    if m:
        status, body, _ = _get(f"https://{m[1]}/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails?onlyData=true&finder=ById;Id=%22{m[3]}%22,siteNumber={m[2]}", accept="application/json")
        if status != 200:
            return None
        try:
            return bool(json.loads(body)["items"])
        except (ValueError, KeyError):
            return True if '"items" : [ {' in body[:200] else None
    if "smartrecruiters.com" in url:
        return None  # closed and open pages look the same, and robots.txt asks tools to stay out of the API
    status, body, where = _get(url, follow=not re.search(r"workable\.com|paylocity\.com", url))
    if status in (404, 410):
        return False
    if "workable.com" in url:
        return False if "not_found=true" in where else True if status in (200, 301, 302) else None
    if "paylocity.com" in url:
        return False if "JobNotFound" in where else True if status == 200 else None
    if status != 200:
        return None
    if re.search(r"ultipro\.com|\.ukg\.net", url):
        return "CandidateOpportunityDetail(" in body
    if '"JobPosting"' in body or "schema.org/JobPosting" in body:
        return True
    return False if GONE.search(re.sub(r"<script.*?</script>", " ", body, flags=re.S | re.I)) else None
