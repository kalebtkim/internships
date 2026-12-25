"""Students' open-web research sessions (Salem et al. 2026, figshare 35051584, CC BY 4.0): Tobii Pro Fusion 120 Hz, 1920x1080, 89 students,
3 tasks, free scrolling, screen coordinates (not page coordinates). Outputs students_web.json: where on the SCREEN people look while browsing,
how that changes over a session, and page dwell times from page_id runs (page_id is an estimate from scroll events, so dwell is approximate)."""
import gzip, json, os
import numpy as np, pandas as pd
D = os.path.expanduser("~/internships/work/datasets/gaze/students_web")
fx = pd.concat([pd.read_csv(f"{D}/fixations_{t}.csv.gz").assign(task=t) for t in ("funkmast", "mittelohr", "nudging")])
rec = pd.read_csv(f"{D}/recordings.csv")
SW, SH = 1920, 1080
fx["t"] = fx.timestamp_ms / 1000; fx["d"] = fx.duration_ms / 1000
on = fx[(fx.x_px >= 0) & (fx.x_px < SW) & (fx.y_px >= 0) & (fx.y_px < SH)].copy()
on["x"] = on.x_px / SW; on["y"] = on.y_px / SH
def sh(g):
    w = g.d / g.d.sum()
    return {"left_half": round(float(w[g.x < .5].sum()), 4), "leftmost_tenth": round(float(w[g.x < .1].sum()), 4), "top_third": round(float(w[g.y < 1 / 3].sum()), 4),
            "top_half": round(float(w[g.y < .5].sum()), 4), "upper_left_quarter": round(float(w[(g.x < .5) & (g.y < .5)].sum()), 4), "mean_x": round(float((w * g.x).sum()), 4), "mean_y": round(float((w * g.y).sum()), 4)}
# per participant first so every student counts equally
per = on.groupby(["participant", "task"]).apply(lambda g: pd.Series(sh(g)), include_groups=False)
res = {"participants": int(fx.participant.nunique()), "recordings": int(len(rec)), "fixations": int(len(fx)), "share_fixations_on_screen": round(len(on) / len(fx), 4),
       "median_fix_dur_s": round(float(fx.d.median()), 3), "total_recorded_hours": round(float(rec.length_s.sum() / 3600), 1),
       "session_length_s": {p: round(float(np.percentile(rec.length_s, q)), 0) for p, q in (("p10", 10), ("median", 50), ("p90", 90))},
       "screen_shares_mean_over_recordings": {c: round(float(per[c].mean()), 4) for c in per.columns},
       "screen_shares_ci_over_recordings": {c: [round(float(np.percentile([per[c].sample(len(per), replace=True, random_state=i).mean() for i in range(300)], q)), 4) for q in (2.5, 97.5)] for c in ("left_half", "top_third")}}
# by minute of the session
on["minute"] = (on.t // 60).astype(int)
res["by_minute_of_session"] = {int(m): {**sh(g), "n": int(len(g))} for m, g in on[on.minute < 8].groupby("minute")}
# first 10 s after recording start vs later is irrelevant (task reading); instead: vertical fifths of the screen
b = np.minimum((on.y * 5).astype(int), 4)
res["screen_fifths_top_to_bottom"] = [round(float(on.d[b == i].sum() / on.d.sum()), 4) for i in range(5)]
b = np.minimum((on.x * 10).astype(int), 9)
res["screen_tenths_left_to_right"] = [round(float(on.d[b == i].sum() / on.d.sum()), 4) for i in range(10)]
# page visits from page_id runs
visits = []
for (p, tk), g in fx.dropna(subset=["page_id"]).sort_values("t").groupby(["participant", "task"]):
    run = (g.page_id != g.page_id.shift()).cumsum()
    for _, r in g.groupby(run):
        visits.append((p, tk, int(r.page_id.iloc[0]), float(r.t.iloc[0]), float(r.t.iloc[-1] + r.d.iloc[-1] - r.t.iloc[0]), len(r)))
v = pd.DataFrame(visits, columns=["participant", "task", "page", "t0", "dwell_s", "fixations"])
res["page_visits"] = {"n": int(len(v)), "median_dwell_s": round(float(v.dwell_s.median()), 1), "p25": round(float(v.dwell_s.quantile(.25)), 1), "p75": round(float(v.dwell_s.quantile(.75)), 1),
                      "p90": round(float(v.dwell_s.quantile(.9)), 1), "share_under_10s": round(float((v.dwell_s < 10).mean()), 3), "share_under_30s": round(float((v.dwell_s < 30).mean()), 3),
                      "share_under_60s": round(float((v.dwell_s < 60).mean()), 3), "share_of_total_page_time_in_visits_over_60s": round(float(v.dwell_s[v.dwell_s >= 60].sum() / v.dwell_s.sum()), 3)}
# per-participant gaze on the first screen of a newly reached page (first 15 s of a visit): vertical fifths
first = []
for r in v.itertuples():
    pass
json.dump(res, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "students_web.json"), "w"), indent=1)
print(json.dumps(res, indent=1)[:3500])
