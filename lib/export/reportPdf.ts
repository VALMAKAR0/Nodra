/** Wochenblatt fürs Berichtsheft als PDF (A4 hoch): Tage, Ort, Stunden, Tätigkeit, Wochenbericht, Unterschriften */
import type { ReportDay } from "@/lib/db";
import { fmtFull, fmtShort, hoursText, placeLabel, weekdayShort, weekRange, weekStats, weekTitle } from "@/lib/report";
import { pdfSafe } from "./pdf";

export async function reportPdf(opts: { title: string; monday: string; days: ReportDay[]; summary: string; weekend?: boolean }): Promise<Blob> {
  const [{ default: pdfMake }, vfs] = await Promise.all([import("pdfmake/build/pdfmake"), import("pdfmake/build/vfs_fonts")]);
  const pm = pdfMake as unknown as { addVirtualFileSystem: (v: unknown) => void; createPdf: (d: unknown) => { getBlob: () => Promise<Blob> } };
  pm.addVirtualFileSystem((vfs as { default?: unknown }).default ?? vfs);
  const span = opts.weekend ? 7 : 5;
  const by = new Map(opts.days.map((d) => [d.date, d]));
  const st = weekStats(opts.monday, opts.days, "9999-12-31", span);
  const body = st.dates.map((date) => {
    const d = by.get(date);
    const h = d && d.place !== "frei" && d.place !== "krank" && d.hours ? hoursText(d.hours) : "";
    return [
      { text: `${weekdayShort(date)} ${fmtShort(date)}`, bold: true, noWrap: true },
      { text: d ? placeLabel(d.place) : "", noWrap: true },
      { text: h, alignment: "right", noWrap: true },
      { text: pdfSafe(d?.text.trim() || "") },
    ];
  });
  const head = ["Tag", "Ort", "Stunden", "Tätigkeit"].map((t, i) => ({ text: t, bold: true, fontSize: 9, color: "#444", alignment: i === 2 ? "right" : "left" }));
  const line = (w: number) => ({ canvas: [{ type: "line", x1: 0, y1: 0, x2: w, y2: 0, lineWidth: 0.6, lineColor: "#17171c" }] });
  const content: unknown[] = [
    { text: "Ausbildungsnachweis", fontSize: 18, bold: true },
    { text: `${pdfSafe(opts.title)}  ·  ${weekTitle(opts.monday)}  ·  ${weekRange(opts.monday, 5)}`, color: "#6b6b78", fontSize: 10, margin: [0, 2, 0, 12] },
    {
      table: { headerRows: 1, dontBreakRows: true, widths: ["auto", "auto", "auto", "*"], body: [head, ...body] },
      layout: "lightHorizontalLines",
    },
    { text: `Stunden in dieser Woche: ${hoursText(st.hours)}`, margin: [0, 8, 0, 0], bold: true },
    { text: "Wochenbericht", fontSize: 12, bold: true, margin: [0, 14, 0, 4] },
    { text: pdfSafe(opts.summary.trim()) || "–", lineHeight: 1.25 },
    {
      margin: [0, 48, 0, 0],
      unbreakable: true,
      columns: [
        { width: 220, stack: [line(220), { text: "Datum, Unterschrift Auszubildender", fontSize: 8, color: "#6b6b78", margin: [0, 3, 0, 0] }] },
        { width: "*", text: "" },
        { width: 220, stack: [line(220), { text: "Datum, Unterschrift Ausbilder", fontSize: 8, color: "#6b6b78", margin: [0, 3, 0, 0] }] },
      ],
    },
  ];
  return pm
    .createPdf({
      info: { title: `Ausbildungsnachweis ${weekTitle(opts.monday)}`, creator: "Nodra" },
      pageSize: "A4",
      pageMargins: [44, 44, 44, 48],
      defaultStyle: { font: "Roboto", fontSize: 10, color: "#17171c" },
      content,
      footer: () => ({ text: `Erstellt am ${fmtFull(new Date().toISOString().slice(0, 10))}`, alignment: "center", fontSize: 8, color: "#888", margin: [0, 12, 0, 0] }),
    })
    .getBlob();
}

export const reportPdfName = (title: string, monday: string) => `${title.replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "") || "berichtsheft"}-${weekTitle(monday).replace(/[ /]+/g, "-")}.pdf`;
