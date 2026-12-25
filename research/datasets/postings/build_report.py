"""Assembles REPORT.md from the hand-written text below and the tables in out/*.md (made by the scripts in this folder). Run after compare.py, headline.py, etc."""
import os
H = os.path.dirname(os.path.abspath(__file__)); rd = lambda f: open(f"{H}/out/{f}").read().strip()
def sect(f, drop=1):  # a generated md file without its H1 title
    return ("\n".join(rd(f).split("\n")[drop:]).strip()).replace("\n## ", "\n#### ")
compare = rd("compare.md")
deg = compare[compare.index("## Degrees, citizenship"):compare.index("## Broad check")].strip()
broad = compare[compare.index("## Broad check"):].strip()
flags_intro = compare[compare.index("## Flags: skills"):compare.index("## Degrees, citizenship")].strip().split("\n\n")[0] if "## Flags: skills" in compare else ""
T = open(f"{H}/report_template.md").read()
for k, v in {"HEADLINE": rd("headline.md"), "DEGREES": deg.replace("## ", "### "), "BROAD": broad.replace("## ", "### "), "ORS": sect("ors.md"), "ONET": sect("onet_check.md"), "ACS": sect("acs_majors.md"), "SIMPLIFY": sect("simplify.md"),
             "IPEDS": sect("ipeds.md"), "USAJOBS": sect("usajobs.md"), "ESCO": sect("esco_focus.md")}.items():
    T = T.replace("{{" + k + "}}", v)
open(f"{H}/REPORT.md", "w").write(T)
print(len(T), "chars")
