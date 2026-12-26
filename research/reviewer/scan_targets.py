"""Measured side of the check on the scan path (site/reviewer/scan.js, "Watch a scan"): how real eyes move from one fixation to the next.
For each data set, over every consecutive pair of fixations of one viewer on one stimulus, in widths of the picture (a step of 0.1 is a tenth of the page's width):
  amp        the step's length, at the 10th, 25th, 50th, 75th, 90th and 99th percentile
  along      share of steps that run along a line of text: within 0.02 of level and 0.1 or less to the right
  chain      chance that a step along a line is followed by another
  horizontal share of steps that are more across than up or down
  revisit    share of fixations within 0.04 of one before the previous (page coordinates only; on a screen that scrolls it counts the page moving)
  rate, dur  fixations a second, median length of one in ms, and the spread of its logarithm
Sets: AdSERP (47 people shopping on Google result pages, page px, 1280 wide), ETTAC 2026 (121 people finding information on 6 web sites, 1920 screen), FiWI (11 people
free viewing 149 pages for 5 s, 1360 wide), UEyes web (62 people free viewing 7 s, 1920 wide; a 60 Hz tracker, so its fixations are fewer and longer).
Writes scan-targets.json next to this file. Needs the tables built by research/datasets/gaze/gaze_load.py (work/datasets/gaze/_tables) and the ETTAC csv."""
import json, os
import numpy as np, pandas as pd

D = os.path.expanduser("~/internships/work/datasets/gaze")
T = f"{D}/_tables"
Q = (10, 25, 50, 75, 90, 99)


def measure(views, width, page_coords):
    """views: list of (x px, y px, duration s, start s) arrays per viewer x stimulus."""
    amps, steps, durs, rates, rev, along_next, along_n = [], [], [], [], [], 0, 0
    for x, y, d, t in views:
        if len(x) < 8: continue
        P = np.c_[x, y] / width
        st = np.diff(P, axis=0)
        amps.append(np.hypot(*st.T)); steps.append(st); durs.append(d)
        span = (t[-1] + d[-1]) - t[0]
        if span > 0: rates.append(len(x) / span)
        if page_coords:
            for i in range(2, min(len(P), 200)):
                rev.append(bool(np.hypot(*(P[:i - 1] - P[i]).T).min() < 0.04))
        a = (np.abs(st[:, 1]) < 0.02) & (st[:, 0] > 0) & (st[:, 0] <= 0.1)
        along_next += int((a[1:] & a[:-1]).sum()); along_n += int(a[:-1].sum())
    A = np.concatenate(amps); S = np.vstack(steps); d = np.concatenate(durs)
    along = (np.abs(S[:, 1]) < 0.02) & (S[:, 0] > 0) & (S[:, 0] <= 0.1)
    out = {
        "views": len(rates), "steps": int(len(A)),
        "amp": {str(q): round(float(np.percentile(A, q)), 4) for q in Q},
        "along": round(float(along.mean()), 3), "chain": round(along_next / max(1, along_n), 3),
        "horizontal": round(float((np.abs(S[:, 0]) > np.abs(S[:, 1])).mean()), 3),
        "rate": round(float(np.mean(rates)), 2),
        "dur_median_ms": round(float(np.median(d) * 1000)), "dur_logsd": round(float(np.std(np.log(np.clip(d, 0.05, 2)))), 3),
    }
    if rev: out["revisit"] = round(float(np.mean(rev)), 3)
    return out


def from_table(name, width, first=None):
    df = pd.read_parquet(f"{T}/{name}.parquet").sort_values(["stim", "viewer", "t"])
    if first: df = df[df.t < first]
    return [(g.xpx.values.astype(float), g.ypx.values.astype(float), g.d.values, g.t.values) for _, g in df.groupby(["stim", "viewer"])]


def ettac():
    e = pd.read_csv(f"{D}/ettac2026/Dataset_EyeMovement_Level.csv", sep=";")
    f = e[(e["Eye movement type"] == "Fixation") & (e["Flagged Eye movement"] == 0)].dropna(subset=["Fixation point X"])
    out = []
    for _, g in f.groupby(["Participant", "Stimulus"]):
        g = g.sort_values("Start timestamp")
        x, y = g["Fixation point X"].values, g["Fixation point Y"].values
        ok = (x >= 0) & (x < 1920) & (y >= 0) & (y < 1080)
        out.append((x[ok], y[ok], g.Duration.values[ok] / 1000, g["Start timestamp"].values[ok] / 1e6))
    return out


res = {
    "adserp": measure(from_table("adserp", 1280, first=30), 1280, True),
    "ettac": measure(ettac(), 1920, False),
    "fiwi": measure(from_table("fiwi", 1360), 1360, True),
    "ueyes": measure(from_table("ueyes", 1920), 1920, True),
}
json.dump(res, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "scan-targets.json"), "w"), indent=1)
for k, v in res.items(): print(k, json.dumps(v))
