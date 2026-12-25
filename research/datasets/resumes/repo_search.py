"""Search open repositories (Zenodo, OSF, Dryad, figshare, Mendeley-via-DataCite) for resume / hiring datasets; prints title, year, url."""
import json, urllib.request, urllib.parse, sys
def get(u, data=None):
    req = urllib.request.Request(u, data=data, headers={"User-Agent":"Mozilla/5.0","Accept":"application/json","Content-Type":"application/json"})
    return json.load(urllib.request.urlopen(req, timeout=30))
Q = ["resume audit callback", "resume eye tracking", "resume screening recruiters eye", "correspondence experiment hiring", "resume hiring field experiment", "CV callback discrimination experiment","recruiter eye movements resume","resume dataset","applicant resume evaluation experiment", "internship hiring experiment resume", "curriculum vitae callback rates", "job application callback experiment"]
for q in Q:
    print("=== Q:", q)
    try:
        r = get("https://zenodo.org/api/records?" + urllib.parse.urlencode({"q": q, "size": 8, "sort": "mostrecent"}))
        for h in r["hits"]["hits"]:
            m = h["metadata"]; print("  Z", (m.get("publication_date") or "")[:4], m["title"][:100], h["links"]["self_html"], m.get("license",{}).get("id"))
    except Exception as e: print("  Z err", e)
    try:
        r = get("https://api.osf.io/v2/nodes/?" + urllib.parse.urlencode({"filter[title][icontains]": q.split()[0]+" "+q.split()[1], "page[size]": 6}))
        for h in r["data"]:
            a = h["attributes"]; print("  O", a["date_created"][:4], a["title"][:100], h["links"]["html"])
    except Exception as e: print("  O err", e)
    try:
        r = get("https://datadryad.org/api/v2/search?" + urllib.parse.urlencode({"q": q, "per_page": 6}))
        for h in r.get("_embedded",{}).get("stash:datasets",[]):
            print("  D", h.get("publicationDate","")[:4], h["title"][:100], h["identifier"])
    except Exception as e: print("  D err", e)
    try:
        r = get("https://api.figshare.com/v2/articles/search", json.dumps({"search_for": q, "page_size": 6}).encode())
        for h in r: print("  F", h["published_date"][:4], h["title"][:100], h["url_public_html"])
    except Exception as e: print("  F err", e)
