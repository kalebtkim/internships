"""Check the reviewer's hard-coded targets (site/reviewer/quality.js TARGET: numbers 0.4, wordsPerPage 700; length rule: 1 page) against real resumes.
Uses the reviewer's own definition of a numbered bullet (any digit). LiveCareer <li> bullets (2,484 US resumes) and 800 random IT CV PDFs (5,029). Aggregates only."""
import re, io, math, zipfile, random, logging, numpy as np, pandas as pd, pypdf, json
logging.disable(logging.CRITICAL)
W = "/home/caeroseoul/internships/work/datasets/resumes/"
def wilson(k, n, z=1.96):
    p = k/n; d = 1+z*z/n; c = p+z*z/(2*n); h = z*math.sqrt(p*(1-p)/n+z*z/(4*n*n)); return f"{p*100:.1f}% [{(c-h)/d*100:.1f}, {(c+h)/d*100:.1f}]"
d = pd.read_csv(W+"kaggle/snehaanbhawal__resume-dataset/Resume/Resume.csv")
shares = []
for h in d.Resume_html.fillna(""):
    L = [re.sub(r"<[^>]+>", " ", x) for x in re.findall(r"<li[^>]*>(.*?)</li>", h, flags=re.S)]
    L = [x for x in L if len(x.split()) >= 3]
    if len(L) >= 5: shares.append(sum(bool(re.search(r"\d", x)) for x in L)/len(L))
s = np.array(shares)
out = {"livecareer_resumes_with_>=5_bullets": len(s), "share_of_bullets_with_a_digit": {f"p{q}": round(float(np.percentile(s, q)), 3) for q in (10, 25, 50, 75, 90)},
       "meets_TARGET_numbers_0.4": wilson(int((s >= 0.4).sum()), len(s)), "share_of_bullets_with_digit_ge_0.2": wilson(int((s >= 0.2).sum()), len(s)), "mean": round(float(s.mean()), 3)}
zp = zipfile.ZipFile(W+"hf/Mehyaar__Annotated_NER_PDF_Resumes/ResumesPDF.zip"); names = [n for n in zp.namelist() if n.lower().endswith(".pdf")]
random.seed(11); samp = random.sample(names, 600); pg, wpp = [], []
for n in samp:
    try:
        r = pypdf.PdfReader(io.BytesIO(zp.read(n))); t = " ".join((p.extract_text() or "") for p in r.pages); w = len(t.split())
        if w > 50: pg.append(len(r.pages)); wpp.append(w/len(r.pages))
    except Exception: pass
pg, wpp = np.array(pg), np.array(wpp)
out["it_cv_pdfs"] = {"n": len(pg), "one_page": wilson(int((pg == 1).sum()), len(pg)), "two_pages": wilson(int((pg == 2).sum()), len(pg)), "three_plus": wilson(int((pg >= 3).sum()), len(pg)),
   "words_per_page": {f"p{q}": round(float(np.percentile(wpp, q))) for q in (10, 25, 50, 75, 90)}, "share_le_700_words_per_page": wilson(int((wpp <= 700).sum()), len(wpp)),
   "share_one_page_and_le_700wpp": wilson(int(((pg == 1) & (wpp <= 700)).sum()), len(pg))}
json.dump(out, open("reviewer_targets.json", "w"), indent=1); print(json.dumps(out, indent=1))
