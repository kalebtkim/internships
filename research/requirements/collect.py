"""Download the open Stapply job dataset (CC0) and keep one US posting per employer and title.

    python research/requirements/collect.py titles   work/requirements   every distinct title -> titles.tsv
    python research/requirements/collect.py text     work/requirements   the text of the rows mine.mjs picked -> text/*.jsonl

Needs duckdb, about 6 GB of disk and 10 minutes. The two European registries are left out: neither has US jobs.
"""

import concurrent.futures as cf
import json
import pathlib
import shutil
import sys
import urllib.request

import duckdb

MANIFEST = "https://storage.stapply.ai/jobs/v1/manifest.json"
SKIP = {"eures", "bundesagentur", "arbetsformedlingen"}
STATES = "A[LKZR]|C[AOT]|DE|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY]|DC"
IN_US = rf"(country_iso = 'US' OR (country_iso IS NULL AND regexp_matches(coalesce(location, ''), '(United States|USA|\bUS\b|, ({STATES})\b)')))"
INTERN = r"(?i)\b(interns?|internships?|co-?ops?|co op|summer (analyst|associate|scholar|fellow)|student (engineer|researcher|trainee)|externs?|externships?)\b"


def fetch(url, path=None):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "internship-index"}), timeout=180) as r:
        if not path:
            return json.load(r)
        with open(path, "wb") as f:
            shutil.copyfileobj(r, f, 1 << 20)


def titles(work, con):
    (work / "raw").mkdir(parents=True, exist_ok=True)
    (work / "us").mkdir(exist_ok=True)
    sources = {k: v for k, v in fetch(MANIFEST)["by_ats"].items() if v.get("parquet") and v.get("rows") and k not in SKIP}

    def download(item):
        name, info = item
        path = work / "raw" / f"{name}.parquet"
        if not path.exists() or path.stat().st_size != info.get("parquet_size_bytes"):
            fetch(info["parquet"], path)

    with cf.ThreadPoolExecutor(5) as pool:
        list(pool.map(download, sources.items()))
    for name in sources:
        path = work / "raw" / f"{name}.parquet"
        have = {r[0] for r in con.execute(f"DESCRIBE SELECT * FROM '{path}'").fetchall()}
        if "description" not in have:
            continue
        kind = "CAST(employment_type AS VARCHAR)" if "employment_type" in have else "NULL::VARCHAR"
        con.execute(f"""COPY (SELECT '{name}' AS src, title, company, {kind} AS kind, description FROM '{path}'
            WHERE {IN_US if 'country_iso' in have else 'TRUE'} AND length(description) > 300 AND title IS NOT NULL AND company IS NOT NULL)
            TO '{work}/us/{name}.parquet' (FORMAT parquet, COMPRESSION zstd)""")
    con.execute(rf"""CREATE OR REPLACE TABLE posting AS
        SELECT lower(regexp_replace(company, '[^A-Za-z0-9]', '', 'g')) AS co, src, file_row_number AS r, length(description) AS len,
            trim(regexp_replace(regexp_replace(lower(title), '[^a-z0-9+#/&]+', ' ', 'g'), '\b\d{{3,}}\b', '', 'g')) AS t,
            (regexp_matches(title, '{INTERN}') OR coalesce(kind = 'INTERN', false)) AND NOT regexp_matches(title, '(?i)\b(internal|internist)') AS intern
        FROM read_parquet('{work}/us/*.parquet', file_row_number = true)""")
    # The longest text of a repeated posting is the most complete one.
    con.execute(f"""COPY (SELECT co, t, bool_or(intern) AS intern, arg_max(src, len) AS src, arg_max(r, len) AS r FROM posting GROUP BY co, t ORDER BY hash(co || t))
        TO '{work}/titles.tsv' (HEADER false, DELIMITER '\t')""")
    print(con.execute("SELECT count(*) AS postings, count(DISTINCT co || t) AS kept, count(DISTINCT co) AS employers FROM posting").fetchall())


def text(work, con):
    out = work / "text"
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir()
    con.execute(f"CREATE TEMP TABLE pick AS SELECT * FROM read_csv('{work}/picked.tsv', delim='\t', header=false, columns={{'src': 'VARCHAR', 'r': 'BIGINT', 'id': 'BIGINT'}})")
    for (name,) in con.execute("SELECT DISTINCT src FROM pick ORDER BY 1").fetchall():
        con.execute(f"""COPY (SELECT id, description AS d FROM read_parquet('{work}/us/{name}.parquet', file_row_number = true) f
            JOIN pick ON pick.src = '{name}' AND pick.r = f.file_row_number) TO '{out}/{name}.jsonl' (FORMAT json)""")


if __name__ == "__main__":
    step, work = sys.argv[1], pathlib.Path(sys.argv[2]).resolve()
    work.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect(str(work / "postings.db"))
    con.execute(f"SET memory_limit = '9GB'; SET preserve_insertion_order = false; SET temp_directory = '{work}/tmp'")
    {"titles": titles, "text": text}[step](work, con)
