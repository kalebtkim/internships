// Summarises a scores.jsonl from bench.mjs without printing anything about a person: counts and percentiles only.
//   node research/resumes/stats.mjs scores.jsonl
import { readFileSync } from "node:fs";
import { OWN } from "./bench.mjs";
const rows = new Map();
for (const l of readFileSync(process.argv[2], "utf8").trim().split("\n")) { const r = JSON.parse(l); if (!rows.has(r.file)) rows.set(r.file, r); }
const all = [...rows.values()], ok = all.filter((r) => !r.error && r.english);
const pc = (a, ps = [0.1, 0.25, 0.5, 0.75, 0.9]) => { a = [...a].sort((x, y) => x - y); return a.length ? ps.map((p) => +a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(2)) : []; };
console.log(`${all.length} resumes, ${all.filter((r) => r.error).length} unreadable (no text), ${all.filter((r) => !r.error && !r.english).length} not in English (left out), ${ok.filter((r) => r.entries === 0).length} with no work entries found`);
console.log("pages", JSON.stringify(Object.fromEntries([1, 2, 3, 4].map((p) => [p, ok.filter((r) => r.pages === p).length]))), "words p25/50/75", pc(ok.map((r) => r.words), [0.25, 0.5, 0.75]));
console.log("quality p10/25/50/75/90", pc(ok.map((r) => r.quality)), " clarity", pc(ok.map((r) => r.clarity)));
const labelled = ok.filter((r) => OWN[r.field]?.length);
console.log("field labels", JSON.stringify(Object.fromEntries([...new Set(ok.map((r) => r.field))].map((f) => [f ?? "none", ok.filter((r) => r.field === f).length]))));
const own = [], other = [], ownFit = [], otherFit = [], ownReq = [], otherReq = [], ownGate = [], otherGate = [];
let ranked = 0, top = 0;
for (const r of labelled) {
  const mine = OWN[r.field];
  for (const [role, v] of Object.entries(r.roles)) { const into = mine.includes(role); if (v.rel != null) (into ? own : other).push(v.rel); (into ? ownFit : otherFit).push(v.fit); (into ? ownReq : otherReq).push(v.req); if (v.gate != null) (into ? ownGate : otherGate).push(v.gate); }
  const best = Object.entries(r.roles).sort((a, b) => b[1].fit - a[1].fit)[0];
  if (r.roles[mine[0]]) { ranked++; if (mine.includes(best[0]) && best[1].fit > 0) top++; }
}
console.log(`${labelled.length} resumes labelled by their titles. Relevance for roles of their own field p10..p90`, pc(own), "| other fields", pc(other));
console.log("  Requirements own", pc(ownReq), "| other", pc(otherReq));
console.log("  Fit own", pc(ownFit), "| other", pc(otherFit));
console.log(`  the best-fitting role is one of the resume's own field's for ${top} of ${ranked}`);
for (const f of Object.keys(OWN)) { const rs = labelled.filter((r) => r.field === f); if (rs.length >= 5) console.log(`  ${f} (${rs.length}): Fit for own roles`, pc(rs.flatMap((r) => OWN[f].map((k) => r.roles[k]?.fit ?? 0))), "Requirements", pc(rs.flatMap((r) => OWN[f].map((k) => r.roles[k]?.req ?? 0)))); }
