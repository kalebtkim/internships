import requests,re,sys,time
for q in sys.argv[1:]:
    print("##",q)
    r=requests.get("https://export.arxiv.org/api/query",params={"search_query":q,"max_results":15,"sortBy":"submittedDate","sortOrder":"descending"},timeout=60)
    for e in r.text.split("<entry>")[1:]:
        ti=re.search(r"<title>(.*?)</title>",e,re.S).group(1).replace("\n"," ");d=re.search(r"<published>(.{10})",e).group(1);i=re.search(r"abs/(.*?)</id>",e).group(1)
        print(d,i,re.sub(r"\s+"," ",ti)[:115])
    time.sleep(3)
