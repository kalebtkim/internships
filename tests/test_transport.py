"""How requests are made and what a refusing platform is told: keep-alive, the relay for Workday, and resting after 'too many requests'. python3 tests/test_transport.py"""
import gzip
import http.client
import json
import os
import pathlib
import sys
import threading
import time
import urllib.error

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "pipeline"))
import fresh


# ---- a connection is kept: two requests to one host on one thread open one connection; another thread opens its own
class FakeConn:
    opened = 0

    def __init__(self, host, timeout=None):
        FakeConn.opened += 1
        self.host, self.closed, self.sent = host, False, 0

    def request(self, method, path, body=None, headers=None):
        self.sent += 1
        if FAKE["die_once"] and self.sent > 1:
            FAKE["die_once"] = False
            raise http.client.RemoteDisconnected("server closed it")
        FAKE["log"].append((self.host, method, path))

    def getresponse(self):
        outer = FAKE["answer"]

        class R:
            status, reason, headers = outer[0], "x", outer[1]

            def read(self):
                return outer[2]

        return R()

    def close(self):
        self.closed = True


FAKE = {"log": [], "die_once": False, "answer": (200, {}, b'{"ok": 1}')}
real = http.client.HTTPSConnection
http.client.HTTPSConnection = FakeConn
try:
    assert fresh.getj("https://boards-api.greenhouse.io/v1/boards/a/jobs") == {"ok": 1}
    assert fresh.getj("https://boards-api.greenhouse.io/v1/boards/b/jobs") == {"ok": 1}
    assert FakeConn.opened == 1, f"one connection for two requests to a host: {FakeConn.opened}"
    assert FAKE["log"][1] == ("boards-api.greenhouse.io", "GET", "/v1/boards/b/jobs"), FAKE["log"][1]
    fresh.getj("https://api.ashbyhq.com/posting-api/job-board/x?includeCompensation=true")
    assert FakeConn.opened == 2 and FAKE["log"][-1][2] == "/posting-api/job-board/x?includeCompensation=true", "a new host, a new connection, the query string kept"
    other = []
    t = threading.Thread(target=lambda: other.append(fresh.getj("https://boards-api.greenhouse.io/v1/boards/c/jobs")))
    t.start(); t.join()
    assert FakeConn.opened == 3, "connections are not shared between threads"
    # a connection the server dropped is replaced once, and the request goes through
    FAKE["die_once"] = True
    assert fresh.getj("https://boards-api.greenhouse.io/v1/boards/d/jobs") == {"ok": 1}
    assert FakeConn.opened == 4
    # a POST sends its JSON
    fresh.getj("https://acme.wd5.myworkdayjobs.com/wday/cxs/acme/X/jobs", {"limit": 1})
    assert FAKE["log"][-1][1] == "POST"
    # statuses: 404 is Gone, 429 raises with a code and Retry-After, 200 gzip is unpacked
    FAKE["answer"] = (404, {}, b"")
    try:
        fresh.get("https://boards-api.greenhouse.io/v1/boards/nope/jobs")
        raise AssertionError("404 must raise Gone")
    except fresh.Gone:
        pass
    FAKE["answer"] = (429, {"Retry-After": "0"}, b"slow down")
    try:
        fresh.get("https://boards-api.greenhouse.io/v1/boards/e/jobs", tries=2)
        raise AssertionError("429 must raise")
    except urllib.error.HTTPError as e:
        assert e.code == 429
    FAKE["answer"] = (200, {"Content-Encoding": "gzip"}, gzip.compress(b'{"z": 2}'))
    assert fresh.getj("https://boards-api.greenhouse.io/v1/boards/f/jobs") == {"z": 2}

    # ---- the relay: Workday's hosts only, and only when it is set up; its answers stand in for the real ones
    sent = []

    def fake_pooled(host, path, body, headers, timeout):
        sent.append((host, path, json.loads(body), headers.get("Authorization")))
        return 200, "OK", {}, json.dumps({"results": [FAKE["relayed"]]}).encode()

    FAKE["answer"] = (200, {}, b'{"direct": 1}')
    keep = (fresh.RELAY, fresh._pooled, fresh._identity)
    fresh.RELAY = "https://intern.kalebkim.dev/api/relay"
    os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"] = "https://x/?a=b"
    fresh._identity = lambda: "TOKEN"
    inner = fresh._pooled
    fresh._pooled = lambda host, path, body, headers, timeout: fake_pooled(host, path, body, headers, timeout) if host == "intern.kalebkim.dev" else inner(host, path, body, headers, timeout)
    FAKE["relayed"] = {"status": 200, "body": '{"total": 3}', "retryAfter": None}
    assert fresh.getj("https://acme.wd5.myworkdayjobs.com/wday/cxs/acme/X/jobs", {"limit": 20}) == {"total": 3}
    assert sent[-1] == ("intern.kalebkim.dev", "/api/relay", {"requests": [{"u": "https://acme.wd5.myworkdayjobs.com/wday/cxs/acme/X/jobs", "body": {"limit": 20}}]}, "Bearer TOKEN")
    n = len(sent)
    assert fresh.getj("https://boards-api.greenhouse.io/v1/boards/g/jobs") == {"direct": 1} and len(sent) == n, "only Workday goes through the relay"
    FAKE["relayed"] = {"status": 404, "body": "", "retryAfter": None}
    try:
        fresh.get("https://acme.wd5.myworkdayjobs.com/wday/cxs/acme/X/jobs/job/US/Gone_1")
        raise AssertionError("a relayed 404 is Gone")
    except fresh.Gone:
        pass
    FAKE["relayed"] = {"status": 429, "body": "", "retryAfter": "0"}
    try:
        fresh.get("https://acme.wd5.myworkdayjobs.com/wday/cxs/acme/X/jobs", {"limit": 1}, tries=1)
        raise AssertionError("a relayed 429 raises")
    except urllib.error.HTTPError as e:
        assert e.code == 429
    FAKE["relayed"] = {"status": 0, "error": "timeout"}
    assert fresh.getj("https://acme.wd5.myworkdayjobs.com/wday/cxs/acme/X/jobs", {"limit": 1}) == {"direct": 1}, "when the relay cannot make a request, it is asked directly"
    fresh.RELAY = ""
    n = len(sent)
    assert fresh.getj("https://acme.wd5.myworkdayjobs.com/wday/cxs/acme/X/jobs", {"limit": 1}) == {"direct": 1} and len(sent) == n, "no relay set: direct"
    fresh.RELAY, fresh._pooled, fresh._identity = keep
    del os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"]
