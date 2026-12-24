// Which items on his lists (needs.js) are named by few postings: a report to read, not a change to his data. The page already marks these.
//   node research/requirements/report.mjs      writes research/requirements/his-vs-postings.md from site/reviewer/hisshare.js and needs.js
import { writeFileSync } from "node:fs";
import { HIS } from "../../site/reviewer/hisshare.js";
import { NEEDS } from "../../site/reviewer/needs.js";
import { BUILT } from "../../site/reviewer/asked.js";

const LOW = 10, rows = [], all = [];
for (const [role, [postings, shares]] of Object.entries(HIS)) {
  shares.forEach((s, i) => {
    if (!s) return;
    const need = NEEDS[role].needs[i];
    all.push(s[0]);
    rows.push({ role, postings, say: need.say, share: s[0], parts: s[1] });
  });
}
const low = rows.filter((r) => r.share < LOW), byRole = new Map();
for (const r of low) byRole.set(r.role, [...(byRole.get(r.role) ?? []), r]);
all.sort((a, b) => a - b);
const md = `# His lists against postings

Made by \`research/requirements/report.mjs\` from \`site/reviewer/hisshare.js\` and \`needs.js\`, counted ${BUILT}. Do not edit by hand.

For each item on his lists, the share of postings for that role that name it (all of its parts, or any of them where the item says "one of"). The page already marks items under ${LOW}% as ones few postings name. His lists are his; this only shows where they and the postings differ, so you can decide what to keep.

- ${Object.keys(HIS).length} of his role lists were checked, ${rows.length} items in all; median share ${all[all.length >> 1]}%.
- **${low.length} items (${Math.round(100 * low.length / rows.length)}%) are named by under ${LOW}% of postings.** An item below ${LOW}% can still be worth having for the jobs that ask for it; it is not worth much for a typical posting.

${[...byRole].sort((a, b) => b[1].length - a[1].length).map(([role, items]) => `## ${role} (${items[0].postings} postings): ${items.length} of ${rows.filter((r) => r.role === role).length} items\n\n${items.sort((a, b) => a.share - b.share).map((r) => `- ${r.say}: ${r.share}%${r.parts.length > 1 ? ` (parts: ${r.parts.join("%, ")}%)` : ""}`).join("\n")}\n`).join("\n")}`;
writeFileSync(new URL("./his-vs-postings.md", import.meta.url), md);
console.log(`${low.length} of ${rows.length} items under ${LOW}%, in ${byRole.size} lists`);
