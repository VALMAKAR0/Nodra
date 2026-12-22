import { choiceColors, parseOptions } from "@/components/editor/choiceNode";
import { composite, parseAnn } from "@/lib/annot";
import { attachmentImage, drawingSvgs, formulaPng, freehandSvg, mindmapSvg, rasterUrl, svgUrl } from "./assets";
import type { Ctx } from "./html";
import { latexPlain } from "./latex";
import type { TNode } from "./tree";

// PDF mit pdfmake (Text bleibt markierbar), Zeichnungen als Vektor, Formeln, Freihand und Mindmaps als Bild
type C = Record<string, unknown>;
export type PdfOpts = { title: boolean; pages: boolean; toc: boolean };

const ACCENT = "#6d28d9";
const PDF_BG: Record<string, string> = { gelb: "#fdf3c4", gruen: "#d8f2df", blau: "#d9e6fb", rot: "#f9d9dc", grau: "#e6e6ea" };
const CALLOUT: Record<string, [string, string]> = { info: ["#eff6ff", "#2563eb"], tip: ["#f0fdf4", "#16a34a"], warn: ["#fffbeb", "#d97706"], danger: ["#fef2f2", "#dc2626"] };
const W = 515; // A4 Breite minus Ränder (40 pt)
const MM = 72 / 25.4;

// Roboto im PDF hat keine Pfeile, Haken und Emoji
const SAFE: Record<string, string> = { "→": "->", "⇒": "=>", "←": "<-", "↔": "<->", "↗": "", "✓": "ok", "✔": "ok", "☐": "[ ]", "☑": "[x]", "⌀": "Ø", "∅": "Ø" };
export const pdfSafe = (s: string) => s.replace(/[→⇒←↔↗✓✔☐☑⌀∅]/g, (c) => SAFE[c] ?? "").replace(/\p{Extended_Pictographic}\uFE0F?/gu, "");

async function runs(ns: TNode[], c: Ctx): Promise<C[]> {
  const out: C[] = [];
  for (const n of ns) {
    if (n.type === "text") {
      const m = n.marks ?? {};
      const r: C = { text: pdfSafe(n.text ?? "") };
      if (m.bold) r.bold = true;
      if (m.italic) r.italics = true;
      const deco = [m.underline || m.link ? "underline" : null, m.strike ? "lineThrough" : null].filter(Boolean);
      if (deco.length) r.decoration = deco.length > 1 ? deco : deco[0];
      if (m.sideNote) Object.assign(r, { italics: true, color: "#8a8a96", fontSize: 9 });
      if (m.code) Object.assign(r, { background: "#ececf2", color: "#7a1d4a" });
      if (m.highlight) r.background = (typeof m.highlight === "object" && (m.highlight.color as string)) || "#fef08a";
      if (typeof m.textStyle === "object" && m.textStyle.color) r.color = String(m.textStyle.color);
      if (typeof m.link === "object" && m.link.href) Object.assign(r, { link: String(m.link.href), color: "#2563eb" });
      out.push(r);
    } else if (n.type === "hardBreak") out.push({ text: "\n" });
    else if (n.type === "pageLink") out.push({ text: c.titleOf(String(n.attrs.id)) || String(n.attrs.title ?? ""), color: ACCENT, bold: true });
    else if (n.type === "choice") {
      const col = choiceColors(parseOptions(n.attrs.options), String(n.attrs.value ?? ""));
      out.push({ text: pdfSafe(String(n.attrs.value ?? "")), ...(col ? { background: col.bg, color: col.ink } : {}) });
    }
    // pdfmake kann keine Bilder im Fließtext: Formel im Text als lesbare Schreibweise
    else if (n.type === "inlineMath") out.push({ text: latexPlain(String(n.attrs.latex ?? "")), italics: true });
    else out.push(...(await runs(n.content, c)));
  }
  return out;
}

async function blocks(ns: TNode[], c: Ctx, width: number): Promise<C[]> {
  const out: C[] = [];
  for (const n of ns) {
    const b = await block(n, c, width);
    if (b) out.push(...(Array.isArray(b) ? b : [b]));
  }
  return out;
}

const fit = (w: number, h: number, maxW: number, maxH = 700) => {
  const k = Math.min(1, maxW / w, maxH / h);
  return { width: w * k, height: h * k };
};

async function listItems(n: TNode, c: Ctx, width: number): Promise<C[]> {
  const items: C[] = [];
  for (const it of n.content) {
    const inner = await blocks(it.content, c, width - 18);
    items.push(inner.length === 1 ? inner[0]! : { stack: inner });
  }
  return items;
}

