"""Attention-by-position for every gaze dataset with raw fixations, on one scale, plus per-dataset extras.

    python gaze_load.py            # builds the fixation tables first
    python analyze.py              # writes results.json and prints the markdown tables used in REPORT.md

Conventions (match research/reviewer/ueyes.py): a fixation is weighted by its duration; every stimulus counts the same
(shares are computed per stimulus, then averaged over stimuli). 'count' shares weight every fixation 1.
Bootstrap intervals resample stimuli (2.5-97.5 %), 400 resamples.
"""
import glob, json, os, sys
import numpy as np
import pandas as pd

W = os.path.expanduser("~/internships/work/datasets/gaze")
T = f"{W}/_tables"
HERE = os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(0)


def per_stim(df, fn):
    """fn(group)->vector of shares; returns array (n_stim, k) and the stim ids."""
    out, ids = [], []
    for s, g in df.groupby("stim", sort=False):
        v = fn(g)
        if v is not None: out.append(v); ids.append(s)
    return np.array(out), ids


def shares(g, w):
    tot = g[w].sum()
    if tot <= 0: return None
    wt = g[w].values / tot
    x, y = g.x.values, g.y.values
    return np.array([
        wt[x < .5].sum(),            # 0 left half
        wt[x < .1].sum(),            # 1 leftmost tenth (NN/g: leftmost 192 of 1920 px = 6%)
        wt[y < 1 / 3].sum(),         # 2 top third
        wt[y < .5].sum(),            # 3 top half
        wt[y < .2].sum(),            # 4 top fifth (NN/g: >42%)
        wt[y < .4].sum(),            # 5 top two fifths (NN/g: >65%)
        wt[(x < .5) & (y < .5)].sum(),  # 6 upper-left quarter
        (wt * x).sum(),              # 7 mean x
        (wt * y).sum(),              # 8 mean y
    ])


NAMES = ["left_half", "leftmost_tenth", "top_third", "top_half", "top_fifth", "top_two_fifths", "upper_left_quarter", "mean_x", "mean_y"]


def boot(a):
    lo, hi = np.percentile([a[rng.integers(0, len(a), len(a))].mean(0) for _ in range(200)], [2.5, 97.5], 0)
    return lo, hi


def summarize(df, weight="d", label=""):
    a, ids = per_stim(df, lambda g: shares(g, weight))
    m = a.mean(0); lo, hi = boot(a)
    r = {n: round(float(v), 4) for n, v in zip(NAMES, m)}
    r.update({n + "_ci": [round(float(l), 4), round(float(h), 4)] for n, l, h in zip(NAMES, lo, hi)})
    return r


def deciles(df, weight="d", axis="y", k=10):
    def f(g):
        tot = g[weight].sum()
        if tot <= 0: return None
        b = np.minimum((g[axis].values * k).astype(int), k - 1)
        return np.bincount(b, weights=g[weight].values / tot, minlength=k)
    a, _ = per_stim(df, f)
    return [round(float(v), 4) for v in a.mean(0)]


def windows(df, wins):
    out = {}
    for t in wins:
        d = df[df.t <= t]
        if len(d) == 0: continue
        r = summarize(d)
        out[f"{t}s"] = {k: r[k] for k in ("left_half", "top_third", "top_half", "upper_left_quarter", "mean_y")}
    return out


def first_fix(df):
    f = df[df.order == 0]
    return {"n": int(len(f)), "median_x": round(float(f.x.median()), 3), "median_y": round(float(f.y.median()), 3),
            "top_third": round(float((f.y < 1 / 3).mean()), 3), "left_half": round(float((f.x < .5).mean()), 3),
            "median_t_s": round(float(f.t.median()), 3)}


def basics(df):
    g = df.groupby(["stim", "viewer"])
    return {"viewers": int(df.viewer.nunique()), "stimuli": int(df.stim.nunique()), "fixations": int(len(df)),
            "views": int(g.ngroups), "fix_per_view": round(float(g.size().mean()), 1),
            "median_fix_dur_s": round(float(df.d.median()), 3), "mean_fix_dur_s": round(float(df.d.mean()), 3),
            "max_t_s": round(float(df.t.quantile(.999)), 2)}


def grid_reach(df, wins, n=3):
    """Chance that a viewer fixates a given cell of an n x n grid (n=3: ninths of the picture) at least once by T seconds,
    averaged over viewer x stimulus. Rows top to bottom, columns left to right."""
    cell = (np.minimum((df.y.values * n).astype(int), n - 1) * n + np.minimum((df.x.values * n).astype(int), n - 1))
    key = df.groupby(["stim", "viewer"], sort=False).ngroup().values
    nviews = key.max() + 1
    out = {}
    for T in wins:
        m = df.t.values <= T
        seen = np.zeros((nviews, n * n), bool)
        seen[key[m], cell[m]] = True
        out[f"{T}s"] = np.round(seen.mean(0).reshape(n, n), 3).tolist()
    return out


