"""Metadata-only GitHub repository search for resume corpora / audit data (no accounts scraped, no files downloaded)."""
import json, urllib.request, urllib.parse, time
Q = ["resume dataset pdf", "resumes corpus", "student resumes pdf", "software engineering resumes", "resume audit study replication data", "correspondence experiment resume data", "jsonresume gist registry", "awesome-resume", "resume callback replication"]
seen = {}
for q in Q:
    u = "https://api.github.com/search/repositories?" + urllib.parse.urlencode({"q": q, "sort": "stars", "per_page": 8})
    try: r = json.load(urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=30))
    except Exception as e: print("ERR", q, e); time.sleep(8); continue
    for it in r["items"]:
        seen.setdefault(it["full_name"], (it["stargazers_count"], it["size"], (it.get("license") or {}).get("spdx_id"), (it["description"] or "")[:110], q))
    time.sleep(7)
for k, v in sorted(seen.items(), key=lambda x: -x[1][0])[:60]: print(f"{k} | stars {v[0]} | {v[1]//1024}MB | {v[2]} | {v[3]}")
