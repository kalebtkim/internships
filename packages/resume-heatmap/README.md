# Resume Heatmap

Lays a heatmap over your resume showing where recruiters look: red where they look longest, blue where they
glance, no colour where at least 4 in 5 skip. Pick how long they look, or play one simulated recruiter's scan in real time.

<img src="docs/overlay.png" alt="Heatmap over a sample resume at 7 seconds" width="780">

```sh
npm install
npm run dev                          # open the overlay
npm run scan -- resume.pdf 7.4       # or print how many recruiters look at each line
```

Needs [Node](https://nodejs.org) 22.18 or newer. The PDF is read in your browser and never uploaded. It needs real text, not a scan.

## Score

The chance that a recruiter takes in each of five things during a 7.4 second skim, averaged: the latest job, the previous
job, education, skills, and a result with a number. It rates what gets seen, not how good it is, and it has not been
tested against hiring decisions. The choice of the five, and weighting them equally, is a judgement call.

## How it works

It simulates 400 recruiters, one eye fixation at a time.

| Decision | Source |
| --- | --- |
| Which section is looked at first, next, and for how long | 2,043 scans by 196 recruiters ([Pina et al. 2023](https://doi.org/10.3390/make5030038)) |
| How the eye moves along and between lines | 180 people searching text for an answer ([OneStop](https://github.com/lacclab/OneStop-Eye-Movements)), matched on speed |
| Which lines stand out visually | [UNISAL](https://github.com/rdroste/unisal), a neural saliency model, running in the browser |
| Correction so each section's share of attention matches at every scan length | The same recruiters; fitted on four folds and scored on the fifth (`research/calibrate.ts`) |
| Job titles draw more attention than bullets | [Ladders 2018](https://www.theladders.com/static/images/basicSite/pdfs/TheLadders-EyeTracking-StudyC2.pdf), which gives the ranking but no numbers |

The fitted model chooses where the eye goes and how long a visit lasts, but nothing in that fit looks at the resulting
shares, and they drifted: in scans under 5 s recruiters spent 43% of their attention on education and the model gave it 30%;
at 10-25 s it was 3-4 points short on experience. `research/calibrate.ts` fits, for each kind of section, a correction to
the visit length that grows or shrinks with scan length. Before it, the error was 17.1%, 8.3%, 6.8%, 5.1%, 4.9% and 5.7% in
the six rows below. The corrections came out nearly the same in all five folds. Whether a section was looked at at all
(the "seen" column of `npm run benchmark`) did not improve and is slightly worse over 25 s.

The recruiter dataset has no gaze coordinates or viewing order, only counts per section. The first section is
recovered from the counts: it is the one the eye left once more than it entered.

## Accuracy

Share of attention placed in the wrong section, on recruiters the model was not fitted to (`npm run benchmark`):

| Scan length | This model | Average of other recruiters | F-pattern map | 80% on the top third | UNISAL alone |
| --- | --- | --- | --- | --- | --- |
| Under 5 s | 14.5% | 14.1% | 18.1% | 18.4% | 35.4% |
| 5-10 s | 7.8% | 8.3% | 26.6% | 22.9% | 19.5% |
| 10-15 s | 5.0% | 4.5% | 33.2% | 29.2% | 16.3% |
| 15-25 s | 4.0% | 3.2% | 37.0% | 32.7% | 15.4% |
| 25-40 s | 4.2% | 4.0% | 39.1% | 34.9% | 14.0% |
| Over 40 s | 5.3% | 4.6% | 41.0% | 36.7% | 14.7% |

The F-pattern and top-third maps are my own versions of what resume heatmap sites describe, not their output.

What this does not show:

- **Lines within a section are not validated.** No public data says which line a recruiter looked at. The numbers
  behind that are in `ASSUMED` in `src/simulate.ts`. The one that matters most is how often a skimming recruiter
  passes over a line: moving it from 1 in 2 to 3 in 4 changes which side of the skipped cutoff 10 of the sample's 35 lines fall on.
- **One layout.** Every resume in the study was a one-page computer science resume in the same section order. Other
  orders, two columns, second pages and summaries are extrapolated. Photos and graphics are ignored.
- **It does not judge the resume.** It predicts looking, not callbacks.

## Using it in another site

`npm run build:lib` writes `heatmap.js`, one file with no dependencies, to `../../site/reviewer/` (this folder lives in the
internships repo that serves [intern.kalebkim.dev](https://intern.kalebkim.dev)). Bring your own copy of pdf.js. It leaves out the
saliency model, which is 21 MB with its runtime.

## Refitting

The fitted parameters are committed, so this is only needed to change the model. Needs Python with numpy, pandas,
scipy and scikit-learn; the saliency export also needs torch, onnx and onnxruntime.

```sh
python research/fit_sections.py      # also writes the folds the benchmark uses
node research/calibrate.ts           # then the per-section correction; about 30 seconds
python research/fit_reading.py       # downloads about 410 MB
python research/export_saliency.py path/to/unisal
```

## Credits

Recruiter eye tracking by Pina, Petersheim, Cherian, Lahey, Alexander and Hammond; the raw file is downloaded, not
redistributed. OneStop Eye Movements by Berzak et al., CC BY 4.0. UNISAL by Droste, Jiao and Noble, Apache 2.0
(`public/saliency-LICENSE.txt`), converted to ONNX with half-precision weights.
