"""Fit word-level scanning to OneStop Eye Movements (Berzak et al. 2025, CC BY 4.0).

Uses the information-seeking trials: 180 people hunting for one answer in a paragraph.
Trials are split by speed, because the fastest ones are the closest public data to skimming.
Writes src/model/reading.json. Downloads about 410 MB into research/data on first run.
"""
import json, urllib.request, zipfile
from pathlib import Path
import numpy as np, pandas as pd
from sklearn.linear_model import LogisticRegression

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "research/data"
KEY = ["participant_id", "TRIAL_INDEX"]
STOP = set(json.loads((ROOT / "src/model/stopwords.json").read_text()))


def load(name, osf, cols):
    z = DATA / f"{name}.zip"
    if not z.exists():
        DATA.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(f"https://osf.io/download/{osf}/", z)
    parts = []
    with zipfile.ZipFile(z) as f, f.open(f.namelist()[0]) as h:
        for c in pd.read_csv(h, usecols=KEY + cols + ["practice_trial"], na_values=["."], chunksize=100_000, encoding="utf-8-sig"):
            parts.append(c[c.practice_trial.astype(str) == "False"].drop(columns="practice_trial"))
    return pd.concat(parts)


w = load("ia_seek", "yxzte", ["IA_ID", "IA_LABEL", "IA_TOP", "IA_DWELL_TIME"])
f = load("fix_seek", "bznfk", ["CURRENT_FIX_INDEX", "CURRENT_FIX_DURATION", "CURRENT_FIX_NEAREST_INTEREST_AREA"])
f = f.rename(columns={"CURRENT_FIX_INDEX": "i", "CURRENT_FIX_DURATION": "dur", "CURRENT_FIX_NEAREST_INTEREST_AREA": "IA_ID"})

w["line"] = w.groupby(KEY).IA_TOP.rank(method="dense").astype(int) - 1
g = w.groupby(KEY + ["line"])
w["pos"], w["n"] = g.cumcount(), g.IA_ID.transform("size")
trial = f.groupby(KEY).dur.sum().to_frame("ms").join(w.groupby(KEY).IA_ID.size().rename("words"))
trial["wpm"] = trial.words / trial.ms * 60000
trial["speed"] = pd.cut(trial.wpm, [0, *trial.wpm.quantile([.5, .75, .9]), np.inf], labels=False)
trial = trial.reset_index()

f = f.merge(w[KEY + ["IA_ID", "line", "pos", "n"]], on=KEY + ["IA_ID"]).merge(trial[KEY + ["speed"]], on=KEY).sort_values(KEY + ["i"])
for c in ["line", "pos", "n"]:
    f["next_" + c] = f.groupby(KEY)[c].shift(-1)
s = f.dropna(subset=["next_line"])
dl, dw = s.next_line - s.line, s.next_pos - s.pos
s = s.assign(dw=dw, move=np.select(
    [(dl == 0) & (dw > 0), (dl == 0) & (dw < 0), dl == 0, dl > 0], ["forward", "back", "refixate", "down"], "up"))

w = w.merge(trial[KEY + ["speed"]], on=KEY)
word = w.IA_LABEL.astype(str)
core = word.str.replace(r"[^\w]", "", regex=True)
X = np.c_[core.str.len().clip(upper=14), word.str.contains(r"\d"), core.str[:1].str.isupper(), core.str.lower().isin(STOP)].astype(float)
hit = (w.IA_DWELL_TIME > 0).values

regimes = []
for q in range(4):
    t, m, k = s[s.speed == q], trial[trial.speed == q], (w.speed == q).values
    mid = t[t.n - 1 - t.pos > 2]  # moves made with more than two words left on the line
    p = mid.move.value_counts(normalize=True)
    down = t[t.move == "down"]
    c = LogisticRegression(max_iter=500).fit(X[k], hit[k]).coef_[0]
    regimes.append({
        "wpm": round(m.wpm.median()),
        "moves": {n: round(p[n], 4) for n in ["forward", "back", "refixate", "down", "up"]},
        "forwardWords": round(t.dw[t.move == "forward"].mean(), 3),
        "landing": round((down.next_pos / down.next_n).mean(), 3),
        "word": dict(zip(["perLetter", "digit", "capital", "stopword"], c.round(3).tolist())),
    })
sd = np.log(f.dur[f.dur > 50]).std()
out = {"regimes": regimes, "fixationLogSd": round(float(sd), 3)}
(ROOT / "src/model/reading.json").write_text(json.dumps(out, indent=1) + "\n")
print(json.dumps(out))
