"""What the GitHub runner's address is let to read. Run by .github/workflows/probe.yml by hand; prints, writes nothing.

Workday answers 429 to nearly every request from the runner in the refresh job (884 of ~900 boards were 'left alone' in each run), so this asks it
slowly, one board at a time, and then four at a time, and says what came back. It also checks whether iCIMS portals resolve from here.
"""
import collections
import json
import socket
import sys
import time
import urllib.error
import urllib.request
import concurrent.futures as cf

UA = "internship-index/1.0 (+https://github.com/kalebtkim/internships)"
WATCH = "https://github.com/kalebtkim/internships/releases/download/data/watch.json"


def post(board):
    host, site = board[1].split("/", 1)
    url = f"https://{host}/wday/cxs/{host.split('.')[0]}/{site}/jobs"
    body = json.dumps({"appliedFacets": {}, "limit": 1, "offset": 0, "searchText": "intern"}).encode()
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, data=body, headers={"User-Agent": UA, "Content-Type": "application/json", "Accept": "application/json"}), timeout=30) as r:
            r.read()
            return r.status, time.time() - t, None, {}
    except urllib.error.HTTPError as e:
        return e.code, time.time() - t, e.headers.get("Retry-After"), {k: v for k, v in e.headers.items() if k.lower() in ("server", "x-akamai-request-id", "cf-ray", "x-cache", "set-cookie") and k.lower() != "set-cookie"}
    except Exception as e:
        return type(e).__name__, time.time() - t, None, {}


def run(boards, workers, pause, label):
    out = []
    t0 = time.time()

    def one(b):
        r = post(b)
        time.sleep(pause)
        return r
    with cf.ThreadPoolExecutor(workers) as ex:
        out = list(ex.map(one, boards))
    c = collections.Counter(r[0] for r in out)
    print(f"{label}: {len(boards)} requests in {time.time() - t0:.1f}s -> {dict(c)}  retry-after={sorted({r[2] for r in out if r[2]})}  headers={next((r[3] for r in out if r[3]), {})}", flush=True)
    return c


def main():
    watch = json.load(urllib.request.urlopen(urllib.request.Request(WATCH, headers={"User-Agent": UA}), timeout=60))
    wd = [b for b in watch if b[0] == "workday"]
    print(f"{len(wd)} workday boards; runner address:", urllib.request.urlopen("https://api.ipify.org", timeout=20).read().decode(), flush=True)
    print("first request:", post(wd[0]), flush=True)
    run(wd[1:9], 1, 1.0, "one at a time, 1 s apart")
    time.sleep(20)
    run(wd[9:41], 4, 0.0, "four at once, no pause")
    time.sleep(60)
    run(wd[41:57], 1, 4.0, "after a minute, one at a time, 4 s apart")
    for host in ("careers-gdms.icims.com", "careers-lowesfoods.icims.com", "egug.fa.us2.oraclecloud.com"):
        try:
            print("resolve", host, sorted({a[4][0] for a in socket.getaddrinfo(host, 443)})[:3])
            r = urllib.request.urlopen(urllib.request.Request(f"https://{host}/", headers={"User-Agent": UA}), timeout=20)
            print("  GET /", r.status, len(r.read()))
        except Exception as e:
            print("  failed:", type(e).__name__, str(e)[:100])


if __name__ == "__main__":
    sys.exit(main())
