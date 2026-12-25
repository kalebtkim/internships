"""Parse the 'most common errors over time' table out of the saved WebAIM Million 2026 page text -> webaim_errors_by_year.csv"""
import os, re, csv
W = os.path.expanduser("~/internships/work/datasets/portfolio/webaim/million2026_text.txt")
t = open(W).read()
i = t.index("Percentage of pages with most common errors over time")
vals = [l.strip(" |\n") for l in t[i:].split("\n")[1:]]
vals = [v for v in vals if v]
hdr_i = vals.index("2019"); years = vals[hdr_i:hdr_i+8]
rows = []; k = hdr_i + 8
while k < len(vals) and vals[k] != "The number of pages with missing alternative text and missing document language decreased since 2025, whereas pages with low contrast text, missing labels, empty links, and empty buttons increased.":
    name = vals[k]; nums = vals[k+1:k+9]
    if not all(re.fullmatch(r"[\d.]+%", n) for n in nums): break
    rows.append([name] + [n.rstrip("%") for n in nums]); k += 9
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "webaim_errors_by_year.csv")
with open(out, "w", newline="") as fh:
    w = csv.writer(fh); w.writerow(["pct_of_home_pages_with_issue"] + years); w.writerows(rows)
print(open(out).read())
