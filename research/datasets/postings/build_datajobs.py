"""lukebarousse/data_jobs (Google Jobs aggregator, calendar 2023, 785,741 postings, 'job_skills' = vocabulary-matched skill list)
-> out/datajobs.table.json in compare.py's format. US postings only. Share = postings naming the skill / all postings of the group
(postings with no extracted skill stay in the denominator; 'with_skill_n' is also stored)."""
import duckdb, json, os
W = os.path.expanduser("~/internships/work/datasets/postings"); OUT = os.path.dirname(os.path.abspath(__file__)) + "/out"
names = json.load(open(f"{OUT}/li2023.json"))["names"][:json.load(open(f"{OUT}/li2023.json"))["skills"]]
low = {n.lower(): n for n in names}
alias = {"gcp": "Google Cloud", "node.js": "Node.js", "nodejs": "Node.js", "react.js": "React", "scikit-learn": None, "golang": "Go", "c": "C", "bash": None, "postgresql": "PostgreSQL", "postgres": "PostgreSQL",
         "kubernetes": "Kubernetes", "powerbi": "Power BI", "power bi": "Power BI", "spark": "Spark", "pyspark": "Spark", "sql server": None}
def canon(s):
    s = s.strip().lower()
    return alias[s] if s in alias else low.get(s)
con = duckdb.connect()
con.execute(f"CREATE TABLE dj AS SELECT * FROM read_csv('{W}/hf/lukebarousse_data_jobs__data_jobs.csv', sample_size=-1) WHERE job_country='United States'")
G = {"Data Analyst": "analyst", "Data Engineer": "dataeng", "Senior Data Engineer": "dataeng", "Data Scientist": "scientist", "Senior Data Scientist": "scientist", "Machine Learning Engineer": "ml", "Software Engineer": "software", "Senior Data Analyst": "analyst"}
roles = {}
for title, sched, nodeg, skills in con.execute("select job_title_short, job_schedule_type, job_no_degree_mention, job_skills from dj").fetchall():
    if title not in G: continue
    lv = "intern" if sched and "Internship" in sched else "job"
    r = roles.setdefault(f"{lv}:{G[title]}", {"n": 0, "with_skill_n": 0, "degree_named": 0, "k": {}, "deg": {}})
    r["n"] += 1; r["degree_named"] += (nodeg is False)
    if skills:
        r["with_skill_n"] += 1
        for s in set(filter(None, (canon(x.strip(" '")) for x in skills.strip("[]").split(", ")))): r["k"][s] = r["k"].get(s, 0) + 1
json.dump({"corpus": "datajobs2023", "desc": "lukebarousse/data_jobs US postings 2023, Google Jobs; skill list from a ~250-term vocabulary", "roles": roles}, open(f"{OUT}/datajobs2023.table.json", "w"))
for k, v in sorted(roles.items()): print(k, v["n"], v["with_skill_n"], round(100 * v["degree_named"] / v["n"]), {s: round(100 * c / v["n"]) for s, c in sorted(v["k"].items(), key=lambda x: -x[1])[:6]})
