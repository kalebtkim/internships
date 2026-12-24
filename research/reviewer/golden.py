"""Makes tests/fixtures/reviewer-features.json: a small synthetic image and the feature grid content.py computes for it,
so site/reviewer/attention.js can be checked to give the same numbers (the browser reads features, Python fitted the model).

    python research/reviewer/golden.py
"""
import ast, base64, json, os
import numpy as np
from scipy import ndimage

HERE = os.path.dirname(__file__)
src = open(os.path.join(HERE, "content.py")).read()
fn = next(n for n in ast.parse(src).body if isinstance(n, ast.FunctionDef) and n.name == "pixel_features")
ns = {"np": np, "ndimage": ndimage, "COLS": 32, "ROWS": 20}
exec(ast.get_source_segment(src, fn), ns)

rng = np.random.default_rng(1)
W, H = 320, 200
img = np.zeros((H, W, 3), dtype=np.uint8)
img[:] = (245, 244, 240)                                    # a light page
img[20:44, 24:200] = (20, 20, 30)                           # a dark heading
for y in range(60, 150, 9): img[y:y + 4, 24:230] = (90, 90, 100)   # lines of text
img[70:150, 240:300] = (200, 60, 40)                        # a coloured picture
img += rng.integers(0, 6, img.shape, dtype=np.uint8)
raw = ns["pixel_features"](img)
js = open(os.path.join(HERE, "../../site/reviewer/attention-data.js")).read()
d = json.loads(js[js.index("{"): js.rindex("}") + 1])
mu, sd = np.array(d["featureMean"]), np.array(d["featureSd"])
out = {"width": W, "height": H, "rgb": base64.b64encode(img.tobytes()).decode(), "features": np.round((raw - mu) / sd, 6).tolist()}
dest = os.path.join(HERE, "../../tests/fixtures/reviewer-features.json")
os.makedirs(os.path.dirname(dest), exist_ok=True)
json.dump(out, open(dest, "w"))
print("wrote", os.path.normpath(dest), os.path.getsize(dest) // 1024, "KB")
