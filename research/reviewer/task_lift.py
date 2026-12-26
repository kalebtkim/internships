"""How much more a reader who is looking for information keeps to what is on a page than a person looking at it freely.

For every cell of the reviewer's 32 x 20 grid over a screenshot, how much of the page is printed there (presence: the share of the cell's pixels whose edge is stronger than
the page's 70th percentile of non-zero edges, on the picture scaled to 640 px wide as the browser reads it), against how much of the looking falls in the cell.
lift = (share of looking in cells of that presence) / (share of cells of that presence). Two sets:
  free  UEyes web pages (Jiang et al., CHI 2023): 62 people, 7 s of free viewing, 495 pages, fixations weighted by duration.
  task  Zheng et al. (ECCV 2018) saliency maps on 200 pages of 1280 x 720, one per task of 24 people (10 per page and task): "Inf" is browsing for information, the closest to
        a hiring manager reading a portfolio; the other four (Community, Form, Shopping, Sign-up) are kept to show the range.
The reviewer's heat grid is a model of free viewing (UEyes), so what it needs for a reader with a task is how much further than free viewing the task goes: task lift / free lift,
per presence bin. Writes task-lift.json next to this file. Needs the tables built by research/datasets/gaze/gaze_load.py and load_webpage_task.py (work/datasets/gaze).
"""
import csv, json, os
import h5py, numpy as np, pandas as pd
from PIL import Image

W = os.path.expanduser("~/internships/work/datasets/gaze")
UE = os.path.expanduser("~/.cache/internship-data/ueyes")
R, C = 20, 32
EDGES = [0, 0.01, 0.03, 0.06, 0.10, 0.16, 0.25, 1.0001]      # presence bins


def strong(gray):
    """Pixels whose edge is stronger than the 70th percentile of the non-zero edges, as strongMap in attention.js (central differences)."""
    e = np.zeros_like(gray)
    e[1:-1, 1:-1] = np.hypot(gray[1:-1, 2:] - gray[1:-1, :-2], gray[2:, 1:-1] - gray[:-2, 1:-1])
    nz = e[e > 0]
    return (e >= np.percentile(nz, 70)).astype(float) if len(nz) else np.zeros_like(e)


def lum640(rgb):
    im = Image.fromarray(rgb).convert("RGB"); w, h = im.size
    k = max(1, w // 640)
    im = im.resize((max(C, w // k), max(R, h // k)), Image.BILINEAR)
    a = np.asarray(im).astype(float)
    return 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]


def cells(mask):
    """Share of strong pixels in each of the R x C cells (the picture cut evenly, edge rows dropped)."""
    h, w = mask.shape
    ys = np.linspace(0, h, R + 1).astype(int); xs = np.linspace(0, w, C + 1).astype(int)
    return np.array([[mask[ys[r]:ys[r + 1], xs[c]:xs[c + 1]].mean() for c in range(C)] for r in range(R)])


def tally(presence, mass, acc):
    b = np.clip(np.digitize(presence, EDGES) - 1, 0, len(EDGES) - 2)
    for k in range(len(EDGES) - 1):
        acc["looking"][k] += mass[b == k].sum(); acc["cells"][k] += (b == k).sum(); acc["presence"][k] += presence[b == k].sum()


def fresh(): return {"looking": np.zeros(len(EDGES) - 1), "cells": np.zeros(len(EDGES) - 1), "presence": np.zeros(len(EDGES) - 1)}


def summary(acc):
    look = acc["looking"] / acc["looking"].sum(); area = acc["cells"] / acc["cells"].sum()
    return {"cells": [round(float(v), 4) for v in area], "looking": [round(float(v), 4) for v in look], "lift": [round(float(v), 3) for v in look / np.maximum(area, 1e-9)],
            "presence": [round(float(v), 4) for v in acc["presence"] / np.maximum(acc["cells"], 1)]}


# ---- free viewing: UEyes
meta = list(csv.reader(open(f"{UE}/image_types.csv"), delimiter=";"))[1:]
web = {r[0] for r in meta if r[1] == "web"}
fx = pd.read_parquet(f"{W}/_tables/ueyes.parquet")
free = fresh(); n_free = 0
for stim, g in fx.groupby("stim"):
    if stim not in web: continue
    mask = strong(lum640(np.asarray(Image.open(f"{UE}/images/{stim}").convert("RGB"))))
    h, w = mask.shape; m = np.zeros((R, C))
    np.add.at(m, (np.minimum((g.y.values * R).astype(int), R - 1), np.minimum((g.x.values * C).astype(int), C - 1)), g.d.values)
    if m.sum() <= 0: continue
    tally(cells(mask), m / m.sum(), free); n_free += 1

# ---- reading for information: Zheng et al.
z = np.load(f"{W}/_tables/webpage_task.npz", allow_pickle=True); maps, tasks, page = z["maps"], z["tasks"], z["page"]
f = h5py.File(f"{W}/webpage_task/webpage1.mat")
masks = {}
task = {t: fresh() for t in sorted(set(tasks))}; n_task = {t: 0 for t in task}
for i in range(len(maps)):
    p = int(page[i])
    if p not in masks:
        img = np.array(f[f["webpage"][0, p]]["img"])            # (3, 1280, 720) in MATLAB order
        rgb = np.transpose(img, (2, 1, 0)).astype(np.uint8)    # (720, 1280, 3)
        masks[p] = cells(strong(lum640(rgb)))
        if len(masks) > 4: masks.pop(next(iter(masks)))
    m = maps[i].astype(float); m = m / m.sum()
    cm = m.reshape(R, m.shape[0] // R, C, m.shape[1] // C).sum((1, 3))
    tally(masks[p], cm, task[tasks[i]]); n_task[tasks[i]] += 1

out = {"edges": EDGES, "free": {"pages": n_free, **summary(free)}, "tasks": {t: {"maps": n_task[t], **summary(task[t])} for t in task}}
inf, fr = out["tasks"]["Inf"]["lift"], out["free"]["lift"]
def monotone(v):
    """Pool adjacent violators: the closest non-decreasing line (more printed, more looked at, as the tasks all show)."""
    blocks = [[x, 1] for x in v]
    i = 0
    while i < len(blocks) - 1:
        if blocks[i][0] > blocks[i + 1][0]:
            a, b = blocks[i], blocks.pop(i + 1); a[0] = (a[0] * a[1] + b[0] * b[1]) / (a[1] + b[1]); a[1] += b[1]; i = max(0, i - 1)
        else: i += 1
    return [round(b[0], 3) for b in blocks for _ in range(b[1])]
ratio = [a / b for a, b in zip(inf, fr)]
out["weight"] = {"for": "Inf", "ratio": [round(r, 3) for r in ratio], "monotone": monotone(ratio), "presence": out["tasks"]["Inf"]["presence"]}
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "task-lift.json"), "w"), indent=1)
print("presence bins", EDGES); print("free lift", fr); [print(t, v["lift"]) for t, v in out["tasks"].items()]; print("ratio (Inf / free)", out["weight"]["ratio"], "monotone", out["weight"]["monotone"], "at presence", out["weight"]["presence"])
