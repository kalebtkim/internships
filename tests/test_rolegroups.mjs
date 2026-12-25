// Sub-categories of the role menu: every role has one, none is too long or empty, and a few labels are pinned.
import assert from "node:assert/strict";
import { LISTED_ROLES } from "../site/reviewer/score.js";
import { subgroup } from "../site/reviewer/rolegroups.js";

const count = new Map();
for (const [key, r] of Object.entries(LISTED_ROLES)) {
  const label = subgroup(r);
  assert.ok(label && typeof label === "string", `${key} has a sub-category`);
  const at = `${r.group} / ${label} / ${r.level}`;
  count.set(at, (count.get(at) ?? 0) + 1);
}
for (const [at, n] of count) assert.ok(n >= 1 && n <= 12, `${at} has ${n} roles`);
// No field is left as one long list: the menu shows one level at a time.
const fields = new Map();
for (const r of Object.values(LISTED_ROLES)) if (r.level === "intern") (fields.get(r.group) ?? fields.set(r.group, new Set()).get(r.group)).add(subgroup(r));
for (const [field, subs] of fields) assert.ok(subs.size >= 2 && subs.size <= 7, `${field} has ${subs.size} sub-categories`);
assert.ok(![...count.keys()].some((k) => / Other /.test(k)), "nothing falls to Other");

const named = (name, group) => subgroup({ name, group });
assert.equal(named("Python developer", "Software"), "Back end and languages");
assert.equal(named("Front end", "Software"), "Web and apps");
assert.equal(named("Penetration tester", "Software"), "Cloud and security");
assert.equal(named("FPGA engineer", "Hardware"), "Chip design");
assert.equal(named("Machine learning engineer", "Data and AI"), "AI and machine learning");
assert.equal(named("Registered nurse", "Science and health"), "Nursing and patient care");
assert.equal(named("Biomanufacturing and cell therapy", "Science and health"), "Lab and biotech");
assert.equal(named("Software engineer, Acme", "Your job posting"), "Other");
console.log("rolegroups ok");
