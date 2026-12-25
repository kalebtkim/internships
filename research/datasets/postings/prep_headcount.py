"""HeadcountLabs/internships (ODbL, 150,057 internship/co-op postings from employers' own hiring systems, snapshot 2026-10-19; no description text).
US only, title cleaned as collect.py does; d is a placeholder so match.mjs yields role counts (n, employers) under the same caps. -> prep/headcount.jsonl"""
import duckdb, os
W = os.path.expanduser("~/internships/work/datasets/postings")
con = duckdb.connect()
con.execute(rf"""COPY (SELECT co, t, true intern, 'x' d FROM (SELECT DISTINCT lower(regexp_replace(coalesce(employer_name,''), '[^A-Za-z0-9]', '', 'g')) co,
  trim(regexp_replace(regexp_replace(lower(title), '[^a-z0-9+#/&]+', ' ', 'g'), '\b\d{{3,}}\b', '', 'g')) t
  FROM '{W}/hf/HeadcountLabs_internships__part-0.parquet' WHERE location_country = 'US' AND title IS NOT NULL) ORDER BY hash(co || t)) TO '{W}/prep/headcount.jsonl' (FORMAT json)""")
print(con.execute(f"select count(*), count(distinct co) from read_json('{W}/prep/headcount.jsonl')").fetchall())
