"""AdSERP scroll depth and viewport-relative gaze. Scroll offsets come from the mouse log 'scroll' events (ypos = scrollTop in CSS px of the page,
page document width ~1403 css px, screenshot width 1280 px -> scale 1280/doc_w). Viewport height = window height from the trial metadata (css px).
Outputs adserp_scroll.json."""
import glob, json, os, xml.etree.ElementTree as ET
import numpy as np, pandas as pd
W = os.path.expanduser("~/internships/work/datasets/gaze"); D = f"{W}/adserp"
ads = pd.read_parquet(f"{W}/_tables/adserp.parquet")
out_rows = []; rel = []
for trial, g in ads.groupby("stim"):
    mf = f"{D}/mouse-movement-data/mouse-movement-data/{trial}.csv"
    root = ET.parse(f"{D}/trial-metadata/trial-metadata/{trial}.xml").getroot()
    ww, wh = [int(v) for v in root.find("window").text.split("x")]
    dw, dh = [int(v) for v in root.find("document").text.split("x")]
    s = 1280 / ww           # css px -> screenshot px (screenshots are 1280 px wide = window width; verified against 3 screenshots)
    m = pd.read_csv(mf, usecols=["timestamp", "ypos", "event"])
    t0 = m.loc[m.event == "load", "timestamp"].min()
    sc = m[m.event == "scroll"]
    ts = ((sc.timestamp - t0) / 1000).values; ys = sc.ypos.values * s     # scrollTop in screenshot px
    vh = wh * s                                                            # viewport height in screenshot px
    tmax = g.t.max()
    H = g.ypx.max() / g.y.max() if g.y.max() > 0 else dh * s
    row = {"trial": trial, "page_h": H, "vh": vh, "scrolled": bool(len(ys) and ys.max() > 5), "max_scroll": float(ys.max()) if len(ys) else 0.0, "view_s": float(tmax)}
    for T in (5, 10, 15, 30):
        k = np.searchsorted(ts, T, side="right")
        row[f"bottom_{T}"] = (ys[:k].max() if k else 0.0) + vh
    row["bottom_final"] = row["max_scroll"] + vh
    out_rows.append(row)
    if len(ys):
        idx = np.searchsorted(ts, g.t.values, side="right") - 1
        top = np.where(idx >= 0, ys[np.clip(idx, 0, None)], 0.0)
    else:
        top = np.zeros(len(g))
    r = g.ypx.values - top
    rel.append(pd.DataFrame({"trial": trial, "rel_y": r / vh, "d": g.d.values, "t": g.t.values}))
df = pd.DataFrame(out_rows); rel = pd.concat(rel)
q = lambda a, p: round(float(np.nanpercentile(a, p)), 1)
res = {"trials": int(len(df)), "share_trials_that_scrolled": round(float(df.scrolled.mean()), 3),
       "viewport_height_px_median": q(df.vh, 50), "page_height_px_median": q(df.page_h, 50),
       "max_scroll_px": {"p25": q(df.max_scroll, 25), "median": q(df.max_scroll, 50), "p75": q(df.max_scroll, 75), "p90": q(df.max_scroll, 90)},
       "viewport_bottom_reached_as_share_of_page": {"median": round(float(np.median(np.minimum(df.bottom_final / df.page_h, 1))), 3), "p25": round(float(np.percentile(np.minimum(df.bottom_final / df.page_h, 1), 25)), 3), "p75": round(float(np.percentile(np.minimum(df.bottom_final / df.page_h, 1), 75)), 3)},
       "share_of_trials_whose_viewport_reached_the_page_end": round(float((df.bottom_final >= df.page_h * 0.98).mean()), 3),
       "viewport_bottom_px_by_time": {f"{T}s": {"median": q(df[f"bottom_{T}"], 50), "p25": q(df[f"bottom_{T}"], 25), "p75": q(df[f"bottom_{T}"], 75), "share_trials_viewport_bottom_beyond_2_screens": round(float((df[f"bottom_{T}"] > 2 * df.vh).mean()), 3)} for T in (5, 10, 15, 30)},
       "scroll_px_per_s_over_viewing_time_median": q(df.max_scroll / df.view_s.clip(lower=1), 50)}
# viewport-relative gaze: where on the screen people look once scrolling is accounted for
ok = (rel.rel_y >= 0) & (rel.rel_y < 1)
rr = rel[ok]
def ds(x): 
    b = np.minimum((x.rel_y.values * 5).astype(int), 4); return np.bincount(b, weights=x.d.values, minlength=5) / x.d.sum()
res["viewport_relative_gaze_fifths_by_time"] = {f"{a}-{b}s": [round(float(v), 4) for v in ds(rr[(rr.t >= a) & (rr.t < b)])] for a, b in ((0, 3), (3, 10), (10, 30), (30, 100))}
res["viewport_relative_gaze_fifths_all"] = [round(float(v), 4) for v in ds(rr)]
res["share_of_fixation_time_inside_viewport"] = round(float(rel.d[ok].sum() / rel.d.sum()), 3)
json.dump(res, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "adserp_scroll.json"), "w"), indent=1)
print(json.dumps(res, indent=1))
