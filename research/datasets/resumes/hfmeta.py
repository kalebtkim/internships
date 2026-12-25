"""usage: hfmeta.py id... -> license, downloads, files (MB) for HF datasets"""
import sys, json, urllib.request
for i in sys.argv[1:]:
    try:
        d = json.load(urllib.request.urlopen(f"https://huggingface.co/api/datasets/{i}?blobs=true"))
    except Exception as e:
        print("==", i, "ERR", e); continue
    lic = (d.get("cardData") or {}).get("license")
    fs = [f"{s['rfilename']}({(s.get('size') or 0)/1e6:.1f}MB)" for s in d.get("siblings", [])]
    print("==", i, "| lic:", lic, "| dl:", d.get("downloads"), "|", " ".join(fs)[:330])
