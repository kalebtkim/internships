"""Quick profile of every csv/json/parquet under a directory: rows, columns, sample row (truncated)."""
import sys, os, glob, pandas as pd, json
root = sys.argv[1]
for p in sorted(glob.glob(root + "/**/*", recursive=True)):
    if not os.path.isfile(p) or p.endswith((".zip",".pdf",".png",".jpg",".jpeg",".log")): continue
    try:
        if p.endswith(".csv"): d = pd.read_csv(p, low_memory=False, on_bad_lines="skip", encoding_errors="replace")
        elif p.endswith(".parquet"): d = pd.read_parquet(p)
        elif p.endswith((".jsonl",".ndjson")): d = pd.read_json(p, lines=True, nrows=20000)
        elif p.endswith(".json"): d = pd.json_normalize(json.load(open(p)) if os.path.getsize(p)<200e6 else [])
        else: continue
    except Exception as e:
        print("##", os.path.relpath(p, root), "ERR", str(e)[:80]); continue
    print("##", os.path.relpath(p, root), d.shape, f"{os.path.getsize(p)/1e6:.1f}MB")
    print("   cols:", [str(c)[:30] for c in d.columns][:40])
    if len(d): print("   row0:", {str(k)[:20]: str(v)[:50] for k, v in list(d.iloc[0].items())[:14]})
