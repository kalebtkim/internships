#!/usr/bin/env bash
# Re-download everything this slice used. Data goes to ~/internships/work/datasets/portfolio (git-ignored). Python deps: openpyxl, pypdf in a venv.
set -u
W=~/internships/work/datasets/portfolio; H=$(dirname "$(readlink -f "$0")"); mkdir -p $W/{ha,almanac/sheets,cwvtech,webaim,innovation_graph,stackoverflow,lists,papers,reports}
# 1. HTTP Archive report timeseries (gzip JSON; metric list from the site's own config)
curl -s https://raw.githubusercontent.com/HTTPArchive/httparchive.org/main/config/reports.json > $W/reports.json
for m in $(python3 -c "import json;print(' '.join(json.load(open('$W/reports.json'))['_metrics']))"); do curl -s --compressed -o $W/ha/$m.json https://cdn.httparchive.org/reports/$m.json; done
grep -l "File not found" $W/ha/*.json | xargs -r rm -f
# 2. Web Almanac 2024/2025 results workbooks (public Google Sheets exported as xlsx) -> CSV
for p in 2025-accessibility:13sY_wmYODArxo-hH5cSuRAbvtLdGI3x5Xc9qUyqP8as 2025-seo:1MoWoxogYWH6fv5r485EttvVgJuw7dMzzcot66X3MWu4 2025-performance:1KJQznDT9tL2IYCbYIcWas2k9OG1rK4pkk9U1qOLgBM0 2024-accessibility:1btB1r9QpdgTyToPhn7glcGAdMFs7eq4UcQSVIHBqiYQ 2024-seo:1lAQKcOF7l6xz9v7yvnI9I1F8yiSqcz3Xx6u-5ady1DQ 2024-performance:15038wEIoqY53Y_kR8U6QWM-PBO31ZySQGi147ABTNBc; do
  curl -sL -o $W/almanac/sheets/${p%%:*}.xlsx "https://docs.google.com/spreadsheets/d/${p##*:}/export?format=xlsx"; python3 "$H/xlsx_to_csv.py" $W/almanac/sheets/${p%%:*}.xlsx; done
for y in 2025 2024 2022; do for c in seo accessibility performance; do curl -s -o $W/almanac/$y-$c.md https://raw.githubusercontent.com/HTTPArchive/almanac.httparchive.org/main/src/content/en/$y/$c.md; done; done
# 3. Technology Report API (per-technology CWV etc.)
python3 "$H/fetch_techreport.py" $W/cwvtech
# 4. WebAIM Million
for y in "" 2024 2023 2022 2021 2020 2019; do curl -sL -o $W/webaim/million${y:-_latest}.html https://webaim.org/projects/million/$y; done
# 5. GitHub Innovation Graph
for f in git_pushes developers organizations repositories languages licenses topics economy_collaborators; do curl -sL -o $W/innovation_graph/$f.csv https://raw.githubusercontent.com/github/innovationgraph/main/data/$f.csv; done
# 6. Stack Overflow survey schemas + 2017 responses (Hugging Face mirror yeper/stack-overflow-developer-survey)
for y in 2016 2017 2018 2019 2020 2021 2022 2023 2024 2025; do curl -sL -o $W/stackoverflow/schema_$y.csv https://huggingface.co/datasets/yeper/stack-overflow-developer-survey/resolve/main/schema_$y.csv; done
curl -sL -o $W/stackoverflow/survey_2017.csv https://huggingface.co/datasets/yeper/stack-overflow-developer-survey/resolve/main/survey_2017.csv
# 7. Portfolio list (inventory only; no listed site is requested)
curl -sL -o $W/lists/developer-portfolios.md https://raw.githubusercontent.com/emmabostian/developer-portfolios/master/README.md
