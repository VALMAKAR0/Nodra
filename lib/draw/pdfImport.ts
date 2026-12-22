import { inflateSync, unzlibSync } from "fflate";
import { PDF_BOOK_KEY } from "./export";
import { eid, FORMATS, newDrawing, newSheet, parseBook, type Book, type Ent, type Format, type LineType, type P, type SheetDoc } from "./types";

// PDF → Zeichnung. Nodra-PDFs tragen die ganze Zeichnung in sich (Maße, Schraffuren, Text …) und kommen unverändert zurück.
// Andere PDFs mit Vektorgrafik (CAD, Druck aus anderen Programmen) werden als Linien und Polylinien übernommen.

export type PdfImport = { book: Book; mode: "nodra" | "vektor"; warnings: string[] };

const MM = 25.4 / 72;
const MAX_ENTS = 40000;

function latin(bytes: Uint8Array): string {
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += 8192) parts.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
  return parts.join("");
}
function toBytes(s: string): Uint8Array {
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255;
  return u;
}

type Stream = { num: number; dict: string; data: Uint8Array };

/** Alle Objekte mit Datenstrom, ohne Kreuzverweistabelle (die fehlt oder liegt bei neueren PDFs in Objektströmen) */
function streams(src: string): Stream[] {
  const out: Stream[] = [];
  const re = /(\d+)\s+\d+\s+obj\s*<<((?:(?!endobj)[\s\S])*?)>>\s*stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const start = m.index + m[0].length;
    // /Length gilt, wenn danach wirklich „endstream“ folgt: gepackte Daten dürfen selbst auf Zeilenende-Bytes enden
    const len = /\/Length\s+(\d+)\b(?!\s+\d+\s+R)/.exec(m[2]!);
    const at = len ? start + Number(len[1]) : -1;
    const fits = at >= 0 && /^[\r\n]{0,2}endstream/.test(src.slice(at, at + 11));
    const end = src.indexOf("endstream", fits ? at : start);
    if (end < 0) break;
    let stop = fits ? at : end;
    if (!fits && src[stop - 1] === "\n") stop--;
    if (!fits && src[stop - 1] === "\r") stop--;
    out.push({ num: Number(m[1]), dict: m[2]!, data: toBytes(src.slice(start, stop)) });
    re.lastIndex = end + 9;
  }
  return out;
}

function decode(s: Stream): Uint8Array | null {
  if (!/\/Filter/.test(s.dict)) return s.data;
  if (!/\/FlateDecode|\/Fl\b/.test(s.dict) || /\/(ASCII85Decode|LZWDecode|DCTDecode|JPXDecode|CCITTFaxDecode|RunLengthDecode|ASCIIHexDecode)/.test(s.dict)) return null;
  try {
    return unzlibSync(s.data);
  } catch {
    try {
      return inflateSync(s.data);
    } catch {
      return null;
    }
  }
}

/** Linienart aus Strichstärke (mm) und Strichmuster */
function lineType(w: number, dash: number[]): LineType {
  if (dash.length) return dash.some((d) => d < 0.05 * Math.max(...dash, 1)) ? "mittel" : "verdeckt";
  return w >= 0.9 ? "sehrbreit" : w >= 0.55 ? "breit" : "schmal";
}

type M = [number, number, number, number, number, number];
const cat = (m: M, n: M): M => [
  m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5],
];

const WS = /[\s\0]/;
const DELIM = /[\s\0()<>[\]{}/%]/;

