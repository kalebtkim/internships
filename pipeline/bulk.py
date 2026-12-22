"""Daily pull: every internship in the CC0 Stapply job dataset, across all of its sources.

DuckDB reads the remote Parquet files column by column, so only internship rows leave the server.
Writes raw rows to work/bulk.jsonl.gz.
"""

import concurrent.futures as cf
import gzip
import json
import sys
import time
import urllib.request

import duckdb

MANIFEST = "https://storage.stapply.ai/jobs/v1/manifest.json"
WANT = ["global_id", "title", "company", "ats_type", "location", "country_iso", "is_remote", "salary_min", "salary_max", "salary_currency", "salary_period", "salary_summary",
        "employment_type", "engagement_type", "department", "description", "posted_at", "url", "apply_url", "application_deadline", "workplace_type", "fetched_at", "is_stale"]
# Very large public registries: read titles only, their descriptions are gigabytes
NO_TEXT = {"eures", "bundesagentur"}
TITLE = (r"(?i)\b(interns?|internships?|co-?ops?|co op|summer (analyst|associate|scholar|fellow)|student (engineer|researcher|trainee)|externs?|externships?|industrial placement|placement (year|student)|"
         r"working student|werkstudent\w*|(pflicht)?praktik(um|ant\w*)|stagiaire|est[aá]gi[oa]\w*|becari[oa]|pasant[ií]a|tirocin\w+|praktykant\w*)\b|^stage\b|实习|インターン|인턴")


def read_source(name, info):
    con = duckdb.connect()
    con.execute("INSTALL httpfs; LOAD httpfs; SET enable_progress_bar=false; SET threads=4; SET http_retries=6; SET http_timeout=120")
    have = set(info["columns"]) | {"is_stale"}
    cols = [c if c in have and not (c == "description" and name in NO_TEXT) else f"NULL AS {c}" for c in WANT]
    flagged = " OR ".join(c for c in ["employment_type = 'INTERN'" if "employment_type" in have else "", "engagement_type = 'internship'" if "engagement_type" in have else ""] if c)
    sql = f"SELECT {', '.join(cols)} FROM read_parquet(?) WHERE (regexp_matches(title, ?){' OR ' + flagged if flagged else ''})"
    for attempt in range(4):
        try:
            cur = con.execute(sql, [info["parquet"], TITLE])
            names = [d[0] for d in cur.description]
            return [dict(zip(names, r)) for r in cur.fetchall()]
        except duckdb.Error as e:
            if attempt == 3:
                raise
            print(f"  retry {name}: {str(e)[:120]}", file=sys.stderr)
            time.sleep(5 * (attempt + 1))


def main(out):
    req = urllib.request.Request(MANIFEST, headers={"User-Agent": "internship-index"})
    manifest = json.load(urllib.request.urlopen(req, timeout=60))
    sources = {k: v for k, v in manifest["by_ats"].items() if v.get("parquet") and v.get("rows")}
    print(f"{len(sources)} sources, snapshot {manifest['generated_at']}")
    total, failed = 0, []
    with gzip.open(out, "wt", encoding="utf8", compresslevel=4) as f, cf.ThreadPoolExecutor(6) as ex:
        jobs = {ex.submit(read_source, k, v): k for k, v in sorted(sources.items(), key=lambda kv: -kv[1]["rows"])}
        for fut in cf.as_completed(jobs):
            name = jobs[fut]
            try:
                rows = fut.result()
            except Exception as e:  # one broken source must not cost the other hundred
                failed.append(name)
                print(f"  FAILED {name}: {str(e)[:160]}", file=sys.stderr)
                continue
            for r in rows:
                f.write(json.dumps(r, default=str, ensure_ascii=False) + "\n")
            total += len(rows)
            print(f"  {name}: {len(rows)}")
    print(f"total {total}, failed {failed}")
    if len(failed) > len(sources) / 4:
        sys.exit("too many sources failed")


if __name__ == "__main__":
    main(sys.argv[1])
