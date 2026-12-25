import requests,sys
qs=sys.argv[1:]
for q in qs:
    print("##",q)
    try:
        r=requests.post("https://api.figshare.com/v2/articles/search",json={"search_for":q,"page_size":8},timeout=40)
        for h in r.json(): print(" figshare",h["id"],h["title"][:90],h["url_public_html"])
    except Exception as e: print(" figshare err",e)
    try:
        r=requests.get("https://osf.io/api/v1/search/",params={"q":q,"size":8},timeout=40)
        for h in r.json().get("results",[]): print(" osf",h.get("title","")[:90],h.get("url"))
    except Exception as e: print(" osf err",e)
    try:
        r=requests.get("https://dataverse.harvard.edu/api/search",params={"q":q,"type":"dataset","per_page":8},timeout=40)
        for h in r.json()["data"]["items"]: print(" dataverse",h["name"][:90],h["url"])
    except Exception as e: print(" dv err",e)
    try:
        r=requests.get("https://api.github.com/search/repositories",params={"q":q,"per_page":8},timeout=40)
        for h in r.json().get("items",[]): print(" github",h["full_name"],h["stargazers_count"],(h["description"] or "")[:80])
    except Exception as e: print(" gh err",e)
