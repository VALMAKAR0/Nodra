import type { AnnItem } from "@/lib/annot";

// Freihand-Fläche: Striche und einfache Formen in logischen Einheiten (Breite 800)
export const FREE_W = 800;

export type FreeTool = "pen" | "marker" | "eraser" | "lasso" | "line" | "arrow" | "rect" | "ellipse";
export type FreeBg = "leer" | "kariert" | "liniert" | "punkte";

/** Strich: Punkte als x, y, Druck hintereinander */
export type Stroke = { id: string; t: "stroke"; tool: "pen" | "marker"; color: string; size: number; pts: number[] };
export type Shape = { id: string; t: "line" | "arrow" | "rect" | "ellipse"; color: string; size: number; a: [number, number]; b: [number, number] };
export type FreeItem = Stroke | Shape;

/** a: Ebene aus dem Vollbild-Editor (Breite 1000), liegt unter den Strichen */
export type FreeDoc = { v: 1; h: number; bg: FreeBg; items: FreeItem[]; a?: AnnItem[] };

export const newFree = (h = 420, bg: FreeBg = "kariert"): FreeDoc => ({ v: 1, h, bg, items: [] });

export function parseFree(s: string | null | undefined): FreeDoc {
  try {
    const d = JSON.parse(String(s ?? "")) as Partial<FreeDoc>;
    if (d && Array.isArray(d.items)) return { v: 1, h: Math.max(160, Number(d.h) || 420), bg: (d.bg as FreeBg) ?? "kariert", items: d.items as FreeItem[], ...(Array.isArray(d.a) && d.a.length ? { a: d.a } : {}) };
  } catch {}
  return newFree();
}

export const FREE_COLORS = ["#17171c", "#6d28d9", "#2563eb", "#16a34a", "#dc2626", "#f59e0b"];
export const FREE_SIZES = [2, 4, 7];

export const fid = () => Math.random().toString(36).slice(2, 10);

/** Umfang eines Elements */
export function itemBox(it: FreeItem): [number, number, number, number] {
  if (it.t === "stroke") {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i + 1 < it.pts.length; i += 3) {
      x0 = Math.min(x0, it.pts[i]!); x1 = Math.max(x1, it.pts[i]!);
      y0 = Math.min(y0, it.pts[i + 1]!); y1 = Math.max(y1, it.pts[i + 1]!);
    }
    const r = it.size * (it.tool === "marker" ? 2 : 1);
    return [x0 - r, y0 - r, x1 + r, y1 + r];
  }
  const r = it.size;
  return [Math.min(it.a[0], it.b[0]) - r, Math.min(it.a[1], it.b[1]) - r, Math.max(it.a[0], it.b[0]) + r, Math.max(it.a[1], it.b[1]) + r];
}

/** Punkte eines Elements für Treffer und Lasso */
export function itemPoints(it: FreeItem): [number, number][] {
  if (it.t === "stroke") {
    const out: [number, number][] = [];
    for (let i = 0; i + 1 < it.pts.length; i += 3) out.push([it.pts[i]!, it.pts[i + 1]!]);
    return out;
  }
  const [a, b] = [it.a, it.b];
  if (it.t === "rect") return [a, [b[0], a[1]], b, [a[0], b[1]], a];
  if (it.t === "ellipse") {
    const c: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const rx = Math.abs(b[0] - a[0]) / 2;
    const ry = Math.abs(b[1] - a[1]) / 2;
    return Array.from({ length: 33 }, (_, k) => [c[0] + rx * Math.cos((k / 32) * Math.PI * 2), c[1] + ry * Math.sin((k / 32) * Math.PI * 2)] as [number, number]);
  }
  return [a, b];
}

export function moveItem(it: FreeItem, dx: number, dy: number): FreeItem {
  if (it.t === "stroke") {
    const pts = it.pts.slice();
    for (let i = 0; i + 1 < pts.length; i += 3) {
      pts[i] = pts[i]! + dx;
      pts[i + 1] = pts[i + 1]! + dy;
    }
    return { ...it, pts };
  }
  return { ...it, a: [it.a[0] + dx, it.a[1] + dy], b: [it.b[0] + dx, it.b[1] + dy] };
}
