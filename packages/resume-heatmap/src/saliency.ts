/** Neural saliency (UNISAL, trained on where people look in pictures) for one rendered page. */
import * as ort from "onnxruntime-web/wasm";
import wasm from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import type { Layout } from "./layout.ts";

const W = 288, H = 384, MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
let session: Promise<ort.InferenceSession> | undefined;

async function pageSaliency(page: HTMLCanvasElement): Promise<Float32Array> {
  ort.env.wasm.wasmPaths = { wasm };
  ort.env.wasm.numThreads = 1;
  session ??= ort.InferenceSession.create(`${import.meta.env.BASE_URL}saliency.onnx`);
  const small = new OffscreenCanvas(W, H).getContext("2d")!;
  small.imageSmoothingQuality = "high";
  small.drawImage(page, 0, 0, W, H);
  const { data } = small.getImageData(0, 0, W, H);
  const input = new Float32Array(3 * W * H);
  for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) input[c * W * H + i] = (data[i * 4 + c] / 255 - MEAN[c]) / STD[c];
  const { logp } = await (await session).run({ page: new ort.Tensor("float32", input, [1, 3, H, W]) });
  return (logp.data as Float32Array).map(Math.exp);
}

/** Mean saliency under each line, relative to the average line on its page. */
export async function lineProminence(layout: Layout, canvases: HTMLCanvasElement[]): Promise<number[]> {
  const out = layout.lines.map(() => 1);
  for (const [n, page] of layout.pages.entries()) {
    const ids = layout.lines.flatMap((l, i) => (l.page === n ? [i] : []));
    if (!ids.length) continue;
    const map = await pageSaliency(canvases[n]);
    const means = ids.map((i) => {
      const l = layout.lines[i];
      const x0 = Math.floor((l.x / page.width) * W), x1 = Math.max(x0 + 1, Math.ceil(((l.x + l.w) / page.width) * W));
      const y0 = Math.floor(((l.y - page.top) / page.height) * H), y1 = Math.max(y0 + 1, Math.ceil(((l.y - page.top + l.h) / page.height) * H));
      let sum = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) sum += map[y * W + x] ?? 0;
      return sum / ((y1 - y0) * (x1 - x0));
    });
    const average = means.reduce((a, b) => a + b) / means.length;
    ids.forEach((i, k) => { out[i] = Math.max(means[k] / average, 0.1); });
  }
  return out;
}
