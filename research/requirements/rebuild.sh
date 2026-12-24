#!/usr/bin/env bash
# Redo what postings ask for, from today's open Stapply dataset: the numbers behind "What postings ask for" and each list's
# "counted <month>" line. Do it every few months. About 6 GB of disk and 30 to 40 minutes (the count step alone takes 7 to 10).
#
#   research/requirements/rebuild.sh [work-dir] [onet-dir]
#
# work-dir  where the dataset is cached (default ~/.cache/internship-data)
# onet-dir  the unzipped O*NET database CSVs, https://www.onetcenter.org/database.html (default <work-dir>/onet; skipped if missing)
#
# It is not a GitHub Action because the data is 4 GB. Afterwards run the tests, look at `git diff --stat site/reviewer`, and commit
# asked.js, hisshare.js, fields.js and onet.js; pushing to main deploys.
set -euo pipefail
cd "$(dirname "$0")/../.."
work="${1:-$HOME/.cache/internship-data}"
onet="${2:-$work/onet}"
mkdir -p "$work"

python3 research/requirements/collect.py titles "$work"      # every distinct title
node research/requirements/mine.mjs pick "$work"             # one posting per employer and title, sorted into roles
python3 research/requirements/collect.py text "$work"        # the text of the picked rows
node research/requirements/mine.mjs count "$work"            # writes site/reviewer/asked.js, with today's date
node research/requirements/mine.mjs his "$work"              # writes site/reviewer/hisshare.js
node research/requirements/fields.mjs                        # writes site/reviewer/fields.js: each field's job titles and skills, for judging relevance
if [ -d "$onet" ]; then
  node research/requirements/onet.mjs "$onet"                # writes site/reviewer/onet.js
  node research/requirements/verify.mjs "$onet" 25           # skills postings name that O*NET never mentions
else
  echo "no O*NET files at $onet, so onet.js is unchanged"
fi
node research/requirements/report.mjs                        # research/requirements/his-vs-postings.md
node tests/test_resume.mjs && node tests/test_reviewer.mjs
echo "done: $(grep -o 'BUILT = "[^"]*"' site/reviewer/asked.js)"
