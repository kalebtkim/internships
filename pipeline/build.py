"""Build the site's data.

    build.py full  work/bulk.jsonl.gz   rebuild everything from the daily dataset, then refresh from live boards
    build.py fresh                      only refresh from live boards, on top of the last published records
    build.py emit                       only regenerate the site files

Working state lives in work/. What the site reads is written to out/ and published as the files of the "data" release.
"""

import collections
import concurrent.futures as cf
import datetime as dt
import gzip
import hashlib
import json
import multiprocessing as mp
import os
import pathlib
import re
import shutil
import sys
import threading
import time

import check
import extract
import firms_a
import firms_b
import fresh
import industry
import niche
import seeds
import sites
import walled

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "out"
STATE = ROOT / "work" / "records.jsonl.gz"
FACETS = ROOT / "work" / "facets.json"
FACETS_SEED = ROOT / "pipeline" / "facets.json"   # for a machine that has no work/ yet
# The watcher on Cloudflare asks its first boards most often. Those go to whoever hires most for these roles in the US.
FAST = re.compile(r"software|\bswe\b|\bsde\b|full[- ]?stack|front[- ]?end|back[- ]?end|\bdeveloper\b|embedded|firmware|hardware|electrical|electronic|circuit|analog|"
                  r"\bfpga\b|\basic\b|\bvlsi\b|\brtl\b|\bsoc\b|design verification|physical design|silicon|semiconductor|\b[cg]pu\b|robot|mechatronic|autonom|perception|"
                  r"machine learning|deep learning|computer vision|artificial intelligence|\bml\b|\bai\b|aerospace|aerodynamic|aeronautic|avionics|propulsion|flight|spacecraft|satellite|rocket", re.I)
FAST_FIELDS = {"Software", "Hardware & electrical", "Robotics & automation", "Aerospace & defense"}
# The platforms the Cloudflare watcher has a reader for (READERS in worker.js)
WATCHABLE = ("greenhouse", "ashby", "workday", "lever", "lever-eu", "smartrecruiters", "bamboohr")
# Workday answers most of what the runner asks it through the relay with a refusal (one run read 39 of 1,136 boards), and the Cloudflare watcher asks it from the same
# addresses. So the refresh job asks at most this many Workday boards a run, those that hold postings first; the watcher still reads all of them for new finds.
WORKDAY_PER_RUN = 150
# What the Worker asks, best first. On the paid plan the 100 hottest come round every 10 s and the rest in turn, a few minutes for the whole list (Workday, which refuses fast
# askers, is slower); on the free plan the same list takes about 15 minutes. The /status page shows how long a round really takes.
MAX_WATCH = 4500   # the paid plan reads about 15 boards a second, so the whole list comes round every few minutes (the free plan's 50 requests a round could not)
POLLED = ROOT / "work" / "polled.json"   # board -> when it last answered
REJECTED = ROOT / "work" / "rejected.json"   # posting -> when its page was read and it did not qualify (abroad, graduate-only, ...)
REJECT_FOR = 14 * 86400                      # asked about again after this long, in case the posting was rewritten
NOW = int(time.time())
START = time.time()
MAX_AGE = 365 * 86400
RUNS = ROOT / "work" / "runs.json"   # the last runs' summaries, for the /status page
RUNSTAT = {"kinds": {}, "errors": {}, "verify": {}}   # filled in by refresh() and verify(), published by emit()
VERSION = hashlib.md5((ROOT / "pipeline" / "extract.py").read_bytes()).hexdigest()[:8]


def load():
    if not STATE.exists():
        return {}
    with gzip.open(STATE, "rt", encoding="utf8") as f:
        return {r["k"]: r for r in map(json.loads, f) if extract.keep(r)}


