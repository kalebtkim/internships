"""Does what a page looks like add to where it is on the page? Tested on UEyes, five folds by page.

    python research/reviewer/content.py DIR [ueyes-prior.json]

Model, per page: the chance a viewer looks at grid cell c is softmax over cells of  bias[c] + w . features[c].
bias is learned per cell (the position prior); w is shared by every page. Fitted by maximising the likelihood of
the viewers' duration-weighted fixations on pages in the training folds, scored on pages in the held-out fold.

Features come from the screenshot alone, so the same numbers can be computed in a browser from an uploaded screenshot:
for each cell, on a 4x-reduced grayscale copy: contrast (std of luminance), edges (mean gradient size), darkness of the
cell relative to the page's median, and colourfulness (mean saturation).
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage, optimize

# ueyes.py defines the data loading; importing it would rerun it, so the small parts needed are repeated here.
DIR = sys.argv[1]
exec(open(os.path.join(os.path.dirname(__file__), "ueyes.py")).read().split("def grid(")[0].replace("DIR = sys.argv[1]", f"DIR = {DIR!r}"))
COLS, ROWS = 32, 20


def grid(arrs, T):
    g = np.zeros((ROWS, COLS))
    for a in arrs:
        a = a[a[:, 2] <= T]
        np.add.at(g, (np.minimum((a[:, 1] * ROWS).astype(int), ROWS - 1), np.minimum((a[:, 0] * COLS).astype(int), COLS - 1)), a[:, 3])
    return g


def features(path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    k = max(1, w // 640)                                 # work at about 640 px wide
    im = im.resize((max(COLS, w // k), max(ROWS, h // k)), Image.BILINEAR)
    return pixel_features(np.asarray(im))


def pixel_features(pixels):
    """The four numbers per cell, from an RGB image already at working size."""
    rgb = pixels.astype(np.float64) / 255
    lum = rgb @ [0.2126, 0.7152, 0.0722]
    sat = rgb.max(2) - rgb.min(2)
    gx, gy = ndimage.sobel(lum, 1), ndimage.sobel(lum, 0)
    edge = np.hypot(gx, gy)
    H, W = lum.shape
    ys, xs = np.linspace(0, H, ROWS + 1).astype(int), np.linspace(0, W, COLS + 1).astype(int)
    cell = lambda a, f: np.array([[f(a[ys[r]:ys[r + 1], xs[c]:xs[c + 1]]) for c in range(COLS)] for r in range(ROWS)])
    med = np.median(lum)
    return np.stack([cell(lum, np.std), cell(edge, np.mean), np.abs(cell(lum, np.mean) - med), cell(sat, np.mean)], -1)


names = [n for n in size if len(fix[n]) >= 4]
F = {n: features(f"{DIR}/images/{n}") for n in names}
allf = np.concatenate([F[n].reshape(-1, F[n].shape[-1]) for n in names]); mu, sd = allf.mean(0), allf.std(0) + 1e-9
F = {n: (F[n] - mu) / sd for n in names}                # standardise with all pages' statistics (no labels used)
print("features:", F[names[0]].shape)


def fit(train, T, use_features, l2=1e-2):
    nf = F[names[0]].shape[-1] if use_features else 0
    counts = {n: grid(fix[n], T).ravel() for n in train}
    pos = np.mean([c / max(c.sum(), 1e-9) for c in counts.values()], 0)
    def loss(p):
        b = p[: ROWS * COLS]; w = p[ROWS * COLS:]
        total, gb, gw = 0.0, np.zeros_like(b), np.zeros(nf)
        for n in train:
            f = F[n].reshape(-1, F[n].shape[-1]) if nf else None
            u = b + (f @ w if nf else 0)
            u = u - u.max(); lse = np.log(np.exp(u).sum()); q = np.exp(u - lse)
            c = counts[n]; s = c.sum()
            total -= (c * (u - lse)).sum(); gb -= (c - s * q)
            if nf: gw -= f.T @ (c - s * q)
        total += l2 * (p @ p); return total, np.r_[gb, gw] + 2 * l2 * p
    p0 = np.r_[np.log(pos + 1e-6), np.zeros(nf)]
    r = optimize.minimize(loss, p0, jac=True, method="L-BFGS-B", options={"maxiter": 60})
    return r.x[: ROWS * COLS], r.x[ROWS * COLS:]


def predict(b, w, n):
    u = b + (F[n].reshape(-1, F[n].shape[-1]) @ w if len(w) else 0); q = np.exp(u - u.max()); return (q / q.sum()).reshape(ROWS, COLS)


def cc(p, q): p = p - p.mean(); q = q - q.mean(); return float((p * q).sum() / np.sqrt((p * p).sum() * (q * q).sum() + 1e-12))
def nss(pred, truth): z = (pred - pred.mean()) / (pred.std() + 1e-12); return float((z * truth).sum() / (truth.sum() + 1e-12))

rng = np.random.default_rng(0); order = rng.permutation(len(names)); folds = np.array_split(order, 5)
out = {}
for T in (1, 3, 7):
    res = {"position only": [], "position + page features": []}; nss_res = {k: [] for k in res}; weights = []
    for f in folds:
        held = set(f); train = [names[i] for i in order if i not in held]
        b0, w0 = fit(train, T, False); b1, w1 = fit(train, T, True); weights.append(w1)
        for i in f:
            n = names[i]; truth = grid(fix[n], T)
            if truth.sum() == 0: continue
            smooth = ndimage.gaussian_filter(truth / truth.sum(), 1.0)
            for k, (b, w) in (("position only", (b0, w0)), ("position + page features", (b1, w1))):
                pr = predict(b, w, n); res[k].append(cc(pr, smooth)); nss_res[k].append(nss(pr, truth))
    print(f"\nfirst {T} s: held-out pages (mean over {len(res['position only'])})")
    for k in res: print(f"  {k:<26} CC {np.mean(res[k]):.3f}  NSS {np.mean(nss_res[k]):.2f}")
    d = np.array(res["position + page features"]) - np.array(res["position only"])
    boot = [d[rng.integers(0, len(d), len(d))].mean() for _ in range(1000)]
    print(f"  gain in CC {d.mean():+.3f} (95% {np.percentile(boot, 2.5):+.3f} to {np.percentile(boot, 97.5):+.3f})")
    print("  feature weights (contrast, edges, unlike page median, colour), mean over folds:", np.mean(weights, 0).round(3))
    out[T] = {"gain": float(d.mean()), "weights": np.mean(weights, 0).tolist(), "cc_position": float(np.mean(res["position only"])), "cc_features": float(np.mean(res["position + page features"]))}
json.dump(out, open(os.path.join(os.path.dirname(__file__), "content-cv.json"), "w"), indent=1)

# ---- reach of regions that hold something (text, pictures) against regions that are mostly blank.
# ueyes.py fitted reach on random rectangles, many of them on empty page. A heading or a link is not empty, so check whether the
# same formula under-estimates the regions with content, and fit the effective number of fixations for each kind.
def mass_of(g, r):
    x0, y0, x1, y1 = r
    c0, c1, r0, r1 = x0 * COLS, x1 * COLS, y0 * ROWS, y1 * ROWS
    wx = np.clip(np.minimum(np.arange(1, COLS + 1), c1) - np.maximum(np.arange(COLS), c0), 0, 1)
    wy = np.clip(np.minimum(np.arange(1, ROWS + 1), r1) - np.maximum(np.arange(ROWS), r0), 0, 1)
    return float((np.outer(wy, wx) * g).sum() / g.sum()), np.outer(wy, wx)
def actual_reach(arrs, r, T):
    x0, y0, x1, y1 = r; hit = 0
    for a in arrs:
        a = a[a[:, 2] <= T]
        hit += bool(((a[:, 0] >= x0) & (a[:, 0] <= x1) & (a[:, 1] >= y0) & (a[:, 1] <= y1)).any())
    return hit / len(arrs)
def unit1(g): return g / g.sum()
rr = np.random.default_rng(5)
reach_content = {}
print("\nReach of a region within T seconds: regions with content against blank ones (held-out pages)")
print(f"{'window':>7} {'kind':<8} {'regions':>8} {'actual':>7} {'k':>6} {'error':>6} {'error with one k':>17}")
for T in (1, 3, 7):
    rows_ = []
    for f in folds:
        train = [names[i] for i in order if i not in set(f)]
        pr = np.mean([unit1(grid(fix[n], T)) for n in train], 0)
        for i in f:
            n = names[i]
            for _ in range(12):
                w = rr.uniform(0.06, 0.5); h = rr.uniform(0.03, 0.2); x0 = rr.uniform(0, 1 - w); y0 = rr.uniform(0, 1 - h); r = (x0, y0, x0 + w, y0 + h)
                m, wmask = mass_of(pr, r)
                edge = float((F[n][..., 1] * wmask).sum() / wmask.sum())     # standardised edge density: text and pictures are high, empty page is low
                rows_.append((m, actual_reach(fix[n], r, T), edge))
    a = np.array(rows_); ks = np.linspace(0.5, 80, 320)
    train_half = np.arange(len(a)) % 2 == 0
    def fitk(sel): return float(ks[int(np.argmin([np.abs(1 - (1 - a[sel, 0]) ** k - a[sel, 1]).mean() for k in ks]))])
    k_all = fitk(train_half)
    out_ = {"all": {"k": k_all}}
    for kind, sel in (("content", a[:, 2] > 0.3), ("blank", a[:, 2] <= 0.3)):
        k = fitk(sel & train_half); test = sel & ~train_half
        err = np.abs(1 - (1 - a[test, 0]) ** k - a[test, 1]).mean(); err_all = np.abs(1 - (1 - a[test, 0]) ** k_all - a[test, 1]).mean()
        print(f"{T:>5} s {kind:<8} {int(test.sum()):>8} {a[test, 1].mean():7.2f} {k:6.1f} {err:6.3f} {err_all:17.3f}")
        out_[kind] = {"k": round(k, 2), "error": round(float(err), 3), "errorWithOneK": round(float(err_all), 3), "n": int(test.sum()), "actual": round(float(a[test, 1].mean()), 3)}
    reach_content[str(T)] = out_

# ---- the models the reviewer ships: fitted on every page. 1 s uses position alone (features add nothing there).
prior = json.load(open(os.path.join(os.path.dirname(__file__), "ueyes-prior.json")))
final = {}
for T in (3, 7):
    b, w = fit(names, T, True)
    q = np.exp(b - b.max()); final[T] = {"bias": np.round(b - b.max(), 4).reshape(ROWS, COLS).tolist(), "weights": np.round(w, 4).tolist()}
data = {"cols": COLS, "rows": ROWS, "images": len(names), "source": "UEyes (Jiang et al., CHI 2023, CC BY 4.0), https://zenodo.org/records/8010312",
        "position": {k: v for k, v in prior["grid"].items()}, "reachK": prior["reachK"], "reachContent": reach_content, "featureMean": np.round(mu, 5).tolist(), "featureSd": np.round(sd, 5).tolist(),
        "content": {str(T): final[T] for T in final}, "cv": prior["cv"], "contentCv": {str(T): {k: round(v, 4) if isinstance(v, float) else v for k, v in out[T].items() if k != "weights"} for T in out}}
dest = os.path.join(os.path.dirname(__file__), "../../site/reviewer/attention-data.js")
os.makedirs(os.path.dirname(dest), exist_ok=True)
open(dest, "w").write("// Made by research/reviewer/content.py from the UEyes dataset. Do not edit by hand.\nexport const DATA = " + json.dumps(data, separators=(",", ":")) + ";\n")
print("wrote", os.path.normpath(dest), os.path.getsize(dest) // 1024, "KB")
