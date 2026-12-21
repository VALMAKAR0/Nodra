import { docPrims, sheetSize, type Prim } from "./render";
import type { Book, DrawingDoc } from "./types";

const f3 = (n: number) => (Math.round(n * 1000) / 1000).toString();

export function primPath(p: Prim) {
  const a = p.pts;
  const br = new Set(p.breaks ?? []);
  let d = `M${f3(a[0]!)} ${f3(a[1]!)}`;
  for (let i = 2; i < a.length; i += 2) d += `${br.has(i / 2) ? "M" : "L"}${f3(a[i]!)} ${f3(a[i + 1]!)}`;
  if (p.closed) d += "Z";
  return d;
}

export function toSvg(doc: DrawingDoc, opts?: { mode?: "print" | "screen"; color?: string; bg?: string; minW?: number; label?: string }): string {
  const [W, H] = sheetSize(doc.sheet);
  const color = opts?.color ?? "#000";
  const parts: string[] = [];
  const mw = opts?.minW ?? 0;
  for (const g of docPrims(doc, opts?.mode ?? "print", opts?.label)) {
    for (const q of g.prims) {
      const p = mw && q.w < mw ? { ...q, w: mw } : q;
      const dash = p.dash ? ` stroke-dasharray="${p.dash.join(" ")}"` : "";
      parts.push(
        p.fill
          ? `<path d="${primPath(p)}" fill="${color}" stroke="${color}" stroke-width="${f3(p.w)}"/>`
          : `<path d="${primPath(p)}" fill="none" stroke="${color}" stroke-width="${f3(p.w)}"${dash}/>`,
      );
    }
  }
  const bg = opts?.bg ? `<rect width="${W}" height="${H}" fill="${opts.bg}"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" stroke-linecap="round" stroke-linejoin="round">${bg}${parts.join("")}</svg>`;
}

const enc = new TextEncoder();

async function deflate(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const cs = new CompressionStream("deflate");
    const stream = new Blob([data as BlobPart]).stream().pipeThrough(cs);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

export function pdfContent(doc: DrawingDoc, label = ""): string {
  const [, H] = sheetSize(doc.sheet);
  const k = 72 / 25.4;
  const ops: string[] = [`${f3(k)} 0 0 ${f3(-k)} 0 ${f3(H * k)} cm`, "1 J 1 j 0 0 0 RG 0 0 0 rg"];
  let lw = -1;
  let dash = "";
  for (const g of docPrims(doc, "print", label)) {
    for (const p of g.prims) {
      if (p.w !== lw) {
        ops.push(`${f3(p.w)} w`);
        lw = p.w;
      }
      const d = p.dash && !p.fill ? `[${p.dash.map(f3).join(" ")}] 0 d` : "[] 0 d";
      if (d !== dash) {
        ops.push(d);
        dash = d;
      }
      const a = p.pts;
      const br = new Set(p.breaks ?? []);
      let s = `${f3(a[0]!)} ${f3(a[1]!)} m`;
      for (let i = 2; i < a.length; i += 2) s += ` ${f3(a[i]!)} ${f3(a[i + 1]!)} ${br.has(i / 2) ? "m" : "l"}`;
      s += p.fill ? " h B" : p.closed ? " h S" : " S";
      ops.push(s);
    }
  }
  return ops.join("\n");
}

/** Stelle im PDF, an der Nodra die ganze Zeichnung zum späteren Weiterzeichnen ablegt (Import liest sie wieder) */
export const PDF_BOOK_KEY = "/NodraBook";

export async function toPdf(docs: DrawingDoc | DrawingDoc[], title: string, book?: Book): Promise<Blob> {
  const list = Array.isArray(docs) ? docs : [docs];
  const k = 72 / 25.4;
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let pos = 0;
  const push = (b: Uint8Array | string) => {
    const u = typeof b === "string" ? enc.encode(b) : b;
    chunks.push(u);
    pos += u.length;
  };
  const obj = (n: number, s: string) => {
    offsets[n] = pos;
    push(`${n} 0 obj\n${s}\nendobj\n`);
  };
  const esc = (s: string) => s.replace(/[\\()]/g, (c) => "\\" + c).replace(/[^\x20-\x7e]/g, "?");
  const n = list.length;
  const pageNum = (i: number) => 3 + i * 2;
  const total = 3 + n * 2;
  const bookRaw = book ? enc.encode(JSON.stringify(book)) : null;
  const bookZ = bookRaw ? await deflate(bookRaw) : null;
  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  obj(1, `<< /Type /Catalog /Pages 2 0 R${bookRaw ? ` ${PDF_BOOK_KEY} ${total + 1} 0 R` : ""} >>`);
  obj(2, `<< /Type /Pages /Kids [${list.map((_, i) => `${pageNum(i)} 0 R`).join(" ")}] /Count ${n} >>`);
  for (let i = 0; i < n; i++) {
    const d = list[i]!;
    const [W, H] = sheetSize(d.sheet);
    obj(pageNum(i), `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f3(W * k)} ${f3(H * k)}] /Contents ${pageNum(i) + 1} 0 R /Resources << >> >>`);
    const raw = enc.encode(pdfContent(d, n > 1 ? `${i + 1}/${n}` : "1/1"));
    const z = await deflate(raw);
    const body = z ?? raw;
    offsets[pageNum(i) + 1] = pos;
    push(`${pageNum(i) + 1} 0 obj\n<< /Length ${body.length}${z ? " /Filter /FlateDecode" : ""} >>\nstream\n`);
    push(body);
    push("\nendstream\nendobj\n");
  }
  obj(total, `<< /Title (${esc(title)}) /Producer (Nodra) /Creator (Nodra) >>`);
  if (bookRaw) {
    const body = bookZ ?? bookRaw;
    offsets[total + 1] = pos;
    push(`${total + 1} 0 obj\n<< /Length ${body.length}${bookZ ? " /Filter /FlateDecode" : ""} /Subtype /NodraBook >>\nstream\n`);
    push(body);
    push("\nendstream\nendobj\n");
  }
  const last = total + (bookRaw ? 1 : 0);
  const xref = pos;
  let x = `xref\n0 ${last + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= last; i++) x += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  push(x);
  push(`trailer\n<< /Size ${last + 1} /Root 1 0 R /Info ${total} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks as BlobPart[], { type: "application/pdf" });
}

