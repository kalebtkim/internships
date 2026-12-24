"""Where people look on a web page in the first 1, 3 and 7 seconds, measured from the UEyes eye-tracking dataset.

UEyes (Jiang et al., CHI 2023, CC BY 4.0, https://zenodo.org/records/8010312): 62 viewers, 495 web page screenshots,
each looked at for 7 s on a 1920x1200 screen with a Gazepoint GP3 at 60 Hz, free viewing.

    python research/reviewer/ueyes.py DIR          DIR holds image_types.csv, images/ and eyetracker_logs/ (see README.md)

Writes research/reviewer/ueyes-prior.json (the position prior the reviewer uses) and prints the accuracy table.

How fixations are placed on an image follows the authors' own code (data_processing/generate_heatmaps.py): the image is
shown as large as fits on the screen, centred; best point of gaze (BPOGX/BPOGY) with BPOGV == 1; a fixation counts for
the first T seconds if it started by T; its weight is its duration (FPOGD); fixations outside the image are dropped.
"""
import csv, glob, json, os, sys
import numpy as np
import pandas as pd
from PIL import Image
from scipy import ndimage

DIR = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), "ueyes-prior.json")
SCREEN = (1920, 1200)
COLS, ROWS = 32, 20            # grid over the normalised image
WINDOWS = [1, 3, 7]
SIGMA = 1.0                    # cells; smooths a map of ~10 viewers' fixations before comparing
rng = np.random.default_rng(0)

meta = list(csv.reader(open(f"{DIR}/image_types.csv"), delimiter=";"))[1:]
web = {r[0]: r[3] for r in meta if r[1] == "web"}                      # name -> Train/Test
size = {}
for n in web:
    try: size[n] = Image.open(f"{DIR}/images/{n}").size
    except Exception: pass
print(f"{len(size)} of {len(web)} web images present")


def place(df, name):
    """Fixations on one image as normalised image coordinates: x, y, start s, duration s."""
    w, h = size[name]
    sw, sh = SCREEN
    if sw / sh >= w / h: fx, fy = h / sh * sw, h
    else: fx, fy = w, w / sw * sh
    padx, pady = (fx - w) / 2, (fy - h) / 2
    d = df[(df.MEDIA_NAME == name) & (df.BPOGV == 1)].dropna(subset=["BPOGX", "BPOGY", "FPOGD"])
    x = d.BPOGX.clip(lower=0) * fx - padx
    y = d.BPOGY.clip(lower=0) * fy - pady
    t = d.iloc[:, 3]                                                    # TIME(...): seconds since the image appeared
    ok = (x > 0) & (x < w) & (y > 0) & (y < h)
    return np.c_[x[ok] / w, y[ok] / h, t[ok], d.FPOGD[ok]], int(len(d)), int(ok.sum())


fix = {n: [] for n in size}          # name -> list of per-viewer arrays
total = kept = 0
for f in sorted(glob.glob(f"{DIR}/eyetracker_logs/*_fixations.csv")):
    df = pd.read_csv(f)
    for n in set(df.MEDIA_NAME.dropna()) & set(size):
        a, nt, nk = place(df, n)
        total += nt; kept += nk
        if len(a): fix[n].append(a)
print(f"{total} valid fixations, {kept} on the image ({100 * kept / total:.1f}%); {np.mean([len(v) for v in fix.values()]):.1f} viewers per image")


def grid(arrs, T):
    """Duration-weighted fixation map on the grid, fixations that started by T seconds, summed over the given viewers."""
    g = np.zeros((ROWS, COLS))
    for a in arrs:
        a = a[a[:, 2] <= T]
        np.add.at(g, (np.minimum((a[:, 1] * ROWS).astype(int), ROWS - 1), np.minimum((a[:, 0] * COLS).astype(int), COLS - 1)), a[:, 3])
    return g


def unit(g):
    return g / g.sum() if g.sum() > 0 else g


names = [n for n in size if len(fix[n]) >= 4]
print(f"{len(names)} images with at least 4 viewers")

# ---- the prior: mean over images of each image's own map (every image counts the same)
prior = {}
for T in WINDOWS:
    prior[T] = np.mean([unit(grid(fix[n], T)) for n in names], 0)