/** Seiteninhalt lesen: alle Wege (Strich und Fläche) als Linien und Polylinien in Blatt-mm (y nach oben) */
function contentToEnts(text: string, box: [number, number], warn: Set<string>): Ent[] {
  const ents: Ent[] = [];
  let ctm: M = [1, 0, 0, 1, 0, 0];
  let lw = 1;
  let dash: number[] = [];
  const stack: { ctm: M; lw: number; dash: number[] }[] = [];
  let path: { pts: P[]; closed: boolean }[] = [];
  const a: number[] = [];
  let arr: number[] | null = null;
  let lastArr: number[] = [];
  const pt = (x: number, y: number): P => [
    Math.round(((ctm[0] * x + ctm[2] * y + ctm[4]) * MM - box[0]) * 1000) / 1000,
    Math.round(((ctm[1] * x + ctm[3] * y + ctm[5]) * MM - box[1]) * 1000) / 1000,
  ];
  const scale = () => Math.sqrt(Math.abs(ctm[0] * ctm[3] - ctm[1] * ctm[2]));
  const add = (p: P) => {
    if (!path.length) path.push({ pts: [p], closed: false });
    else path[path.length - 1]!.pts.push(p);
  };
  const bez = (p0: P, p1: P, p2: P, p3: P) => {
    for (let i = 1; i <= 8; i++) {
      const t = i / 8, u = 1 - t;
      add([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
    }
  };
  const last = (): P | null => {
    const s = path[path.length - 1];
    return s ? s.pts[s.pts.length - 1]! : null;
  };
  const paint = (stroke: boolean, fill: boolean, close: boolean) => {
    const w = lw * scale() * MM;
    const d = dash.map((x) => x * scale() * MM);
    for (const sp of path) {
      if (ents.length >= MAX_ENTS) {
        warn.add(`Es wurden nur die ersten ${MAX_ENTS} Linien übernommen.`);
        break;
      }
      const pts = sp.pts.filter((p, i, o) => i === 0 || Math.hypot(p[0] - o[i - 1]![0], p[1] - o[i - 1]![1]) > 1e-4);
      if (pts.length < 2) continue;
      let closed = sp.closed || close;
      let ps = pts;
      if (ps.length > 2 && Math.hypot(ps[0]![0] - ps[ps.length - 1]![0], ps[0]![1] - ps[ps.length - 1]![1]) < 1e-4) {
        ps = ps.slice(0, -1);
        closed = true;
      }
      if (!stroke && fill) {
        // Flächen (Pfeilspitzen, Füllungen) nur als Umriss, winzige Flächen weglassen
        const xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]);
        if ((Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) < 0.8) continue;
        closed = true;
      }
      const lt = stroke ? lineType(w, d) : "schmal";
      if (ps.length === 2 && !closed) ents.push({ id: eid(), t: "line", a: ps[0]!, b: ps[1]!, lt } as Ent);
      else if (ps.length >= 2) ents.push({ id: eid(), t: "poly", pts: ps, closed: closed && ps.length > 2, lt } as Ent);
    }
    path = [];
  };

  const n = text.length;
  let i = 0;
  while (i < n) {
    const c = text[i]!;
    if (WS.test(c)) { i++; continue; }
    if (c === "%") { while (i < n && text[i] !== "\n" && text[i] !== "\r") i++; continue; }
    if (c === "(") {
      let depth = 1;
      i++;
      while (i < n && depth) {
        const ch = text[i]!;
        if (ch === "\\") i++;
        else if (ch === "(") depth++;
        else if (ch === ")") depth--;
        i++;
      }
      continue;
    }
    if (c === "<") { if (text[i + 1] === "<") i += 2; else { while (i < n && text[i] !== ">") i++; i++; } continue; }
    if (c === ">") { i++; continue; }
    if (c === "[") { arr = []; i++; continue; }
    if (c === "]") { lastArr = arr ?? []; arr = null; i++; continue; }
    if (c === "/") { i++; while (i < n && !DELIM.test(text[i]!)) i++; continue; }
    let j = i;
    while (j < n && !DELIM.test(text[j]!)) j++;
    const word = text.slice(i, j);
    i = j > i ? j : i + 1;
    if (/^[-+]?(\d+\.?\d*|\.\d+)$/.test(word)) {
      const v = parseFloat(word);
      if (arr) arr.push(v);
      else a.push(v);
      continue;
    }
    const g = (k: number) => a[a.length - k] ?? 0;
    switch (word) {
      case "q": stack.push({ ctm, lw, dash }); break;
      case "Q": { const s = stack.pop(); if (s) ({ ctm, lw, dash } = s); break; }
      case "cm": if (a.length >= 6) ctm = cat([g(6), g(5), g(4), g(3), g(2), g(1)], ctm); break;
      case "w": lw = g(1); break;
      case "d": dash = lastArr.filter((x) => x > 0 || lastArr.length > 1); if (dash.every((x) => x === 0)) dash = []; break;
      case "m": path.push({ pts: [pt(g(2), g(1))], closed: false }); break;
      case "l": add(pt(g(2), g(1))); break;
      case "c": { const p0 = last(); if (p0) bez(p0, pt(g(6), g(5)), pt(g(4), g(3)), pt(g(2), g(1))); break; }
      case "v": { const p0 = last(); if (p0) bez(p0, p0, pt(g(4), g(3)), pt(g(2), g(1))); break; }
      case "y": { const p0 = last(); if (p0) bez(p0, pt(g(4), g(3)), pt(g(2), g(1)), pt(g(2), g(1))); break; }
      case "h": { const s = path[path.length - 1]; if (s) s.closed = true; break; }
      case "re": {
        const x = g(4), y = g(3), w = g(2), h = g(1);
        path.push({ pts: [pt(x, y), pt(x + w, y), pt(x + w, y + h), pt(x, y + h)], closed: true });
        break;
      }
      case "S": paint(true, false, false); break;
      case "s": paint(true, false, true); break;
      case "f": case "F": case "f*": paint(false, true, true); break;
      case "B": case "B*": paint(true, true, false); break;
      case "b": case "b*": paint(true, true, true); break;
      case "n": path = []; break;
      case "BT": warn.add("Text aus Schriftarten kann nicht als Zeichnung übernommen werden und fehlt."); break;
      case "BI": {
        // eingebettetes Bild überspringen
        const m = /\sEI(\s|$)/.exec(text.slice(i));
        i = m ? i + m.index + m[0].length : n;
        break;
      }
      default: break;
    }
    a.length = 0;
  }
  return ents;
}