R = {}

# ---------------------------------------------------------------- the four tables of raw fixations
fiwi = pd.read_parquet(f"{T}/fiwi.parquet")
# FiWI content categories come from the folder the stimulus is in
cat = {}
for c in ("text", "mixed", "pictorial"):
    for f in glob.glob(f"{W}/fiwi/dataset/stimuli/{c}/*.png"): cat[os.path.basename(f)] = c
fiwi["cat"] = fiwi.stim.map(cat)
mob = pd.read_parquet(f"{T}/mobile.parquet")
ads = pd.read_parquet(f"{T}/adserp.parquet")
uey = pd.read_parquet(f"{T}/ueyes.parquet")

sets = {"UEyes web": uey[uey.cat == "web"], "UEyes desktop": uey[uey.cat == "desktop"], "UEyes mobile": uey[uey.cat == "mobile"],
        "UEyes poster": uey[uey.cat == "poster"], "FiWI web": fiwi, "Aalto mobile UI": mob}
for k, d in sets.items():
    if len(d) == 0: continue
    R[k] = {"basics": basics(d), "weighted": summarize(d, "d"), "count": summarize(d.assign(one=1.0), "one"),
            "y_deciles": deciles(d), "x_deciles": deciles(d, axis="x"), "first_fixation": first_fix(d),
            "windows": windows(d, [1, 3, 5, 7]), "reach_3x3": grid_reach(d, [1, 3, 5, 7])}
    print("done", k, flush=True)

# WebSaliency: scan paths only (no times, no durations) -> count-weighted, no time windows
ws = pd.read_parquet(f"{T}/websaliency.parquet")
w1 = ws.assign(one=1.0)
R["WebSaliency web"] = {"basics": {"viewers_per_page": round(float(ws.groupby("stim").viewer.nunique().mean()), 1), "stimuli": int(ws.stim.nunique()),
                                   "fixations": int(len(ws)), "fix_per_view": round(float(ws.groupby(["stim", "viewer"]).size().mean()), 1)},
                        "count": summarize(w1, "one"), "y_deciles": deciles(w1, "one"), "x_deciles": deciles(w1, "one", "x"),
                        "first_fixation": {k: v for k, v in first_fix(ws.assign(t=0.0)).items() if k != "median_t_s"},
                        "by_cluster": {c: {"n_stimuli": int(g.stim.nunique()), **{k: v for k, v in summarize(g.assign(one=1.0), "one").items() if k in ("left_half", "top_third", "top_half", "upper_left_quarter", "mean_y")}} for c, g in ws.groupby("cluster")}}
# does the early part of the scan path sit higher? first 5 vs later fixations (order, not time)
for lo_, hi_ in ((0, 1), (1, 5), (5, 12), (12, 99)):
    g = w1[(w1.order >= lo_) & (w1.order < hi_)]
    R["WebSaliency web"].setdefault("by_fixation_rank", {})[f"{lo_ + 1}-{hi_}"] = {k: v for k, v in summarize(g, "one").items() if k in ("left_half", "top_third", "mean_y", "mean_x")}
print("done websaliency", flush=True)

# FiWI by content category: text-heavy vs pictorial vs mixed
R["FiWI by category"] = {c: {"n_stimuli": int(fiwi[fiwi.cat == c].stim.nunique()), **{k: v for k, v in summarize(fiwi[fiwi.cat == c]).items() if not k.endswith("_ci")},
                             "fix_per_view": basics(fiwi[fiwi.cat == c])["fix_per_view"]} for c in ("text", "mixed", "pictorial")}

# ---------------------------------------------------------------- AdSERP: long scrolling pages in page pixels, task = shop
a = ads.copy()
doc_h = (a.ypx / a.y).groupby(a.stim).median()          # page height in px for each trial
a["H"] = a.stim.map(doc_h)
r = {"basics": basics(a), "weighted": summarize(a, "d"), "count": summarize(a.assign(one=1.0), "one"),
     "y_deciles": deciles(a), "x_deciles": deciles(a, axis="x"), "first_fixation": first_fix(a)}
r["page_height_px"] = {"median": float(doc_h.median()), "p10": float(doc_h.quantile(.1)), "p90": float(doc_h.quantile(.9))}
# share of viewing time by absolute page depth (NN/g: 57% above the 1080 px fold, 74% in 2 screens, 81% in 3)
def depth_share(g, edges):
    tot = g.d.sum()
    return np.array([g.d[g.ypx < e].sum() / tot for e in edges]) if tot > 0 else None
