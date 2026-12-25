"""Download per-technology Core Web Vitals, Lighthouse medians, audit pass counts and adoption
from the public HTTP Archive Technology Report API (https://cdn.httparchive.org/v1/...)
for technologies a student portfolio might be built with. Usage: python3 fetch_techreport.py OUTDIR"""
import json, subprocess, sys, urllib.parse, os
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
TECHS = ["ALL","WordPress","Wix","Squarespace","Webflow","Next.js","GitHub Pages","Vercel","Netlify","Framer","Framer Sites","Shopify","Weebly","Jimdo","Gatsby","Astro","Hugo","Jekyll","React","Vue.js","Angular","Svelte","Nuxt.js","Google Sites","Notion","Ghost","Hexo","Docusaurus","VitePress","Eleventy","GoDaddy Website Builder","Adobe Portfolio","Readymag","Cargo","Strikingly","Blogger","Medium","Substack","Tilda","Elementor","Bootstrap","Tailwind CSS","jQuery","Vite","Remix","Firebase","Heroku","Render","Cloudflare","Cloudflare Pages","Carrd","Hashnode","Tiiny Host","Fly.io","Squarespace Commerce","Webnode","Duda","HubSpot CMS Hub","Joomla","Drupal","Gridsome","Pelican","Starlight","Nextra","React Router","Create React App","Docusaurus","Wix Code"]
def get(ep, tech, extra=""):
    q = urllib.parse.urlencode({"technology": tech})
    return subprocess.run(["curl","-s","-m","60",f"https://cdn.httparchive.org/v1/{ep}?{q}{extra}"],capture_output=True,text=True).stdout
for t in dict.fromkeys(TECHS):
    fn = t.replace(" ","_").replace("/","_")
    for ep, extra in [("cwv","&start=2020-01-01&end=latest"),("lighthouse","&start=2024-01-01&end=latest"),("audits","&start=2025-01-01&end=latest"),("adoption","&start=2024-01-01&end=latest"),("page-weight","&start=2024-01-01&end=latest")]:
        s = get(ep, t, extra)
        try: d = json.loads(s)
        except Exception: d = []
        if d: json.dump(d, open(f"{out}/{ep}__{fn}.json","w"))
    print(t, os.path.exists(f"{out}/cwv__{fn}.json"), flush=True)
