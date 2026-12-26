// What the /status page and the alert emails are built from (status.js). node tests/test_status.mjs
import assert from "node:assert/strict";
import { Stats, outcome, ALERT_GAP, DAILY_MAILS, GB } from "../status.js";

const MIN = 60_000, HOUR = 3_600_000, T0 = Date.UTC(2026, 11, 26, 12, 0, 0);

// answers are told apart the way the watcher throws them
assert.equal(outcome(null), "ok");
assert.equal(outcome(new Error("429")), "e429");
assert.equal(outcome(new Error("503")), "e5xx");
assert.equal(outcome(new Error("404")), "e4xx");
assert.equal(outcome(new Error("The operation was aborted due to timeout")), "eo");

// a platform's numbers cover only its last ten minutes, and the percentiles are the histogram's upper bounds
{
  const s = new Stats(T0);
  s.start("fast-1", "fast", "greenhouse:old", T0);
  s.ask("greenhouse", "old", "fast-1", 90, "ok", "", T0 - 30 * MIN);               // too old for the ten-minute window
  for (let i = 0; i < 8; i++) s.ask("greenhouse", `b${i}`, "fast-1", 120, "ok", "", T0 - MIN);
  s.ask("greenhouse", "slow", "fast-1", 1800, "nm", "", T0 - MIN);
  s.ask("greenhouse", "bad", "fast-1", 300, "e429", "429", T0 - MIN);
  const p = s.platform("greenhouse", T0);
  assert.equal(p.asked, 10);
  assert.equal(p.ok, 8); assert.equal(p.unchanged, 1); assert.equal(p.e429, 1);
  assert.equal(p.p50, 250);    // eight answers took 100-250 ms
  assert.equal(p.p95, 2000);   // the 1.8 s one
  assert.equal(p.lastErrText, "429");
  assert.equal(p.life.asked, 11);
  assert.deepEqual(p.spark.at(-2), [10, 1]);   // the minute they happened in: 10 asks, 1 failed
  const lane = s.snapshot(T0).lanes[0];
  assert.equal(lane.board, null); assert.equal(lane.total, 11); assert.equal(lane.ring.length, 11 - 0 > 12 ? 12 : 11);
}

// a board that failed is "never" fresh; one that answered counts by its age
{
  const s = new Stats(T0);
  s.ask("lever", "a", "lever", 50, "ok", "", T0 - 30_000);
  s.ask("lever", "b", "lever", 50, "ok", "", T0 - 20 * MIN);
  s.ask("lever", "c", "lever", 50, "e5xx", "500", T0 - 1000);
  const f = s.freshness(T0, [["lever:a", "lever"], ["lever:b", "lever"], ["lever:c", "lever"], ["lever:d", "lever"]]);
  assert.deepEqual(f.counts.map((c) => c.n), [1, 0, 0, 1, 0]);
  assert.equal(f.never, 2);
  assert.equal(f.byKind.lever.fresh, 1);
  assert.equal(f.oldest[0].id, "lever:b");
}

// the hour buckets drive the day totals and the bill: a day of full-time asking projects to its GB-seconds
{
  const s = new Stats(T0 - 24 * HOUR);
  for (let h = 0; h < 24; h++) {
    const at = T0 - (24 - h) * HOUR + 5000;
    for (let r = 0; r < 360; r++) s.round({ ms: 10_000, q: 100, ok: 90, nm: 5, err: 5, size: "paid", refused: false, subs: 100 }, at);
    s.request(at); s.rows(1000, 400, at); s.find(2, at); s.closed(1, at);
  }
  const snap = s.snapshot(T0);
  assert.equal(snap.day.rounds, 24 * 360);
  assert.equal(snap.day.finds, 48);
  const cost = s.cost(T0);
  const gb = cost.lines.find((l) => l.key === "doGbSeconds");
  // 24 h x 360 rounds x 10 s, 128 MB, over 30 days
  const want = 24 * 360 * 10 * GB * 30;
  assert.ok(Math.abs(gb.used - want) / want < 0.05, `${gb.used} vs ${want}`);
  assert.equal(cost.lines.find((l) => l.key === "rowsWritten").used, 24 * 400 * 30);   // 24 hours of 400 rows, over 30 days
  assert.ok(cost.extraDollars >= 0);
  assert.equal(new Stats(T0).cost(T0), null);   // nothing to project from yet
}