edges = [540, 1080, 2160, 3240]
arr, _ = per_stim(a, lambda g: depth_share(g, edges))
r["share_above_px"] = {str(e): round(float(v), 4) for e, v in zip(edges, arr.mean(0))}
lo, hi = boot(arr); r["share_above_px_ci"] = {str(e): [round(float(l), 4), round(float(h), 4)] for e, l, h in zip(edges, lo, hi)}
# same, only on pages tall enough to have a 3rd screen
tall = a[a.H >= 3240]
arr2, _ = per_stim(tall, lambda g: depth_share(g, edges))
r["share_above_px_pages_3240plus"] = {"n_pages": int(tall.stim.nunique()), **{str(e): round(float(v), 4) for e, v in zip(edges, arr2.mean(0))}}
# reach by time: deepest fixation (page px) by t seconds, median over trials
reach = {}
for t in (3, 5, 10, 15, 30, 60):
    m = a[a.t <= t].groupby("stim").ypx.max()
    full = a.groupby("stim").size().index
    m = m.reindex(full).fillna(0)
    reach[f"{t}s"] = {"median_px": round(float(m.median())), "p25_px": round(float(m.quantile(.25))), "p75_px": round(float(m.quantile(.75))),
                      "share_of_trials_still_viewing": round(float((a.groupby("stim").t.max() >= t).mean()), 3)}
r["deepest_fixation_by_time"] = reach
tb = [(0, 3), (3, 7), (7, 15), (15, 30), (30, 100)]
r["median_fixation_y_px_by_time"] = {f"{lo_}-{hi_}s": {"median_px": round(float(a[(a.t >= lo_) & (a.t < hi_)].ypx.median())), "n": int(((a.t >= lo_) & (a.t < hi_)).sum())} for lo_, hi_ in tb}
tt = a.groupby("stim").t.max()
r["trial_viewing_time_s"] = {"median": round(float(tt.median()), 1), "p25": round(float(tt.quantile(.25)), 1), "p75": round(float(tt.quantile(.75)), 1), "p90": round(float(tt.quantile(.9)), 1)}
# time windows on relative position
r["windows"] = windows(a, [1, 3, 7, 15, 30])
# ads: share of fixation time and time-to-first-fixation inside the ad boxes
import json as _j
ad_rows = []
for s, g in a.groupby("stim"):
    p = f"{W}/adserp/ad-boundary-data/ad-boundary-data/{s}.json"
    if not os.path.exists(p): continue
    b = _j.load(open(p))
    tot = g.d.sum()
    row = {"stim": s}
    for k in ("native_ad", "dd_top", "dd_right"):
        inside = np.zeros(len(g), bool)
        area = 0
        for box in b.get(k, []):
            x0, y0, w_, h_ = box["location"]["x"], box["location"]["y"], box["size"]["width"], box["size"]["height"]
            inside |= ((g.xpx >= x0) & (g.xpx < x0 + w_) & (g.ypx >= y0) & (g.ypx < y0 + h_)).values
            area += w_ * h_
        row[k + "_n"] = len(b.get(k, [])); row[k + "_share"] = g.d[inside].sum() / tot if tot else np.nan
        row[k + "_area_share"] = area / (1280 * g.H.iloc[0])
        row[k + "_ttff"] = g.t[inside].min() if inside.any() else np.nan
        row[k + "_seen"] = bool(inside.any()) if b.get(k) else np.nan
    ad_rows.append(row)
ad = pd.DataFrame(ad_rows)
r["ads"] = {}
for k in ("native_ad", "dd_top", "dd_right"):
    d = ad[ad[k + "_n"] > 0]
    r["ads"][k] = {"pages_with": int(len(d)), "mean_share_of_time": round(float(d[k + "_share"].mean()), 4),
                   "mean_area_share_of_page": round(float(d[k + "_area_share"].mean()), 4),
                   "share_of_pages_looked_at": round(float(d[k + "_seen"].astype(float).mean()), 3),
                   "median_time_to_first_fixation_s": round(float(d[k + "_ttff"].median()), 2)}
R["AdSERP (long pages, shopping task)"] = r
print("done adserp", flush=True)

# ---------------------------------------------------------------- Aalto mobile: element types (annotations in screen px)
import xml.etree.ElementTree as ET
el = []
for f in glob.glob(f"{W}/mobile_ui/ui_annotations/*.xml"):
    name = os.path.basename(f)[:-4]
    for o in ET.parse(f).getroot().findall("object"):
        b = o.find("bndbox")
        el.append((name, o.find("name").text, *(int(b.find(k).text) for k in ("xmin", "ymin", "xmax", "ymax"))))
