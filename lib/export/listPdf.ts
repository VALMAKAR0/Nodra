/** Listen (Stückliste, Zuschnitt, Material, Kanten, Plattenaufteilung) als PDF, quer auf A4 */
import { pdfSafe } from "./pdf";

export type PdfSvg = { svg: string; w: number; h: number; caption: string };
export type PdfSection = { title: string; note?: string; head?: string[]; rows?: string[][]; right?: number[]; svgs?: PdfSvg[] };

type C = Record<string, unknown>;

export async function listPdf(title: string, sections: PdfSection[]): Promise<Blob> {
  const [{ default: pdfMake }, vfs] = await Promise.all([import("pdfmake/build/pdfmake"), import("pdfmake/build/vfs_fonts")]);
  const pm = pdfMake as unknown as { addVirtualFileSystem: (v: unknown) => void; createPdf: (d: unknown) => { getBlob: () => Promise<Blob> } };
  pm.addVirtualFileSystem((vfs as { default?: unknown }).default ?? vfs);
  const content: C[] = [{ text: pdfSafe(title), fontSize: 18, bold: true, margin: [0, 0, 0, 2] }, { text: new Date().toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" }), color: "#6b6b78", fontSize: 9, margin: [0, 0, 0, 10] }];
  sections.forEach((s, i) => {
    content.push({ text: pdfSafe(s.title), fontSize: 13, bold: true, margin: [0, i ? 14 : 4, 0, 3] });
    if (s.note) content.push({ text: pdfSafe(s.note), color: "#6b6b78", fontSize: 8.5, margin: [0, 0, 0, 5] });
    if (s.head && s.rows) {
      // die Spalte mit dem längsten Text nimmt den Rest der Breite
      const widest = s.head.map((h, c) => Math.max(h.length, ...s.rows!.map((r) => (r[c] ?? "").length)));
      const flex = widest.indexOf(Math.max(...widest));
      content.push({
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: s.head.map((_, c) => (c === flex ? "*" : "auto")),
          body: [
            s.head.map((h, c) => ({ text: pdfSafe(h), bold: true, fontSize: 9, color: "#444", alignment: s.right?.includes(c) ? "right" : "left" })),
            ...(s.rows.length ? s.rows : [s.head.map((_, c) => (c === 0 ? "keine Einträge" : ""))]).map((r) => r.map((t, c) => ({ text: pdfSafe(t), fontSize: 9, alignment: s.right?.includes(c) ? "right" : "left" }))),
          ],
        },
        layout: "lightHorizontalLines",
      });
    }
    if (s.svgs?.length) {
      for (let k = 0; k < s.svgs.length; k += 2) {
        content.push({
          columns: s.svgs.slice(k, k + 2).map((g) => ({ stack: [{ text: pdfSafe(g.caption), fontSize: 8.5, margin: [0, 6, 0, 2] }, { svg: g.svg, width: 360, height: (360 * g.h) / g.w }], width: 372 })),
          columnGap: 10,
          unbreakable: true,
        });
      }
    }
  });
  return pm
    .createPdf({
      info: { title, creator: "Nodra" },
      pageSize: "A4",
      pageOrientation: "landscape",
      pageMargins: [36, 36, 36, 40],
      defaultStyle: { font: "Roboto", fontSize: 9.5, color: "#17171c" },
      content,
      footer: (cur: number, all: number) => ({ text: `${cur} / ${all}`, alignment: "center", fontSize: 8, color: "#888", margin: [0, 12, 0, 0] }),
    })
    .getBlob();
}
