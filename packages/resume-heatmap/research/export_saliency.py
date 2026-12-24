"""Export UNISAL (Droste et al. 2020, Apache-2.0) to ONNX with float16 weights.

Usage: python research/export_saliency.py path/to/unisal-checkout
Input: 1x3x384x288, ImageNet-normalised page. Output: 384x288 log-density of fixations.
"""
import json, sys, types
from pathlib import Path
import numpy as np, onnx, torch
from onnx import helper, numpy_helper, TensorProto

repo = Path(sys.argv[1])
OUT = Path(__file__).resolve().parent.parent / "public/saliency.onnx"
pkg = types.ModuleType("unisal")  # skips the package __init__, which pulls in training code
pkg.__path__ = [str(repo / "unisal")]
sys.modules["unisal"] = pkg
from unisal.model import UNISAL  # noqa: E402

cfg = json.loads((repo / "training_runs/pretrained_unisal/UNISAL.json").read_text())
cfg["cnn_cfg"]["pretrained"] = False
net = UNISAL(**cfg)
# Legacy pickle checkpoint; its only globals are torch tensor constructors.
net.load_state_dict(torch.load(repo / "training_runs/pretrained_unisal/weights_best.pth", map_location="cpu", weights_only=False))
net.eval()


class Static(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.net = net

    def forward(self, x):
        return self.net(x[:, None], source="SALICON", static=True)[0, 0, 0]


x = torch.randn(1, 3, 384, 288)
want = Static()(x).exp().detach().numpy()  # before export, which flips the net back to training mode
torch.onnx.export(Static(), (x,), str(OUT), input_names=["page"], output_names=["logp"], opset_version=17, dynamo=False)
m = onnx.load(str(OUT))
casts = []
for t in list(m.graph.initializer):
    if t.data_type == TensorProto.FLOAT and len(t.dims) > 1:
        half = numpy_helper.from_array(numpy_helper.to_array(t).astype(np.float16), t.name + "_f16")
        m.graph.initializer.remove(t)
        m.graph.initializer.append(half)
        casts.append(helper.make_node("Cast", [half.name], [t.name], to=TensorProto.FLOAT))
for i, n in enumerate(casts):
    m.graph.node.insert(i, n)
onnx.checker.check_model(m)
onnx.save(m, str(OUT))

import onnxruntime as ort  # noqa: E402
got = np.exp(ort.InferenceSession(str(OUT)).run(None, {"page": x.numpy()})[0])
print(f"{OUT.stat().st_size/1e6:.1f} MB, max relative error {np.abs(got-want).max()/want.max():.2e}")
