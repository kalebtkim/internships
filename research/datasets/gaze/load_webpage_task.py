"""Task-driven webpage saliency (Zheng, Jiao, Cao, Lau, ECCV 2018): per page, per task, an aggregated saliency map
(10 viewers per page x task, 24 participants overall) on a 1280x720 screenshot. No raw fixations. Gives mass-by-position per task.
Run: python load_webpage_task.py -> prints table, writes ../../../work/datasets/gaze/_tables/webpage_task.npz"""
import h5py, numpy as np, os
W = os.path.expanduser("~/internships/work/datasets/gaze")
f = h5py.File(f"{W}/webpage_task/webpage1.mat")
def s(ds): return "".join(chr(c) for c in np.array(ds).ravel())
maps, tasks, page = [], [], []
for i in range(200):
    o = f[f["webpage"][0, i]]
    tk = o["Task"]
    T, S = tk["TASK"], tk["saliency"]
    if T.dtype == object:        # several tasks: arrays of references
        for j in range(T.shape[0]):
            tasks.append(s(f[T[j, 0]])); maps.append(np.array(f[S[j, 0]]).T); page.append(i)
    else:
        tasks.append(s(T)); maps.append(np.array(S).T); page.append(i)
maps = np.array(maps, dtype=np.float32)   # (n, H=720, W=1280) after transpose of MATLAB order; check orientation below
print(maps.shape, {t: tasks.count(t) for t in set(tasks)})
np.savez_compressed(f"{W}/_tables/webpage_task.npz", maps=maps, tasks=np.array(tasks), page=np.array(page))
