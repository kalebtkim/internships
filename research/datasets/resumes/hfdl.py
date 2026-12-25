"""Download HF datasets into ~/internships/work/datasets/resumes/hf/<owner>__<name>/ (skip duplicates mirrors; big image/pdf trees allowed)."""
import os, sys
from huggingface_hub import snapshot_download
root = os.path.expanduser("~/internships/work/datasets/resumes/hf")
ids = sys.argv[1:]
for i in ids:
    try:
        p = snapshot_download(i, repo_type="dataset", local_dir=f"{root}/{i.replace('/','__')}", max_workers=8)
        print("OK", i, p, flush=True)
    except Exception as e:
        print("FAIL", i, repr(e)[:200], flush=True)