const FORMAT_LIST: Format[] = ["A5", "A4", "A3", "A2", "A1", "A0"];

export function importPdf(bytes: Uint8Array, name: string): PdfImport {
  const src = latin(bytes);
  if (!src.startsWith("%PDF") && !src.slice(0, 1024).includes("%PDF")) throw new Error(`„${name}“ ist kein PDF.`);
  const list = streams(src);
  const warnings: string[] = [];

  // 1. Nodra-PDF: die Zeichnung steckt im Dokument
  const key = new RegExp(PDF_BOOK_KEY + "\\s+(\\d+)\\s+0\\s+R").exec(src);
  if (key) {
    const s = list.find((x) => x.num === Number(key[1]));
    const raw = s ? decode(s) : null;
    if (raw) {
      const book = parseBook(new TextDecoder().decode(raw));
      if (book.sheets.some((x) => x.ents.length)) return { book, mode: "nodra", warnings };
    }
  }

  // 2. Vektorgrafik lesen
  const boxes = [...src.matchAll(/\/MediaBox\s*\[\s*(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s*\]/g)].map((m) => [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])] as const);
  const skip = /\/Type\s*\/(ObjStm|XRef|Metadata|Font|FontDescriptor|EmbeddedFile)|\/Subtype\s*\/(Image|Form|Type1C|CIDFontType0C|OpenType|TrueType|Type1|NodraBook)|\/Length1|\/FunctionType|\/ShadingType|\/PatternType/;
  const warn = new Set<string>();
  const pages: { ents: Ent[]; box: readonly [number, number, number, number] }[] = [];
  let objStm = false;
  for (const s of list) {
    if (/\/Type\s*\/ObjStm/.test(s.dict)) objStm = true;
    if (skip.test(s.dict)) continue;
    const data = decode(s);
    if (!data) continue;
    const text = latin(data);
    if (!/(^|\s)(re|l|c|m)(\s|$)/.test(text) || !/(^|\s)(S|s|f|F|B|b|f\*|B\*)(\s|$)/.test(text)) continue;
    const box = boxes[pages.length] ?? boxes[0] ?? ([0, 0, 595.276, 841.89] as const);
    const ents = contentToEnts(text, [box[0] * MM, box[1] * MM], warn);
    if (ents.length) pages.push({ ents, box });
  }
  if (!pages.length) {
    throw new Error(
      objStm
        ? `„${name}“: dieses PDF ist anders aufgebaut und ließ sich nicht lesen. Am besten aus Nodra oder als „PDF 1.4“ speichern.`
        : `„${name}“ enthält keine Linien zum Übernehmen (gescannt oder nur Text?).`,
    );
  }
  warnings.push(...warn);
  const title = name.replace(/\.pdf$/i, "");
  const sheets: SheetDoc[] = pages.map((p, k) => {
    const W = (p.box[2] - p.box[0]) * MM, H = (p.box[3] - p.box[1]) * MM;
    const hit = FORMAT_LIST.find((f) => {
      const [x, y] = FORMATS[f];
      return (Math.abs(W - x) < 3 && Math.abs(H - y) < 3) || (Math.abs(W - y) < 3 && Math.abs(H - x) < 3);
    });
    const d = newDrawing({
      format: hit ?? "frei",
      orient: W > H ? "quer" : "hoch",
      ...(hit ? {} : { size: [Math.round(W * 10) / 10, Math.round(H * 10) / 10] as [number, number] }),
      scale: [1, 1],
      frame: false,
      titleBlock: false,
      picked: true,
    });
    d.sheet.fields.title = pages.length > 1 ? `${title} ${k + 1}` : title;
    d.ents = p.ents;
    return newSheet(d, `Blatt ${k + 1}`);
  });
  if (pages.length) warnings.unshift("Als Linien übernommen (Maße und Schraffuren sind nur Linien). Maßstab 1:1 in Blatt-Millimetern.");
  return { book: { v: 2, sheets }, mode: "vektor", warnings };
}
