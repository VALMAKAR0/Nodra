import { db, type Page } from "@/lib/db";
import { toPdf as drawingPdf } from "@/lib/draw/export";
import { pages, parseBook } from "@/lib/draw/types";
import { collectHeads, toHtml, type Ctx } from "./html";
import { toMarkdown, toText } from "./md";
import type { PdfOpts } from "./pdf";
import { resolveFormulas } from "./tableFormulas";
import { pageTree } from "./tree";

export async function exportPage(page: Page, format: "pdf" | "md" | "txt" | "html" | "docx", opts: PdfOpts & { scale?: boolean }): Promise<{ blob: Blob; ext: string }> {
  const tree = resolveFormulas(await pageTree(page));
  const titles = new Map((await db.pages.toArray()).map((p) => [p.id, p.title]));
  const c: Ctx = { titleOf: (id?: string) => (id ? (titles.get(id) ?? "") : ""), title: page.title || "Ohne Titel", heads: collectHeads(tree) };
  const tags = page.tags ?? [];
  if (format === "html") return { blob: new Blob([await toHtml(tree, c, tags)], { type: "text/html;charset=utf-8" }), ext: "html" };
  if (format === "docx") {
    const { toDocx } = await import("./docx");
    return { blob: await toDocx(tree, c, tags), ext: "docx" };
  }
  if (format === "md") return { blob: new Blob([await toMarkdown(tree, c, tags)], { type: "text/markdown;charset=utf-8" }), ext: "md" };
  if (format === "txt") return { blob: new Blob([toText(tree, c)], { type: "text/plain;charset=utf-8" }), ext: "txt" };
  // Zeichnungsseite: wie im Zeichner als Vektor in echter Blattgröße
  const draw = page.kind === "drawing" ? tree.find((n) => n.type === "drawing") : undefined;
  if (draw && opts.scale !== false) {
    const book = parseBook(String(draw.attrs.data ?? ""));
    return { blob: await drawingPdf(pages(book), page.title), ext: "pdf" };
  }
  let mod: typeof import("./pdf");
  try {
    mod = await import("./pdf");
  } catch {
    throw new Error("Der PDF-Export braucht beim allerersten Mal Internet. Danach geht er auch offline.");
  }
  const { toPdf } = mod;
  return { blob: await toPdf(tree, c, opts, tags), ext: "pdf" };
}

/** Export-Bausteine im Hintergrund laden, damit PDF und Import später auch offline gehen (Web-App) */
export function prefetchExport() {
  const go = () => {
    void import("./pdf").then(() => import("pdfmake/build/pdfmake")).then(() => import("pdfmake/build/vfs_fonts")).catch(() => {});
    void import("marked").catch(() => {});
  };
  const w = window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void };
  if (w.requestIdleCallback) w.requestIdleCallback(go, { timeout: 8000 });
  else setTimeout(go, 4000);
}