export async function toPng(doc: DrawingDoc, dpi = 200, label = ""): Promise<Blob> {
  const [W, H] = sheetSize(doc.sheet);
  const px = (mm: number) => Math.round((mm / 25.4) * dpi);
  const svg = toSvg(doc, { bg: "#fff", label });
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.decoding = "async";
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error("Bild konnte nicht erzeugt werden."));
      img.src = url;
    });
    const c = document.createElement("canvas");
    c.width = px(W);
    c.height = px(H);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("PNG fehlgeschlagen"))), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function toThumb(doc: DrawingDoc, maxPx = 360): Promise<string> {
  const [W, H] = sheetSize(doc.sheet);
  const k = maxPx / Math.max(W, H);
  const svg = toSvg({ ...doc, ents: doc.ents.filter((e) => e.t !== "xline") }, { bg: "#fff", minW: 0.9 / k }).replace(/width="[^"]+mm" height="[^"]+mm"/, `width="${Math.round(W * k)}" height="${Math.round(H * k)}"`);
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error("thumb"));
      img.src = url;
    });
    const c = document.createElement("canvas");
    c.width = Math.round(W * k);
    c.height = Math.round(H * k);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const webp = c.toDataURL("image/webp", 0.82);
    return webp.startsWith("data:image/webp") ? webp : c.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function download(blob: Blob, name: string): Promise<string | null> {
  const { saveFile } = await import("@/lib/saveFile");
  const r = await saveFile(blob, name);
  return r && r.where !== "Downloads" && r.where !== "Teilen" ? `Gespeichert unter ${r.where}: ${name}` : null;
}

const TRANS: Record<string, string> = { ä: "ae", ö: "oe", ü: "ue", Ä: "Ae", Ö: "Oe", Ü: "Ue", ß: "ss", Ø: "D", ø: "D", "⌀": "D" };

export const safeName = (s: string) =>
  (s.trim() || "Zeichnung")
    .replace(/[äöüÄÖÜßØø⌀]/g, (c) => TRANS[c] ?? "")
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9 ._-]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80) || "Zeichnung";
