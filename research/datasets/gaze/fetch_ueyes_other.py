"""Fetch the non-web UEyes screenshots (desktop, mobile, poster) with HTTP range reads of the Zenodo zip (the prior fetch kept web only).
The eyetracker logs for all categories are already local (~/.cache/internship-data/ueyes)."""
import sys, csv, os, concurrent.futures as cf
sys.path.insert(0, os.path.expanduser("~/.cache/internship-data/ueyes"))
from remotezip import open_zip
rows = list(csv.reader(open(os.path.expanduser("~/.cache/internship-data/ueyes/image_types.csv")), delimiter=";"))[1:]
other = [r[0] for r in rows if r[1] != "web"]
OUT = os.path.expanduser("~/internships/work/datasets/gaze/ueyes_other/images")
def work(chunk):
    z = open_zip()
    for n in chunk:
        o = f"{OUT}/{n}"
        if os.path.exists(o): continue
        open(o, "wb").write(z.read(f"UEyes_dataset/images/{n}"))
with cf.ThreadPoolExecutor(4) as ex: list(ex.map(work, [other[i::4] for i in range(4)]))
print("done", len(os.listdir(OUT)))
