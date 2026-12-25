"""Published callback effects for new college graduates, transcribed from the paper tables (pp = percentage points; SE clustered by job ad) with 95% CI = b +/- 1.96 SE.
Source: Arellano-Bover, Bussotti, Nunley & Seals, 'Unbundling the Effects of College on First-Job Search' (Oct 2025 version; Labour Economics 2026), Tables 1-4,
column (1) baseline; audit of 36,880 resumes (2016-17) to business-type online postings, 12 public flagship universities. GPA row: Braun et al. 2026 (arXiv 2604.01933) Table 4 col 1.
Raw data not public (IRB / not on a repository we could reach); this is a transcription, checked against the PDF text in work/datasets/resumes/papers/."""
rows = [  # (feature, vs, b, se, baseline callback % of omitted group)
 ("Major: Economics", "Philosophy", 1.90, .59, 13.56), ("Major: Biology", "Philosophy", 1.97, .60, 13.56), ("Major: Chemistry", "Philosophy", 1.34, .59, 13.56),
 ("Major: Marketing", "Philosophy", 1.10, .59, 13.56), ("Major: Anthropology", "Philosophy", .94, .59, 13.56), ("Major: Psychology", "Philosophy", .53, .58, 13.56), ("Major: Finance", "Philosophy", -.09, .60, 13.56),
 ("Minor: History", "no minor", .14, .36, 14.81), ("Minor: Math", "no minor", .01, .36, 14.81),
 ("Internship: social/sales", "no internship", 1.15, .36, 14.80), ("Internship: quantitative/research", "no internship", .02, .34, 14.80),
 ("Study abroad", "none listed", .78, .30, 14.76),
 ("Computer skills: basic", "none listed", .68, .36, 14.46), ("Computer skills: programming", "none listed", .51, .47, 14.46), ("Computer skills: data analysis", "none listed", .42, .37, 14.46), ("Computer skills: programming + data analysis", "none listed", 1.39, .47, 14.46),
 ("GPA listed (vs not listed; 3.0-4.0 randomised)", "not listed", 0.1, .3, None),
]
print("| feature | vs | effect (pp) | 95% CI | relative to baseline |"); print("|---|---|---|---|---|")
for f, v, b, se, base in rows:
    rel = f"{b/base*100:+.0f}%" if base else "n/a"
    print(f"| {f} | {v} | {b:+.2f} | [{b-1.96*se:+.2f}, {b+1.96*se:+.2f}] | {rel} |")
