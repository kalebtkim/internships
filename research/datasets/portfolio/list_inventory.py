"""Inventory the emmabostian/developer-portfolios list: count entries and hosting type. No site is requested."""
import re, sys, collections, urllib.parse, json
src = sys.argv[1]
urls = []
for line in open(src, encoding="utf-8"):
    m = re.match(r"\s*[-*+]\s*\[([^\]]*)\]\((https?://[^)\s]+)\)", line)
    if m: urls.append((m.group(1), m.group(2)))
hosts = [urllib.parse.urlparse(u).hostname or "" for _, u in urls]
def kind(h):
    for suf, k in [("github.io","github.io"),("vercel.app","vercel.app"),("netlify.app","netlify.app"),("netlify.com","netlify.app"),("herokuapp.com","herokuapp.com"),("pages.dev","pages.dev"),("web.app","firebase web.app"),("firebaseapp.com","firebase web.app"),("wixsite.com","wixsite.com"),("webflow.io","webflow.io"),("squarespace.com","squarespace.com"),("carrd.co","carrd.co"),("notion.site","notion.site"),("gitlab.io","gitlab.io"),("onrender.com","onrender.com"),("surge.sh","surge.sh"),("repl.co","replit"),("wordpress.com","wordpress.com"),("framer.website","framer"),("framer.app","framer")]:
        if h.endswith(suf): return k
    return "own domain / other"
c = collections.Counter(kind(h) for h in hosts)
tld = collections.Counter(h.rsplit(".",1)[-1] for h in hosts if kind(h)=="own domain / other")
print(json.dumps({"entries": len(urls), "unique_hosts": len(set(hosts)), "hosting": c.most_common(), "top_tlds_own_domain": tld.most_common(8)}, indent=1))
