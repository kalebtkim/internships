/**
 * Toggles a heatmap over the resume on screen, in whatever program shows it. Run it again to hide it.
 * Linux with a wlroots-style compositor; needs grim, tesseract and quickshell.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";
import { CELL, colours, heatmap, textMask } from "../src/heat.ts";
import { score } from "../src/score.ts";
import { simulate } from "../src/simulate.ts";
import { findResume, readPpm, run, type Box, type Found, type Shot } from "./screen.ts";

const seconds = Number(process.argv[2] ?? 7.4);
if (!(seconds > 0)) {
  console.error("Usage: node overlay/overlay.ts [seconds]");
  process.exit(2);
}
const dir = `${process.env.XDG_RUNTIME_DIR ?? "/tmp"}/resume-heatmap`, lock = `${dir}/pid`;

if (existsSync(lock)) {
  const pid = +readFileSync(lock, "utf8");
  if (existsSync(`/proc/${pid}`) && readFileSync(`/proc/${pid}/cmdline`, "utf8").includes("overlay.ts")) {
    process.kill(pid);
    process.exit();
  }
}
mkdirSync(dir, { recursive: true, mode: 0o700 });
writeFileSync(lock, String(process.pid));

const output = process.env.NIRI_SOCKET
  ? (JSON.parse((await run("niri", ["msg", "-j", "focused-output"])).toString()) as { name: string; logical: { scale: number } }) : null;
const scale = output?.logical.scale ?? 1;
const capture = async () => readPpm(await run("grim", ["-t", "ppm", ...(output ? ["-o", output.name] : []), "-"]));

interface State { image?: string; box?: Box; score?: number; message?: string }
const show = (state: State) => writeFileSync(`${dir}/state.json`, JSON.stringify({ screen: output?.name ?? "", ...state }));

function png(width: number, height: number, rgba: Uint8ClampedArray): Buffer {
  const chunk = (type: string, body: Buffer) => {
    const out = Buffer.alloc(body.length + 12);
    out.writeUInt32BE(body.length);
    out.write(type, 4, "latin1");
    body.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, body.length + 8)), body.length + 8);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width);
  head.writeUInt32BE(height, 4);
  head.set([8, 6], 8);
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) rows.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  return Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "latin1"), chunk("IHDR", head), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}

let drawn = 0;
function draw({ box, layout, unit }: Found) {
  const heat = heatmap(layout, simulate(layout, { seconds }));
  const image = `${dir}/heat-${drawn++ % 2}.png`; // two names, so the viewer notices a new picture
  writeFileSync(image, png(heat.width, heat.height, colours(heat, textMask(layout), 0.24, 0.5)));
  const cell = (CELL * unit) / scale;
  show({ image, score: score(layout).total, box: { x: box.x / scale - cell / 2, y: box.y / scale - cell / 2, w: heat.width * cell, h: heat.height * cell } });
}

/** Has more than 1% of this part of the screen changed? Ignores a blinking cursor or a clock. */
function moved(a: Shot, b: Shot, { x, y, w, h }: Box): boolean {
  let changed = 0, all = 0;
  for (let j = y; j < y + h; j += 5) for (let i = x; i < x + w; i += 5) {
    const p = (j * a.width + i) * 3 + 1;
    all++;
    if (Math.abs(a.rgb[p] - b.rgb[p]) > 30) changed++;
  }
  return changed > all * 0.01;
}

const first = await capture();
show({ message: "Reading your resume…" });
const viewer = spawn("quickshell", ["-p", fileURLToPath(new URL("Overlay.qml", import.meta.url))],
  { stdio: "ignore", env: { ...process.env, RESUME_HEATMAP_STATE: `${dir}/state.json` } });
const quit = () => {
  viewer.kill();
  rmSync(dir, { recursive: true, force: true });
  process.exit();
};
for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(signal, quit);
viewer.on("error", (e) => { console.error(e.message); quit(); });
viewer.on("exit", quit);

let problem = "No resume found on this screen";
let found = await findResume(first).catch((e: NodeJS.ErrnoException) => {
  problem = e.code === "ENOENT" ? "Tesseract is not installed" : `Could not read the screen: ${e.message}`;
  return null;
});
if (!found) {
  show({ message: problem });
  await sleep(2500);
  quit();
}
const screen: Box = { x: 0, y: 0, w: first.width, h: first.height };
for (;;) {
  if (found) draw(found);
  else show({ message: "No resume on screen" });
  await sleep(300);
  const area = found?.box ?? screen;
  const before = await capture();
  do await sleep(350); while (!moved(before, await capture(), area));
  // Scrolled, resized or covered: clear it, wait for the screen to settle, and look again.
  show({ message: "Reading your resume…" });
  await sleep(150);
  let now = await capture();
  for (let last; last = now, await sleep(250), now = await capture(), moved(last, now, screen););
  show({}); // the bar would be read as part of the page
  await sleep(120);
  now = await capture();
  show({ message: "Reading your resume…" });
  found = await findResume(now);
}
