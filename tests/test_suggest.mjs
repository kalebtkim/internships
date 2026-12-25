// Type-ahead for roles: order of the tiers, aliases, the Internship/Full-time switch, ties, and no guesses for nonsense.
import assert from "node:assert/strict";
import { ALIASES, ghost, matches, rank, suggest } from "../site/reviewer/suggest.js";
import { LISTED_ROLES } from "../site/reviewer/score.js";

const role = (name, level = "intern", group = "Software") => ({ name, level, group });
const R = {
  a: role("Software engineer"), b: role("Software engineer", "job"), c: role("Python developer"), d: role("Developer relations"), e: role("Game developer"),
  f: role("Machine learning engineer"), g: role("DevOps and SRE"), h: role("UI and UX designer", "intern", "Design and media"), i: role("Data analyst", "intern", "Data and AI"),
  j: role("Back end, Java"), k: role("Embedded software", "intern", "Hardware"),
};
const names = (q, level = "intern", roles = R) => suggest(q, roles, level).map((m) => m.role.name);

// the tiers, in order: exact, prefix, word prefix, substring
assert.deepEqual(names("developer").slice(0, 3), ["Developer relations", "Game developer", "Python developer"]);
assert.equal(rank("software engineer", R.a).tier, 0);
assert.equal(rank("soft", R.a).tier, 1);
assert.equal(rank("dev", R.c).tier, 2);
assert.equal(rank("ware", R.a).tier, 3);
assert.ok(rank("soft", R.a).tier < rank("ware", R.a).tier, "a prefix beats a substring");
assert.deepEqual(names("sof"), ["Software engineer", "Embedded software"]);
{ const m = rank("dev", R.e); assert.equal(R.e.name.slice(m.at, m.at + m.len).toLowerCase(), "dev"); }

// aliases name roles that exist
for (const [alias, list] of Object.entries(ALIASES)) for (const n of list) assert.ok(Object.values(LISTED_ROLES).some((r) => r.name === n), `${alias} -> ${n} exists`);
assert.deepEqual(names("sre"), ["DevOps and SRE"]);
assert.deepEqual(names("swe"), ["Software engineer"]);
assert.deepEqual(names("ml")[0], "Machine learning engineer");
assert.equal(names("ux")[0], "UI and UX designer");
assert.equal(names("SWE ")[0], "Software engineer");

// initials and fuzzy come last, and nonsense gives nothing
assert.equal(rank("mle", R.f).tier, 4);
assert.equal(rank("dsc", role("Data scientist")).tier, 6);
assert.deepEqual(names("zzz"), []);
assert.deepEqual(names("qxj"), []);
assert.deepEqual(names(""), []);
assert.deepEqual(names("   "), []);

// the Internship/Full-time switch
assert.equal(matches("software engineer", R, "job").length, 1);
assert.equal(matches("software engineer", R, "job")[0].key, "b");
assert.ok(matches("software", R, "intern").every((m) => m.role.level === "intern"));

// the field counts as a match, after names
assert.deepEqual(names("hardware"), ["Embedded software"]);

// ties keep the order they came in, and the result is the same when asked twice
{
  const same = { x: role("Data analyst"), y: role("Data analyst, Acme"), z: role("Data analysis") };
  assert.deepEqual(matches("data a", same, "intern").map((m) => m.key), ["x", "z", "y"]);
  assert.deepEqual(matches("data a", same, "intern"), matches("data a", same, "intern"));
  const twins = { p: role("Data wrangler"), q: role("Data wrangler") };
  assert.deepEqual(matches("data", twins, "intern").map((m) => m.key), ["p", "q"]);
}

// the limit
{
  const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`k${i}`, role(`Analyst ${i}`)]));
  assert.equal(suggest("analyst", many, "intern").length, 8);
  assert.equal(suggest("analyst", many, "intern", 3).length, 3);
  assert.equal(matches("analyst", many, "intern").length, 30);
}

// ghost text only completes what was typed
{
  const top = suggest("sof", R, "intern")[0];
  assert.equal(ghost("sof", top), "tware engineer");
  assert.equal(ghost("SOF", top), "tware engineer");
  assert.equal(ghost("software engineer", top), "");
  assert.equal(ghost("sre", suggest("sre", R, "intern")[0]), "");
  assert.equal(ghost("", top), "");
}

// the real menu: the common short names land on something
for (const [q, want] of [["swe", "Software engineer"], ["sre", "DevOps and SRE"], ["ml", "Machine learning engineer"], ["ux", "UI and UX designer"], ["pm", "Product manager"], ["nurse", "Registered nurse"]]) {
  assert.ok(suggest(q, LISTED_ROLES, "intern").some((m) => m.role.name === want), `${q} finds ${want}`);
}
assert.deepEqual(suggest("zzz", LISTED_ROLES, "intern"), []);
console.log("suggest ok");
