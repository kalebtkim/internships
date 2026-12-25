# Real resumes

Scripts that score a folder of resume PDFs with the reviewer, to check and set its cutoffs. The PDFs are other people's resumes: keep them out of this repository (nothing here reads or writes names; `stats.mjs` prints only aggregates).

```
node research/resumes/bench.mjs DIR [seconds] > scores.jsonl   # one JSON line per resume: field, quality, and Fit/Requirements/Relevance for 17 roles
node research/resumes/stats.mjs scores.jsonl                   # aggregates
node research/resumes/tune.mjs DIR                             # AUC of Relevance (skills only) for own field vs other fields, over a grid of cutoffs
node research/resumes/calibrate.mjs scores.jsonl               # writes site/reviewer/calibration.js; run bench and this twice after changing the scoring
```

Sources used: `d4rk3r/resumes-raw-pdf` on Hugging Face (MIT, 1940 PDFs; a random 1,257 of those under 400 KB), `SudhakarKuma/IITB-Campus-Placement-Resumes` and `justinabrahms/junior-dev-resumes` on GitHub (no licence stated; read locally only, not redistributed).

Checking the scores against one person's ratings (no outcomes needed; the ratings are judgement, not results):

```
node research/resumes/rate.mjs DIR /tmp/ratings.json   # rate each PDF 1-5 in the browser, blind to the scores; keys 1-5, S skip, B back
node research/resumes/agree.mjs scores.jsonl /tmp/ratings.json   # Spearman with a 95% interval for quality and layout checks, and the biggest disagreements
```