finally:
    http.client.HTTPSConnection = real


# ---- resting after refusals, instead of giving up for the whole run
gate = fresh.Cooling()
far = time.time() + 3600
assert gate.wait(far), "a platform nobody has refused is asked at once"
for _ in range(fresh.REFUSALS - 1):
    gate.refused()
assert gate.until == 0.0, "not yet"
gate.refused()
assert gate.rests == 1 and 55 < gate.until - time.time() <= 60, "a minute's rest after REFUSALS in a row"
assert not gate.wait(time.time() + 5), "no time left in the run to wait it out: not asked"
gate.until = time.time() + 0.2
t0 = time.time()
assert gate.wait(far) and time.time() - t0 >= 0.15, "waits out the rest, then goes on"
gate.good()
assert gate.run == 0 and gate.rests == 0, "one good answer ends the matter"
for k in range(fresh.COOLINGS + 1):
    gate.until = 0.0
    for _ in range(fresh.REFUSALS):
        gate.refused()
    gate.until = 0.0
assert gate.rests == fresh.COOLINGS + 1 and not gate.wait(far), "after COOLINGS rests in a run: left alone"
gate2 = fresh.Cooling()
for _ in range(fresh.REFUSALS):
    gate2.refused()
before = gate2.until
gate2.refused()
assert gate2.until == before, "refusals while resting do not stretch the rest"

# the rest lengthens: a minute, two, four
g3 = fresh.Cooling()
for r in range(3):
    g3.until = 0.0
    for _ in range(fresh.REFUSALS):
        g3.refused()
    assert abs((g3.until - time.time()) - 60 * 2 ** r) < 2, (r, g3.until - time.time())

# what makes a platform rest: 429, 503, and addresses that do not resolve; a 404-ish or parse error does not
import socket
reasons = []
orig = fresh.READ.get("greenhouse")
class Err(Exception):
    def __init__(self, code=0, reason=None):
        self.code, self.reason = code, reason
for exc, rests in ((urllib.error.HTTPError("u", 429, "x", {}, None), True), (urllib.error.HTTPError("u", 503, "x", {}, None), True), (urllib.error.URLError(socket.gaierror(-2, "Name or service not known")), True),
                   (urllib.error.HTTPError("u", 500, "x", {}, None), False), (ValueError("bad json"), False)):
    fresh.READ["greenhouse"] = lambda ident, known, exc=exc: (_ for _ in ()).throw(exc)
    seen = []
    real_cooling = fresh.Cooling
    class Spy(real_cooling):
        def refused(self):
            seen.append(1)
            super().refused()
    fresh.Cooling = Spy
    fresh.poll(["greenhouse:x"], set(), time.time() + 30)
    fresh.Cooling = real_cooling
    assert bool(seen) == rests, (exc, seen)
fresh.READ["greenhouse"] = orig
print("transport ok")
