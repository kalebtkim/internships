"""Seed list of employer job boards that the community lists do not name, so the watcher and the refresh job find them.

pipeline/seeds.json holds `seeds` (boards on a platform fresh.READ / more.py can read, each checked live: job count, intern-looking titles) and `unsupported`
(employers whose careers site is on a platform no reader handles yet, with its address, for later).

    from seeds import boards_from_seeds
    weights, names = boards_from_seeds()     # same shape as fresh.boards_from_lists(): {board: weight}, {board: company}

    python3 pipeline/seeds.py --check            # asks every seed again, politely, and prints which ones died
    python3 pipeline/seeds.py --check --update   # ... and rewrites the counts / verified date of the living ones in seeds.json
    python3 pipeline/seeds.py --check --prune    # ... and drops the dead ones

A board id is 'reader:ident' exactly as fresh.READ / more.py use it (greenhouse:slug, workday:host/site, oracle:host/site, icims:host, paylocity:guid, ...).
"""

import argparse
import collections
import concurrent.futures as cf
import datetime
import gzip
import json
import pathlib
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

UA = "internship-index/1.0 (+https://github.com/kalebtkim/internships)"
FILE = pathlib.Path(__file__).with_name("seeds.json")
INTERN = re.compile(r"\bintern(?:ship)?s?\b|\bco-?ops?\b|\bsummer (?:analyst|associate|scholar)|\bexterns?\b", re.I)
GAP = 1.1          # seconds between two requests to one host

_last, _lock = {}, threading.Lock()


class Dead(Exception):
    """The board is gone or is not what the platform's address pattern promises."""


class Unsure(Exception):
    """The platform refused or timed out: nothing is known about the board."""


def _wait(host):
    with _lock:
        now = time.monotonic()
        at = max(now, _last.get(host, 0) + GAP)
        _last[host] = at
    time.sleep(max(0, at - now))


def _fetch(url, data=None, tries=2):
    host = urllib.parse.urlparse(url).netloc
    headers = {"User-Agent": UA, "Accept": "application/json, text/html;q=0.8", "Accept-Encoding": "gzip"}
    if data is not None:
        data = json.dumps(data).encode()
        headers["Content-Type"] = "application/json"
    for attempt in range(tries):
        _wait(host)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=headers), timeout=30) as r:
                raw = r.read()
                return gzip.decompress(raw) if r.headers.get("Content-Encoding") == "gzip" else raw
        except urllib.error.HTTPError as e:
            if e.code in (400, 404, 410):
                raise Dead(f"HTTP {e.code}")
            if e.code == 429 and attempt + 1 < tries:
                after = str(e.headers.get("Retry-After") or "")
                time.sleep(min(int(after), 15) if after.isdigit() else 5)
                continue
            raise Unsure(f"HTTP {e.code}")
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
            if attempt + 1 == tries:
                raise Unsure(type(e).__name__)
    raise Unsure("no answer")


def _json(url, data=None, html_is=Dead):
    """html_is: what an HTML answer means. For most platforms a board that does not exist; Workday answers HTML (its maintenance page) to a refused caller too."""
    try:
        return json.loads(_fetch(url, data))
    except ValueError:
        raise html_is("not JSON")


def _titles(rows, key):
    return [str((r or {}).get(key) or "") for r in rows]


def _count(titles):
    return len(titles), sum(1 for t in titles if INTERN.search(t))


# ---------------------------------------------------------------- one probe per platform: board ident -> (jobs, interns)

