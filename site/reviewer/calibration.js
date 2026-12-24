// Made by research/resumes/calibrate.mjs from 262 real resumes labelled by their title lines (2026-12-24). Do not edit by hand.
// gate: the relevance read as 0 and as 1 by the hold-back. requirements.scale: per field, how much Requirements is scaled so fields are comparable (reference is
// the 75th percentile of Requirements over all fields' own roles before scaling). Fields with fewer than 15 resumes are not scaled.
export const CALIBRATION = {
 "resumes": 262,
 "gate": {
  "low": 0.23,
  "high": 0.7
 },
 "requirements": {
  "reference": 0.189,
  "pooled": 1,
  "scale": {
   "Software": 0.69,
   "Hardware": 0.94,
   "Business": 1.43,
   "Data and AI": 0.64,
   "Engineering": 1.28
  }
 },
 "fit": {
  "Software": {
   "resumes": 105,
   "n": 420,
   "p50": 0.03,
   "p75": 0.13,
   "p90": 0.23
  },
  "Hardware": {
   "resumes": 23,
   "n": 69,
   "p50": 0.03,
   "p75": 0.06,
   "p90": 0.15
  },
  "Business": {
   "resumes": 78,
   "n": 390,
   "p50": 0.02,
   "p75": 0.1,
   "p90": 0.2
  },
  "Data and AI": {
   "resumes": 20,
   "n": 40,
   "p50": 0.04,
   "p75": 0.08,
   "p90": 0.25
  },
  "Engineering": {
   "resumes": 21,
   "n": 21,
   "p50": 0,
   "p75": 0.04,
   "p90": 0.11
  }
 },
 "quality": {
  "resumes": 498,
  "n": 498,
  "p50": 0.41,
  "p75": 0.51,
  "p90": 0.59
 }
};