share = lambda g, sel: float(g[sel].sum() / g.sum())
left = (slice(None), slice(0, COLS // 2)); top = (slice(0, ROWS // 2), slice(None)); top3 = (slice(0, round(ROWS / 3)), slice(None))
ul = (slice(0, ROWS // 2), slice(0, COLS // 2))
print("\nShare of looking (mean over images), with 95% interval from resampling images")
for T in WINDOWS:
    per = np.array([[share(unit(grid(fix[n], T)), s) for s in (left, top, top3, ul)] for n in names])
    boot = np.array([per[rng.integers(0, len(per), len(per))].mean(0) for _ in range(1000)])
    lo, hi = np.percentile(boot, [2.5, 97.5], 0)
    print(f"  first {T} s: left half {per[:, 0].mean():.1%} ({lo[0]:.1%}-{hi[0]:.1%}), top half {per[:, 1].mean():.1%} ({lo[1]:.1%}-{hi[1]:.1%}), "
          f"top third {per[:, 2].mean():.1%}, upper-left quarter {per[:, 3].mean():.1%} ({lo[3]:.1%}-{hi[3]:.1%})")

# ---- how well does the prior predict a page it has not seen? five folds by image
def cc(p, q): p = p - p.mean(); q = q - q.mean(); return float((p * q).sum() / np.sqrt((p * p).sum() * (q * q).sum() + 1e-12))
def nss(pred, truth_fix):  # mean of the standardised prediction where the viewers looked, weighted by how long
    z = (pred - pred.mean()) / (pred.std() + 1e-12); return float((z * truth_fix).sum() / (truth_fix.sum() + 1e-12))
def kl(truth, pred):
    t = unit(truth) + 1e-9; p = unit(pred) + 1e-9; return float((t * np.log(t / p)).sum())

yy, xx = np.mgrid[0:ROWS, 0:COLS]; cx, cy = (xx + .5) / COLS, (yy + .5) / ROWS
uniform = np.ones((ROWS, COLS))
centre = np.exp(-(((cx - .5) / .25) ** 2 + ((cy - .5) / .25) ** 2) / 2)
# NN/g's two published numbers made into a map: 80% of viewing on the left half, 65% on the top half of the screen.
nng = np.outer(np.where(cy[:, 0] < .5, .65 / (ROWS / 2), .35 / (ROWS / 2)), np.where(cx[0] < .5, .8 / (COLS / 2), .2 / (COLS / 2)))
order = rng.permutation(len(names)); folds = np.array_split(order, 5)
rows = []
for T in WINDOWS:
    res = {k: [] for k in ("UEyes position prior", "NN/g left+top", "Centre", "Uniform", "Other viewers (ceiling)")}
    met = {k: {"cc": [], "nss": [], "kl": []} for k in res}
    for f in folds:
        train = [names[i] for i in order if i not in set(f)]
        mean_prior = np.mean([unit(grid(fix[n], T)) for n in train], 0)
        for i in f:
            n = names[i]; arrs = fix[n]
            truth = grid(arrs, T)
            if truth.sum() == 0: continue
            smooth = ndimage.gaussian_filter(unit(truth), SIGMA)
            # ceiling: half of the viewers predict the other half
            perm = rng.permutation(len(arrs)); h1, h2 = [arrs[j] for j in perm[: len(arrs) // 2]], [arrs[j] for j in perm[len(arrs) // 2:]]
            g1, g2 = grid(h1, T), grid(h2, T)
            cases = {"UEyes position prior": mean_prior, "NN/g left+top": nng, "Centre": centre, "Uniform": uniform}
            for k, pred in cases.items():
                met[k]["cc"].append(cc(pred, smooth)); met[k]["nss"].append(nss(pred, truth)); met[k]["kl"].append(kl(truth, pred))
            if g1.sum() > 0 and g2.sum() > 0:
                met["Other viewers (ceiling)"]["cc"].append(cc(ndimage.gaussian_filter(unit(g1), SIGMA), ndimage.gaussian_filter(unit(g2), SIGMA)))
                met["Other viewers (ceiling)"]["nss"].append(nss(unit(g1), g2)); met["Other viewers (ceiling)"]["kl"].append(kl(g2, g1))
    for k in met: rows.append((T, k, np.mean(met[k]["cc"]), np.mean(met[k]["nss"]), np.mean(met[k]["kl"])))
print("\nPredicting a page's fixation map from pages not seen (5 folds by page). CC and NSS: higher is better; KL: lower")
print(f"{'window':>7} {'model':<26} {'CC':>6} {'NSS':>6} {'KL':>6}")
for T, k, c, s, d in rows: print(f"{T:>5} s {k:<26} {c:6.3f} {s:6.2f} {d:6.2f}")

# ---- reach: the chance a viewer looks at a region at least once in the first T seconds.
# Model: fixations land independently with the position prior, so reach = 1 - (1 - mass)^k, where mass is the prior's share
# inside the region and k the number of fixations a viewer makes in T seconds (here: fitted, because fixations are not independent;
# people revisit). Scored on rectangles the size of page elements, on pages the prior was not fitted on.
def rects(n, rr):
    out = []
    for _ in range(12):
        w = rr.uniform(0.06, 0.5); h = rr.uniform(0.03, 0.2)
        x0 = rr.uniform(0, 1 - w); y0 = rr.uniform(0, 1 - h); out.append((x0, y0, x0 + w, y0 + h))
    return out
def mass_of(g, r):
    x0, y0, x1, y1 = r
    c0, c1, r0, r1 = x0 * COLS, x1 * COLS, y0 * ROWS, y1 * ROWS
    wx = np.clip(np.minimum(np.arange(1, COLS + 1), c1) - np.maximum(np.arange(COLS), c0), 0, 1)
    wy = np.clip(np.minimum(np.arange(1, ROWS + 1), r1) - np.maximum(np.arange(ROWS), r0), 0, 1)
    return float((np.outer(wy, wx) * g).sum() / g.sum())
def actual(arrs, r, T):
    x0, y0, x1, y1 = r; hit = 0
    for a in arrs:
        a = a[a[:, 2] <= T]
        hit += bool(((a[:, 0] >= x0) & (a[:, 0] <= x1) & (a[:, 1] >= y0) & (a[:, 1] <= y1)).any())
    return hit / len(arrs)
print("\nReach of a region within T seconds, predicted vs what the viewers did (held-out pages)")
print(f"{'window':>7} {'fixations k':>11} {'mean error':>11} {'correlation':>12} {'area-only error':>16}")
reach_k = {}
for T in WINDOWS:
    tr, te = [], []
    for fi, f in enumerate(folds):
        train = [names[i] for i in order if i not in set(f)]
        pr = np.mean([unit(grid(fix[n], T)) for n in train], 0)
        for i in f:
            n = names[i]
            for r in rects(n, rng):
                (te if True else tr).append((mass_of(pr, r), (r[2] - r[0]) * (r[3] - r[1]), actual(fix[n], r, T)))
    m = np.array(te)
    ks = np.linspace(1, 60, 240)
    err = [np.abs(1 - (1 - m[:, 0]) ** k - m[:, 2]).mean() for k in ks]
    k = float(ks[int(np.argmin(err))])                       # chosen on half the held-out rectangles, reported on the other half
    half = np.arange(len(m)) % 2 == 0
    ks_h = [np.abs(1 - (1 - m[half, 0]) ** kk - m[half, 2]).mean() for kk in ks]; k = float(ks[int(np.argmin(ks_h))])
    pred = 1 - (1 - m[~half, 0]) ** k
    e = np.abs(pred - m[~half, 2]).mean(); c = np.corrcoef(pred, m[~half, 2])[0, 1]
    base = np.abs(1 - (1 - m[~half, 1]) ** k - m[~half, 2]).mean()   # same formula using area instead of the prior
    print(f"{T:>5} s {k:11.1f} {e:11.3f} {c:12.3f} {base:16.3f}")
    reach_k[str(T)] = round(k, 2)

json.dump({"source": "UEyes, CC BY 4.0, https://zenodo.org/records/8010312", "cols": COLS, "rows": ROWS, "images": len(names),
           "reachK": reach_k, "grid": {str(T): np.round(prior[T], 6).tolist() for T in WINDOWS},
           "cv": [{"seconds": T, "model": k, "cc": round(c, 4), "nss": round(s, 3), "kl": round(d, 4)} for T, k, c, s, d in rows]}, open(OUT, "w"))
print("\nwrote", OUT)
