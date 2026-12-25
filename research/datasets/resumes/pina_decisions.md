# Pina 2023: what recruiters' gaze says about the move-to-next decision

- rows 2043; recruiters 196; resumes 30; MoveToNext rate 61.5% (Wilson 95% [59.4, 63.6]; ignores clustering by recruiter)
- per-recruiter approval rate: mean 61.7%, sd 23.2pp, range 0-100%; per-resume approval rate: mean 61.6%, sd 5.6pp, range 53-73%
- time on resume (s): median 19.8, mean 23.1, p10-p90 5.7-43.4; moved-on median 21.4s vs rejected 17.0s
- do the 30 resumes differ in approval? chi-square homogeneity across resumes: chi2=26.7, df=29, p=0.588; observed sd of per-resume rate 5.6pp vs 5.9pp expected from sampling noise alone
- permutation (shuffle decisions within recruiter, 2000x): p(between-resume variance >= observed) = 0.492

Share of dwell time by section, moved-on vs not (mean of per-row shares):

| section | moved on | not moved on | diff (pp) |
|---|---|---|---|
| Intro | 0.9% | 1.0% | -0.2 |
| Address | 2.3% | 3.5% | -1.2 |
| Education | 13.3% | 17.5% | -4.1 |
| Experience | 48.8% | 46.8% | +2.0 |
| Projects | 16.5% | 16.1% | +0.4 |
| Membership | 4.9% | 4.9% | -0.0 |
| Skills | 4.1% | 4.3% | -0.2 |
| Outside | 9.2% | 5.9% | +3.3 |

Logit of MoveToNext on log(time), share of dwell outside the resume content, and dwell shares (SE clustered by recruiter). OR per +1.0 (=100pp) of share is huge; shown per +10pp:

| term | OR | 95% CI |
|---|---|---|
| lt (per log-unit) | 2.04 | [1.65, 2.51] |
| out_share (per +10pp) | 1.79 | [1.26, 2.54] |
| sh_Education (per +10pp) | 0.97 | [0.79, 1.19] |
| sh_Experience (per +10pp) | 1.07 | [0.90, 1.26] |
| sh_Projects (per +10pp) | 1.01 | [0.84, 1.22] |
| sh_Skills (per +10pp) | 1.03 | [0.81, 1.31] |