el = pd.DataFrame(el, columns=["stim", "kind", "x0", "y0", "x1", "y1"])
m = mob.copy(); m["sx"] = m.xpx + 690; m["sy"] = m.ypx
kind_stats = {}
tot_fix = 0; on_el = 0; on_dur = 0; tot_dur = 0
cnt = {k: 0 for k in el.kind.unique()}; durk = {k: 0.0 for k in el.kind.unique()}; area = {k: 0.0 for k in el.kind.unique()}
ttff = {k: [] for k in el.kind.unique()}
for s, g in m.groupby("stim"):
    e = el[el.stim == s]
    if e.empty: continue
    tot_fix += len(g); tot_dur += g.d.sum()
    any_in = np.zeros(len(g), bool)
    for kind, ek in e.groupby("kind"):
        inside = np.zeros(len(g), bool)
        for r_ in ek.itertuples():
            inside |= ((g.sx >= r_.x0) & (g.sx < r_.x1) & (g.sy >= r_.y0) & (g.sy < r_.y1)).values
        cnt[kind] += int(inside.sum()); durk[kind] += float(g.d[inside].sum()); area[kind] += float(((ek.x1 - ek.x0) * (ek.y1 - ek.y0)).sum()) / (540 * 1080)
        any_in |= inside
        for v, gg in g[inside].groupby("viewer"): ttff[kind].append(gg.t.min())
    on_el += int(any_in.sum()); on_dur += float(g.d[any_in].sum())
n_ui = m.stim.nunique()
R["Aalto mobile UI"]["elements"] = {
    "share_of_fixations_on_annotated_elements": round(on_el / tot_fix, 4),
    "share_of_time_on_annotated_elements": round(on_dur / tot_dur, 4),
    "by_kind": {k: {"share_of_fixations": round(cnt[k] / tot_fix, 4), "share_of_time": round(durk[k] / tot_dur, 4),
                    "mean_area_share_per_ui": round(area[k] / n_ui, 4), "median_ttff_s_when_looked_at": round(float(np.median(ttff[k])), 2) if ttff[k] else None,
                    "n_viewer_looks": len(ttff[k])} for k in sorted(cnt, key=lambda k: -cnt[k])}}
print("done mobile elements", flush=True)

# ---------------------------------------------------------------- Task-driven webpage saliency (aggregated maps only)
z = np.load(f"{T}/webpage_task.npz")
maps, tasks = z["maps"].astype(np.float64), z["tasks"]
H, Wd = maps.shape[1:]
tw = {}
for t in sorted(set(tasks)):
    ms = maps[tasks == t]
    def sh(mm):
        mm = mm / mm.sum()
        return [mm[:, : Wd // 2].sum(), mm[:, : Wd // 10].sum(), mm[: H // 3].sum(), mm[: H // 2].sum(), mm[: H // 5].sum(), mm[: 2 * H // 5].sum(), mm[: H // 2, : Wd // 2].sum(),
                (mm.sum(0) * (np.arange(Wd) + .5) / Wd).sum(), (mm.sum(1) * (np.arange(H) + .5) / H).sum()]
    v = np.array([sh(mm) for mm in ms if mm.sum() > 0])
    lo, hi = boot(v)
    tw[t] = {"n_maps": int(len(v)), **{n: round(float(x), 4) for n, x in zip(NAMES, v.mean(0))}, "top_third_ci": [round(float(lo[2]), 4), round(float(hi[2]), 4)],
             "left_half_ci": [round(float(lo[0]), 4), round(float(hi[0]), 4)]}
allv = np.array([[*[x for x in (lambda mm: [mm[:, : Wd // 2].sum(), mm[:, : Wd // 10].sum(), mm[: H // 3].sum(), mm[: H // 2].sum(), mm[: H // 5].sum(), mm[: 2 * H // 5].sum(), mm[: H // 2, : Wd // 2].sum(), (mm.sum(0) * (np.arange(Wd) + .5) / Wd).sum(), (mm.sum(1) * (np.arange(H) + .5) / H).sum()])(mm / mm.sum())]] for mm in maps if mm.sum() > 0])
tw["ALL"] = {"n_maps": int(len(allv)), **{n: round(float(x), 4) for n, x in zip(NAMES, allv.mean(0))}}
R["Task-driven webpage saliency (maps)"] = tw
json.dump(R, open(f"{HERE}/results.json", "w"), indent=1, default=float)
print("wrote results.json")
