## benroshan campus placement: n=215, placed 68.8% [62.4, 74.7] (n=215)

| group | placed rate (95% CI) |
|---|---|
| work experience: yes | 86.5% [76.9, 92.5] (n=74) |
| work experience: no | 59.6% [51.3, 67.3] (n=141) |
| degree % >= 65 | 85.6% [78.6, 90.6] (n=132) |
| degree % < 65 | 42.2% [32.1, 52.9] (n=83) |
| MBA % >= 62 | 72.2% [63.1, 79.8] (n=108) |
| MBA % < 62 | 65.4% [56.0, 73.8] (n=107) |
| employability-test % >= 75 | 74.2% [64.2, 82.1] (n=89) |
| employability-test % < 75 | 65.1% [56.4, 72.8] (n=126) |

Logit odds ratios (per unit; workex per yes):

| term | OR | 95% CI |
|---|---|---|
| workex_yes | 9.63 | [2.72, 34.17] |
| degree_p | 1.16 | [1.06, 1.28] |
| mba_p | 0.80 | [0.72, 0.88] |
| etest_p | 0.99 | [0.95, 1.03] |
| ssc_p | 1.21 | [1.13, 1.31] |
| hsc_p | 1.13 | [1.05, 1.21] |

## tejashvi14 engineering placements: n=2966, placed 55.3% [53.5, 57.0] (n=2966)

| group | placed rate (95% CI) |
|---|---|
| internships = 0 | 49.1% [46.5, 51.8] (n=1331) |
| internships = 1 | 53.6% [50.9, 56.4] (n=1234) |
| internships = 2 | 80.6% [76.1, 84.4] (n=350) |
| internships = 3 | 80.4% [67.5, 89.0] (n=51) |
| CGPA >= 8 | 100.0% [99.6, 100.0] (n=1080) |
| CGPA 7 | 29.5% [26.7, 32.5] (n=956) |
| CGPA <= 6 | 29.8% [26.9, 32.8] (n=930) |
| history of backlogs | 53.0% [48.9, 57.0] (n=570) |
| no backlogs | 55.8% [53.8, 57.8] (n=2396) |

Logit odds ratios:

| term | OR | 95% CI |
|---|---|---|
| intern_any | 1.79 | [1.48, 2.16] |
| CGPA | 5.88 | [5.18, 6.68] |
| HistoryOfBacklogs | 0.83 | [0.65, 1.05] |

## Synthetic-data diagnostics (why these are not used for calibration)

| table | rows | check | result |
|---|---|---|---|
| likithagedipudi job-board (100k) | 100000 | corr(GPA, first-round interviews); GPA range | +0.012; GPA 2.00-4.00, GPA mean 3.20 sd 0.39 |
| likithagedipudi job-board | 100000 | interview rate by Prior_Internships 0/1/2/3+ (first-round per application) | 0:3.9%, 1:4.0%, 2:4.1%, 3:4.3% |
| prince7489 skills-vs-interviews (200) | 200 | corr(resume_score, interview_calls); score is a deterministic function? | +0.861; resume_score vs (projects,certs,skills) R2 = 0.887 |
| rhythmghai 200k | 200000 | hired rate; sd of cgpa; skewness | hired 70.6%; cgpa 4.2-11.2; corr(cgpa,hired) +0.012 |
| quackquackrp 300k intl grads | 300000 | employed share by internship yes/no | No: 42.3%, Yes: 57.6% |
| sahilislam007 placement (10k) | 10000 | placed rate by Internship_Experience; max IQ/CGPA | No: 16.8%, Yes: 16.3%; CGPA 4.5-10.5 |