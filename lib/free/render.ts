import { getStroke } from "perfect-freehand";
import { annSvgInner } from "@/lib/annot";
import { FREE_W, type FreeBg, type FreeDoc, type FreeItem, type Shape, type Stroke } from "./types";

// Umriss eines Strichs als SVG-Pfad (perfect-freehand), Marker breit und flach

const strokeCache = new WeakMap<Stroke, string>();

function outlinePath(pts: number[][]): string {
  if (!pts.length) return "";
  const d: (string | number)[] = ["M", pts[0]![0]!.toFixed(2), pts[0]![1]!.toFixed(2), "Q"];
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i]!;
    const [x1, y1] = pts[(i + 1) % pts.length]!;
    d.push(x0!.toFixed(2), y0!.toFixed(2), ((x0! + x1!) / 2).toFixed(2), ((y0! + y1!) / 2).toFixed(2));
  }
  d.push("Z");
  return d.join(" ");
}

export function strokePath(s: Stroke, live = false): string {
  if (!live) {
    const c = strokeCache.get(s);
    if (c) return c;
  }
  const input: number[][] = [];
  for (let i = 0; i + 2 < s.pts.length; i += 3) input.push([s.pts[i]!, s.pts[i + 1]!, s.pts[i + 2] ?? 0.5]);
  const marker = s.tool === "marker";
  const hasPressure = input.some((p) => p[2] !== 0.5);
  const out = getStroke(input, {
    size: marker ? s.size * 3.2 : s.size * 1.6,
    thinning: marker ? 0 : 0.55,
    smoothing: 0.6,
    streamline: 0.45,
    simulatePressure: !marker && !hasPressure,
    last: !live,
    start: { cap: !marker },
    end: { cap: !marker },
  });
  const p = outlinePath(out);
  if (!live) strokeCache.set(s, p);
  return p;
}

export function shapeSvg(s: Shape): string {
  const [a, b] = [s.a, s.b];
  const st = `fill="none" stroke="${s.color}" stroke-width="${s.size}" stroke-linecap="round" stroke-linejoin="round"`;
  if (s.t === "rect") return `<rect x="${Math.min(a[0], b[0])}" y="${Math.min(a[1], b[1])}" width="${Math.abs(b[0] - a[0])}" height="${Math.abs(b[1] - a[1])}" ${st}/>`;
  if (s.t === "ellipse") return `<ellipse cx="${(a[0] + b[0]) / 2}" cy="${(a[1] + b[1]) / 2}" rx="${Math.abs(b[0] - a[0]) / 2}" ry="${Math.abs(b[1] - a[1]) / 2}" ${st}/>`;
  let head = "";
  if (s.t === "arrow") {
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const L = Math.max(10, s.size * 4);
    const p1 = [b[0] - L * Math.cos(ang - 0.45), b[1] - L * Math.sin(ang - 0.45)];
    const p2 = [b[0] - L * Math.cos(ang + 0.45), b[1] - L * Math.sin(ang + 0.45)];
    head = `<path d="M${p1[0]} ${p1[1]} L${b[0]} ${b[1]} L${p2[0]} ${p2[1]}" ${st}/>`;
  }
  return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" ${st}/>${head}`;
}

export function itemSvg(it: FreeItem): string {
  if (it.t === "stroke") return `<path d="${strokePath(it)}" fill="${it.color}"${it.tool === "marker" ? ' fill-opacity="0.35"' : ""}/>`;
  return shapeSvg(it);
}

export const BG_STEP = 25;

export function bgSvg(bg: FreeBg, h: number, line = "#d9d9e3"): string {
  if (bg === "leer") return "";
  const out: string[] = [];
  if (bg === "kariert") {
    for (let x = BG_STEP; x < FREE_W; x += BG_STEP) out.push(`M${x} 0V${h}`);
    for (let y = BG_STEP; y < h; y += BG_STEP) out.push(`M0 ${y}H${FREE_W}`);
    return `<path d="${out.join("")}" stroke="${line}" stroke-width="0.8" fill="none"/>`;
  }
  if (bg === "liniert") {
    for (let y = BG_STEP * 1.4; y < h; y += BG_STEP * 1.4) out.push(`M0 ${y.toFixed(1)}H${FREE_W}`);
    return `<path d="${out.join("")}" stroke="${line}" stroke-width="0.9" fill="none"/>`;
  }
  for (let x = BG_STEP; x < FREE_W; x += BG_STEP) for (let y = BG_STEP; y < h; y += BG_STEP) out.push(`M${x} ${y}h0.01`);
  return `<path d="${out.join("")}" stroke="#b9b9c6" stroke-width="2.4" stroke-linecap="round" fill="none"/>`;
}

/** Ganze Fläche als SVG (Vorschau in der Bibliothek, Export) */
/** Ausfüll-Ebene des Vollbild-Editors, auf Breite 800 umgerechnet */
export const annLayerSvg = (d: FreeDoc): string => (d.a?.length ? `<g transform="scale(0.8)">${annSvgInner({ v: 1, items: d.a })}</g>` : "");

export function freeSvg(d: FreeDoc, opts?: { bg?: string; grid?: boolean }): string {
  const body = annLayerSvg(d) + d.items.map(itemSvg).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FREE_W} ${d.h}" width="${FREE_W}" height="${d.h}"><rect width="${FREE_W}" height="${d.h}" fill="${opts?.bg ?? "#fff"}"/>${opts?.grid === false ? "" : bgSvg(d.bg, d.h)}${body}</svg>`;
}

/** Vorschaubild als data-URL (PNG), für Freihand-Seiten in der Bibliothek */
export async function freeThumb(d: FreeDoc, maxPx = 360): Promise<string> {
  const svg = freeSvg(d);
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error("svg"));
      img.src = url;
    });
    const k = maxPx / FREE_W;
    const c = document.createElement("canvas");
    c.width = Math.round(FREE_W * k);
    c.height = Math.round(Math.min(d.h, FREE_W) * k);
    const g = c.getContext("2d")!;
    g.drawImage(img, 0, 0, FREE_W * k, d.h * k);
    return c.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}
