"""List Kaggle datasets for search terms (anonymous public API) -> kaggle_candidates.tsv"""
import json, urllib.request, urllib.parse, sys
terms = ["resume","resume dataset","cv resume","campus placement","student placement","hiring decision","recruitment","job callbacks","interview calls","internship","candidate selection","resume screening","applicant tracking","job application outcomes","audit study resume","job seeker","eye tracking resume","resume job match","graduate employment outcomes","placement prediction students"]
seen = {}
for t in terms:
    for page in (1,2,3):
        u = "https://www.kaggle.com/api/v1/datasets/list?" + urllib.parse.urlencode({"search": t, "page": page, "sortBy":"relevance", "fileType":"all"})
        try:
            r = json.load(urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent":"Mozilla/5.0"})))
        except Exception as e:
            print("ERR", t, page, e, file=sys.stderr); break
        if not r: break
        for d in r:
            seen.setdefault(d["ref"], d)
with open("kaggle_candidates.tsv","w") as f:
    for ref,d in seen.items():
        f.write("\t".join(str(x) for x in [ref, d.get("title"), d.get("totalBytes"), d.get("downloadCount"), d.get("licenseName"), d.get("usabilityRating"), d.get("lastUpdated","")[:10]])+"\n")
print(len(seen))
