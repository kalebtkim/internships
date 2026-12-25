"""Normalise each open posting corpus to prep/<name>.jsonl with {co, t, intern, d}, using the same
title cleaning, intern test and 'longest text wins per employer+title' dedupe as research/requirements/collect.py.
Usage: python prep.py <corpus>...   (corpora: li2023 li2024 li2026 djinni)"""
import duckdb, sys, os
W = os.path.expanduser("~/internships/work/datasets/postings")
HF = f"{W}/hf"
INTERN = r"(?i)\b(interns?|internships?|co-?ops?|co op|summer (analyst|associate|scholar|fellow)|student (engineer|researcher|trainee)|externs?|externships?)\b"
STATES = "A[LKZR]|C[AOT]|DE|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY]|DC"
US = rf"regexp_matches(coalesce({{loc}}, ''), '(United States|USA|\bUS\b|, ({STATES})\b)')"
Z = "Zenodo-ML_AI-Era-Software-Engineering-Job-Postings-2024-2026-LLM-Labels__scraped_postings.parquet"

SRC = {
  # LinkedIn, Aug-Nov 2023 (subset of the Kaggle 'arshkon' dump); 33k postings
  "li2023": f"SELECT cast(company_id AS varchar) co, title, description d, (formatted_work_type='Internship') k FROM '{HF}/xanderios_jobs.parquet' WHERE {US.format(loc='location')}",
  # LinkedIn, 19 Mar-18 Apr 2026, role-query scrape (363k)
  "li2026": f"SELECT company co, title, regexp_replace(description, '\\\\([^a-zA-Z0-9\\s])', '\\1', 'g') d, (job_level='internship') k FROM '{HF}/{Z}' WHERE {US.format(loc='location')}",
  # LinkedIn, Dec 2023-Jan 2024, the full Kaggle 'arshkon' dump (123,849) as mirrored by jmparejaz; one text field per posting, parsed here
  "li2024": f"""SELECT regexp_extract(t, 'Company_Name: (.*?)\\n\\nTitle:', 1) co, regexp_extract(t, 'Title: (.*?)\\n\\nDescription:', 1) title, regexp_extract(t, '(?s)Description: (.*)\\n\\nMax_Salary:', 1) d, false k
    FROM (SELECT linkedin_jobpost t FROM '{HF}/mintic_linkedin.parquet') WHERE {US.format(loc="regexp_extract(t, 'Location: (.*?)\\n', 1)")}""",
  # techmap "International Job Postings, September 2021" (Kaggle, CC BY-NC-ND), as filtered by 2024-mcm-everitt-ryan; US rows: Dice, CareerBuilder, AARP, Monster, ITJobsList ...
  "tm2021": f"SELECT companyName co, position_name title, job_posting d, false k FROM read_parquet('{HF}/everitt_*.parquet') WHERE country = 'US' AND position_name IS NOT NULL",
  # LinkedIn Jan 2024 AI/data-science subset (everyinfra/linkedin-ai-data-jobs-skills-2026, Apache-2.0): 12k postings with full job summary text; same scrape family as li2024skills
  "li2024ai": f"SELECT company co, job_title title, job_summary d, false k FROM '{HF}/everyinfra_job_postings.parquet' JOIN '{HF}/everyinfra_job_summary.parquet' USING (job_link) WHERE search_country = 'United States'",
  # Djinni/dev.ua (Ukraine), IT roles, 2020-2024; non-US
  "djinni": f"SELECT \"Company Name\" co, \"Position\" title, \"Long Description\" d, false k FROM '{HF}/lang-uk_recruitment-dataset-job-descriptions-english__train-00000-of-00001.parquet' WHERE \"Long Description_lang\"='en'",
}
def run(name, q):
    con = duckdb.connect()
    out = f"{W}/prep/{name}.jsonl"
    con.execute(rf"""CREATE TABLE p AS SELECT lower(regexp_replace(coalesce(co,''), '[^A-Za-z0-9]', '', 'g')) co, title,
        trim(regexp_replace(regexp_replace(lower(title), '[^a-z0-9+#/&]+', ' ', 'g'), '\b\d{{3,}}\b', '', 'g')) t,
        (regexp_matches(title, '{INTERN}') OR coalesce(k, false)) AND NOT regexp_matches(title, '(?i)\b(internal|internist)') intern, d
        FROM ({q}) WHERE d IS NOT NULL AND length(d) > 300 AND title IS NOT NULL""")
    con.execute(f"COPY (SELECT co, t, bool_or(intern) intern, arg_max(d, length(d)) d FROM p GROUP BY co, t ORDER BY hash(co || t)) TO '{out}' (FORMAT json)")
    print(name, con.execute("select count(*), count(distinct co), count(*) filter (intern) from p").fetchall(), con.execute(f"select count(*) from read_json('{out}')").fetchall())
if __name__ == "__main__":
    for n in sys.argv[1:]: run(n, SRC[n])
