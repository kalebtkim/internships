"""ETTAC 2026 web-interaction fixations (Zenodo 20764568, CC BY 4.0): 121 participants, 6 multi-page websites, find-the-information task (up to 3 min),
then free browsing. Task completion = first right click (UserInputs.xlsx). Screen coordinates (assumed 1920x1080; fixations outside dropped).
Outputs ettac.json: screen-position shares during the task vs after it."""
import json, os
import numpy as np, pandas as pd
D = os.path.expanduser("~/internships/work/datasets/gaze/ettac2026")
d = pd.read_csv(f"{D}/Dataset_EyeMovement_Level.csv", sep=";")
u = pd.read_excel(f"{D}/UserInputs.xlsx", sheet_name="UserInputs")
f = d[(d["Eye movement type"] == "Fixation") & (d["Flagged Eye movement"] == 0)].rename(columns={"Fixation point X": "x_px", "Fixation point Y": "y_px", "Duration": "dur_ms"})
f = f.merge(u[["Participant", "Stimulus", "First right click timestamp"]], on=["Participant", "Stimulus"], how="left")
t0 = f.groupby(["Participant", "Stimulus"])["Start timestamp"].transform("min")
f["t"] = (f["Start timestamp"] - t0) / 1e6          # timestamps are microseconds
f["done_t"] = (f["First right click timestamp"] - t0) / 1e6
f["phase"] = np.where(f.done_t.isna(), "no completion mark", np.where(f.t <= f.done_t, "task", "after task"))
SW, SH = 1920, 1080
on = f[(f.x_px >= 0) & (f.x_px < SW) & (f.y_px >= 0) & (f.y_px < SH)].copy()
on["x"] = on.x_px / SW; on["y"] = on.y_px / SH; on["d"] = on.dur_ms / 1000
def sh(g):
    w = g.d / g.d.sum()
    return {"n_fix": int(len(g)), "left_half": round(float(w[g.x < .5].sum()), 4), "leftmost_tenth": round(float(w[g.x < .1].sum()), 4), "top_third": round(float(w[g.y < 1 / 3].sum()), 4),
            "top_half": round(float(w[g.y < .5].sum()), 4), "upper_left_quarter": round(float(w[(g.x < .5) & (g.y < .5)].sum()), 4), "mean_x": round(float((w * g.x).sum()), 4), "mean_y": round(float((w * g.y).sum()), 4)}
res = {"participants": int(f.Participant.nunique()), "stimuli": int(f.Stimulus.nunique()), "recordings": int(f.groupby(["Participant", "Stimulus"]).ngroups), "fixations": int(len(f)),
       "share_on_1920x1080": round(len(on) / len(f), 4), "median_fix_dur_ms": float(f.dur_ms.median()),
       "task_length_s": {k: round(float(v), 1) for k, v in f.dropna(subset=["done_t"]).groupby(["Participant", "Stimulus"]).done_t.first().describe(percentiles=[.25, .5, .75]).items() if k in ("25%", "50%", "75%")},
       "recording_length_s": {k: round(float(v), 1) for k, v in f.groupby(["Participant", "Stimulus"]).t.max().describe(percentiles=[.25, .5, .75]).items() if k in ("25%", "50%", "75%")}}
per = on.groupby(["Participant", "Stimulus", "phase"]).apply(lambda g: pd.Series({k: v for k, v in sh(g).items()}), include_groups=False).reset_index()
res["by_phase_mean_over_recordings"] = {ph: {c: round(float(g[c].mean()), 4) for c in ("left_half", "leftmost_tenth", "top_third", "top_half", "upper_left_quarter", "mean_x", "mean_y")} | {"recordings": int(len(g))} for ph, g in per.groupby("phase")}
rate = on.groupby(["Participant", "Stimulus", "phase"]).agg(n=("t", "size"), span=("t", lambda s: s.max() - s.min())).reset_index()
rate = rate[rate.span > 5]
res["by_phase_fixations_per_s"] = {ph: round(float((g.n / g.span).mean()), 2) for ph, g in rate.groupby("phase")}
# first seconds of a recording (landing page) vs the rest
for lo, hi in ((0, 3), (3, 10), (10, 30), (30, 90), (90, 600)):
    g = on[(on.t >= lo) & (on.t < hi)]
    res.setdefault("by_time_in_recording", {})[f"{lo}-{hi}s"] = sh(g)
json.dump(res, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ettac.json"), "w"), indent=1)
print(json.dumps(res, indent=1))
