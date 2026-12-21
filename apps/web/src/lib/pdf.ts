import type { Slide } from "@signstage/shared";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

const RENDER_WIDTH = 1280;
const MAX_PAGES = 200;

/**
 * Renders each PDF page to a JPEG (1280 px wide) and pulls out its text.
 * pdf.js loads only when a PDF is chosen, keeping it out of the main bundle.
 */
export async function readPdf(file: File, onProgress?: (page: number, pages: number) => void): Promise<Slide[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = Math.min(pdf.numPages, MAX_PAGES);
  const slides: Slide[] = [];
  try {
    for (let n = 1; n <= pages; n++) {
      onProgress?.(n, pages);
      const page = await pdf.getPage(n);
      const unscaled = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: RENDER_WIDTH / unscaled.width });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport }).promise;
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : " ") : ""))
        .join("")
        .replace(/[ \t]+/g, " ")
        .replace(/ ?\n ?/g, "\n")
        .trim();
      slides.push({ index: n - 1, imageDataUrl: canvas.toDataURL("image/jpeg", 0.8), text });
      page.cleanup();
    }
  } finally {
    await pdf.destroy();
  }
  return slides;
}
