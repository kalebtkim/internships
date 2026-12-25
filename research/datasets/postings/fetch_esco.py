"""ESCO (European Commission, CC BY 4.0) public web API, no key: for focus occupations, the essential and optional skills experts attach to the occupation.
(The bulk CSV download requires an e-mail address, so it was not used.) Writes work/datasets/postings/esco/esco_focus.json and out/esco_focus.md."""
import json, os, urllib.parse, urllib.request, time
D = os.path.expanduser("~/internships/work/datasets/postings/esco"); HERE = os.path.dirname(os.path.abspath(__file__))
Q = {"software": "software developer", "embedded": "embedded systems software developer", "electrical": "electrical engineer", "electronics": "electronics engineer", "mechanical": "mechanical engineer",
     "ml": "data scientist", "analyst": "data analyst", "dataeng": "database developer", "robotics": "robotics engineer", "aero": "aerospace engineer", "civil": "civil engineer", "ai": "artificial intelligence engineer",
     "web": "web developer", "devops": "ICT system administrator", "security": "ICT security engineer", "hardware": "computer hardware engineer", "financial": "financial analyst", "product": "product manager ICT", "ux": "user experience analyst"}
def get(u):
    for t in range(4):
        try:
            with urllib.request.urlopen(u, timeout=60) as r: return json.load(r)
        except Exception: time.sleep(3 * (t + 1))
    return None
out = {}
for role, q in Q.items():
    s = get("https://ec.europa.eu/esco/api/search?" + urllib.parse.urlencode({"text": q, "type": "occupation", "language": "en", "limit": 10}))
    if not s: print("search failed", role); continue
    res = s["_embedded"]["results"]; hit = next((x for x in res if x["title"].lower() == q.lower()), res[0])
    o = get("https://ec.europa.eu/esco/api/resource/occupation?" + urllib.parse.urlencode({"uri": hit["uri"], "language": "en"}))
    if not o: print("resource failed", role, hit["uri"]); continue
    L = o["_links"]
    out[role] = {"query": q, "occupation": o["title"], "uri": hit["uri"], "essential": [x["title"] for x in L.get("hasEssentialSkill", [])], "optional": [x["title"] for x in L.get("hasOptionalSkill", [])]}
    time.sleep(0.3)
json.dump(out, open(f"{D}/esco_focus.json", "w"), indent=1)
md = ["# ESCO occupation-skill links for focus roles (ESCO API, v1.2.x)\n"]
for r, v in out.items(): md.append(f"- **{r}** -> {v['occupation']}: {len(v['essential'])} essential, {len(v['optional'])} optional skills. Essential (first 12): " + "; ".join(v["essential"][:12]))
open(f"{HERE}/out/esco_focus.md", "w").write("\n".join(md) + "\n"); print("\n".join(md))
