// PDF-Seiten als Bilder: damit lässt sich ein Aufgabenblatt wie ein Foto beschriften (Ausfüllen).
// pdf.js wird erst beim Gebrauch geladen.

export type PdfPage = { dataUrl: string; w: number; h: number };

export const MAX_PDF_PAGES = 30;

/** Seiten eines PDFs als JPEG-Bilder, längste Seite etwa maxSide Pixel */
export async function renderPdfPages(bytes: Uint8Array, opts: { maxSide?: number; maxPages?: number; onProgress?: (i: number, n: number) => void } = {}): Promise<{ pages: PdfPage[]; total: number }> {
  const pdfjs = await import("pdfjs-dist");
  // Arbeiter im Hauptprozess laufen lassen: keine eigene Worker-Datei (.mjs), die manche Android-WebViews nicht als Skript ausliefern
  const g = globalThis as { pdfjsWorker?: unknown };
  if (!g.pdfjsWorker) g.pdfjsWorker = await import("pdfjs-dist/build/pdf.worker.min.mjs");
  const maxSide = opts.maxSide ?? 1800;
  const task = pdfjs.getDocument({ data: bytes.slice() });
  const doc = await task.promise;
  const total = doc.numPages;
  const n = Math.min(total, opts.maxPages ?? MAX_PDF_PAGES);
  const pages: PdfPage[] = [];
  try {
    for (let i = 1; i <= n; i++) {
      opts.onProgress?.(i, n);
      const page = await doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(3, maxSide / Math.max(base.width, base.height));
      const vp = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Seite ließ sich nicht zeichnen.");
      // weißer Grund, damit transparente Seiten nicht schwarz werden
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
      pages.push({ dataUrl: canvas.toDataURL("image/jpeg", 0.88), w: canvas.width, h: canvas.height });
      canvas.width = canvas.height = 0;
      page.cleanup();
    }
  } finally {
    void task.destroy();
  }
  return { pages, total };
}
