"""Structure statistics on real resume corpora (no personal data is printed or stored; aggregates only).
Corpora: LiveCareer 2,484 (Kaggle snehaanbhawal/resume-dataset, CC0), Djinni English CVs/profiles (40,000 random of 210,250) (HF lang-uk, MIT),
IT-CV PDFs 5,029 (HF Mehyaar/Annotated_NER_PDF_Resumes, MIT), Jiechieu resume corpus (Kaggle amrwael/github-florex-resume-corpus).
Output: resume_structure_stats.json / .md  with proportions + Wilson 95% CIs and quantiles."""
import re, json, os, glob, zipfile, io, random, math
import numpy as np, pandas as pd
W = os.path.expanduser("~/internships/work/datasets/resumes")
def wilson(k, n, z=1.96):
    if n == 0: return (float("nan"),)*3
    p = k/n; d = 1+z*z/n; c = p+z*z/(2*n); h = z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))
    return (p, (c-h)/d, (c+h)/d)
def prop(mask):
    m = np.asarray(mask, dtype=bool); p, lo, hi = wilson(int(m.sum()), len(m)); return {"p": round(p,4), "lo": round(lo,4), "hi": round(hi,4), "n": int(len(m))}
def q(x):
    x = np.asarray(x, dtype=float); return {"n": int(len(x)), "mean": round(float(x.mean()),1), **{f"p{k}": round(float(np.percentile(x,k)),1) for k in (10,25,50,75,90)}}
RX = dict(
  email=re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+"),
  github=re.compile(r"github\.com|github\b", re.I),
  linkedin=re.compile(r"linkedin\.com|linkedin\b", re.I),
  url=re.compile(r"https?://|www\.", re.I),
  gpa=re.compile(r"\bc?gpa\b|grade point", re.I),
  pct=re.compile(r"\d\s?%"),
  money=re.compile(r"[$€£]\s?\d"),
  metric=re.compile(r"\d\s?%|[$€£]\s?\d|\b\d+(?:\.\d+)?\s?(?:x|k|m|million|billion|thousand)\b|\b\d{2,}[,\d]*\+?\s+(?:users|customers|clients|employees|people|members|projects|accounts|students|requests|transactions|downloads|stores|units|reports|team)", re.I),
  objective=re.compile(r"\b(objective|summary|profile|about me)\b", re.I),
  skills=re.compile(r"\bskills\b", re.I),
  education=re.compile(r"\beducation\b", re.I),
  projects=re.compile(r"\bprojects?\b", re.I),
  intern=re.compile(r"\binterns?(hip)?s?\b", re.I),
  cert=re.compile(r"\bcertif", re.I),
)
def feats(texts):
    return {k: np.array([bool(r.search(t)) for t in texts]) for k, r in RX.items()}
out = {}
# ---------- LiveCareer
d = pd.read_csv(f"{W}/kaggle/snehaanbhawal__resume-dataset/Resume/Resume.csv")
txt = d.Resume_str.fillna("").tolist(); words = [len(t.split()) for t in txt]
f = feats(txt)
lis = d.Resume_html.fillna("").map(lambda h: re.findall(r"<li[^>]*>(.*?)</li>", h, flags=re.S))
bul = lis.map(len); qb = lis.map(lambda L: sum(1 for x in L if RX["metric"].search(re.sub("<[^>]+>"," ",x))))
has_b = bul > 0
out["livecareer"] = dict(n=len(d), source="LiveCareer resumes (US, 24 occupations; scraped sample; mostly experienced)",
  words=q(words), has_email=prop(f["email"]), has_github=prop(f["github"]), has_linkedin=prop(f["linkedin"]), has_url=prop(f["url"]), gpa_mentioned=prop(f["gpa"]),
  any_metric=prop(f["pct"] | f["money"] | np.array([bool(RX["metric"].search(t)) for t in txt])), has_skills_word=prop(f["skills"]), has_education_word=prop(f["education"]),
  has_summary_or_objective=prop(f["objective"]), mentions_intern=prop(f["intern"]), mentions_project=prop(f["projects"]), mentions_cert=prop(f["cert"]),
  bullets_per_resume=q(bul[has_b]), resumes_with_bullets=prop(has_b),
  share_of_bullets_with_metric_per_resume=q((qb[has_b]/bul[has_b])*100),
  pooled_share_bullets_with_metric=round(float(qb.sum()/max(1,bul.sum()))*100,1), total_bullets=int(bul.sum()),
  resumes_with_ge1_quantified_bullet=prop(qb[has_b] >= 1), resumes_with_ge3_quantified_bullets=prop(qb[has_b] >= 3))
