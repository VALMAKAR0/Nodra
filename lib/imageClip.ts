// Bilder in Seiten kopieren, ausschneiden und einfügen.
// Ein Bild besteht aus dem Anhang (mit Drehung, Zuschnitt und Farbe, wie bearbeitet) und der ausgefüllten Ebene (ann).
// Kopiert wird der Verweis auf den Anhang, nicht ein neues Bild: Eine Kopie mit Ausgefülltem bleibt deshalb bearbeitbar –
// Striche und Texte lassen sich weiter verschieben, radieren und ändern.

import { composite, parseAnn } from "@/lib/annot";
import { db } from "@/lib/db";

export type ImgAttrs = { att: string; width: number; align: string; wrap: boolean; ann: string | null };

let clip: ImgAttrs | null = null;
export const getImgClip = () => clip;

/** Bildknoten als HTML, so liest der Editor es beim Einfügen wieder ein (mit Anhang und Ausgefülltem) */
export function imgHtml(a: ImgAttrs): string {
  const img = document.createElement("img");
  img.setAttribute("data-att", a.att);
  img.setAttribute("data-width", String(a.width));
  if (a.align && a.align !== "center") img.setAttribute("data-align", a.align);
  if (a.wrap) img.setAttribute("data-wrap", "1");
  if (a.ann) img.setAttribute("data-ann", a.ann);
  img.setAttribute("alt", "");
  return img.outerHTML;
}

/** Das Bild als PNG für andere Apps: ohne oder mit eingerechnetem Ausgefülltem */
async function pngOf(att: string, ann: string | null): Promise<Blob | null> {
  const rec = await db.attachments.get(att);
  if (!rec) return null;
  const url = URL.createObjectURL(rec.blob);
  try {
    const src = ann ? await composite(url, parseAnn(ann)) : url;
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    c.getContext("2d")!.drawImage(img, 0, 0);
    return await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Kopieren (merkt sich das Bild in der App und legt es in die Zwischenablage, soweit das Gerät es erlaubt). true = auch in der Zwischenablage des Geräts */
export async function copyImage(a: ImgAttrs, withAnn: boolean): Promise<boolean> {
  const use: ImgAttrs = { ...a, ann: withAnn ? a.ann : null };
  clip = use;
  try {
    const items: Record<string, Blob> = { "text/html": new Blob([imgHtml(use)], { type: "text/html" }) };
    const png = await pngOf(use.att, use.ann);
    if (png) items["image/png"] = png;
    await navigator.clipboard.write([new ClipboardItem(items)]);
    return true;
  } catch {
    return false;
  }
}
