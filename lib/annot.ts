// Ausfüllen auf Bildern: Striche und Textfelder in eigener Ebene, Koordinaten auf 1000 Einheiten Bildbreite.
// Das Bild selbst bleibt unverändert.

export type AnnStroke = { t: "s"; c: string; w: number; pts: [number, number][] };
export type AnnText = { t: "x"; x: number; y: number; s: string; c: string; h: number };
export type AnnItem = AnnStroke | AnnText;
export type Ann = { v: 1; items: AnnItem[] };

export const ANN_W = 1000;

export function parseAnn(raw: unknown): Ann | null {
  if (!raw || typeof raw !== "string") return null;
  try {
    const a = JSON.parse(raw) as Ann;
    return a && Array.isArray(a.items) && a.items.length ? a : null;
  } catch {
    return null;
  }
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const strokePath = (pts: [number, number][]) => {
  if (!pts.length) return "";
  if (pts.length === 1) return `M${pts[0]![0]} ${pts[0]![1]}l0.01 0`;
  let d = `M${pts[0]![0].toFixed(1)} ${pts[0]![1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i]![0] + pts[i + 1]![0]) / 2;
    const my = (pts[i]![1] + pts[i + 1]![1]) / 2;
    d += `Q${pts[i]![0].toFixed(1)} ${pts[i]![1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  const l = pts[pts.length - 1]!;
  return d + `L${l[0].toFixed(1)} ${l[1].toFixed(1)}`;
};

/** SVG-Inhalt der Ebene (ohne äußeres svg), Höhe h in Einheiten */
export function annSvgInner(a: Ann): string {
  return a.items
    .map((it) =>
      it.t === "s"
        ? `<path d="${strokePath(it.pts)}" fill="none" stroke="${it.c}" stroke-width="${it.w}" stroke-linecap="round" stroke-linejoin="round"/>`
        : it.s
            .split("\n")
            .map((ln, i) => `<text x="${it.x}" y="${it.y + i * it.h * 1.25}" font-size="${it.h}" fill="${it.c}" font-family="Instrument Sans, system-ui, sans-serif" dominant-baseline="hanging">${esc(ln)}</text>`)
            .join(""),
    )
    .join("");
}

/** Bild mit Ebene zu einem Bild zusammenrechnen (für Vollbild und Export) */
export async function composite(url: string, a: Ann | null, mime = "image/png"): Promise<string> {
  if (!a) return url;
  const img = new Image();
  img.src = url;
  await img.decode();
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  const k = w / ANN_W;
  ctx.scale(k, k);
  for (const it of a.items) {
    if (it.t === "s") {
      ctx.strokeStyle = it.c;
      ctx.lineWidth = it.w;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke(new Path2D(strokePath(it.pts)));
    } else {
      ctx.fillStyle = it.c;
      ctx.font = `${it.h}px "Instrument Sans", system-ui, sans-serif`;
      ctx.textBaseline = "top";
      it.s.split("\n").forEach((ln, i) => ctx.fillText(ln, it.x, it.y + i * it.h * 1.25));
    }
  }
  return c.toDataURL(mime, 0.92);
}