# ---------- Djinni
dj = pd.read_parquet(f"{W}/hf/lang-uk__recruitment-dataset-candidate-profiles-english/data/train-00000-of-00001.parquet")
dj = dj[dj.CV_lang == "en"].sample(n=40000, random_state=7).copy()  # 40k random profiles (of 210k) keeps runtime small
dj["text"] = (dj["Moreinfo"].fillna("") + "\n" + dj["Highlights"].fillna("") + "\n" + dj["Looking For"].fillna(""))
tx = dj.text.tolist(); fj = feats(tx); wj = np.array([len(t.split()) for t in tx])
ey = dj["Experience Years"].to_numpy()
def block(mask, label):
    m = np.asarray(mask)
    return dict(label=label, n=int(m.sum()), words=q(wj[m]), has_github=prop(fj["github"][m]), has_linkedin=prop(fj["linkedin"][m]), has_url=prop(fj["url"][m]), any_metric=prop(fj["metric"][m]),
        pct=prop(fj["pct"][m]), mentions_intern=prop(fj["intern"][m]), mentions_project=prop(fj["projects"][m]), mentions_cert=prop(fj["cert"][m]), gpa_mentioned=prop(fj["gpa"][m]))
out["djinni"] = dict(source="Djinni IT profile free text (Ukraine, 2020-2023; developers on a job board; not students; free-text 'more info'+'highlights', not a PDF resume)",
  all=block(np.ones(len(dj), bool), "all"),
  junior_le1y=block(ey <= 1, "Experience Years <= 1 (entry level proxy)"),
  mid_2to5=block((ey >= 2) & (ey <= 5), "2-5 y"), senior_ge6=block(ey >= 6, ">= 6 y"),
  english_level=dj["English Level"].value_counts(normalize=True).round(3).to_dict())
# metric rate by experience bucket
buck = pd.cut(pd.Series(ey), [-1, 0.99, 2, 5, 10, 60], labels=["<1","1-2","3-5","6-10",">10"])
out["djinni"]["any_metric_by_exp"] = {str(k): round(float(fj["metric"][(buck==k).to_numpy()].mean()),4) for k in buck.cat.categories}
out["djinni"]["github_by_exp"] = {str(k): round(float(fj["github"][(buck==k).to_numpy()].mean()),4) for k in buck.cat.categories}
# ---------- IT CV PDFs (page counts for all, text on a sample)
import pypdf, logging; logging.disable(logging.CRITICAL)
zp = zipfile.ZipFile(f"{W}/hf/Mehyaar__Annotated_NER_PDF_Resumes/ResumesPDF.zip")
names = [n for n in zp.namelist() if n.lower().endswith(".pdf")]
random.seed(7); samp = random.sample(names, 800)
pages, sw, stexts = [], [], []
for n in samp:
    try:
        r = pypdf.PdfReader(io.BytesIO(zp.read(n))); pages.append(len(r.pages))
        t = "\n".join((p.extract_text() or "") for p in r.pages); stexts.append(t); sw.append(len(t.split()))
    except Exception: pass
fp = feats(stexts); pg = np.array(pages); sw = np.array(sw)
ok = sw > 50
out["it_cv_pdfs"] = dict(n_pdfs=len(names), n_sampled=len(pages), n_text_ok=int(ok.sum()), source="IT-skills NER CV PDFs (HF Mehyaar, MIT; 5,029 PDFs; mostly IT job seekers; sampled 800 random)",
  pages=dict(**q(pg), one_page=prop(pg == 1), two_pages=prop(pg == 2), three_plus=prop(pg >= 3)), words=q(sw[ok]),
  has_github=prop(fp["github"][ok]), has_linkedin=prop(fp["linkedin"][ok]), has_url=prop(fp["url"][ok]), any_metric=prop(fp["metric"][ok]), gpa_mentioned=prop(fp["gpa"][ok]),
  mentions_intern=prop(fp["intern"][ok]), mentions_project=prop(fp["projects"][ok]), has_skills_word=prop(fp["skills"][ok]), has_education_word=prop(fp["education"][ok]), has_summary_or_objective=prop(fp["objective"][ok]), mentions_cert=prop(fp["cert"][ok]))
# ---------- Jiechieu corpus
fl = glob.glob(f"{W}/kaggle/amrwael__github-florex-resume-corpus/resumes_corpus/*.txt")
fw = []; ft = []
for p in fl[:6000]:
    t = open(p, errors="replace").read(); ft.append(t); fw.append(len(t.split()))
ff = feats(ft)
out["jiechieu"] = dict(n_files=len(fl), n_used=len(ft), source="Jiechieu & Tsopze 2020 multi-label resume corpus (text, IT-related occupations; resumes collected online)", words=q(fw),
  has_github=prop(ff["github"]), has_linkedin=prop(ff["linkedin"]), any_metric=prop(ff["metric"]), gpa_mentioned=prop(ff["gpa"]), mentions_intern=prop(ff["intern"]), mentions_project=prop(ff["projects"]))
json.dump(out, open("resume_structure_stats.json", "w"), indent=1)
def row(name, o): return f"| {name} | {o['n'] if 'n' in o else ''} | {o['p']*100:.1f}% [{o['lo']*100:.1f}, {o['hi']*100:.1f}] |"
L = ["# Resume structure statistics (aggregates only)", ""]
for k, v in out.items():
    L.append(f"## {k}: {v.get('source','')}"); L.append("```"); L.append(json.dumps(v, indent=1)[:6000]); L.append("```")
open("resume_structure_stats.md", "w").write("\n".join(L))
print(json.dumps(out, indent=1)[:9000])