async function block(n: TNode, c: Ctx, width: number): Promise<C | C[] | null> {
  switch (n.type) {
    case "paragraph":
      return { text: await runs(n.content, c), margin: [0, 0, 0, 6], ...(n.attrs.align ? { alignment: String(n.attrs.align) } : {}) };
    case "heading": {
      const l = Number(n.attrs.level) || 1;
      return { text: await runs(n.content, c), fontSize: [0, 18, 15, 13][l] ?? 12, bold: true, margin: [0, l === 1 ? 12 : 8, 0, 6], tocItem: true, tocMargin: [(l - 1) * 14, 0, 0, 0], headlineLevel: l, ...(n.attrs.align ? { alignment: String(n.attrs.align) } : {}) };
    }
    case "bulletList":
      return { ul: await listItems(n, c, width), margin: [0, 0, 0, 6] };
    case "orderedList":
      return { ol: await listItems(n, c, width), start: Number(n.attrs.start) || 1, type: ({ a: "lower-alpha", A: "upper-alpha", i: "lower-roman", I: "upper-roman" } as Record<string, string>)[String(n.attrs.kind)] ?? "decimal", margin: [0, 0, 0, 6] };
    case "taskList": {
      const rows: C[] = [];
      for (const it of n.content) {
        const done = it.attrs.checked === true || it.attrs.checked === "true";
        const box: C = {
          canvas: [
            { type: "rect", x: 0, y: 2, w: 9, h: 9, r: 2, lineWidth: 1, lineColor: done ? ACCENT : "#888", color: done ? ACCENT : undefined },
            ...(done ? [{ type: "polyline", points: [{ x: 2, y: 6.5 }, { x: 4, y: 8.5 }, { x: 7.5, y: 4 }], lineWidth: 1.4, lineColor: "#fff" }] : []),
          ],
          width: 14,
        };
        const body = await blocks(it.content, c, width - 14);
        rows.push({ columns: [box, { stack: body, ...(done ? { color: "#777" } : {}) }], columnGap: 4 });
      }
      return { stack: rows, margin: [0, 0, 0, 6] };
    }
    case "blockquote":
      return {
        table: { widths: ["*"], body: [[{ stack: await blocks(n.content, c, width - 14), color: "#444" }]] },
        layout: { vLineWidth: (i: number) => (i === 0 ? 2.5 : 0), hLineWidth: () => 0, vLineColor: () => ACCENT, paddingLeft: () => 10 },
        margin: [0, 2, 0, 8],
      };
    case "codeBlock":
      return {
        table: { widths: ["*"], body: [[{ text: pdfSafe(n.content.map((t) => t.text ?? "").join("")), fontSize: 9.5, preserveLeadingSpaces: true }]] },
        layout: { fillColor: () => "#f4f4f8", hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: () => 8, paddingRight: () => 8, paddingTop: () => 6, paddingBottom: () => 6 },
        margin: [0, 2, 0, 8],
      };
    case "horizontalRule": {
      const w = (width * (Number(n.attrs.width) || 100)) / 100;
      return { canvas: [{ type: "line", x1: (width - w) / 2, y1: 0, x2: (width + w) / 2, y2: 0, lineWidth: 0.4 * (Number(n.attrs.thick) || 1.5), lineColor: "#bbb" }], margin: [0, 6, 0, 10] };
    }
    case "toc":
      return { toc: { title: { text: "Inhalt", bold: true, fontSize: 13, margin: [0, 0, 0, 6] } }, margin: [0, 0, 0, 10] };
    case "table": {
      const body: C[][] = [];
      let cols = 0;
      for (const r of n.content) {
        const row: C[] = [];
        for (const cell of r.content) {
          const cs = Number(cell.attrs.colspan) || 1;
          const fill = cell.attrs.bg ? (PDF_BG[String(cell.attrs.bg)] ?? String(cell.attrs.bg)) : undefined;
          row.push({ stack: await blocks(cell.content, c, width / Math.max(1, r.content.length)), ...(cell.type === "tableHeader" ? { bold: true, fillColor: "#f0f0f5" } : {}), ...(fill ? { fillColor: fill } : {}), ...(cell.attrs.align ? { alignment: String(cell.attrs.align) } : {}), ...(cs > 1 ? { colSpan: cs } : {}) });
          for (let i = 1; i < cs; i++) row.push({});
        }
        cols = Math.max(cols, row.length);
        body.push(row);
      }
      for (const r of body) while (r.length < cols) r.push({ text: "" });
      return cols ? { table: { widths: Array(cols).fill("*"), body }, layout: { hLineColor: () => "#d4d4dc", vLineColor: () => "#d4d4dc", hLineWidth: () => 0.6, vLineWidth: () => 0.6 }, margin: [0, 2, 0, 8] } : null;
    }
    case "image": {
      const img = n.attrs.att ? await attachmentImage(String(n.attrs.att), true) : null;
      if (!img) return null;
      const pct = (Number(n.attrs.width) || 100) / 100;
      const src = await composite(img.url, parseAnn(n.attrs.ann)).catch(() => img.url);
      return { image: src, ...fit(img.w, img.h, width * pct), alignment: String(n.attrs.align ?? "center"), margin: [0, 2, 0, 8] };
    }
    case "fileAttachment":
      return { text: "Datei: " + String(n.attrs.name ?? ""), color: "#555", margin: [0, 0, 0, 6] };
    case "callout": {
      const [bg, fg] = CALLOUT[String(n.attrs.kind)] ?? CALLOUT.info!;
      return {
        table: { widths: ["*"], body: [[{ stack: await blocks(n.content, c, width - 20) }]] },
        layout: { fillColor: () => bg, hLineWidth: () => 0, vLineWidth: (i: number) => (i === 0 ? 3 : 0), vLineColor: () => fg, paddingLeft: () => 10, paddingRight: () => 10, paddingTop: () => 6, paddingBottom: () => 4 },
        margin: [0, 2, 0, 8],
      };
    }
    case "detailsSummary":
      return { text: await runs(n.content, c), bold: true, margin: [0, 4, 0, 4] };
    case "detailsContent":
      return { stack: await blocks(n.content, c, width - 12), margin: [12, 0, 0, 4] };
    case "blockMath": {
      const f = await formulaPng(String(n.attrs.latex ?? ""), true);
      return f ? { image: f.url, ...fit(f.w * 0.75, f.h * 0.75, width), alignment: "center", margin: [0, 4, 0, 10] } : { text: String(n.attrs.latex ?? ""), alignment: "center", italics: true };
    }
    case "drawing":
      return drawingSvgs(n.attrs.data).map((s) => ({ svg: s.svg, ...fit(s.wmm * MM, s.hmm * MM, width, 720), margin: [0, 4, 0, 10] }));
    case "freehand": {
      const f = freehandSvg(n.attrs.data);
      return { image: await rasterUrl(svgUrl(f.svg), f.w, f.h, 1.5), ...fit(f.w, f.h, width), margin: [0, 4, 0, 10] };
    }
    case "mindmap": {
      const m = mindmapSvg(n.attrs.data, c.titleOf, c.title);
      return { image: await rasterUrl(svgUrl(m.svg), m.w, m.h, 2), ...fit(m.w, m.h, width), margin: [0, 4, 0, 10] };
    }
    default:
      return n.content.length ? { stack: await blocks(n.content, c, width) } : null;
  }
}

