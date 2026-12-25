import requests,sys,json
qs=sys.argv[1:]
seen=set()
for q in qs:
    r=requests.get("https://zenodo.org/api/records",params={"q":q,"size":15,"sort":"bestmatch"},timeout=60)
    if r.status_code!=200: print(q,r.status_code);continue
    for h in r.json()["hits"]["hits"]:
        if h["id"] in seen: continue
        seen.add(h["id"]);m=h["metadata"]
        sz=sum(f["size"] for f in h.get("files",[]))/1e6
        print(h["id"],m.get("publication_date","")[:4],m["title"][:100],"|",m.get("license",{}).get("id",""),f"{sz:.0f}MB")