def greenhouse(slug):
    d = _json(f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs")
    if not isinstance(d.get("jobs"), list):
        raise Dead("no jobs array")
    return _count(_titles(d["jobs"], "title"))


def ashby(slug):
    d = _json(f"https://api.ashbyhq.com/posting-api/job-board/{slug}")
    if not isinstance(d.get("jobs"), list):
        raise Dead("no jobs array")
    return _count(_titles(d["jobs"], "title"))


def lever(slug, host="api.lever.co"):
    d = _json(f"https://{host}/v0/postings/{slug}?mode=json")
    if not isinstance(d, list):
        raise Dead("not a list")
    return _count(_titles(d, "text"))


def smartrecruiters(company):
    base = f"https://api.smartrecruiters.com/v1/companies/{company}/postings"
    d = _json(f"{base}?limit=100&country=us")
    if not isinstance(d.get("content"), list) or not isinstance(d.get("totalFound"), int):
        raise Dead("no postings array")
    found = _json(f"{base}?limit=100&country=us&q=intern")
    return d["totalFound"], sum(1 for p in found.get("content") or [] if INTERN.search(p.get("name") or ""))


def bamboohr(sub):
    d = _json(f"https://{sub}.bamboohr.com/careers/list")
    if not isinstance(d.get("result"), list):
        raise Dead("no result array")
    return _count(_titles(d["result"], "jobOpeningName"))


def workable(slug):
    api = f"https://apply.workable.com/api/v3/accounts/{slug}/jobs"
    blank = {"location": [], "department": [], "worktype": [], "remote": []}
    d = _json(api, {"query": "", **blank})
    if not isinstance(d.get("results"), list):
        raise Dead("no results array")
    jobs = d["total"] if isinstance(d.get("total"), int) else len(d["results"]) + (10 if d.get("nextPage") else 0)
    i = _json(api, {"query": "intern", **blank})
    return jobs, sum(1 for p in i.get("results") or [] if INTERN.search(p.get("title") or ""))


def workday(board):
    host, site = board.split("/", 1)
    api = f"https://{host}/wday/cxs/{host.split('.')[0]}/{site}/jobs"
    ask = lambda q: _json(api, {"appliedFacets": {}, "limit": 20, "offset": 0, "searchText": q}, html_is=Unsure)
    d = ask("")
    if not isinstance(d.get("total"), int) or not isinstance(d.get("jobPostings"), list):
        raise Dead("no total")
    i = ask("intern")
    return d["total"], sum(1 for p in i.get("jobPostings") or [] if INTERN.search(p.get("title") or ""))


def oracle(board):
    host, site = board.split("/", 1)
    api = f"https://{host}/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList&finder=findReqs;siteNumber={site},limit=25,offset=0"
    ask = lambda kw: (_json(api + f",keyword={kw}") if kw else _json(api))
    top = (ask("").get("items") or [{}])[0]
    if not isinstance(top.get("TotalJobsCount"), int):
        raise Dead("no TotalJobsCount")
    i = (ask("intern").get("items") or [{}])[0]
    return top["TotalJobsCount"], sum(1 for p in i.get("requisitionList") or [] if INTERN.search(p.get("Title") or ""))


ICIMS_ROW = re.compile(r"""href=["'](?:https?://[^"'/]+)?/jobs/(\d+)/[^"'/?#]*/job""", re.I)


def icims(host):
    def page(kw):
        raw = _fetch(f"https://{host}/jobs/search?ss=1&in_iframe=1" + (f"&searchKeyword={kw}" if kw else "")).decode("utf-8", "replace")
        rows = set(ICIMS_ROW.findall(raw))
        pages = re.search(r"Page\s+1\s+of\s+(\d+)", raw, re.I)
        if not rows and not pages and not re.search(r"no\s+(?:jobs|results|matching)|0\s+results|did not match", raw, re.I):
            raise Dead("not an iCIMS search page")
        return len(rows), int(pages[1]) if pages else 1
    n, pages = page("")
    k, kp = page("intern")
    return n * pages, k * kp       # the listing says only how many pages there are, so these are page size times pages


def paylocity(guid):
    raw = _fetch(f"https://recruiting.paylocity.com/recruiting/jobs/All/{guid}").decode("utf-8", "replace")
    m = re.search(r"window\.pageData\s*=\s*(\{.*?\});\s*</script>", raw, re.S)
    try:
        data = json.loads(m[1]) if m else None
    except ValueError:
        data = None
    if not data or not isinstance(data.get("Jobs"), list) or not data.get("ModuleId"):
        raise Dead("no pageData")
    return _count(_titles(data["Jobs"], "JobTitle"))


PROBE = {"greenhouse": greenhouse, "ashby": ashby, "lever": lever, "lever-eu": lambda s: lever(s, "api.eu.lever.co"), "smartrecruiters": smartrecruiters, "bamboohr": bamboohr,
         "workable": workable, "workday": workday, "oracle": oracle, "icims": icims, "paylocity": paylocity}


def probe(board):
    """'reader:ident' -> (jobs, interns). Raises Dead (gone / not that platform) or Unsure (refused, timed out)."""
    kind, ident = board.split(":", 1)
    return PROBE[kind](ident)


# ---------------------------------------------------------------- the list

def load(path=FILE):
    return json.loads(pathlib.Path(path).read_text())


def save(data, path=FILE):
    """One record a line, so a diff of the list reads."""
    rows = lambda k: ",\n".join("  " + json.dumps(x, ensure_ascii=False) for x in data.get(k, []))
    pathlib.Path(path).write_text('{\n "seeds": [\n' + rows("seeds") + '\n ],\n "unsupported": [\n' + rows("unsupported") + "\n ]\n}\n")


def boards_from_seeds(path=FILE):
    """(weights, names) in the shape fresh.boards_from_lists() returns. A weight is how many 'community list' hits the board is worth in build.refresh's ranking
    (worth = weight * 3 + postings stored): 1 for any seed, +2 for quant, +1 for hardware, +1 when an intern title was open at verification."""
    weights, names = collections.Counter(), {}
    for s in load(path)["seeds"]:
        weights[s["board"]] = 1 + 2 * ("quant" in s["tags"]) + ("hardware" in s["tags"]) + (s.get("interns", 0) > 0)
        names[s["board"]] = s["company"]
    return weights, names


def check(seeds, workers=24):
    """Ask every seed again. {board: ('ok', jobs, interns) | ('dead', why) | ('unsure', why)}; one request a second per host, hosts in parallel."""
    result = {}

    def one(s):
        try:
            return s["board"], ("ok", *probe(s["board"]))
        except Dead as e:
            return s["board"], ("dead", str(e))
        except Unsure as e:
            return s["board"], ("unsure", str(e))
        except Exception as e:      # a reply of a shape the probe did not expect
            return s["board"], ("dead", f"{type(e).__name__}: {e}")

    with cf.ThreadPoolExecutor(workers) as pool:
        for board, r in pool.map(one, seeds):
            result[board] = r
    return result


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true", help="re-validate every seed against its platform")
    ap.add_argument("--update", action="store_true", help="with --check: store the fresh counts and date of living seeds")
    ap.add_argument("--prune", action="store_true", help="with --check: drop the dead seeds from seeds.json")
    ap.add_argument("--file", default=str(FILE))
    a = ap.parse_args()
    data = load(a.file)
    seeds = data["seeds"]
    if not a.check:
        weights, _ = boards_from_seeds(a.file)
        print(f"{len(seeds)} seeds, {len(data.get('unsupported', []))} unsupported; by platform:", dict(collections.Counter(s['board'].split(':')[0] for s in seeds)))
        return
    t = time.time()
    got = check(seeds)
    dead = [s for s in seeds if got[s["board"]][0] == "dead"]
    unsure = [s for s in seeds if got[s["board"]][0] == "unsure"]
    empty = [s for s in seeds if got[s["board"]][0] == "ok" and got[s["board"]][1] == 0]
    print(f"checked {len(seeds)} seeds in {time.time() - t:.0f}s: {len(seeds) - len(dead) - len(unsure)} answered, {len(dead)} dead, {len(unsure)} unsure, {len(empty)} with no open job")
    for s in dead:
        print(f"  DEAD    {s['board']:55} {s['company']}: {got[s['board']][1]}")
    for s in unsure:
        print(f"  UNSURE  {s['board']:55} {s['company']}: {got[s['board']][1]}")
    if a.update or a.prune:
        today = datetime.date.today().isoformat()
        for s in seeds:
            if got[s["board"]][0] == "ok":
                s["jobs"], s["interns"], s["verified"] = got[s["board"]][1], got[s["board"]][2], today
        if a.prune:
            data["seeds"] = [s for s in seeds if got[s["board"]][0] != "dead"]
        save(data, a.file)
        print("rewrote", a.file)


if __name__ == "__main__":
    main()
