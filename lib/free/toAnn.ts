import { normBox, type AnnItem, type AnnLine, type Pt } from "@/lib/annot";
import { FREE_W, type FreeDoc, type FreeItem } from "./types";
import { ANN_W } from "@/lib/annot";

// Freihand-Fläche (Breite 800) ↔ Ausfüllen-Ebene (Breite 1000): Faktor 1,25

export const FREE_K = ANN_W / FREE_W;

const r1 = (v: number) => Math.round(v * 10) / 10;

export function freeItemToAnn(it: FreeItem): AnnItem | null {
  const k = FREE_K;
  if (it.t === "stroke") {
    const pts: Pt[] = [];
    const pr: number[] = [];
    for (let i = 0; i + 1 < it.pts.length; i += 3) {
      pts.push([r1(it.pts[i]! * k), r1(it.pts[i + 1]! * k)]);
      pr.push(it.pts[i + 2] ?? 0.5);
    }
    if (!pts.length) return null;
    if (it.tool === "marker") return { t: "s", c: it.color, w: r1(it.size * 4), pts, o: 0.4, m: true };
    const real = pr.some((p) => p !== 0.5);
    return { t: "s", c: it.color, w: r1(it.size * 1.6 * k * 0.8), pts, ...(real ? { pk: "brush" as const, pr } : {}) };
  }
  const a: Pt = [it.a[0] * k, it.a[1] * k];
  const b: Pt = [it.b[0] * k, it.b[1] * k];
  const w = r1(it.size * k);
  if (it.t === "line" || it.t === "arrow") {
    const l: AnnLine = { t: "l", c: it.color, w, a, b };
    if (it.t === "arrow") {
      l.ar = true;
      l.ah = "solid";
    }
    return l;
  }
  const n = normBox(a[0], a[1], b[0] - a[0], b[1] - a[1]);
  return { t: it.t === "ellipse" ? "e" : "r", c: it.color, w, x: n.x, y: n.y, bw: n.bw, bh: n.bh };
}

/** Alles der Fläche als Ausfüllen-Elemente: erst die Ausfüll-Ebene, darüber die Striche und Formen */
export function freeToAnn(d: FreeDoc): AnnItem[] {
  const out: AnnItem[] = [...(d.a ?? [])];
  for (const it of d.items) {
    const x = freeItemToAnn(it);
    if (x) out.push(x);
  }
  return out;
}
