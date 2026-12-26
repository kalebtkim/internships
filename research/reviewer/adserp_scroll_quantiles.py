"""How deep AdSERP viewers had scrolled by T seconds, as quantiles over viewers, for the long-look model (site/reviewer/attention.js, TASK_SCROLL).
Depth = the furthest the window had been scrolled by T seconds (px, in a window of 1,023.5 px), over trials watched for at least T seconds, from the
mouse log's scroll events (the method of research/datasets/gaze/adserp_scroll.py). Writes adserp_scroll_quantiles.json next to this file."""
import glob, json, os, xml.etree.ElementTree as ET
import numpy as np, pandas as pd
W = os.path.expanduser("~/internships/work/datasets/gaze"); D = f"{W}/adserp"
ads = pd.read_parquet(f"{W}/_tables/adserp.parquet")
TIMES = (5, 10, 15, 20, 30, 45); QS = (0.1, 0.3, 0.5, 0.7, 0.9)
rows = []
for trial, g in ads.groupby("stim"):
    root = ET.parse(f"{D}/trial-metadata/trial-metadata/{trial}.xml").getroot()
    ww, wh = [int(v) for v in root.find("window").text.split("x")]
    s = 1280 / ww
    m = pd.read_csv(f"{D}/mouse-movement-data/mouse-movement-data/{trial}.csv", usecols=["timestamp", "ypos", "event"])
    t0 = m.loc[m.event == "load", "timestamp"].min(); sc = m[m.event == "scroll"]
    ts = ((sc.timestamp - t0) / 1000).values; ys = sc.ypos.values * s
    row = {"view": float(g.t.max())}
    for T in TIMES:
        k = np.searchsorted(ts, T, side="right"); row[T] = float(ys[:k].max()) if k else 0.0
    rows.append(row)
df = pd.DataFrame(rows); out = {"quantiles": QS, "px": {}, "n": {}}
for T in TIMES:
    d = df[df.view >= T][T]; out["n"][str(T)] = int(len(d)); out["px"][str(T)] = [round(float(np.quantile(d, q)), 1) for q in QS]
print(json.dumps(out, indent=1))
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "adserp_scroll_quantiles.json"), "w"), indent=1)
