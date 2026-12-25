"""ACS 2024 1-year PUMS (US Census Bureau, public domain): who actually holds the jobs. For SOC occupations behind the reviewer's roles, among employed people:
education level, field of bachelor's degree (FOD1P), and (for ages 21-29 = recent graduates) the same. Compare with the majors asked.js says postings name.
Population: all US workers in the occupation (not hires, not interns); field of degree is the first major of people with a bachelor's or higher."""
import duckdb, os, json, csv
W = os.path.expanduser("~/internships/work/datasets/postings/acs"); HERE = os.path.dirname(os.path.abspath(__file__))
SOC = {"software": ["151252"], "qa": ["151253"], "embedded/hardware": ["172061"], "electrical": ["172071", "172072"], "mechanical": ["172141"], "data scientist/ML": ["152051", "151221"], "analyst (OR+financial+systems)": ["152031", "132051", "151211"],
       "aerospace": ["172011"], "civil": ["172051"], "web & digital designer": ["151255"], "graphic designer": ["271024"], "financial manager/analyst": ["132051"], "database/data eng.": ["151243", "151242"]}
fod = {}
for r in csv.reader(open(f"{W}/PUMS_Data_Dictionary_2024.csv", encoding="utf-8-sig")):
    if len(r) >= 7 and r[0] == "VAL" and r[1] == "FOD1P": fod[r[4]] = r[6]
con = duckdb.connect(); con.execute("SET threads=8")
con.execute(f"""CREATE TABLE p AS SELECT SOCP, FOD1P, try_cast(SCHL AS INT) SCHL, try_cast(AGEP AS INT) AGEP, ESR, try_cast(PWGTP AS INT) PWGTP, CIT
  FROM read_csv(['{W}/psam_pusa.csv', '{W}/psam_pusb.csv'], header=true, all_varchar=true, sample_size=-1) WHERE ESR IN ('1','2','4','5')""")
print(con.execute("select count(*), sum(PWGTP) from p").fetchall())
md = ["# ACS 2024 1-year PUMS: employed people by occupation, education and field of degree\n", "Weights: PWGTP. `n` = unweighted sample records. Bachelor's+ = SCHL >= 21. Field of degree is only asked of bachelor's holders. 'Young' = age 21-29.\n"]
out = {}
sh = lambda k, n: f"{100*k/n:.0f}%" if n else "-"
for role, socs in SOC.items():
    q = "SOCP IN (" + ",".join(f"'{s}'" for s in socs) + ")"
    for label, cond in [("all ages", "1=1"), ("age 21-29", "AGEP BETWEEN 21 AND 29")]:
        r = con.execute(f"SELECT count(*), sum(PWGTP), sum(PWGTP) FILTER (SCHL>=21), sum(PWGTP) FILTER (SCHL=21), sum(PWGTP) FILTER (SCHL=22), sum(PWGTP) FILTER (SCHL>=23), sum(PWGTP) FILTER (SCHL<=19), sum(PWGTP) FILTER (SCHL>=21 AND FOD1P IS NOT NULL AND FOD1P<>'bbbb'), sum(PWGTP) FILTER (CIT='5') FROM p WHERE {q} AND {cond}").fetchall()[0]
        n, w, b, bo, mo, dr, hs, fw, nc = [x or 0 for x in r]
        if not n or not fw: continue
        top = con.execute(f"SELECT FOD1P, sum(PWGTP) w, count(*) c FROM p WHERE {q} AND {cond} AND SCHL>=21 AND FOD1P<>'bbbb' AND FOD1P IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 8").fetchall()
        cs = con.execute(f"SELECT sum(PWGTP) FILTER (FOD1P IN ('2100','2101','2102','2105','2106','2107')) FROM p WHERE {q} AND {cond} AND SCHL>=21 AND FOD1P<>'bbbb' AND FOD1P IS NOT NULL").fetchall()[0][0] or 0
        eng = con.execute(f"SELECT sum(PWGTP) FILTER (FOD1P LIKE '24%') FROM p WHERE {q} AND {cond} AND SCHL>=21 AND FOD1P<>'bbbb' AND FOD1P IS NOT NULL").fetchall()[0][0] or 0
        out[f"{role}|{label}"] = dict(n=n, weighted=w, bachelors_or_more=b / w, bachelors_only=bo / w, masters=mo / w, doctorate_or_professional=dr / w, no_degree_or_some_college=hs / w, noncitizen=nc / w if nc else 0, field_top=[(fod.get(c, c), x / fw, cnt) for c, x, cnt in top], computing_fields=cs / fw, engineering_fields=eng / fw)
        md.append(f"\n## {role} (SOC {', '.join(socs)}), {label}: n={n:,} records ~ {w:,.0f} workers\n- Bachelor's only {sh(bo, w)}, master's {sh(mo, w)}, doctorate/professional {sh(dr, w)}; bachelor's or more {sh(b, w)}; less than a bachelor's {sh(hs, w)}; non-citizen {sh(nc or 0, w)}\n- Field of first degree among bachelor's+ holders (n with field={fw and round(fw):,} weighted): " + "; ".join(f"{fod.get(c, c)} {100*x/fw:.0f}% (n={cnt})" for c, x, cnt in top) + f"\n- All computing fields (2100-2107) {100*cs/fw:.0f}%; any engineering field (24xx) {100*eng/fw:.0f}%")
json.dump(out, open(f"{HERE}/out/acs_majors.json", "w"), indent=1); open(f"{HERE}/out/acs_majors.md", "w").write("\n".join(md) + "\n"); print("\n".join(md)[:5500])
