"""Loaders: every dataset becomes one table of fixations

    columns: stim, viewer, x, y, t, d, (and for long pages) ypx, xpx
      x, y   position on the stimulus, 0..1 (0,0 = top-left of the picture shown, fixations off the picture dropped)
      t      seconds from stimulus onset to fixation start
      d      fixation duration in seconds
      xpx, ypx  position in stimulus pixels (the picture as the authors store it)
      order  index of the fixation within its viewer x stimulus (0 = first)

Run `python gaze_load.py` to build work/datasets/gaze/_tables/<name>.parquet for the datasets that are present.
"""
import csv, glob, os, re, sys, xml.etree.ElementTree as ET
import numpy as np
import pandas as pd

W = os.path.expanduser("~/internships/work/datasets/gaze")
UEYES = os.path.expanduser("~/.cache/internship-data/ueyes")
OUT = f"{W}/_tables"
os.makedirs(OUT, exist_ok=True)


def finish(rows, cols=("stim", "viewer", "x", "y", "t", "d", "xpx", "ypx")):
    df = pd.DataFrame(rows, columns=cols)
    df = df.sort_values(["stim", "viewer", "t"]).reset_index(drop=True)
    df["order"] = df.groupby(["stim", "viewer"]).cumcount()
    return df


# ------------------------------------------------------------------ FiWI (Shen & Zhao, ECCV 2014)
def fiwi():
    """EyeLink 1000, 11 viewers, 149 webpage screenshots 1360x768, 5 s each (IMAGESTART..IMAGEEND), free viewing."""
    SW, SH = 1360, 768
    rows = []
    for f in sorted(glob.glob(f"{W}/fiwi/dataset/raw/Sub*.asc")):
        viewer = os.path.basename(f)[:-4]
        name = None; t0 = None; t1 = None
        for line in open(f, errors="ignore"):
            if line.startswith("MSG"):
                p = line.split()
                if len(p) >= 5 and p[2] == "IMAGESTART": name, t0, t1 = p[4], int(p[1]), None
                elif len(p) >= 3 and p[2] == "IMAGEEND": t1 = int(p[1])
            elif line.startswith("EFIX") and name is not None and t1 is None:
                p = line.split()
                s, e, dur, x, y = int(p[2]), int(p[3]), int(p[4]), float(p[5]), float(p[6])
                if s < t0: continue
                if 0 <= x < SW and 0 <= y < SH:
                    rows.append((name, viewer, x / SW, y / SH, (s - t0) / 1000, dur / 1000, x, y))
    return finish(rows)


# ------------------------------------------------------------------ Mobile UI saliency (Leiva et al., MobileHCI 2020)
def mobile():
    """SMI RED250, 30 viewers, 193 phone screenshots, 3.5 s each, free viewing. Picture occupies a 540x1080 block centred in 1920x1080."""
    D = f"{W}/mobile_ui"
    # picture rectangle on the 1920x1080 screen: union of the annotated elements' extents would underestimate; use the stated geometry
    PX0, PX1, PY0, PY1 = (1920 - 540) / 2, (1920 + 540) / 2, 0, 1080
    rows = []
    for fe in sorted(glob.glob(f"{D}/fixation_events/*Events.txt")):
        base = os.path.basename(fe).replace(" Events.txt", "")
        viewer = base.split("_")[2]
        ue = f"{D}/user_events/{base} Events.txt"
        on = []
        for line in open(ue, errors="ignore"):
            if line.startswith("UserEvent") and "Message:" in line:
                p = line.strip().split(",", 4)
                on.append((int(p[3]), p[4].split("Message:")[1].strip().rsplit(".", 1)[0]))
        on.sort()
        starts = np.array([o[0] for o in on])
        for line in open(fe, errors="ignore"):
            if not line.startswith("Fixation L"): continue
            p = line.strip().split(",")
            s, dur, x, y = int(p[3]), int(p[5]), float(p[6]), float(p[7])
            i = np.searchsorted(starts, s, side="right") - 1
            if i < 0: continue
            t = (s - starts[i]) / 1e6
            if t > 3.5: continue
            if PX0 <= x < PX1 and PY0 <= y < PY1:
                rows.append((on[i][1], viewer, (x - PX0) / 540, y / 1080, t, dur / 1e6, x - PX0, y))
    return finish(rows)


