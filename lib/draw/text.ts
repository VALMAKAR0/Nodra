import { GLYPHS } from "./fontData";
import type { P } from "./types";

type Glyph = [number, number[][]];

const circle = (cx: number, cy: number, r: number, n = 16) => {
  const out: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push(cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  return out;
};

const dots = (x: number, y: number): number[][] => [
  [x - 3, y, x - 3, y + 1.2],
  [x + 3, y, x + 3, y + 1.2],
];

function withDots(base: string, upper: boolean): Glyph {
  const g = GLYPHS[base] ?? [16, []];
  const cx = g[0] / 2;
  return [g[0], [...g[1], ...dots(cx, upper ? -2.6 : 3.6)]];
}

const EXTRA: Record<string, Glyph> = {
  "Ä": withDots("A", true),
  "Ö": withDots("O", true),
  "Ü": withDots("U", true),
  "ä": withDots("a", false),
  "ö": withDots("o", false),
  "ü": withDots("u", false),
  "ß": [19, [[4, 22, 4, 6, 5, 3, 7, 1.5, 10, 1, 12.5, 1.6, 14, 3.2, 14.2, 5.8, 12.6, 8.2, 9.5, 10, 13, 11, 15.5, 13.2, 16.3, 16.2, 15.6, 19.2, 13.6, 21.3, 10.6, 22, 8.6, 21.6]]],
  "°": [12, [circle(6, 4.5, 2.6, 12)]],
  "Ø": [20, [circle(10, 12.5, 7.5, 24), [4.4, 22.5, 15.6, 1.8]]],
  "±": [20, [[10, 6, 10, 16], [5, 11, 15, 11], [5, 20, 15, 20]]],
  "×": [20, [[5, 8, 15, 18], [15, 8, 5, 18]]],
  "–": [20, [[3, 13, 17, 13]]],
  "—": [24, [[2, 13, 22, 13]]],
  "„": [10, [[4, 21, 3, 24], [7, 21, 6, 24]]],
  "“": [10, [[4, 1, 3, 4], [7, 1, 6, 4]]],
  "²": [12, [[2, 4, 3, 2.5, 5, 2, 7, 2.5, 8, 4, 7.5, 5.5, 2, 10, 8.5, 10]]],
  "³": [12, [[2, 2, 8, 2, 5, 5.5, 7, 6, 8, 7.5, 7.5, 9.3, 5.5, 10, 3.5, 9.7, 2, 8.8]]],
};
EXTRA["⌀"] = EXTRA["Ø"]!;
EXTRA["ø"] = EXTRA["Ø"]!;
EXTRA["’"] = GLYPHS["'"] ?? [8, []];

const glyph = (ch: string): Glyph => EXTRA[ch] ?? GLYPHS[ch] ?? GLYPHS["?"] ?? [16, []];

// Abstände nach DIN EN ISO 3098-1, Schriftform B (h = Schrifthöhe):
// Strichbreite d = h/10 (beim Zeichnen), Zeichenabstand a = 0,2 h, Wortabstand e = 0,6 h.
// Die Zeichenformen stammen aus der Hershey-Strichschrift, die Abstände werden je Zeichen aus der Tintenbreite neu gesetzt.
const UNIT = 21;
const A_GAP = 0.2 * UNIT;
const E_GAP = 0.6 * UNIT;
const metrics = new Map<string, { x0: number; w: number }>();
function metric(ch: string) {
  let m = metrics.get(ch);
  if (m) return m;
  const [adv, strokes] = glyph(ch);
  let x0 = Infinity;
  let x1 = -Infinity;
  for (const st of strokes)
    for (let i = 0; i < st.length; i += 2) {
      x0 = Math.min(x0, st[i]!);
      x1 = Math.max(x1, st[i]!);
    }
  m = Number.isFinite(x0) ? { x0, w: x1 - x0 } : { x0: 0, w: ch === " " ? E_GAP - 2 * A_GAP : adv * 0.5 };
  metrics.set(ch, m);
  return m;
}

export const textWidth = (s: string, h: number) => {
  const k = h / UNIT;
  let w = 0;
  let n = 0;
  for (const ch of s) {
    w += metric(ch).w;
    n++;
  }
  return Math.max(0, w + Math.max(0, n - 1) * A_GAP) * k;
};

const SLANT = Math.tan((15 * Math.PI) / 180);

export function textStrokes(s: string, h: number, slant = false): { lines: P[][]; width: number } {
  const k = h / UNIT;
  const lines: P[][] = [];
  let x = 0;
  let first = true;
  for (const ch of s) {
    if (!first) x += A_GAP;
    first = false;
    const [, strokes] = glyph(ch);
    const m = metric(ch);
    for (const st of strokes) {
      const pts: P[] = [];
      for (let i = 0; i + 1 < st.length; i += 2) {
        const yy = (22 - st[i + 1]!) * k;
        pts.push([(x + st[i]! - m.x0) * k + (slant ? yy * SLANT : 0), yy]);
      }
      if (pts.length > 1) lines.push(pts);
    }
    x += m.w;
  }
  return { lines, width: Math.max(0, x) * k };
}
