import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { heatmap, seenAt, SKIPPED, summarise } from "../src/heat.ts";
import { buildLayout } from "../src/layout.ts";
import { layoutFromFile } from "../src/pdf-node.ts";
import { score } from "../src/score.ts";
import sectionModel from "../src/model/sections.json" with { type: "json" };
import { simulate, type SectionModel } from "../src/simulate.ts";

const file = (p: string) => new URL(p, import.meta.url);
const sample = await layoutFromFile(file("../public/sample.pdf"));
const columns = await layoutFromFile(file("fixtures/two-column.pdf"));
const empty = await layoutFromFile(file("fixtures/no-text.pdf"));
const line = (text: string) => sample.lines.find((l) => l.text.startsWith(text))!;

test("splits a one-column resume into its sections", () => {
  assert.deepEqual(sample.sections.map((s) => s.type),
    ["name", "contact", "education", "experience", "projects", "skills", "activities"]);
});

test("tells job titles from sentences that mention a year", () => {
  assert.equal(line("Software Engineering Intern").kind, "role");
  assert.equal(line("Found and fixed").kind, "text");
});

test("reads two columns one after the other, and later pages after both", () => {
  assert.deepEqual(columns.sections.map((s) => s.type),
    ["name", "contact", "skills", "education", "summary", "experience", "activities"]);
  assert.equal(columns.lines[0].text, "Priya Raman, Senior Product Designer");
  assert.equal(columns.lines.at(-1)!.page, 1);
});

test("the same resume always gives the same map", () => {
  assert.deepEqual(simulate(sample, { seconds: 7.4, runs: 5 }), simulate(sample, { seconds: 7.4, runs: 5 }));
});

test("every scan lasts exactly as long as asked and stays on the page", () => {
  for (const layout of [sample, columns]) for (const seconds of [1, 7.4, 60]) for (const scan of simulate(layout, { seconds, runs: 50 })) {
    const last = scan.at(-1)!;
    assert.ok(Math.abs(last.start + last.duration - seconds) < 1e-6);
    for (const f of scan) {
      const l = layout.lines[f.line], w = l.words[f.word];
      assert.ok(f.x >= w.x && f.x <= w.x + w.w && f.duration > 0);
    }
  }
});

test("a quick skim leaves lines uncoloured that a full read reaches", () => {
  const skipped = (seconds: number) => {
    const heat = heatmap(sample, simulate(sample, { seconds }));
    return sample.lines.filter((l) => l.words.every((w) => seenAt(heat, w.x + w.w / 2, l.y + l.h / 2) < SKIPPED)).length;
  };
  const quick = skipped(7.4), full = skipped(60);
  assert.ok(quick > sample.lines.length / 3, `${quick} skipped at 7 s`);
  assert.ok(full < quick / 3, `${full} skipped at 60 s`);
});

test("sections add up to all the time, with experience first", () => {
  const { sections } = summarise(sample, simulate(sample, { seconds: 7.4 }));
  assert.ok(Math.abs(sections.reduce((a, s) => a + s.share, 0) - 1) < 1e-6);
  assert.equal(sections.indexOf(sections.reduce((a, s) => (s.share > a.share ? s : a))), 3);
});

test("the score is the average of its parts, and a missing part counts as unseen", () => {
  const { total, facts } = score(sample);
  assert.ok(facts.every((f) => f.seen !== null && f.seen > 0 && f.seen <= 1));
  assert.equal(total, Math.round((facts.reduce((a, f) => a + f.seen!, 0) / facts.length) * 100));
  const words = sample.lines.filter((l) => sample.sections[l.section].type !== "skills").flatMap((l) => l.words);
  assert.equal(score(buildLayout(sample.pages, [words])).facts.find((f) => f.label === "Skills")!.seen, null);
});

test("a PDF without text gives nothing to scan, and the command says so", async () => {
  assert.equal(empty.words, 0);
  assert.deepEqual(simulate(empty, { seconds: 7.4 }), []);
  const run = promisify(execFile)(process.execPath, ["../cli.ts", "fixtures/no-text.pdf"].map((p) => fileURLToPath(file(p))));
  await assert.rejects(run, (e: { code: number; stderr: string }) => e.code === 1 && /no text/.test(e.stderr));
});

test("the calibration covers every kind of section, and a longer visit moves time to its section", () => {
  const model = sectionModel as SectionModel;
  assert.deepEqual(Object.keys(model.calibration!).sort(), Object.keys(model.types).sort());
  const share = (calibration: SectionModel["calibration"]) => summarise(sample, simulate(sample, { seconds: 7.4, runs: 300, model: { ...model, calibration } })).sections[2].share;
  assert.equal(sample.sections[2].type, "education");
  assert.ok(share({ ...model.calibration, education: [1, 0] }) > share({ ...model.calibration, education: [0, 0] }) + 0.05);
});