export async function toPdf(tree: TNode[], c: Ctx, o: PdfOpts, tags: string[] = []): Promise<Blob> {
  const [{ default: pdfMake }, vfs] = await Promise.all([import("pdfmake/build/pdfmake"), import("pdfmake/build/vfs_fonts")]);
  const pm = pdfMake as unknown as { addVirtualFileSystem: (v: unknown) => void; createPdf: (d: unknown) => { getBlob: () => Promise<Blob> } };
  pm.addVirtualFileSystem((vfs as { default?: unknown }).default ?? vfs);
  const content: C[] = [];
  if (o.title) {
    content.push({ text: pdfSafe(c.title), fontSize: 24, bold: true, margin: [0, 0, 0, tags.length ? 2 : 14] });
    if (tags.length) content.push({ text: tags.map((t) => "#" + t).join("  "), color: "#6b6b78", fontSize: 10, margin: [0, 0, 0, 14] });
  }
  const hasHeads = tree.some((n) => n.type === "heading");
  if (o.toc && hasHeads) content.push({ toc: { title: { text: "Inhalt", bold: true, fontSize: 14, margin: [0, 0, 0, 6] } }, margin: [0, 0, 0, 16] });
  content.push(...(await blocks(tree, c, W)));
  const doc = {
    info: { title: c.title, creator: "Nodra" },
    pageSize: "A4",
    pageMargins: [40, 44, 40, o.pages ? 48 : 40],
    defaultStyle: { font: "Roboto", fontSize: 10.5, lineHeight: 1.25, color: "#17171c" },
    content,
    footer: o.pages ? (cur: number, all: number) => ({ text: `${cur} / ${all}`, alignment: "center", fontSize: 8.5, color: "#888", margin: [0, 16, 0, 0] }) : undefined,
    pageBreakBefore: (node: { headlineLevel?: number; startPosition: { top: number }; pageNumbers: number[] }, after: unknown[]) =>
      !!node.headlineLevel && after.length === 0 && node.startPosition.top > 700,
  };
  return pm.createPdf(doc).getBlob();
}

