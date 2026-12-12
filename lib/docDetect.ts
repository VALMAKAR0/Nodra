import type { Quad } from "@/lib/imageEdit";

// Blatt im Foto finden: helles Papier vor dunklerem Grund. Schwelle nach Otsu, größte helle Fläche,
// konvexe Hülle, Viereck mit größter Fläche. Ohne Bibliothek, rechnet auf höchstens 400 px.

type Pt = [number, number];

export function detectQuad(src: HTMLCanvasElement | HTMLImageElement): Quad | null {
  const sw = src instanceof HTMLCanvasElement ? src.width : src.naturalWidth;
  const sh = src instanceof HTMLCanvasElement ? src.height : src.naturalHeight;
  if (!sw || !sh) return null;
  const k = Math.min(1, 400 / Math.max(sw, sh));
  const w = Math.max(8, Math.round(sw * k));
  const h = Math.max(8, Math.round(sh * k));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.filter = "blur(2px)";
  ctx.drawImage(src, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const g = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = (d[i * 4]! * 299 + d[i * 4 + 1]! * 587 + d[i * 4 + 2]! * 114) / 1000;
  const thr = otsu(g);
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) mask[i] = g[i]! > thr ? 1 : 0;
  // größte zusammenhängende helle Fläche
  const lab = new Int32Array(w * h).fill(-1);
  let best = -1;
  let bestN = 0;
  const stack: number[] = [];
  let cur = 0;
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || lab[i]! >= 0) continue;
    let n = 0;
    stack.push(i);
    lab[i] = cur;
    while (stack.length) {
      const j = stack.pop()!;
      n++;
      const x = j % w;
      const y = (j - x) / w;
      const nb = [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, y > 0 ? j - w : -1, y < h - 1 ? j + w : -1];
      for (const q of nb) if (q >= 0 && mask[q] && lab[q]! < 0) {
        lab[q] = cur;
        stack.push(q);
      }
    }
    if (n > bestN) {
      bestN = n;
      best = cur;
    }
    cur++;
  }
  if (best < 0 || bestN < w * h * 0.12) return null;
  // Randpunkte der Fläche
  const pts: Pt[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (lab[i] !== best) continue;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || lab[i - 1] !== best || lab[i + 1] !== best || lab[i - w] !== best || lab[i + w] !== best) pts.push([x, y]);
    }
  const hull = convexHull(pts);
  if (hull.length < 4) return null;
  const quad = maxQuad(hull);
  if (!quad) return null;
  const ordered = order(quad);
  const out = ordered.map(([x, y]) => [Math.min(1, Math.max(0, x / (w - 1))), Math.min(1, Math.max(0, y / (h - 1)))] as Pt) as Quad;
  // Blatt füllt das Bild fast ganz aus: nichts zu entzerren
  const area = Math.abs(polyArea(out));
  if (area > 0.97) return null;
  return out;
}

function otsu(g: Uint8Array): number {
  const hist = new Array<number>(256).fill(0);
  for (const v of g) hist[v]!++;
  const total = g.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i]!;
  let sumB = 0;
  let wB = 0;
  let max = 0;
  let thr = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]!;
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t]!;
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > max) {
      max = between;
      thr = t;
    }
  }
  return thr;
}

function convexHull(p: Pt[]): Pt[] {
  const pts = p.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Pt[] = [];
  for (const q of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: Pt[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const q = pts[i]!;
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

const polyArea = (q: Pt[]) => q.reduce((s, p, i) => s + p[0] * q[(i + 1) % q.length]![1] - q[(i + 1) % q.length]![0] * p[1], 0) / 2;

/** Viereck aus Hüllpunkten mit größter Fläche: Extrempunkte in gedrehten Diagonalrichtungen */
function maxQuad(hull: Pt[]): Pt[] | null {
  let best: Pt[] | null = null;
  let bestA = 0;
  for (let deg = 0; deg < 90; deg += 3) {
    const a = (deg * Math.PI) / 180;
    const dirs: Pt[] = [0, 1, 2, 3].map((i) => [Math.cos(a + (i * Math.PI) / 2 + Math.PI / 4), Math.sin(a + (i * Math.PI) / 2 + Math.PI / 4)]);
    const q = dirs.map((d) => hull.reduce((m, p) => (p[0] * d[0] + p[1] * d[1] > m[0] * d[0] + m[1] * d[1] ? p : m), hull[0]!));
    const ar = Math.abs(polyArea(order(q)));
    if (ar > bestA) {
      bestA = ar;
      best = q;
    }
  }
  return best;
}

/** Ecken ordnen: oben links, oben rechts, unten rechts, unten links */
function order(q: Pt[]): Pt[] {
  const cx = q.reduce((s, p) => s + p[0], 0) / q.length;
  const cy = q.reduce((s, p) => s + p[1], 0) / q.length;
  const byAng = q.slice().sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  // Start bei der Ecke mit kleinstem x+y
  let s = 0;
  for (let i = 1; i < byAng.length; i++) if (byAng[i]![0] + byAng[i]![1] < byAng[s]![0] + byAng[s]![1]) s = i;
  return [...byAng.slice(s), ...byAng.slice(0, s)];
}
