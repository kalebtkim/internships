import type { Layout, SectionType } from "./layout.ts";
import { simulate } from "./simulate.ts";

/** `seen` is the share of recruiters who take the fact in, or null if the resume does not have it. */
export interface Fact { label: string; seen: number | null }

/** Average quick screen in Ladders (2018). The score always uses it, so scores can be compared. */
const SKIM = 7.4;

/** Runs of title, employer and date lines: one per job or degree. */
function entries(layout: Layout, type: SectionType): number[][] {
  const out: number[][] = [];
  for (const s of layout.sections) if (s.type === type) s.lines.forEach((id, n) => {
    if (layout.lines[id].kind !== "role") return;
    if (n && layout.lines[s.lines[n - 1]].kind === "role") out.at(-1)!.push(id);
    else out.push([id]);
  });
  return out;
}

/** How much of what recruiters look for they take in during a quick skim, from 0 to 100. */
export function score(layout: Layout): { total: number; facts: Fact[] } {
  const scans = simulate(layout, { seconds: SKIM, runs: 1000 }).map((s) => new Set(s.map((f) => f.line)));
  const seen = (ids: number[] | undefined) =>
    ids?.length ? scans.filter((s) => ids.some((id) => s.has(id))).length / scans.length : null;
  const inside = (types: SectionType[], keep: (id: number) => boolean) =>
    layout.sections.filter((s) => types.includes(s.type)).flatMap((s) => s.lines).filter(keep);
  const body = (id: number) => layout.lines[id].kind !== "heading";

  const [latest, previous] = entries(layout, "experience");
  const facts: Fact[] = [
    { label: "Latest job", seen: seen(latest) },
    { label: "Previous job", seen: seen(previous) },
    { label: "Education", seen: seen(inside(["education"], body)) },
    { label: "Skills", seen: seen(inside(["skills"], body)) },
    { label: "A result with a number", seen: seen(inside(["experience", "projects"], (id) => {
      const { kind, text } = layout.lines[id];
      return (kind === "lead" || kind === "text") && /\d/.test(text);
    })) },
  ];
  return { total: Math.round((facts.reduce((a, f) => a + (f.seen ?? 0), 0) / facts.length) * 100), facts };
}