def save(records):
    STATE.parent.mkdir(parents=True, exist_ok=True)
    tmp = STATE.with_suffix(".tmp")
    with open(tmp, "wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0, compresslevel=6) as f:
        for r in records.values():
            f.write((json.dumps(r, ensure_ascii=False, separators=(",", ":")) + "\n").encode())
    tmp.replace(STATE)


def _bulk_row(args):
    line, digest = args
    j = json.loads(line)
    j["key"], j["source"] = j["global_id"], j["ats_type"]
    j["board"] = fresh.board_of(j["source"], j.get("url"), j["key"]) or fresh.board_of(j["source"], j.get("apply_url"), j["key"])
    try:
        r = extract.extract(j)
    except Exception as e:
        return {"error": f"{type(e).__name__}: {e}", "k": j["key"]}
    if r:
        r["h"] = digest
        r["ok"] = _epoch(j.get("fetched_at"))
    return r


def _epoch(value):
    try:
        t = dt.datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return int((t if t.tzinfo else t.replace(tzinfo=dt.timezone.utc)).timestamp())
    except ValueError:
        return None


def earliest(a, b):
    """The older of two dates given for one posting: an employer's system moves the date forward when a posting is edited
    or listed again, never back. When both name the same day, the one that has the hour."""
    if not a or not b:
        return a or b
    first, last = sorted((a, b))
    return last if first % 86400 == 0 and last - first < 86400 else first


def dated(r):
    """When this was posted, or None. Whatever its date says now, it was there when it was first seen."""
    return min(r["post"], r["seen"]) if r["post"] else None


def from_bulk(path, old):
    """Only postings whose text changed are read again, so a normal day touches a few percent of rows."""
    out, errors, total, reused = {}, collections.Counter(), 0, 0
    room = threading.Semaphore(6000)  # rows in flight: the descriptions are over a gigabyte in all

    def changed(f):
        nonlocal total, reused
        for line in f:
            total += 1
            j = json.loads(line)
            digest = hashlib.md5(f"{VERSION}{j['title']}{j['location']}{j['description']}{j['posted_at']}{j['application_deadline']}{j['salary_min']}".encode()).hexdigest()[:12]
            was = old.get(j["global_id"])
            if was and was.get("h") == digest:
                was["ok"] = max(was.get("ok") or 0, _epoch(j.get("fetched_at")) or 0)
                out[was["k"]] = was
                reused += 1
            else:
                room.acquire()
                yield line, digest

    with gzip.open(path, "rt", encoding="utf8") as f, mp.Pool(max(2, min(8, os.cpu_count()))) as pool:
        for r in pool.imap_unordered(_bulk_row, changed(f), chunksize=50):
            room.release()
            if not r:
                continue
            if "error" in r:
                errors[r["error"][:80]] += 1
                continue
            was = old.get(r["k"], {})
            r["seen"] = was.get("seen") or (NOW if old else r["post"] or NOW)
            r["post"] = earliest(r["post"], was.get("post"))
            for f in ("live", "chk", "board", "doubt", "ask"):
                if was.get(f):
                    r[f] = was[f]
            out[r["k"]] = r
    print(f"bulk rows {total}, unchanged {reused} -> internships {len(out)}, errors {dict(errors.most_common(5))}")
    if sum(errors.values()) > total * 0.01:
        sys.exit("extractor is failing on too many rows")
    # A posting found live since the snapshot was taken is newer than the snapshot
    for k, r in old.items():
        if k not in out and r.get("live") and NOW - r["live"] < 2 * 86400:
            out[k] = r
    return out


def board_from_any_url(url):
    """The pollable board an address from any list points at, or ''. Used to find employers a community list knows and this index does not yet."""
    for source in ("greenhouse", "ashby", "lever", "workday", "smartrecruiters", "bamboohr"):
        if b := fresh.board_of(source, url):
            return b
    for hook in fresh.BOARD_FROM_URL:
        if b := hook(url):
            return b
    return ""


MODULES = (("niche", niche), ("firms_a", firms_a), ("firms_b", firms_b), ("walled", walled))


def read_niche(records, rejected):
    """Rows from the public community lists and niche boards (pipeline/niche.py), the quant firms' own careers sites (firms_a, firms_b) and the
    bot-walled job sites (walled.py), at most once an hour. Returns (added, closed). A row keeps its own source, so only that list closes it: a
    native board poll would see its key as missing and drop it."""
    stamp = ROOT / "work" / "niche_at.txt"
    if stamp.exists() and NOW - float(stamp.read_text() or 0) < 55 * 60:
        return 0, 0
    added = closed = 0
    known = set(records) | set(rejected)
    for name, mod in MODULES:
        try:
            rows = mod.read(known)
        except Exception as e:       # one module failing costs only its rows
            print(f"{name} failed: {type(e).__name__}: {e}")
            continue
        for raw in rows:
            known.add(raw["key"])
            r = extract.extract(raw)
            if r:
                r["seen"], r["live"] = NOW, NOW
                records[r["k"]] = r
                added += 1
            else:
                rejected[raw["key"]] = NOW
        for source, listed in (getattr(mod, "LIVE", {}) or {}).items():
            for k in [k for k, r in records.items() if r["src"] == source]:
                if k in listed:
                    records[k]["live"] = NOW
                else:
                    del records[k]
                    closed += 1
        stats = getattr(mod, "STATS", {}) or {}
        errs = {s: v["error"] for s, v in stats.items() if v.get("error")}
        print(name, {s: v.get("rows", 0) for s, v in stats.items()}, errs or "")
    stamp.write_text(str(NOW))
    print(f"niche lists: +{added} new, -{closed} closed")
    return added, closed


def one_spelling(boards):
    """Workday and Ashby ignore case in a board's name, so links spell the same one in several ways. Board -> the spelling to use."""
    spelled = collections.defaultdict(set)
    for b in boards:
        if b.startswith(("workday:", "ashby:")):
            spelled[b.lower()].add(b)
    return {b: min(same, key=lambda s: (not fresh.FACETS.get(s), s)) for same in spelled.values() for b in same}


def refresh(records, minutes):
    for known in (FACETS_SEED, FACETS):
        if known.exists():
            fresh.FACETS.update(json.loads(known.read_text()))
    listed, listed_names = fresh.boards_from_lists()
    wider, wider_names = fresh.boards_from_lists(fresh.WIDER)
    seeded, seeded_names = seeds.boards_from_seeds()
    same = one_spelling(set(listed) | set(wider) | set(seeded) | {r["board"] for r in records.values()})
    hot, names = collections.Counter(), {same.get(b, b): n for b, n in listed_names.items()}
    for b, n in listed.items():
        hot[same.get(b, b)] += n
    directory = fresh.greenhouse_directory()
    count, wished = collections.Counter(), collections.Counter()
    for r in records.values():
        if r["src"] == "greenhouse" and not r["board"] and r["co"].lower() in directory:
            r["board"] = "greenhouse:" + directory[r["co"].lower()]
        elif not r["board"]:
            r["board"] = fresh.board_of(r["src"], r["url"], r["k"])      # a reader added after the record was made
        if r["board"]:
            r["board"] = same.get(r["board"], r["board"])
            count[r["board"]] += 1
            wished[r["board"]] += r["cat"] in FAST_FIELDS or bool(FAST.search(r["t"]))
            names.setdefault(r["board"], r["co"])
    for raw, n in wider.items():
        b = same.get(raw, raw)
        if not hot[b]:
            count[b] += 0      # known to the rotation, with no postings of its own yet
            names.setdefault(b, wider_names[raw])
    # Validated employer boards (pipeline/seeds.json). A quant board, or a hardware one with an intern title open, is asked every run like the community lists' boards;
    # the rest are watched live by the Cloudflare watcher and read here in turn, so they cannot crowd out the boards that matter most.
    seed_boards = set()
    for raw, n in seeded.items():
        b = same.get(raw, raw)
        seed_boards.add(b)
        names.setdefault(b, seeded_names[raw])
        if n >= 3:
            hot[b] += n
        elif b not in count:
            count[b] += 0
    # Employers the community lists link to and no list of boards names yet join the rotation too
    for r in records.values():
        if r["src"] in SOURCE_KINDS and (b := board_from_any_url(r["url"])):
            b = same.get(b, b)
            if b not in count:
                count[b] += 0
                names.setdefault(b, r["co"])
    # Boards the lists point at, or with several internships, every run. The rest take turns.
    every = [b for b in set(hot) | set(count) if hot[b] or count[b] >= 4]
    turn = int(NOW // 3600) % 6
    rest = [b for b in count if b not in set(every) and int(hashlib.md5(b.encode()).hexdigest(), 16) % 6 == turn]
    # There is rarely time for all of them. Whoever has waited longest goes first, sooner the more it tends to have.
    polled = json.loads(POLLED.read_text()) if POLLED.exists() else {}
    rejected = {k: t for k, t in (json.loads(REJECTED.read_text()) if REJECTED.exists() else {}).items() if NOW - t < REJECT_FOR}
    worth = lambda b: hot[b] * 3 + count[b]
    queue = sorted(every + rest, key=lambda b: -(NOW - polled.get(b, NOW - 86400)) * (1 + min(worth(b), 9)))
    workday_first = sorted((b for b in queue if b.startswith("workday:")), key=lambda b: not count[b])    # stable: the longest-waiting come first within each group
    allowed = set(workday_first[:WORKDAY_PER_RUN])
    queue = [b for b in queue if not b.startswith("workday:") or b in allowed]
    every.sort(key=lambda b: -worth(b))
    print(f"polling {len(every)} hot + {len(rest)} of {len(count)} boards")
    boards_by, queued_by = (collections.Counter(b.split(":")[0] for b in group) for group in (count, queue))
    new_by, closed_by = collections.Counter(), collections.Counter()
    by_board = collections.defaultdict(set)
    for k, r in records.items():
        by_board[r["board"]].add(k)
    added = closed = doubted = 0
    # What was read and did not qualify is not read again for two weeks. Otherwise a board full of postings abroad
    # costs the same requests every run and, where only a few are read per board, keeps the new ones waiting.
    for board, live, new in fresh.poll(queue, set(records) | set(rejected), time.time() + minutes * 60):
        polled[board] = NOW
        for j in new:
            j["board"] = board
            j["company"] = names.get(board) or j.get("company") or board.split(":")[1].split("/")[0].split(".")[0].replace("-", " ").title()
            r = extract.extract(j)
            if r:
                r["seen"], r["live"] = NOW, NOW
                records[r["k"]] = r
                added += 1
                new_by[board.split(":")[0]] += 1
            else:
                rejected[j["key"]] = NOW
        if live is None:
            continue
        for k in live & set(records):
            records[k]["live"] = NOW
            records[k].pop("doubt", None)
        for k in by_board[board] - live:
            if not board.startswith("workday:"):
                del records[k]
                closed += 1
                closed_by[board.split(":")[0]] += 1
            elif records[k].pop("live", None):
                # It was tagged as an internship and now is not: verify() asks its own page
                records[k]["doubt"] = 1
                doubted += 1
    # Days are counted where the employer is, so for most of them the day turns over around 8:00 UTC
    today = (NOW - 8 * 3600) // 86400
    for k, (days, exact) in fresh.AGES.items():
        r = records.get(k)
        if r and not r["post"]:
            day = (today - days) * 86400
            if exact:
                r["post"] = day
            else:
                r["seen"] = min(r["seen"], day)    # "30+ days ago": no date, but it was open by then
    niche_added, niche_closed = read_niche(records, rejected)
    added, closed = added + niche_added, closed + niche_closed
    FACETS.write_text(json.dumps(fresh.FACETS))
    POLLED.write_text(json.dumps(polled))
    REJECTED.write_text(json.dumps(rejected))
    print(f"live boards: +{added} new, -{closed} closed, {doubted} in doubt")
    for kind in set(boards_by) | set(queued_by):
        seen = fresh.LAST_POLL.get("kinds", {}).get(kind, {})
        RUNSTAT["kinds"][kind] = {"boards": boards_by[kind], "polled": seen.get("polled", queued_by[kind]), "ok": seen.get("ok", 0), "failed": seen.get("failed", 0) + seen.get("gone", 0), "late": seen.get("late", 0), "new": new_by[kind], "closed": closed_by[kind]}
    RUNSTAT["errors"] = fresh.LAST_POLL.get("errors", {})
    # What the watcher on Cloudflare should ask, best first. Very large boards stay with this job.
    # Every board that has a qualifying posting is a candidate, not only the busy ones: the watcher's turn is the only thing that makes a quiet board's new posting show in seconds.
    watch = []
    for b in sorted(set(every) | {b for b in count if count[b]} | seed_boards, key=lambda b: (-wished[b], -worth(b))):
        kind, ident = b.split(":", 1)
        if fresh.SIZE.get(b, 0) > 2_500_000 or kind == "workday" and not fresh.FACETS.get(b) or kind not in WATCHABLE:
            continue
        watch.append([kind, ident, names.get(b) or ident, *(fresh.FACETS.get(b) or [])[:2]])
    del watch[MAX_WATCH:]
    (ROOT / "work" / "watch.json").write_text(json.dumps(watch, ensure_ascii=False))
    print(f"watch list {len(watch)}", dict(collections.Counter(w[0] for w in watch)))


def verify(records, limit, minutes):
    """Ask, posting by posting, about the ones that came without a date or that no live board vouches for. Oldest answer first."""
    undated = lambda r: not r["post"] and NOW >= (r.get("ask") or 0)
    due = [r for r in records.values() if r["url"] and (r.get("doubt") or (undated(r) or NOW - max(r.get("live") or 0, r.get("chk") or 0, r.get("tried") or 0) > 20 * 3600) and r["src"] not in ("smartrecruiters",))]
    due.sort(key=lambda r: (not r.get("doubt"), not undated(r), max(r.get("chk") or 0, r.get("tried") or 0), -(r["post"] or r["seen"])))
    picked, per_host = [], collections.Counter()
    for r in due:
        host = re.sub(r"^https?://([^/]+).*", r"\1", r["url"])
        host = ".".join(host.split(".")[-2:]) if host.endswith((".icims.com", ".ultipro.com", ".taleo.net")) else host
        if per_host[host] < 25:
            per_host[host] += 1
            picked.append((r["k"], r["url"], host))
        if len(picked) >= limit:
            break
    stop, tally = time.time() + minutes * 60, collections.Counter()

    def one(item):
        k, url, host = item
        if time.time() > stop:
            return k, "late", None
        with fresh._slots["check:" + host]:
            try:
                return k, *check.look(url)
            except Exception:
                return k, None, None

    with cf.ThreadPoolExecutor(40) as ex:
        for k, answer, posted in ex.map(one, picked):
            tally[str(answer)] += 1
            if answer == "late":
                continue
            r = records[k]
            r["tried"] = NOW
            if posted and posted <= NOW:
                tally["dated"] += not r["post"]
                r["post"] = earliest(r["post"], posted)
            elif not r["post"]:
                # A page that opened without a date will hardly have one tomorrow. One that did not open might.
                r["ask"] = NOW + (7 if answer else 1) * 86400
            if answer is True:
                records[k]["chk"] = NOW
                records[k].pop("doubt", None)
            elif answer is False:
                del records[k]
    print(f"checked {len(picked)} of {len(due)} due: {dict(tally)}")
    RUNSTAT["verify"] = {"asked": len(picked), "due": len(due), "closed": tally["False"]}


_SUFFIX = re.compile(r"[,.]?\s+(?:inc|llc|l\.l\.c|ltd|limited|corp|corporation|co|company|plc|gmbh|ag|sa|s\.a|lp|llp|pllc|group|holdings?|technologies|technology|us|usa)\.?$", re.I)


def norm_company(c):
    c = c.lower().strip()
    for _ in range(3):
        c = _SUFFIX.sub("", c)
    return re.sub(r"[^a-z0-9\u0080-\uffff]", "", c)


def norm_title(t):
    t = re.sub(r"\b(?:r|jr|req)?-?\d{4,}\b(?<!20\d\d)", " ", t.lower())
    t = re.sub(r"\((?:remote|hybrid|on-?site)\)", " ", t)
    return re.sub(r"[^a-z0-9\u0080-\uffff]", "", t)


# Aggregators and front ends repeat what an ATS already says
RANK = collections.defaultdict(lambda: 1, {"builtin": 5, "eures": 5, "bundesagentur": 4, "wellfound": 4, "phenom": 2, "talentbrew": 2, "eightfold": 2, "workable_marketplace": 3})
# A community list repeats what an employer's own board says, so where both have the posting the employer's copy is the one shown
RANK.update({name: 4 for name in niche.SOURCES})
# Bot-walled job sites are aggregators too (and a firm's own careers site is rank 1)
RANK.update({name: 5 for name in walled.SOURCES if name not in ("citadel", "citadelsec", "meta")})
SOURCE_KINDS = set(niche.SOURCES) | set(firms_a.SOURCES) | set(firms_b.SOURCES) | set(walled.SOURCES)


def group(records):
    """One row per company and title. A role open in forty cities is one row with forty places."""
    groups = collections.defaultdict(list)
    today = dt.date.today().isoformat()
    for r in records.values():
        if r["dl"] and r["dl"] < today or r["post"] and NOW - r["post"] > MAX_AGE or not r["url"] or not r["co"]:
            continue
        groups[(norm_company(r["co"]) or r["co"], norm_title(r["t"]) or r["t"])].append(r)
    out = []
    for rows in groups.values():
        best_rank = min(RANK[r["src"]] for r in rows)
        rows = [r for r in rows if RANK[r["src"]] <= max(best_rank, 2)] if best_rank < 3 else rows
        rows.sort(key=lambda r: (RANK[r["src"]], -(r["post"] or 0)))
        main = dict(rows[0])
        places, urls = [], set()
        for r in sorted(rows, key=lambda r: -(r["post"] or 0)):
            if r["loc"] in [p[0] for p in places] or r["url"] in urls:
                continue
            urls.add(r["url"])
            places.append([r["loc"], r["url"], r["post"]])
        main["places"] = places[:80]
        main["n"] = len(places)
        main["st"] = sorted({s for r in rows for s in r["st"]})
        # The date of the posting this row links to. A copy on another site is often dated later, so it only counts when the employer gives none.
        own = [r for r in rows if RANK[r["src"]] == RANK[main["src"]]]
        main["post"] = max((dated(r) for r in own if r["post"]), default=None) or max((dated(r) for r in rows if r["post"]), default=None)
        main["seen"] = min(r["seen"] for r in rows)
        main["ok"] = max(max(r.get("live") or 0, r.get("chk") or 0, r.get("ok") or 0) for r in rows)
        for field in ("pay", "hr", "dl", "gpa", "wk"):
            if not main.get(field):
                main[field] = next((r[field] for r in rows if r.get(field)), None)
        if not main["lv"] and not main["ug"]:
            better = next((r for r in rows if r["lv"] or r["ug"]), None)
            if better:
                main.update(lv=better["lv"], ug=better["ug"], why=better["why"])
        out.append(main)
    out = merge_reposts(out)
    out.sort(key=lambda r: -(r["post"] or r["seen"] or 0))
    return out


_NOISE = re.compile(r"\b(?:intern(?:ship)?s?|co ?ops?|summer|fall|autumn|spring|winter|20\d\d|program|student|the|and|of|for|in|a|to|at|us|usa|remote|hybrid|onsite|undergraduate|bachelors?|\d+)\b")


def _words(title):
    t = _NOISE.sub(" ", re.sub(r"[^a-z0-9+#]+", " ", title.lower()))
    return frozenset(re.sub(r"(?:ing|ers?|s)$", "", w) for w in t.split() if len(w) > 1)


def merge_reposts(rows):
    """An aggregator's copy often rewords the title. Fold it into the employer's own posting."""
    by_company = collections.defaultdict(list)
    for r in rows:
        by_company[norm_company(r["co"])].append(r)
    gone = set()
    for same in by_company.values():
        first = [(r, _words(r["t"])) for r in same if RANK[r["src"]] < 2]
        copies = [r for r in same if RANK[r["src"]] >= 2]
        if not first or not copies:
            continue
        for c in copies:
            cw = _words(c["t"])
            if not cw:
                continue
            for r, rw in first:
                if rw and len(cw & rw) / len(cw | rw) >= 0.8 and (not c["st"] or not r["st"] or set(c["st"]) & set(r["st"])) and (not c["term"] or not r["term"] or set(c["term"]) & set(r["term"])):
                    gone.add(id(c))
                    for field in ("pay", "hr", "dl", "gpa", "wk", "post"):
                        r[field] = r.get(field) or c.get(field)
                    break
    return [r for r in rows if id(r) not in gone]


def short_id(key):
    """53-bit hash in base 36. site/app.js has the same function, so live postings line up with built ones."""
    a, b, m = 0xDEADBEEF, 0x41C6CE57, 0xFFFFFFFF
    for ch in key.encode():
        a, b = (a ^ ch) * 2654435761 & m, (b ^ ch) * 1597334677 & m
    a = ((a ^ a >> 16) * 2246822507 & m) ^ ((b ^ b >> 13) * 3266489909 & m)
    b = ((b ^ b >> 16) * 2246822507 & m) ^ ((a ^ a >> 13) * 3266489909 & m)
    n, out = 4294967296 * (2097151 & b) + a, ""
    while n:
        n, d = divmod(n, 36)
        out = "0123456789abcdefghijklmnopqrstuvwxyz"[d] + out
    return out or "0"


def news(rows, watched):
    """New postings at companies the watcher does not ask itself, for the email alerts. The rest it sees first."""
    known = {norm_company(c) for c in watched}
    fresh_rows = [r for r in rows if NOW - r["seen"] < 36 * 3600 and NOW - (r["post"] or NOW) < 4 * 86400 and norm_company(r["co"]) not in known]
    # The watcher has little memory. A run that finds more than this has just met a new source.
    fresh_rows.sort(key=lambda r: -r["seen"])
    return [{"k": r["k"], "t": r["t"], "co": r["co"], "loc": r["loc"], "url": r["url"], "post": r["post"], "seen": r["seen"]} for r in fresh_rows[:4000]]


def write_json(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf8")


def publish_stats(rows, mode):
    """stats.json: what the index holds and what this run did, for the /status page. The Worker reads its `at` to know the build is alive."""
    share = lambda f: round(sum(map(bool, map(f, rows))) / max(1, len(rows)), 4)
    top = lambda c, n=40: dict(c.most_common(n))
    age_h = collections.defaultdict(list)
    for r in rows:
        if r.get("ok"):
            age_h[r["src"]].append((NOW - r["ok"]) / 3600)

    def at(xs, p):
        xs = sorted(xs)
        return xs[min(len(xs) - 1, int(len(xs) * p))]

    watch = json.loads((ROOT / "work" / "watch.json").read_text(encoding="utf8")) if (ROOT / "work" / "watch.json").exists() else []
    kinds = RUNSTAT["kinds"]
    index = {
        "postings": len(STATS_RECORDS), "rows": len(rows), "merged": len(STATS_RECORDS) - len(rows),
        "new_24h": sum(1 for r in rows if NOW - r["seen"] < 86400),
        "by_cat": top(collections.Counter(r["cat"] for r in rows)),
        "by_state": top(collections.Counter(s for r in rows for s in r["st"]), 60),
        "by_src": top(collections.Counter(r["src"] for r in rows)),
        "by_wp": top(collections.Counter(r["wp"] or "unstated" for r in rows)),
        "stated": {"pay": share(lambda r: r.get("hr")), "deadline": share(lambda r: r["dl"]), "posted": share(lambda r: r["post"]), "term": share(lambda r: r["term"]),
                   "visa": share(lambda r: {"visa_no", "visa_yes"} & set(r["fl"])), "gpa": share(lambda r: r["gpa"])},
        "top_companies": collections.Counter(r["co"] for r in rows).most_common(25),
        "confirmed": {s: {"median_h": round(at(h, 0.5), 2), "p90_h": round(at(h, 0.9), 2), "n": len(h)} for s, h in age_h.items() if len(h) >= 20},
    }
    if INDUSTRY:
        index["by_industry"] = top(collections.Counter(INDUSTRY(r["co"]) for r in rows), 40)
    summary = {"at": NOW, "mode": mode, "seconds": round(time.time() - START),
               "new": sum(k["new"] for k in kinds.values()), "closed": sum(k["closed"] for k in kinds.values()),
               "ok": sum(k["ok"] for k in kinds.values()), "failed": sum(k["failed"] for k in kinds.values())}
    history = ((json.loads(RUNS.read_text()) if RUNS.exists() else []) + [summary])[-48:]
    RUNS.parent.mkdir(exist_ok=True)
    RUNS.write_text(json.dumps(history))
    write_json(DATA / "stats.json", {
        "at": NOW, "mode": mode, "seconds": summary["seconds"], "index": index,
        "poll": {"minutes": float(os.environ.get("POLL_MINUTES", "6")), "kinds": kinds, "errors": RUNSTAT["errors"]},
        "verify": RUNSTAT["verify"], "watch": {"total": len(watch), "by_kind": dict(collections.Counter(w[0] for w in watch))},
        "history": history,
    })


STATS_RECORDS = {}   # every record, before rows are merged: emit() sets it for publish_stats
INDUSTRY = industry.label


def emit(records, learn=False, mode=""):
    rows = group(records)
    watch = ROOT / "work" / "watch.json"
    watched = [b[2] for b in json.loads(watch.read_text(encoding="utf8"))] if watch.exists() else []
    if learn:
        # Watched companies first: theirs are the postings at the top of the list
        seen = {c: [] for c in watched}
        for r in rows:
            seen.setdefault(r["co"], []).append(r["url"])
        logos = sites.learn(seen)
    else:
        logos = sites.known()
    if DATA.exists():
        shutil.rmtree(DATA)
    stamp = format(NOW, "x")
    DATA.mkdir(parents=True)
    vocab = {n: {} for n in ("co", "src", "term")}
    # When the records were last refreshed, which is not when these files are merely written again
    meta = {"updated": int(STATE.stat().st_mtime), "stamp": stamp, "levels": extract.LEVELS, "cats": extract.CATEGORY_NAMES, "skills": [n for n, _ in extract.SKILLS], "majors": [n for n, _ in extract.MAJORS],
            "flags": extract.FLAGS, "states": extract.STATES, "stateCodes": list(extract.STATES), "sets": {}, "industries": industry.LABELS}
    sk_ix, mj_ix, fl_ix = ({n: i for i, n in enumerate(meta[x])} for x in ("skills", "majors", "flags"))
    st_ix, cat_ix = ({n: i for i, n in enumerate(meta[x])} for x in ("stateCodes", "cats"))

    def ix(name, value):
        return vocab[name].setdefault(value, len(vocab[name]))

    for part, chosen in (("us", rows),):
        cols = {c: [] for c in "id co t loc st wp hr post seen ok dl lv ug cat ind term wk gpa fl sk mj src url n len".split()}
        ind_of = {}   # company -> its industry's place in meta["industries"], worked out once per company
        # One line of details per posting. The page asks for a single line by its byte range.
        with open(DATA / f"{part}-details-{stamp}.jsonl", "wb") as lines:
            for r in chosen:
                cols["id"].append(short_id(r["k"]))
                cols["co"].append(ix("co", r["co"]))
                cols["t"].append(r["t"])
                loc = r["loc"] if r["n"] == 1 else (r["places"][0][0] if r["places"] else "")
                cols["loc"].append(loc[:90])
                cols["st"].append([st_ix[s] for s in r["st"]])
                cols["wp"].append({"": 0, "onsite": 1, "hybrid": 2, "remote": 3}[r["wp"]])
                cols["hr"].append(r["hr"] if r.get("hr") and (r["pay"][3] == "USD") else 0)
                cols["post"].append(r["post"] or 0)
                cols["seen"].append(r["seen"])
                cols["ok"].append(r["ok"])
                cols["dl"].append(r["dl"] or 0)
                cols["lv"].append(r["lv"])
                cols["ug"].append(r["ug"])
                cols["cat"].append(cat_ix[r["cat"]])
                if r["co"] not in ind_of:
                    ind_of[r["co"]] = industry.LABELS.index(industry.label(r["co"]))
                cols["ind"].append(ind_of[r["co"]])
                cols["term"].append([ix("term", t) for t in r["term"]])
                cols["wk"].append(r["wk"] or 0)
                cols["gpa"].append(r["gpa"] or 0)
                cols["fl"].append(sum(1 << fl_ix[f] for f in r["fl"]))
                cols["sk"].append([sk_ix[s] for s in r["sk"]])
                cols["mj"].append([mj_ix[s] for s in r["mj"]])
                cols["src"].append(ix("src", r["src"]))
                cols["url"].append(r["url"])
                cols["n"].append(r["n"])
                line = json.dumps([r["snip"], r["why"], r.get("pay") or 0, r["places"] if r["n"] > 1 else 0], ensure_ascii=False, separators=(",", ":")).encode() + b"\n"
                cols["len"].append(len(line))
                lines.write(line)
        name = f"{part}-{stamp}.json"
        write_json(DATA / name, cols)
        meta["sets"][part] = {"file": name, "rows": len(chosen), "details": f"{part}-details-{stamp}.jsonl"}
    for c in watched:
        ix("co", c)      # so a live find has its logo even when the company has nothing else listed
    meta["vocab"] = {k: list(v) for k, v in vocab.items()}
    meta["sites"] = [logos.get(c, "") for c in vocab["co"]]
    meta["postings"] = len(records)
    meta["merged"] = len(records) - len(rows)
    meta["catRules"] = [rx.pattern for _, rx in extract.CATEGORIES]
    if watch.exists():
        shutil.copy(watch, DATA / "watch.json")
    write_json(DATA / "new.json", news(rows, watched))
    write_json(DATA / "meta.json", meta)
    STATS_RECORDS.update(records)
    publish_stats(rows, mode)
    pct = lambda f: f"{sum(map(bool, map(f, rows))) / max(1, len(rows)):.0%}"
    print(f"rows {len(rows)} | stated: level {pct(lambda r: r['lv'])} level-or-undergrad {pct(lambda r: r['lv'] or r['ug'])} pay {pct(lambda r: r.get('hr'))} "
          f"deadline {pct(lambda r: r['dl'])} posted {pct(lambda r: r['post'])} term {pct(lambda r: r['term'])} visa {pct(lambda r: {'visa_no', 'visa_yes'} & set(r['fl']))} gpa {pct(lambda r: r['gpa'])}")
    if len(rows) < 3000:
        sys.exit("refusing to publish: far too few rows")


if __name__ == "__main__":
    mode = sys.argv[1]
    records = load()
    print(f"loaded {len(records)} records")
    if mode == "full":
        records = from_bulk(sys.argv[2], records)
    if mode in ("full", "fresh"):
        refresh(records, float(os.environ.get("POLL_MINUTES", "6")))
        verify(records, int(os.environ.get("VERIFY", "1500")), float(os.environ.get("VERIFY_MINUTES", "2.5")))
        save(records)
    emit(records, learn=mode == "full", mode=mode)
