// Made by research/resumes/calibrate.mjs from 443 real resumes labelled by their title lines (2026-12-24). Do not edit by hand.
// gate: the relevance read as 0 and as 1 by the hold-back. requirements.scale: per field, how much Requirements is scaled so fields are comparable (reference is
// the 75th percentile of Requirements over all fields' own roles before scaling). Fields with fewer than 15 resumes are not scaled.
export const CALIBRATION = {
 "resumes": 443,
 "gate": {
  "low": 0.26,
  "high": 0.67
 },
 "requirements": {
  "reference": 0.211,
  "pooled": 1,
  "scale": {
   "Software": 0.8,
   "Hardware": 1.05,
   "Business": 1.3,
   "Data and AI": 0.63,
   "Engineering": 1.48
  }
 },
 "fit": {
  "Software": {
   "resumes": 194,
   "q": [
    0,
    0,
    0,
    0,
    0,
    0.003,
    0.008,
    0.015,
    0.021,
    0.029,
    0.038,
    0.05,
    0.057,
    0.073,
    0.093,
    0.117,
    0.143,
    0.174,
    0.218,
    0.268,
    0.462
   ]
  },
  "Hardware": {
   "resumes": 35,
   "q": [
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0.006,
    0.014,
    0.022,
    0.025,
    0.037,
    0.051,
    0.06,
    0.065,
    0.089,
    0.123,
    0.146,
    0.174,
    0.277,
    0.328
   ]
  },
  "Business": {
   "resumes": 130,
   "q": [
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0.009,
    0.017,
    0.026,
    0.036,
    0.046,
    0.062,
    0.077,
    0.093,
    0.105,
    0.117,
    0.152,
    0.203,
    0.294,
    0.681
   ]
  },
  "Data and AI": {
   "resumes": 29,
   "q": [
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0.002,
    0.023,
    0.026,
    0.038,
    0.066,
    0.072,
    0.075,
    0.124,
    0.141,
    0.19,
    0.242,
    0.306,
    0.317,
    0.332
   ]
  },
  "Engineering": {
   "resumes": 31,
   "q": [
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0.004,
    0.02,
    0.037,
    0.045,
    0.112,
    0.116,
    0.199,
    0.202
   ]
  }
 },
 "quality": {
  "resumes": 612,
  "q": [
   0.249,
   0.362,
   0.386,
   0.412,
   0.421,
   0.433,
   0.443,
   0.454,
   0.471,
   0.482,
   0.499,
   0.512,
   0.523,
   0.534,
   0.543,
   0.56,
   0.582,
   0.599,
   0.639,
   0.697,
   0.853
  ]
 }
};