# ------------------------------------------------------------------ AdSERP (Latifzadeh, Gwizdka, Leiva; SIGIR 2025)
def adserp():
    """Gazepoint GP3 60 Hz, 47 viewers, 2,776 Google shopping SERPs (task: decide which product to buy). Fixations are already
    mapped to the full-page screenshot (1280 px wide, 1,000-5,000 px tall). Time zero = page load event."""
    D = f"{W}/adserp"
    rows = []
    for f in sorted(glob.glob(f"{D}/fixation-data/fixation-data/*.csv")):
        trial = os.path.basename(f)[:-4]
        viewer = trial.split("-")[0]
        mf = f"{D}/mouse-movement-data/mouse-movement-data/{trial}.csv"
        xf = f"{D}/trial-metadata/trial-metadata/{trial}.xml"
        if not (os.path.exists(mf) and os.path.exists(xf)): continue
        fx = pd.read_csv(f)
        if fx.empty: continue
        m = pd.read_csv(mf, usecols=["timestamp", "event"])
        t0 = m.loc[m.event == "load", "timestamp"].min()
        root = ET.parse(xf).getroot()
        ww = int(root.find("window").text.split("x")[0])
        dw, dh = [int(v) for v in root.find("document").text.split("x")]
        h = dh * 1280 / ww        # screenshot is the page rendered at 1280 px = window width (verified on 3 screenshots: height = document height x 0.90)
        for ts, x, y, d in fx.itertuples(index=False):
            if 0 <= x < 1280 and 0 <= y < h:
                rows.append((trial, viewer, x / 1280, y / h, (ts - t0) / 1000, d / 1000, x, y))
    df = finish(rows)
    return df


# ------------------------------------------------------------------ UEyes (Jiang et al., CHI 2023)
def ueyes():
    """Gazepoint GP3 60 Hz, 62 viewers, 1,980 screenshots (4 types: web, desktop, mobile, poster), 7 s each. Placement follows the authors' code."""
    from PIL import Image
    meta = list(csv.reader(open(f"{UEYES}/image_types.csv"), delimiter=";"))[1:]
    cat = {r[0]: r[1] for r in meta}
    size = {}
    for n in cat:
        for d in (f"{UEYES}/images", f"{W}/ueyes_other/images"):
            if os.path.exists(f"{d}/{n}"):
                size[n] = Image.open(f"{d}/{n}").size
                break
    SW, SH = 1920, 1200
    rows = []
    for f in sorted(glob.glob(f"{UEYES}/eyetracker_logs/*_fixations.csv")):
        viewer = os.path.basename(f).split("_")[1]
        df = pd.read_csv(f)
        tcol = df.columns[3]
        df = df[(df.BPOGV == 1)].dropna(subset=["BPOGX", "BPOGY", "FPOGD"])
        for n, g in df.groupby("MEDIA_NAME"):
            if n not in size: continue
            w, h = size[n]
            if SW / SH >= w / h: fx, fy = h / SH * SW, h
            else: fx, fy = w, w / SW * SH
            padx, pady = (fx - w) / 2, (fy - h) / 2
            x = g.BPOGX.clip(lower=0) * fx - padx
            y = g.BPOGY.clip(lower=0) * fy - pady
            ok = (x > 0) & (x < w) & (y > 0) & (y < h)
            for xi, yi, ti, di in zip(x[ok], y[ok], g[tcol][ok], g.FPOGD[ok]):
                rows.append((n, viewer, xi / w, yi / h, ti, di, xi, yi))
    df = finish(rows)
    df["cat"] = df.stim.map(cat)
    return df


# ------------------------------------------------------------------ WebSaliency (Chakraborty et al., IEEE TMM 2022)
def websaliency():
    """EyeLink 1000, 41 viewers (13-14 per page), 450 webpage screenshots 1280x720, 5 s free viewing, six page clusters.
    Only scan paths are released: x, y in order, no times and no durations (t and d are NaN; order is the rank)."""
    import json
    rows = []
    for sp in ("train", "test"):
        for r in json.load(open(f"{W}/websaliency/scanpaths_{sp}.json")):
            for i, (x, y) in enumerate(zip(r["X"], r["Y"])):
                if 0 <= x < 1280 and 0 <= y < 720:
                    rows.append((r["name"], r["subject"], x / 1280, y / 720, np.nan, np.nan, x, y, r["cluster"], i))
    df = pd.DataFrame(rows, columns=["stim", "viewer", "x", "y", "t", "d", "xpx", "ypx", "cluster", "order"])
    return df


LOADERS = {"fiwi": fiwi, "mobile": mobile, "adserp": adserp, "ueyes": ueyes, "websaliency": websaliency}

if __name__ == "__main__":
    for k in (sys.argv[1:] or LOADERS):
        df = LOADERS[k]()
        df.to_parquet(f"{OUT}/{k}.parquet")
        print(k, len(df), "fixations", df.stim.nunique(), "stimuli", df.viewer.nunique(), "viewers")
