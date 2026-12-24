/** Prints how many simulated recruiters look at each line: npm run scan -- resume.pdf [seconds] */
import { summarise } from "./src/heat.ts";
import { layoutFromFile } from "./src/pdf-node.ts";
import { simulate } from "./src/simulate.ts";

const [file, time = "7.4"] = process.argv.slice(2), seconds = Number(time);
if (!file || !(seconds > 0)) {
  console.error("Usage: npm run scan -- resume.pdf [seconds]");
  process.exit(2);
}
const layout = await layoutFromFile(file);
if (!layout.words) {
  console.error(`${file} has no text in it. Scanned or image-only PDFs cannot be read.`);
  process.exit(1);
}
const { lines, sections } = summarise(layout, simulate(layout, { seconds }));
layout.sections.forEach((s, i) => {
  console.log(`\n${s.title}: ${Math.round(sections[i].share * 100)}% of the time, seen by ${Math.round(sections[i].seen * 100)}%`);
  for (const l of s.lines) console.log(`${String(Math.round(lines[l] * 100)).padStart(4)}%  ${layout.lines[l].text.slice(0, 100)}`);
});
