"""LinkedIn Jan 2024 (HF pwrpff/linkedin-jobs-skills-2024, 1.29M postings with an extracted skill list) -> prep/li2024skills.jsonl; d = skill list.
US only, same title cleaning/dedupe as prep.py. Run match.mjs with RAW=1 on it."""
import duckdb, os
W = os.path.expanduser("~/internships/work/datasets/postings"); HF = f"{W}/hf"
INTERN = r"(?i)\b(interns?|internships?|co-?ops?|co op|summer (analyst|associate|scholar|fellow)|student (engineer|researcher|trainee)|externs?|externships?)\b"
con = duckdb.connect()
con.execute(rf"""CREATE TABLE p AS SELECT lower(regexp_replace(coalesce(company,''), '[^A-Za-z0-9]', '', 'g')) co,
  trim(regexp_replace(regexp_replace(lower(job_title), '[^a-z0-9+#/&]+', ' ', 'g'), '\b\d{{3,}}\b', '', 'g')) t,
  (regexp_matches(job_title, '{INTERN}') AND NOT regexp_matches(job_title, '(?i)\b(internal|internist)')) intern, s.job_skills d
  FROM '{HF}/pwrpff_linkedin-jobs-skills-2024__linkedin_job_postings.parquet' j JOIN '{HF}/pwrpff_linkedin-jobs-skills-2024__job_skills.parquet' s USING (job_link)
  WHERE search_country = 'United States' AND s.job_skills IS NOT NULL AND job_title IS NOT NULL""")
con.execute(f"COPY (SELECT co, t, bool_or(intern) intern, arg_max(d, length(d)) d FROM p GROUP BY co, t ORDER BY hash(co || t)) TO '{W}/prep/li2024skills.jsonl' (FORMAT json)")
print(con.execute("select count(*) from p").fetchall(), con.execute(f"select count(*) from read_json('{W}/prep/li2024skills.jsonl')").fetchall())
