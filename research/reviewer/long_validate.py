"""Measured side of the check on the longer-look model (site/reviewer/attention.js pageDensity): AdSERP (Latifzadeh, Gwizdka, Leiva SIGIR 2025, zenodo 15236546).
For each trial that was watched for at least T seconds, how long people looked at each 54 px row of the page in its first T seconds (page pixels), for T = 5, 10, 20, 30.
Writes /tmp/adserp_depth.json for long_validate.mjs. Needs the fixation table built by research/datasets/gaze/gaze_load.py (work/datasets/gaze/_tables/adserp.parquet)."""
import json, os
import numpy as np, pandas as pd
ads = pd.read_parquet(os.path.expanduser("~/internships/work/datasets/gaze/_tables/adserp.parquet"))
ROW = 54
out = {}
for T in (5, 10, 20, 30, 45):
    trials = []
    for stim, g in ads.groupby("stim"):
        if g.t.max() < T or g.y.max() <= 0: continue
        H = float(g.ypx.max() / g.y.max())
        w = g[g.t < T]
        n = int(np.ceil(H / ROW)) + 1
        hist = np.bincount(np.minimum((w.ypx.values // ROW).astype(int), n - 1), weights=w.d.values, minlength=n)
        if hist.sum() > 0: trials.append({"H": H, "hist": [round(float(v), 3) for v in hist]})
    out[str(T)] = trials
    print(T, len(trials), "trials")
json.dump(out, open("/tmp/adserp_depth.json", "w"))
