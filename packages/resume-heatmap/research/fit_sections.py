"""Fit the section-level scan model to recruiter eye tracking (Pina et al. 2023).

Writes src/model/sections.json (all recruiters) and research/folds.json (five folds
split by recruiter: parameters from the other four, gaze from the held-out one).
"""
import json, urllib.request
from pathlib import Path
import numpy as np, pandas as pd
from scipy.optimize import minimize

ROOT = Path(__file__).resolve().parent.parent
CSV = ROOT / "research/data/features.csv"
URL = "https://ndownloader.figshare.com/files/41368893"
AOI = ["Intro", "Address", "Education", "Experience", "Projects", "Membership", "Skills"]
NAMES = ["name", "contact", "education", "experience", "projects", "activities", "skills"]
# From Figure 1 of the paper: words per section, and top/bottom as a fraction of page height.
WORDS = np.array([2, 9, 24, 67, 53, 8, 13.0])
SPAN = np.array([[.063, .111], [.111, .159], [.159, .256], [.256, .591], [.591, .775], [.775, .849], [.849, .927]])
T0 = 15.0  # seconds; time effects are expressed relative to this
BINS = [[0, 5], [5, 10], [10, 15], [15, 25], [25, 40], [40, 200]]


def step_features(n):
    d = np.arange(n)[None, :] - np.arange(n)[:, None]  # [from, to]
    return np.stack([d == 1, d == -1, np.maximum(d - 1, 0), np.maximum(-d - 1, 0)], -1).astype(float)


def fit(df):
    T = df.stimulusDuration.values
    lt = np.log(T / T0)
    moves = np.stack([df[[f"{to}From{fr}" for to in AOI]].values for fr in AOI], 1).astype(float)
    for i in range(7):
        moves[:, i, i] = 0
    S = step_features(7)

    # Where the eye goes next: conditional logit on section type, position, and total time.
    def unpack(p):
        return np.r_[0, p[:6]], np.r_[0, p[6:12]], p[12:16]

    def loss(p):
        a, b, s = unpack(p)
        u = a[None, None] + b[None, None] * lt[:, None, None] + (S @ s)[None]
        u = np.where(np.eye(7, dtype=bool)[None], -1e9, u)
        lp = u - np.logaddexp.reduce(u, -1, keepdims=True)
        pr = np.exp(lp)
        r = moves - moves.sum(-1, keepdims=True) * pr
        g = np.r_[r.sum((0, 1))[1:], (r * lt[:, None, None]).sum((0, 1))[1:], np.einsum("nij,ijk->k", r, S)]
        lp = np.where(np.eye(7, dtype=bool)[None], 0, lp)
        return -(moves * lp).sum() + .5 * (p @ p), -g + p

    a, b, s = unpack(minimize(loss, np.zeros(16), jac=True, method="L-BFGS-B").x)

    # How long each visit lasts: log-linear in total time.
    dwell, sig = [], []
    for k in AOI:
        n, d = df[f"numDwells_{k}"].values, df[f"dwellDuration_{k}"].values
        ok = (n > 0) & (d > 0)
        X = np.c_[np.ones(ok.sum()), lt[ok]]
        y = np.log(d[ok] / n[ok])
        c = np.linalg.solve(X.T @ (X * n[ok, None]), X.T @ (y * n[ok]))
        dwell.append(c)
        one = n[ok] == 1
        sig.append(np.std((y - X @ c)[one]) if one.sum() > 20 else .6)
    dwell = np.array(dwell)

    # Section scanned first: path start is the node with one more exit than entry.
    full = np.stack([df[[f"{to}From{fr}" for to in AOI + ["Outside"]]].values for fr in AOI + ["Outside"]], 1)
    net = full.sum(2) - full.sum(1)  # exits - entries
    ok = np.abs(net).sum(1) == 2
    first = net[ok].argmax(1)
    start = np.bincount(first[first < 7], minlength=7) + 1.0
    start /= start.sum()

    # On-page fixations per second of total time; recruiters slow down and look away on longer views.
    fx = df[[f"numFixations_{k}" for k in AOI]].values.sum(1)
    rate = np.linalg.lstsq(np.c_[T, T * lt], fx, rcond=None)[0]
    fr = df[[f"numFixations_{k}" for k in AOI]].values.sum(1).sum() / df[[f"dwellDuration_{k}" for k in AOI]].values.sum()
    slope = np.polyfit(np.log(WORDS), dwell[:, 0], 1)[0]
    r = lambda v: np.round(v, 4).tolist()
    return {
        "t0": T0,
        "types": {n: {"pull": r(a[i]), "pullTime": r(b[i]), "dwell": r(dwell[i, 0]), "dwellTime": r(dwell[i, 1]),
                      "dwellSd": r(sig[i]), "words": int(WORDS[i])} for i, n in enumerate(NAMES)},
        "step": dict(zip(["next", "previous", "skipAhead", "skipBack"], r(s))),
        "dwellPerLogWord": r(slope),
        "startDensity": [{"top": float(SPAN[i, 0]), "bottom": float(SPAN[i, 1]), "p": r(start[i])} for i in range(7)],
        "fixationRate": r(rate),
        "fixationsPerDwellSecond": r(fr),
    }


def observed(df):
    gp = df[[f"numGazePoints_{k}" for k in AOI]].values
    fx = df[[f"numFixations_{k}" for k in AOI]].values
    ok = gp.sum(1) > 0
    return {"seconds": np.round(df.stimulusDuration.values[ok], 2).tolist(),
            "share": np.round(gp[ok] / gp[ok].sum(1, keepdims=True), 4).tolist(),
            "seen": (fx[ok] > 0).astype(int).tolist()}


if __name__ == "__main__":
    if not CSV.exists():
        CSV.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(URL, CSV)
    df = pd.read_csv(CSV)
    m = fit(df)
    (ROOT / "src/model").mkdir(parents=True, exist_ok=True)
    (ROOT / "src/model/sections.json").write_text(json.dumps(m, indent=1) + "\n")
    subj = np.array(sorted(df.SubjectID.unique()))
    np.random.default_rng(0).shuffle(subj)
    folds = []
    for held in np.array_split(subj, 5):
        t = df.SubjectID.isin(held)
        folds.append({"model": fit(df[~t]), "heldOut": observed(df[t])})
    (ROOT / "research/data/folds.json").write_text(json.dumps(folds))
    print(json.dumps(m, indent=1))
