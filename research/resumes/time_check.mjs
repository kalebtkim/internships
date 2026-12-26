// Does the resume model behave across the times on the slider (5 to 60 s)? For a folder of PDFs and each time: how many distinct lines the simulated recruiters read
// in all, how many fixations one makes, and Visibility for one role. Visibility and coverage must rise with time, and the fixation count must follow the model's
// fixation rate. The model was fitted to 196 recruiters' views of 5.7 to 43 s (10th to 90th percentile; Pina et al. 2023), so 45 and 60 s are past that.
//   node research/resumes/time_check.mjs <folder> [role=software] [count=40]
// Prints means only. The resumes are other people's: keep them out of the repository.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { layoutFromFile } from "../../packages/resume-heatmap/src/pdf-node.ts";
import { simulate } from "../../packages/resume-heatmap/src/simulate.ts";
import { LISTED_ROLES, scoreRole } from "../../site/reviewer/score.js";
import { clarity, habits } from "../../site/reviewer/check.js";
import { isEnglish } from "./bench.mjs";

const [dir, role = "software", count = "40"] = process.argv.slice(2);
const TIMES = [5, 7.4, 10, 15, 20, 30, 45, 60];
const files = readdirSync(dir, { recursive: true }).filter((f) => f.toLowerCase().endsWith(".pdf")).sort().slice(0, +count * 2);
const sums = TIMES.map(() => ({ vis: 0, covered: 0, fix: 0, fit: 0 })); let n = 0;
for (const f of files) {
  if (n >= +count) break;
  try {
    const layout = await layoutFromFile(join(dir, f));
    if (!layout.words || layout.lines.length < 8 || !isEnglish(layout)) continue;
    const neat = clarity(habits(layout)); n++;
    TIMES.forEach((s, i) => {
      const scans = simulate(layout, { seconds: s }), p = scoreRole(layout, scans, LISTED_ROLES, role, { clarity: neat });
      const read = new Set(scans.flatMap((x) => x.map((fx) => fx.line)));
      sums[i].vis += p.visibility; sums[i].covered += read.size / layout.lines.length; sums[i].fix += scans.reduce((a, x) => a + x.length, 0) / scans.length;
    });
  } catch { /* an unreadable PDF */ }
}
console.log(`${n} resumes, role ${role}`);
console.log("seconds  visibility  lines read (share)  fixations per recruiter");
TIMES.forEach((s, i) => console.log(`${String(s).padEnd(7)}  ${(100 * sums[i].vis / n).toFixed(1).padStart(8)}%  ${(100 * sums[i].covered / n).toFixed(1).padStart(15)}%  ${(sums[i].fix / n).toFixed(1).padStart(14)}`));
