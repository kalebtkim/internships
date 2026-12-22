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

## Over any program (Linux)

`npm run overlay` finds the resume on your screen, in a PDF viewer, browser or editor, and draws the heatmap on top of
it. A small bar at the bottom shows that it is on, with the score. Clicks go through, it follows when you scroll or resize, and running it again hides it. It reads the screen locally
with OCR and saves no screenshots. It needs `grim`, `tesseract` and `quickshell`, and a compositor with layer-shell
such as niri, Sway or Hyprland. It is tested on niri with one display. To put it on a key in niri:

```kdl
Mod+G repeat=false { spawn "node" "/path/to/resume-heatmap/overlay/overlay.ts"; }
```

Only what is visible gets read, so show the whole page for the best result.

<img src="docs/over-zathura.png" alt="Heatmap and score drawn over a resume open in Zathura" width="560">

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
| Which lines stand out visually | [UNISAL](https://github.com/rdroste/unisal), a neural saliency model, in the browser version only |
| Job titles draw more attention than bullets | [Ladders 2018](https://www.theladders.com/static/images/basicSite/pdfs/TheLadders-EyeTracking-StudyC2.pdf), which gives the ranking but no numbers |

The recruiter dataset has no gaze coordinates or viewing order, only counts per section. The first section is
recovered from the counts: it is the one the eye left once more than it entered.

## Accuracy

Share of attention placed in the wrong section, on recruiters the model was not fitted to (`npm run benchmark`):

| Scan length | This model | Average of other recruiters | F-pattern map | 80% on the top third | UNISAL alone |
| --- | --- | --- | --- | --- | --- |
| Under 5 s | 17.1% | 14.1% | 18.1% | 18.4% | 35.4% |
| 5-10 s | 8.3% | 8.3% | 26.6% | 22.9% | 19.5% |
| 10-15 s | 6.8% | 4.5% | 33.2% | 29.2% | 16.3% |
| 15-25 s | 5.1% | 3.2% | 37.0% | 32.7% | 15.4% |
| 25-40 s | 4.9% | 4.0% | 39.1% | 34.9% | 14.0% |
| Over 40 s | 5.7% | 4.6% | 41.0% | 36.7% | 14.7% |

The F-pattern and top-third maps are my own versions of what resume heatmap sites describe, not their output.

What this does not show:

- **Lines within a section are not validated.** No public data says which line a recruiter looked at. The numbers
  behind that are in `ASSUMED` in `src/simulate.ts`. The one that matters most is how often a skimming recruiter
  passes over a line: moving it from 1 in 2 to 3 in 4 changes which side of the skipped cutoff 10 of the sample's 35 lines fall on.
- **One layout.** Every resume in the study was a one-page computer science resume in the same section order. Other
  orders, two columns, second pages and summaries are extrapolated. Photos and graphics are ignored.
- **It does not judge the resume.** It predicts looking, not callbacks.

## Refitting

The fitted parameters are committed, so this is only needed to change the model. Needs Python with numpy, pandas,
scipy and scikit-learn; the saliency export also needs torch, onnx and onnxruntime.

```sh
python research/fit_sections.py      # also writes the folds the benchmark uses
python research/fit_reading.py       # downloads about 410 MB
python research/export_saliency.py path/to/unisal
```

## Credits

Recruiter eye tracking by Pina, Petersheim, Cherian, Lahey, Alexander and Hammond; the raw file is downloaded, not
redistributed. OneStop Eye Movements by Berzak et al., CC BY 4.0. UNISAL by Droste, Jiao and Noble, Apache 2.0
(`public/saliency-LICENSE.txt`), converted to ONNX with half-precision weights.
