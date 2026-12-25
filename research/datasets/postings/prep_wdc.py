"""Web Data Commons schema.org JobPosting tables (Common Crawl, September 2020): all hosts -> prep/wdc2020.jsonl
Keeps English-language postings (stopword ratio heuristic), HTML stripped, same dedupe/intern rules as prep.py."""
import duckdb, os
W = os.path.expanduser("~/internships/work/datasets/postings")
INTERN = r"(?i)\b(interns?|internships?|co-?ops?|co op|summer (analyst|associate|scholar|fellow)|student (engineer|researcher|trainee)|externs?|externships?)\b"
con = duckdb.connect()
con.execute("SET memory_limit='6GB'; SET threads=6; SET preserve_insertion_order=false")
con.execute(f"""CREATE TABLE raw AS SELECT filename, title::VARCHAR title, description::VARCHAR d, hiringorganization::VARCHAR org, educationrequirements::VARCHAR edu
  FROM read_json('{W}/wdc/x/*/*.json.gz', format='newline_delimited', columns={{title:'VARCHAR', description:'VARCHAR', hiringorganization:'VARCHAR', educationrequirements:'VARCHAR'}}, filename=true, ignore_errors=true, maximum_object_size=33554432)
  WHERE title IS NOT NULL AND description IS NOT NULL""")
print(con.execute("select count(*) from raw").fetchall())
con.execute(r"""CREATE TABLE p AS SELECT regexp_extract(filename, 'JobPosting_(.*)_September2020', 1) host, title,
   lower(regexp_replace(coalesce(regexp_extract(org, 'name.: .([^"'']+)', 1), regexp_extract(filename, 'JobPosting_(.*)_September2020', 1)), '[^A-Za-z0-9]', '', 'g')) co,
   regexp_replace(regexp_replace(regexp_replace(d, '<(?:p|div|li|ul|ol|br|h\d|tr)[^>]*>', E'\n', 'gi'), '<[^>]{1,400}>', ' ', 'g'), '&nbsp;|&#160;', ' ', 'g') d FROM raw""")
con.execute(r"""CREATE TABLE q AS SELECT host, co, title, d,
   (length(d) - length(regexp_replace(lower(d), '\b(the|and|with|for|you|our|will)\b', '', 'g'))) / greatest(length(d), 1)::DOUBLE AS stop FROM p WHERE length(d) > 300""")
con.execute(f"""CREATE TABLE e AS SELECT co, title, d, host FROM q WHERE stop > 0.06""")
print("english-ish", con.execute("select count(*), count(distinct host), count(distinct co) from e").fetchall())
con.execute(rf"""COPY (SELECT co, t, bool_or(intern) intern, arg_max(d, length(d)) d FROM (SELECT co, trim(regexp_replace(regexp_replace(lower(title), '[^a-z0-9+#/&]+', ' ', 'g'), '\b\d{{3,}}\b', '', 'g')) t,
   (regexp_matches(title, '{INTERN}') AND NOT regexp_matches(title, '(?i)\b(internal|internist)')) intern, d FROM e) GROUP BY co, t ORDER BY hash(co || t)) TO '{W}/prep/wdc2020.jsonl' (FORMAT json)""")
print(con.execute(f"select count(*) from read_json('{W}/prep/wdc2020.jsonl')").fetchall())