// alerts: a platform that fails for half an hour is mailed once, not every minute, and again only after it has recovered or ALERT_GAP has passed
{
  const s = new Stats(T0 - HOUR);
  const fail = (at, n) => { for (let i = 0; i < n; i++) s.ask("workday", `b${i}`, "workday-1", 800, "e5xx", "503", at); };
  const beat = (t) => ({ lastRoundAt: t - 5000 });       // a watcher that is running
  s.ask("workday", "x", "workday-1", 100, "ok", "", T0 - 50 * MIN);   // it has answered before
  fail(T0 - 10 * MIN, 30);
  const due = s.check(T0, beat(T0));
  assert.deepEqual(due.map((a) => a.key), ["platform:workday"]);
  s.sentMail(due[0], T0, true);
  assert.deepEqual(s.check(T0 + MIN, beat(T0 + MIN)), []);                // still failing, already mailed
  const later = T0 + ALERT_GAP - MIN;
  fail(later - MIN, 30);
  assert.deepEqual(s.check(later, beat(later)), []);                      // an hour short of the gap: still quiet
  const after = T0 + ALERT_GAP + MIN;
  fail(after - MIN, 30);
  assert.deepEqual(s.check(after, beat(after)).map((a) => a.key), ["platform:workday"]);   // the gap has passed and it is still down
  const healed = after + HOUR;                                            // nothing failing in the last 30 minutes: the problem is over
  assert.deepEqual(s.check(healed, beat(healed)), []);
  assert.equal(s.firing.size, 0);
  // too few asks, or a platform that never answered, is not an outage
  const t = new Stats(T0); for (let i = 0; i < 10; i++) t.ask("ashby", "a", "fast-1", 50, "e5xx", "500", T0 - MIN);
  assert.deepEqual(t.check(T0, { lastRoundAt: T0 }), []);
  const u = new Stats(T0); for (let i = 0; i < 30; i++) u.ask("ashby", "a", "fast-1", 50, "e5xx", "500", T0 - MIN);
  assert.deepEqual(u.check(T0, { lastRoundAt: T0 }), []);
}

// stalled watcher, stale build, coverage drop, and the daily limit on mail
{
  const s = new Stats(T0);
  const due = s.check(T0, { lastRoundAt: T0 - 10 * MIN, dataUpdated: T0 - 3 * HOUR, coverage: { now: 60, was: 71, date: "2026-12-26" } });
  assert.deepEqual(due.map((a) => a.key).sort(), ["coverage", "stale", "stall"]);
  assert.ok(due.find((a) => a.key === "coverage").text.includes("71%"));
  assert.deepEqual(s.check(T0, { lastRoundAt: T0 - 10 * MIN, coverage: { now: 68, was: 71 } }).map((a) => a.key), ["stall"]);   // 3 points is noise

  const many = new Stats(T0);
  for (let i = 0; i < DAILY_MAILS; i++) many.sentMail({ key: `k${i}`, subject: `s${i}` }, T0 - HOUR, true);
  assert.deepEqual(many.check(T0, { lastRoundAt: T0 - 10 * MIN }), []);                       // five mails today already
  assert.ok(many.incidents.at(-1).text.includes("not mailed"));
  assert.equal(many.check(T0 + 25 * HOUR, { lastRoundAt: T0 + 25 * HOUR - 10 * MIN }).length, 1);   // a day later there is room again
}

// what is kept across a restart is the hours, the incidents and who was mailed, not the minute buckets
{
  const s = new Stats(T0);
  s.ask("ashby", "a", "fast-1", 50, "ok", "", T0);
  s.round({ ms: 1000, q: 1, ok: 1, nm: 0, err: 0, size: "paid", refused: false, subs: 1 }, T0);
  s.sentMail({ key: "stall", subject: "x" }, T0, true);
  const back = new Stats(T0 + HOUR);
  back.restore(JSON.parse(JSON.stringify(s.save())));
  assert.equal(back.hours.length, 1); assert.equal(back.life.lastRound, T0); assert.equal(back.sent.stall, T0);
  assert.equal(back.platform("ashby", T0 + HOUR).life.asked, 1);
  assert.equal(back.platform("ashby", T0 + HOUR).asked, 0);
}
console.log("all pass");
