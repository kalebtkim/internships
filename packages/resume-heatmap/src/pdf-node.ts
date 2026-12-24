import { readFile } from "node:fs/promises";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { readLayout, type Layout, type PdfDocument } from "./layout.ts";

export async function layoutFromFile(path: string | URL): Promise<Layout> {
  const doc = await getDocument({ data: new Uint8Array(await readFile(path)), verbosity: 0 }).promise;
  return readLayout(doc as unknown as PdfDocument);
}
