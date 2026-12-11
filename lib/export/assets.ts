import katex from "katex";
import { db } from "@/lib/db";
import { toSvg } from "@/lib/draw/export";
import { parseBook } from "@/lib/draw/types";
import { freeSvg } from "@/lib/free/render";
import { parseFree } from "@/lib/free/types";
import { mindSvg } from "@/lib/mind/svg";
import { parseMind } from "@/lib/mind/types";

// Bilder, Zeichnungen, Formeln für den Export

export const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const blobUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });

export type Img = { url: string; w: number; h: number; mime: string; name: string };

const size = (url: string) =>
  new Promise<[number, number]>((res) => {
    const i = new Image();
    i.onload = () => res([i.naturalWidth || 1, i.naturalHeight || 1]);
    i.onerror = () => res([1, 1]);
    i.src = url;
  });

/** Anhang als data-URL mit Größe; png/jpeg erzwingbar (PDF kann kein WebP oder GIF) */
export async function attachmentImage(id: string, pngJpegOnly = false): Promise<Img | null> {
  const a = await db.attachments.get(id);
  if (!a) return null;
  let url = await blobUrl(a.blob);
  const [w, h] = await size(url);
  let mime = a.mime;
  if (pngJpegOnly && !/^image\/(png|jpe?g)$/.test(mime)) {
    url = await rasterUrl(url, w, h, 1);
    mime = "image/png";
  }
  return { url, w, h, mime, name: a.name };
}

export async function attachmentFile(id: string) {
  return (await db.attachments.get(id)) ?? null;
}

/** SVG- oder Bild-URL auf ein PNG zeichnen */
export async function rasterUrl(src: string, w: number, h: number, k = 2): Promise<string> {
  const img = new Image();
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error("bild"));
    img.src = src;
  });
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}

export const svgUrl = (svg: string) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);

/** Zeichenblätter als SVG (jedes Blatt einzeln), Größe in mm */
export function drawingSvgs(data: unknown): { svg: string; wmm: number; hmm: number }[] {
  const book = parseBook(String(data ?? ""));
  return book.sheets.map((d, i) => {
    const svg = toSvg(d, { bg: "#fff", label: book.sheets.length > 1 ? `${i + 1}/${book.sheets.length}` : undefined });
    const m = svg.match(/width="([\d.]+)mm" height="([\d.]+)mm"/);
    return { svg, wmm: Number(m?.[1] ?? 297), hmm: Number(m?.[2] ?? 210) };
  });
}

export function freehandSvg(data: unknown) {
  const d = parseFree(String(data ?? ""));
  return { svg: freeSvg(d), w: 800, h: d.h };
}

export function mindmapSvg(data: unknown, titleOf: (id?: string) => string, title: string) {
  return mindSvg(parseMind(String(data ?? ""), title), titleOf, title);
}

/** Formel als MathML (HTML-Export, ohne Schriftdateien) */
export const mathMl = (latex: string, display: boolean) => katex.renderToString(latex, { output: "mathml", displayMode: display, throwOnError: false });

/** Formel als PNG für das PDF: MathML in einem SVG gezeichnet */
export async function formulaPng(latex: string, display: boolean): Promise<{ url: string; w: number; h: number } | null> {
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;left:-9999px;top:0;font-size:20px;line-height:1.2;color:#000;background:#fff;padding:2px 3px;display:inline-block;white-space:nowrap";
  box.innerHTML = mathMl(latex, display);
  document.body.appendChild(box);
  const r = box.getBoundingClientRect();
  const w = Math.ceil(r.width), h = Math.ceil(r.height);
  box.style.position = "static";
  box.style.left = "";
  const xml = new XMLSerializer().serializeToString(box);
  box.remove();
  if (!w || !h) return null;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject width="100%" height="100%">${xml}</foreignObject></svg>`;
  try {
    return { url: await rasterUrl(svgUrl(svg), w, h, 3), w, h };
  } catch {
    return null;
  }
}
