#!/usr/bin/env bash
# Puts out/ on the "data" release. Stamped files go up first and meta.json, which points at them, last,
# so a reader never sees a list whose files are missing. The two builds before this one are kept.
set -euo pipefail
cd "$(dirname "$0")/.."
repo="${GITHUB_REPOSITORY:-kalebtkim/internships}"

gh release view data -R "$repo" >/dev/null 2>&1 ||
  gh release create data -R "$repo" --title "Listings" --notes "The site's data, replaced on every refresh." --latest=false

gh release upload data -R "$repo" --clobber $(ls out/* | grep -v 'out/meta.json')
gh release upload data -R "$repo" --clobber out/meta.json

stamps=$(gh release view data -R "$repo" --json assets --jq '.assets[].name' | grep -oP '^us-\K[0-9a-f]+(?=\.json$)' | sort -r | tail -n +4)
for s in $stamps; do
  for f in "us-$s.json" "intl-$s.json" "us-details-$s.jsonl" "intl-details-$s.jsonl"; do
    gh release delete-asset data "$f" -R "$repo" --yes || true
  done
done
