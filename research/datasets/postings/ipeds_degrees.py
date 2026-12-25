"""IPEDS Completions 2022-23 (NCES, public domain): bachelor's degrees awarded in the US by field (first major + second major, all institutions reporting). Supply side: how many new graduates hold each major."""
import duckdb, os, json
W = os.path.expanduser("~/internships/work/datasets/postings/ipeds"); HERE = os.path.dirname(os.path.abspath(__file__))
con = duckdb.connect()
con.execute(f"CREATE TABLE c AS SELECT UNITID, CIPCODE, try_cast(MAJORNUM AS INT) MAJORNUM, try_cast(AWLEVEL AS INT) AWLEVEL, try_cast(CTOTALT AS INT) T FROM read_csv('{W}/C2023_a.csv', all_varchar=true, ignore_errors=true)")
tot = con.execute("select sum(T) from c where AWLEVEL=5 and CIPCODE<>'99' and MAJORNUM=1").fetchall()[0][0]
FIELDS = {"Computer and information sciences (CIP 11)": "CIPCODE LIKE '11.%'", "  Computer science (11.0701)": "CIPCODE='11.0701'", "Computer engineering (14.09)": "CIPCODE LIKE '14.09%'", "Electrical, electronics & communications eng. (14.10)": "CIPCODE LIKE '14.10%'",
          "Mechanical engineering (14.19)": "CIPCODE LIKE '14.19%'", "Aerospace engineering (14.02)": "CIPCODE LIKE '14.02%'", "Civil engineering (14.08)": "CIPCODE LIKE '14.08%'", "All engineering (CIP 14)": "CIPCODE LIKE '14.%'",
          "Mathematics and statistics (27)": "CIPCODE LIKE '27.%'", "Data science (30.70)": "CIPCODE LIKE '30.70%'", "Business (52)": "CIPCODE LIKE '52.%'", "  Finance (52.08)": "CIPCODE LIKE '52.08%'", "Visual and performing arts (50)": "CIPCODE LIKE '50.%'", "  Graphic design (50.04)": "CIPCODE LIKE '50.04%'", "Information science/studies (11.04)": "CIPCODE LIKE '11.04%'"}
md = [f"# IPEDS 2022-23 bachelor's degrees awarded (first major), all US institutions: {tot:,} total\n", "| Field | degrees | share of all bachelor's |", "|---|---|---|"]; out = {}
for k, cond in FIELDS.items():
    n = con.execute(f"select sum(T) from c where AWLEVEL=5 and MAJORNUM=1 and {cond}").fetchall()[0][0] or 0; out[k.strip()] = n; md.append(f"| {k} | {n:,} | {100*n/tot:.1f}% |")
json.dump({"total": tot, **out}, open(f"{HERE}/out/ipeds.json", "w")); open(f"{HERE}/out/ipeds.md", "w").write("\n".join(md) + "\n"); print("\n".join(md))
