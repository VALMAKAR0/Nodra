// Ausfüllen auf Bildern: Striche, Formen, Haken und Textfelder in eigener Ebene, Koordinaten auf 1000 Einheiten Bildbreite.
// Das Bild selbst bleibt unverändert.

export type Pt = [number, number];
export type Dash = "dash" | "dot";
export type FontKey = "sans" | "serif" | "hand" | "mono";

/** Strich; m: Marker (flache Kanten, überlagert den Text darunter statt ihn zu decken) */
export type PenKind = "ball" | "brush" | "calli" | "pencil" | "chalk";
export const PEN_KINDS: { id: PenKind; label: string }[] = [
  { id: "ball", label: "Kugelschreiber" },
  { id: "brush", label: "Pinsel" },
  { id: "calli", label: "Kalligrafie" },
  { id: "pencil", label: "Bleistift" },
  { id: "chalk", label: "Kreide" },
];
export type AnnStroke = { t: "s"; c: string; w: number; pts: Pt[]; /** Stiftart (ohne Angabe: Kugelschreiber, gleichmäßig dick) */ pk?: PenKind; /** Deckkraft (Marker) */ o?: number; m?: boolean; d?: Dash; /** Druck je Punkt (0 bis 1), nur beim Pinsel: dünner und dicker je nach Druck */ pr?: number[] };
export type AnnText = {
  t: "x";
  x: number;
  y: number;
  s: string;
  c: string;
  h: number;
  b?: boolean;
  i?: boolean;
  u?: boolean;
  ff?: FontKey;
  al?: "l" | "c" | "r";
  /** Hinterlegung */
  bg?: string;
  /** Rahmen */
  bd?: boolean;
  /** Drehung in Grad */
  rot?: number;
  /** Zeilenabstand als Vielfaches der Schrifthöhe (Standard 1,25) */
  lh?: number;
};
/** Linie oder Pfeil von a nach b; v: Zwischenpunkte für eine weiche Kurve, ah: gefüllte Spitze, a2: auch am Anfang eine Spitze */
export type AnnLine = { t: "l"; c: string; w: number; a: Pt; b: Pt; ar?: boolean; /** Zwischenpunkte: die Linie läuft weich durch sie hindurch */ v?: Pt[]; ah?: "solid"; a2?: boolean; d?: Dash };
/** Rechteck (r) oder Ellipse (e) in der Box x, y, bw, bh */
export type AnnBox = { t: "r" | "e"; c: string; w: number; x: number; y: number; bw: number; bh: number; /** leicht gefüllt */ f?: boolean; rot?: number; d?: Dash };
/** Haken oder Kreuz, Mitte x, y und Größe s; bg: Haken im ausgefüllten Kreis */
export type AnnMark = { t: "k"; mk: "check" | "cross"; x: number; y: number; s: number; c: string; bg?: boolean; rot?: number };
export type AnnItem = AnnStroke | AnnText | AnnLine | AnnBox | AnnMark;
export type Ann = { v: 1; items: AnnItem[] };

export const ANN_W = 1000;
const FONT = "'Instrument Sans', system-ui, sans-serif";
export const FONTS: Record<FontKey, { label: string; css: string }> = {
  sans: { label: "Standard", css: FONT },
  serif: { label: "Serif", css: "Georgia, 'Times New Roman', serif" },
  hand: { label: "Handschrift", css: "'Segoe Print', 'Bradley Hand', 'Marker Felt', 'Comic Sans MS', cursive" },
  mono: { label: "Schreibmaschine", css: "ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace" },
};

export function parseAnn(raw: unknown): Ann | null {
  if (!raw || typeof raw !== "string") return null;
  try {
    const a = JSON.parse(raw) as Ann;
    if (!a || !Array.isArray(a.items) || !a.items.length) return null;
    // Erste Fassung der Kurven (ein Kurvenpunkt q) wird zu einem Zwischenpunkt auf der Kurve
    a.items = a.items.map((it) => {
      const o = it as AnnLine & { q?: Pt };
      if (o.t === "l" && o.q) {
        const { q, ...rest } = o;
        const u = 0.5;
        return { ...rest, v: [[(1 - u) * (1 - u) * o.a[0] + 2 * (1 - u) * u * q[0] + u * u * o.b[0], (1 - u) * (1 - u) * o.a[1] + 2 * (1 - u) * u * q[1] + u * u * o.b[1]] as Pt] } as AnnLine;
      }
      return it;
    });
    return a;
  } catch {
    return null;
  }
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const f1 = (n: number) => n.toFixed(1);
const f2 = (n: number) => n.toFixed(2);

// ——— Grundlagen ———

export const isMarker = (it: AnnItem): boolean => it.t === "s" && (!!it.m || (it.o !== undefined && it.o < 1));

export const strokePath = (pts: Pt[]) => {
  if (!pts.length) return "";
  if (pts.length === 1) return `M${f2(pts[0]![0])} ${f2(pts[0]![1])}l0.01 0`;
  let d = `M${f2(pts[0]![0])} ${f2(pts[0]![1])}`;
  if (pts.length === 2) return d + `L${f2(pts[1]![0])} ${f2(pts[1]![1])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i]![0] + pts[i + 1]![0]) / 2;
    const my = (pts[i]![1] + pts[i + 1]![1]) / 2;
    d += `Q${f2(pts[i]![0])} ${f2(pts[i]![1])} ${f2(mx)} ${f2(my)}`;
  }
  const l = pts[pts.length - 1]!;
  return d + `L${f2(l[0])} ${f2(l[1])}`;
};

export const normBox = (x: number, y: number, bw: number, bh: number) => ({ x: bw < 0 ? x + bw : x, y: bh < 0 ? y + bh : y, bw: Math.abs(bw), bh: Math.abs(bh) });

const dashArr = (d: Dash | undefined, w: number): number[] | undefined => (d === "dash" ? [w * 3, w * 2.2] : d === "dot" ? [0.1, w * 2.2] : undefined);

// ——— Kurven (Linie und Pfeil) ———
// Eine Linie läuft von a über beliebig viele Zwischenpunkte (v) nach b, dazwischen weich (Catmull-Rom, als Bézierkurven gezeichnet).

const chain = (it: AnnLine): Pt[] => [it.a, ...(it.v ?? []), it.b];

type Cubic = { p0: Pt; c1: Pt; c2: Pt; p1: Pt };
function cubics(pts: Pt[]): Cubic[] {
  const out: Cubic[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i - 1] ?? pts[i]!;
    const b = pts[i]!;
    const c = pts[i + 1]!;
    const d = pts[i + 2] ?? c;
    out.push({ p0: b, c1: [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6], c2: [c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6], p1: c });
  }
  return out;
}
const cubicAt = (q: Cubic, t: number): Pt => {
  const u = 1 - t;
  const k0 = u * u * u;
  const k1 = 3 * u * u * t;
  const k2 = 3 * u * t * t;
  const k3 = t * t * t;
  return [k0 * q.p0[0] + k1 * q.c1[0] + k2 * q.c2[0] + k3 * q.p1[0], k0 * q.p0[1] + k1 * q.c1[1] + k2 * q.c2[1] + k3 * q.p1[1]];
};
function curveD(pts: Pt[]): string {
  if (pts.length === 2) return `M${f1(pts[0]![0])} ${f1(pts[0]![1])}L${f1(pts[1]![0])} ${f1(pts[1]![1])}`;
  let d = `M${f1(pts[0]![0])} ${f1(pts[0]![1])}`;
  for (const q of cubics(pts)) d += `C${f1(q.c1[0])} ${f1(q.c1[1])} ${f1(q.c2[0])} ${f1(q.c2[1])} ${f1(q.p1[0])} ${f1(q.p1[1])}`;
  return d;
}

/** Punkte entlang der Linie (bei Kurve dicht genug, um sie zu treffen und zu messen) */
export function lineSamples(it: AnnLine, n = 14): Pt[] {
  if (!it.v?.length) return [it.a, it.b];
  const out: Pt[] = [it.a];
  for (const q of cubics(chain(it))) for (let i = 1; i <= n; i++) out.push(cubicAt(q, i / n));
  return out;
}

/** Mitte der Linie nach Länge (Griff zum Biegen) */
export function lineMid(it: AnnLine): Pt {
  if (!it.v?.length) return [(it.a[0] + it.b[0]) / 2, (it.a[1] + it.b[1]) / 2];
  const ps = lineSamples(it, 20);
  let total = 0;
  for (let i = 1; i < ps.length; i++) total += Math.hypot(ps[i]![0] - ps[i - 1]![0], ps[i]![1] - ps[i - 1]![1]);
  let acc = 0;
  for (let i = 1; i < ps.length; i++) {
    const seg = Math.hypot(ps[i]![0] - ps[i - 1]![0], ps[i]![1] - ps[i - 1]![1]);
    if (acc + seg >= total / 2) {
      const k = seg ? (total / 2 - acc) / seg : 0;
      return [ps[i - 1]![0] + (ps[i]![0] - ps[i - 1]![0]) * k, ps[i - 1]![1] + (ps[i]![1] - ps[i - 1]![1]) * k];
    }
    acc += seg;
  }
  return ps[ps.length - 1]!;
}

/** Neuer Zwischenpunkt in der Mitte der Linie (an der richtigen Stelle der Reihenfolge); idx = sein Platz in v */
export function insertVia(it: AnnLine): { it: AnnLine; idx: number } {
  const m = lineMid(it);
  const cs = cubics(chain(it));
  // Teilstück, das der Mitte am nächsten liegt
  let best = 0;
  let bd = Infinity;
  cs.forEach((q, k) => {
    for (let i = 0; i <= 12; i++) {
      const pt = cubicAt(q, i / 12);
      const d = Math.hypot(pt[0] - m[0], pt[1] - m[1]);
      if (d < bd) {
        bd = d;
        best = k;
      }
    }
  });
  const v = (it.v ?? []).slice();
  v.splice(best, 0, m);
  return { it: { ...it, v }, idx: best };
}

export const moveVia = (it: AnnLine, idx: number, p: Pt): AnnLine => ({ ...it, v: (it.v ?? []).map((q, i) => (i === idx ? p : q)) });

/** Überflüssige Zwischenpunkte entfernen: ein einzelner Punkt auf der Geraden ist keine Kurve */
export function cleanVia(it: AnnLine): AnnLine {
  const { v, ...rest } = it;
  if (!v?.length) return rest;
  if (v.length === 1 && dist(v[0]!, it.a, it.b) < 2) return rest;
  return it;
}

/** Linie wieder gerade machen */
export function straighten(it: AnnLine): AnnLine {
  const { v: _v, ...rest } = it;
  void _v;
  return rest;
}

/** Die Linie läuft durch p (Mitte biegen): bleibt eine Gerade, wenn p auf ihr liegt */
export function bendLine(it: AnnLine, p: Pt): AnnLine {
  return cleanVia({ ...it, v: [p] });
}

/** Freihand-Zug zu Linie mit weicher Kurve: den Zug glätten und in wenige gleichmäßige Zwischenpunkte zerlegen */
export function fitLine(pts: Pt[]): { a: Pt; b: Pt; v?: Pt[] } {
  const a = pts[0]!;
  const b = pts[pts.length - 1]!;
  const sm = pts.map((_, i) => {
    let x = 0;
    let y = 0;
    let c = 0;
    for (let k = -3; k <= 3; k++) {
      const q = pts[i + k];
      if (q) {
        x += q[0];
        y += q[1];
        c++;
      }
    }
    return [x / c, y / c] as Pt;
  });
  sm[0] = a;
  sm[sm.length - 1] = b;
  const cum: number[] = [0];
  for (let i = 1; i < sm.length; i++) cum.push(cum[i - 1]! + Math.hypot(sm[i]![0] - sm[i - 1]![0], sm[i]![1] - sm[i - 1]![1]));
  const total = cum[cum.length - 1]!;
  let dev = 0;
  for (const q of sm) dev = Math.max(dev, dist(q, a, b));
  if (dev < Math.max(5, total * 0.025)) return { a, b };
  // gleichmäßig nach Länge verteilte Zwischenpunkte auf dem geglätteten Zug
  const n = Math.max(2, Math.min(10, Math.round(total / 80)));
  const v: Pt[] = [];
  let j = 1;
  for (let k = 1; k < n; k++) {
    const target = (total * k) / n;
    while (j < cum.length - 1 && cum[j]! < target) j++;
    const seg = cum[j]! - cum[j - 1]!;
    const f = seg ? (target - cum[j - 1]!) / seg : 0;
    v.push([sm[j - 1]![0] + (sm[j]![0] - sm[j - 1]![0]) * f, sm[j - 1]![1] + (sm[j]![1] - sm[j - 1]![1]) * f]);
  }
  return { a, b, v };
}

/** Winkel auf das nächste Vielfache von 15° rasten, wenn er nah dran ist (Halten = gerade Linie) */
export function snapAngle(a: Pt, b: Pt): Pt {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = Math.hypot(dx, dy);
  if (l < 1) return b;
  const ang = Math.atan2(dy, dx);
  const step = Math.PI / 12;
  const near = Math.round(ang / step) * step;
  if (Math.abs(near - ang) > 0.07) return b;
  return [a[0] + l * Math.cos(near), a[1] + l * Math.sin(near)];
}

// ——— Pfeilspitzen ———

/** Pfeilspitze am Punkt tip, kommend aus Richtung from */
export function headPath(from: Pt, tip: Pt, w: number, solid?: boolean): string {
  const ang = Math.atan2(tip[1] - from[1], tip[0] - from[0]);
  const len = Math.max(solid ? 16 : 14, w * (solid ? 5 : 4.5));
  const p = (d: number): string => `${f1(tip[0] - len * Math.cos(ang + d))} ${f1(tip[1] - len * Math.sin(ang + d))}`;
  const spread = solid ? 0.4 : 0.45;
  return solid ? `M${p(spread)}L${f1(tip[0])} ${f1(tip[1])}L${p(-spread)}Z` : `M${p(spread)}L${f1(tip[0])} ${f1(tip[1])}L${p(-spread)}`;
}

/** Offene Spitze (alte Schreibweise, bleibt für Vorschau und Tests) */
export const arrowHead = (a: Pt, b: Pt, w: number) => headPath(a, b, w, false);

// ——— Text ———

let meas: CanvasRenderingContext2D | null = null;
const fontStr = (h: number, b?: boolean, i?: boolean, ff?: FontKey) => `${i ? "italic " : ""}${b ? "700 " : ""}${h}px ${FONTS[ff ?? "sans"].css}`;
/** Breite einer Textzeile in Einheiten (gemessen, sonst geschätzt) */
export function textWidth(s: string, h: number, bold?: boolean, italic?: boolean, ff?: FontKey): number {
  try {
    meas ??= document.createElement("canvas").getContext("2d");
    if (meas) {
      meas.font = fontStr(h, bold, italic, ff);
      return meas.measureText(s).width;
    }
  } catch {}
  return s.length * h * (ff === "mono" ? 0.6 : 0.55);
}

export const LH = 1.25;
/**
 * Versatz (in Einheiten), um den die Schrift im Eingabefeld (CSS-Zeilenbox) nach unten rutscht, verglichen mit dem fertigen SVG-Text
 * (Grundlinie „hanging“). Mit diesem Ausgleich springt der Text beim Schreiben und beim Übernehmen nicht.
 */
export function inputShift(h: number, lh: number, bold?: boolean, italic?: boolean, ff?: FontKey): number {
  try {
    meas ??= document.createElement("canvas").getContext("2d");
    if (!meas) return 0;
    meas.font = fontStr(h, bold, italic, ff);
    const m = meas.measureText("Hg");
    const A = m.fontBoundingBoxAscent;
    const D = m.fontBoundingBoxDescent;
    const hang = m.hangingBaseline;
    if (!(A > 0) || !(D >= 0) || typeof hang !== "number") return 0;
    // CSS: Grundlinie = halber Zeilenabstand über/unter der Schrifthöhe + Aufstieg
    const css = (h * lh - (A + D)) / 2 + A;
    // SVG hanging: Grundlinie liegt hangingBaseline unter der Oberkante
    return hang - css;
  } catch {
    return 0;
  }
}
/** Zeilenabstand in Einheiten */
const lineStep = (it: AnnText) => it.h * (it.lh ?? LH);
/** Zeile mit „- “ am Anfang ist ein Listenpunkt: Punkt vorn, der Text rückt ein. Bei zentriertem oder rechtsbündigem Text steht der Punkt direkt vor dem Text. */
const bulletOf = (ln: string) => (/^[-–] /.test(ln) ? ln.slice(2) : null);
const indentOf = (it: AnnText) => it.h * 0.85;
/** Anzeige einer Zeile: Punkt (nur bei linksbündig), Text und Einzug */
function lineParts(it: AnnText, ln: string): { dot: boolean; text: string; ind: number } {
  const b = bulletOf(ln);
  if (b === null) return { dot: false, text: ln, ind: 0 };
  if (it.al === "c" || it.al === "r") return { dot: false, text: "• " + b, ind: 0 };
  return { dot: true, text: b, ind: indentOf(it) };
}
/** Maße des Textfelds: Inhalt und Polster (bei Hinterlegung oder Rahmen) */
export function textGeom(it: AnnText) {
  const lines = it.s.split("\n");
  const w = Math.max(
    it.h * 0.6,
    ...lines.map((l) => {
      const q = lineParts(it, l);
      return q.ind + textWidth(q.text, it.h, it.b, it.i, it.ff);
    }),
  );
  // Höhe: Schrifthöhe samt Unterlängen, ohne Leerraum unter der letzten Zeile (der Rahmen sitzt so mittig um die Schrift)
  const h = (lines.length - 1) * lineStep(it) + it.h * 1.08;
  const pad = it.bg || it.bd ? it.h * 0.3 : 0;
  return { lines, w, h, pad };
}

// ——— Teile (für SVG und Leinwand) ———

type Part = { d: string; c?: string; w?: number; fill?: string; fo?: number; so?: number; cap?: "round" | "butt" | "square"; dash?: number[]; blend?: "multiply" };

const MARK_PATH: Record<"check" | "cross", (string | number)[][]> = {
  check: [["M", -0.38, 0.04, "C", -0.28, 0.12, -0.18, 0.24, -0.1, 0.36, "C", 0.04, 0.08, 0.26, -0.2, 0.46, -0.36]],
  cross: [
    ["M", -0.34, -0.34, "C", -0.12, -0.1, 0.1, 0.12, 0.34, 0.36],
    ["M", 0.36, -0.35, "C", 0.12, -0.12, -0.1, 0.12, -0.36, 0.34],
  ],
};
function markPaths(it: AnnMark): string[] {
  const k = it.bg ? 0.62 : 0.9;
  return MARK_PATH[it.mk].map((cmds) => {
    let out = "";
    let par = 0;
    for (const t of cmds) {
      if (typeof t === "string") {
        out += t;
        par = 0;
      } else {
        out += f1(par === 0 ? it.x + t * it.s * k : it.y + t * it.s * k) + " ";
        par ^= 1;
      }
    }
    return out;
  });
}
export const markStroke = (it: AnnMark) => Math.max(2, it.s * (it.bg ? 0.1 : 0.12));

/** Mittelpunkt und Winkel (Grad), wenn das Element gedreht ist */
export function rotOf(it: AnnItem): { rot: number; cx: number; cy: number } | null {
  if (it.t === "s" || it.t === "l" || !it.rot) return null;
  if (it.t === "k") return { rot: it.rot, cx: it.x, cy: it.y };
  const b = itemBox(it);
  return { rot: it.rot, cx: b.x + b.w / 2, cy: b.y + b.h / 2 };
}

const smoothArr = (a: number[], k: number) =>
  a.map((_, i) => {
    let t = 0;
    let c = 0;
    for (let q = -k; q <= k; q++) {
      const v = a[i + q];
      if (v !== undefined) {
        t += v;
        c++;
      }
    }
    return t / c;
  });

/** Normale (Einheitsvektor) der Spur an Punkt i */
function normalAt(pts: Pt[], i: number): Pt {
  const n = pts.length;
  const a = pts[Math.max(0, i - 2)]!;
  const b = pts[Math.min(n - 1, i + 2)]!;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = Math.hypot(dx, dy) || 1;
  return [-dy / l, dx / l];
}

/** Strich mit wechselnder Breite: Umriss links und rechts der Spur, dazu runde Enden. rad(i) = Halbbreite an Punkt i */
function variableParts(pts: Pt[], rad: (i: number) => number, c: string): Part[] {
  const n = pts.length;
  const L: Pt[] = [];
  const R: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const [nx, ny] = normalAt(pts, i);
    const r = rad(i);
    L.push([pts[i]![0] + nx * r, pts[i]![1] + ny * r]);
    R.push([pts[i]![0] - nx * r, pts[i]![1] - ny * r]);
  }
  const side = (ps: Pt[]) => {
    let d = "";
    for (let i = 1; i < ps.length - 1; i++) d += `Q${f2(ps[i]![0])} ${f2(ps[i]![1])} ${f2((ps[i]![0] + ps[i + 1]![0]) / 2)} ${f2((ps[i]![1] + ps[i + 1]![1]) / 2)}`;
    return d + `L${f2(ps[ps.length - 1]![0])} ${f2(ps[ps.length - 1]![1])}`;
  };
  const Rr = R.slice().reverse();
  const poly = `M${f2(L[0]![0])} ${f2(L[0]![1])}${side(L)}L${f2(Rr[0]![0])} ${f2(Rr[0]![1])}${side(Rr)}Z`;
  const dot = (p: Pt, r: number) => `M${f2(p[0] - r)} ${f2(p[1])}a${f2(r)} ${f2(r)} 0 1 0 ${f2(2 * r)} 0a${f2(r)} ${f2(r)} 0 1 0 ${f2(-2 * r)} 0Z`;
  return [
    { d: poly, fill: c },
    { d: dot(pts[0]!, rad(0)), fill: c },
    { d: dot(pts[n - 1]!, rad(n - 1)), fill: c },
  ];
}

const arcLens = (pts: Pt[]) => {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
  return cum;
};

/** Pinsel: dicker bei mehr Druck, spitz an Anfang und Ende. Der Druckstoß beim Aufsetzen wird ignoriert, damit der Strich nicht dick beginnt. */
function brushParts(it: AnnStroke): Part[] {
  const pts = it.pts;
  const n = pts.length;
  const hasPr = !!it.pr && it.pr.length === n && Math.max(...it.pr) - Math.min(...it.pr) > 0.08;
  let pr = hasPr ? it.pr!.slice() : new Array<number>(n).fill(0.55);
  if (hasPr) {
    const k = Math.min(4, n - 1);
    for (let i = 0; i < k; i++) pr[i] = pr[k]!;
  }
  pr = smoothArr(smoothArr(pr, 3), 3);
  const cum = arcLens(pts);
  const total = cum[n - 1]!;
  const rad = (i: number) => {
    const tin = Math.min(1, 0.25 + (0.75 * cum[i]!) / (it.w * 5));
    const tout = Math.min(1, 0.2 + (0.8 * (total - cum[i]!)) / (it.w * 9));
    return Math.max(0.15, (it.w / 2) * (0.35 + 0.95 * pr[i]!) * tin * tout);
  };
  return variableParts(pts, rad, it.c);
}

/** Kalligrafie: flache Feder im Winkel von 45°, quer zur Feder breit, entlang der Feder dünn */
function calliParts(it: AnnStroke): Part[] {
  const pts = it.pts;
  const n = pts.length;
  const phi = -Math.PI / 4;
  const f = smoothArr(
    pts.map((_, i) => {
      const a = pts[Math.max(0, i - 2)]!;
      const b = pts[Math.min(n - 1, i + 2)]!;
      const th = Math.atan2(b[1] - a[1], b[0] - a[0]);
      return 0.18 + 0.82 * Math.abs(Math.sin(th - phi));
    }),
    2,
  );
  return variableParts(pts, (i) => Math.max(0.2, (it.w / 2) * 1.35 * f[i]!), it.c);
}

/** Bleistift und Kreide: mehrere dünne, leicht versetzte und unterbrochene Linien ergeben eine körnige Spur */
function grainParts(it: AnnStroke): Part[] {
  const chalk = it.pk === "chalk";
  const w = chalk ? it.w * 1.6 : it.w;
  const offs = chalk ? [-0.36, -0.12, 0.12, 0.36] : [-0.28, 0, 0.28];
  const dashes = chalk ? [[3, 1.1], [4.5, 1.4], [3.5, 0.9], [5, 1.6]] : [[5, 0.9], [7, 1.2], [4, 0.7]];
  const out: Part[] = [];
  offs.forEach((o, k) => {
    const pts = it.pts.map((p, i) => {
      const [nx, ny] = normalAt(it.pts, i);
      return [p[0] + nx * o * w, p[1] + ny * o * w] as Pt;
    });
    const sw = chalk ? w * 0.34 : w * 0.55;
    out.push({ d: strokePath(pts), c: it.c, w: sw, so: chalk ? 0.8 : 0.62, dash: dashes[k]!.map((q) => q * (chalk ? w * 0.5 : w)) });
  });
  return out;
}

function itemParts(it: AnnItem): Part[] {
  if (it.t === "x") return [];
  if (it.t === "s") {
    if (!isMarker(it) && it.pts.length > 2) {
      if (it.pk === "brush") return brushParts(it);
      if (it.pk === "calli") return calliParts(it);
      if (it.pk === "pencil" || it.pk === "chalk") return grainParts(it);
    }
    if (isMarker(it)) return [{ d: strokePath(it.pts), c: it.c, w: it.w, so: it.o ?? 0.5, cap: "square", blend: "multiply" }];
    return [{ d: strokePath(it.pts), c: it.c, w: it.w, dash: dashArr(it.d, it.w) }];
  }
  if (it.t === "l") {
    const solid = it.ar && it.ah === "solid";
    const hlen = Math.max(16, it.w * 5);
    const pts = chain(it);
    // Richtung an den Enden: bei Kurve die Tangente, sonst die Gegenseite
    const cs = it.v?.length ? cubics(pts) : null;
    const fromB: Pt = cs ? (Math.hypot(cs[cs.length - 1]!.c2[0] - it.b[0], cs[cs.length - 1]!.c2[1] - it.b[1]) > 0.5 ? cs[cs.length - 1]!.c2 : cs[cs.length - 1]!.p0) : it.a;
    const fromA: Pt = cs ? cs[0]!.c1 : it.b;
    // Linie endet unter der gefüllten Spitze, damit nichts herausragt
    const cut = (p: Pt, ref: Pt): Pt => {
      const l = Math.hypot(p[0] - ref[0], p[1] - ref[1]);
      return l > hlen ? [p[0] - ((p[0] - ref[0]) / l) * hlen * 0.6, p[1] - ((p[1] - ref[1]) / l) * hlen * 0.6] : p;
    };
    const body = pts.slice();
    if (solid) {
      body[body.length - 1] = cut(it.b, fromB);
      if (it.a2) body[0] = cut(it.a, fromA);
    }
    const out: Part[] = [{ d: curveD(body), c: it.c, w: it.w, dash: dashArr(it.d, it.w) }];
    if (it.ar) {
      out.push(solid ? { d: headPath(fromB, it.b, it.w, true), c: it.c, w: it.w * 0.5, fill: it.c } : { d: headPath(fromB, it.b, it.w), c: it.c, w: it.w });
      if (it.a2) out.push(solid ? { d: headPath(fromA, it.a, it.w, true), c: it.c, w: it.w * 0.5, fill: it.c } : { d: headPath(fromA, it.a, it.w), c: it.c, w: it.w });
    }
    return out;
  }
  if (it.t === "k") {
    const out: Part[] = [];
    const sw = markStroke(it);
    if (it.bg) {
      const r = it.s * 0.62;
      out.push({ d: `M${f1(it.x - r)} ${f1(it.y)}a${f1(r)} ${f1(r)} 0 1 0 ${f1(2 * r)} 0a${f1(r)} ${f1(r)} 0 1 0 ${f1(-2 * r)} 0Z`, fill: it.c });
    }
    for (const d of markPaths(it)) out.push({ d, c: it.bg ? "#ffffff" : it.c, w: sw });
    return out;
  }
  const b = normBox(it.x, it.y, it.bw, it.bh);
  const fill = it.f ? { fill: it.c, fo: 0.12 } : {};
  if (it.t === "r") {
    const r = Math.min(6, b.bw / 4, b.bh / 4);
    const d = `M${f1(b.x + r)} ${f1(b.y)}H${f1(b.x + b.bw - r)}Q${f1(b.x + b.bw)} ${f1(b.y)} ${f1(b.x + b.bw)} ${f1(b.y + r)}V${f1(b.y + b.bh - r)}Q${f1(b.x + b.bw)} ${f1(b.y + b.bh)} ${f1(b.x + b.bw - r)} ${f1(b.y + b.bh)}H${f1(b.x + r)}Q${f1(b.x)} ${f1(b.y + b.bh)} ${f1(b.x)} ${f1(b.y + b.bh - r)}V${f1(b.y + r)}Q${f1(b.x)} ${f1(b.y)} ${f1(b.x + r)} ${f1(b.y)}Z`;
    return [{ d, c: it.c, w: it.w, dash: dashArr(it.d, it.w), ...fill }];
  }
  const rx = Math.max(0.1, b.bw / 2);
  const ry = Math.max(0.1, b.bh / 2);
  const cx = b.x + rx;
  const cy = b.y + ry;
  return [{ d: `M${f1(cx - rx)} ${f1(cy)}a${f1(rx)} ${f1(ry)} 0 1 0 ${f1(2 * rx)} 0a${f1(rx)} ${f1(ry)} 0 1 0 ${f1(-2 * rx)} 0Z`, c: it.c, w: it.w, dash: dashArr(it.d, it.w), ...fill }];
}

const partSvg = (p: Part) => {
  const st = p.c ? ` stroke="${p.c}" stroke-width="${f1(p.w ?? 2)}" stroke-linecap="${p.cap ?? "round"}" stroke-linejoin="round"${p.so !== undefined && p.so < 1 ? ` stroke-opacity="${p.so}"` : ""}${p.dash ? ` stroke-dasharray="${p.dash.map((n) => f1(n)).join(" ")}"` : ""}` : ' stroke="none"';
  const fl = p.fill ? ` fill="${p.fill}"${p.fo !== undefined ? ` fill-opacity="${p.fo}"` : ""}` : ' fill="none"';
  return `<path d="${p.d}"${fl}${st}${p.blend ? ` style="mix-blend-mode:${p.blend}"` : ""}/>`;
};

function textSvg(it: AnnText): string {
  const g = textGeom(it);
  const ff = FONTS[it.ff ?? "sans"].css;
  const lh = lineStep(it);
  const anchor = it.al === "c" ? "middle" : it.al === "r" ? "end" : "start";
  const ax = it.al === "c" ? it.x + g.w / 2 : it.al === "r" ? it.x + g.w : it.x;
  let out = "";
  if (it.bg) out += `<rect x="${f1(it.x - g.pad)}" y="${f1(it.y - g.pad * 0.6)}" width="${f1(g.w + g.pad * 2)}" height="${f1(g.h + g.pad * 1.2)}" rx="${f1(g.pad * 0.7)}" fill="${it.bg}"/>`;
  if (it.bd) out += `<rect x="${f1(it.x - g.pad)}" y="${f1(it.y - g.pad * 0.6)}" width="${f1(g.w + g.pad * 2)}" height="${f1(g.h + g.pad * 1.2)}" rx="${f1(g.pad * 0.7)}" fill="none" stroke="${it.c}" stroke-width="${f1(Math.max(1.5, it.h * 0.06))}"/>`;
  out += g.lines
    .map((ln, i) => {
      const q = lineParts(it, ln);
      // Listenpunkt als eigener Abschnitt, der Text rückt ein
      const body = q.dot ? `<tspan>•</tspan><tspan x="${f1(ax + q.ind)}">${esc(q.text)}</tspan>` : esc(q.text);
      return `<text x="${f1(ax)}" y="${f1(it.y + i * lh)}" font-size="${it.h}"${it.b ? ' font-weight="700"' : ""}${it.i ? ' font-style="italic"' : ""}${it.u ? ' text-decoration="underline"' : ""} text-anchor="${anchor}" fill="${it.c}" font-family="${ff}" dominant-baseline="hanging">${body}</text>`;
    })
    .join("");
  return out;
}

const rotWrap = (it: AnnItem, inner: string) => {
  const r = rotOf(it);
  return r ? `<g transform="rotate(${f1(r.rot)} ${f1(r.cx)} ${f1(r.cy)})">${inner}</g>` : inner;
};

/** SVG-Text eines Elements */
export function itemSvg(it: AnnItem): string {
  if (it.t === "x") return rotWrap(it, textSvg(it));
  const inner = itemParts(it).map(partSvg).join("");
  if (it.t === "k") return `<g data-ann="k">${rotWrap(it, inner)}</g>`;
  return rotWrap(it, inner);
}

/** SVG-Inhalt der Ebene (ohne äußeres svg), Höhe h in Einheiten */
export function annSvgInner(a: Ann): string {
  return a.items.map(itemSvg).join("");
}

// ——— Rahmen, Treffer, Bewegen ———

/** Rahmen eines Elements (für Auswahl und Treffer), ohne Drehung */
export function itemBox(it: AnnItem): { x: number; y: number; w: number; h: number } {
  if (it.t === "x") {
    const g = textGeom(it);
    return { x: it.x - g.pad, y: it.y - g.pad * 0.6, w: g.w + g.pad * 2, h: g.h + g.pad * 1.2 };
  }
  if (it.t === "k") {
    const r = it.s * (it.bg ? 0.66 : 0.52);
    return { x: it.x - r, y: it.y - r, w: r * 2, h: r * 2 };
  }
  if (it.t === "s") {
    const xs = it.pts.map((p) => p[0]);
    const ys = it.pts.map((p) => p[1]);
    const pad = it.w / 2;
    const x = Math.min(...xs) - pad;
    const y = Math.min(...ys) - pad;
    return { x, y, w: Math.max(...xs) + pad - x, h: Math.max(...ys) + pad - y };
  }
  if (it.t === "l") {
    const ps = lineSamples(it, 16);
    const xs = ps.map((p) => p[0]);
    const ys = ps.map((p) => p[1]);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }
  const b = normBox(it.x, it.y, it.bw, it.bh);
  return { x: b.x, y: b.y, w: b.bw, h: b.bh };
}

const dist = (p: Pt, a: Pt, b: Pt) => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
};

const polyDist = (pts: Pt[], p: Pt) => {
  let m = Infinity;
  for (let i = 1; i < pts.length; i++) m = Math.min(m, dist(p, pts[i - 1]!, pts[i]!));
  return m;
};

/** Punkt in den Rahmen des Elements zurückdrehen */
export function unrotate(it: AnnItem, p: Pt): Pt {
  const r = rotOf(it);
  if (!r) return p;
  const a = (-r.rot * Math.PI) / 180;
  const dx = p[0] - r.cx;
  const dy = p[1] - r.cy;
  return [r.cx + dx * Math.cos(a) - dy * Math.sin(a), r.cy + dx * Math.sin(a) + dy * Math.cos(a)];
}

/** Trifft der Punkt das Element? tol = Toleranz in Einheiten (Finger brauchen mehr) */
export function hitItem(it: AnnItem, pt: Pt, tol: number): boolean {
  const p = unrotate(it, pt);
  if (it.t === "x" || it.t === "k") {
    const b = itemBox(it);
    return p[0] >= b.x - tol && p[0] <= b.x + b.w + tol && p[1] >= b.y - tol && p[1] <= b.y + b.h + tol;
  }
  if (it.t === "s") {
    const t = Math.max(tol, it.w / 2 + tol / 2);
    if (it.pts.length === 1) return Math.hypot(it.pts[0]![0] - p[0], it.pts[0]![1] - p[1]) < t + it.w;
    return polyDist(it.pts, p) < t;
  }
  if (it.t === "l") return polyDist(lineSamples(it), p) < Math.max(tol, it.w / 2 + tol / 2);
  const b = normBox(it.x, it.y, it.bw, it.bh);
  const t = Math.max(tol, it.w / 2 + tol / 2);
  if (it.t === "r") {
    const inside = p[0] >= b.x - t && p[0] <= b.x + b.bw + t && p[1] >= b.y - t && p[1] <= b.y + b.bh + t;
    if (!inside) return false;
    if (it.f) return true;
    return p[0] < b.x + t || p[0] > b.x + b.bw - t || p[1] < b.y + t || p[1] > b.y + b.bh - t;
  }
  // Ellipse: Abstand zur Linie über die normierte Länge
  const rx = Math.max(1, b.bw / 2);
  const ry = Math.max(1, b.bh / 2);
  const nx = (p[0] - (b.x + rx)) / rx;
  const ny = (p[1] - (b.y + ry)) / ry;
  const d = Math.hypot(nx, ny);
  if (it.f) return d <= 1 + t / Math.min(rx, ry);
  return Math.abs(d - 1) * Math.min(rx, ry) < t;
}

/** Element verschieben */
export function moveItem(it: AnnItem, dx: number, dy: number): AnnItem {
  if (it.t === "x" || it.t === "k") return { ...it, x: it.x + dx, y: it.y + dy };
  if (it.t === "s") return { ...it, pts: it.pts.map((q) => [q[0] + dx, q[1] + dy] as Pt) };
  if (it.t === "l") return { ...it, a: [it.a[0] + dx, it.a[1] + dy], b: [it.b[0] + dx, it.b[1] + dy], ...(it.v ? { v: it.v.map((q) => [q[0] + dx, q[1] + dy] as Pt) } : {}) };
  return { ...it, x: it.x + dx, y: it.y + dy };
}

/** Element um den Faktor k um seine obere linke Ecke vergrößern oder verkleinern */
export function scaleItem(it: AnnItem, k: number): AnnItem {
  const b = itemBox(it);
  const ox = b.x;
  const oy = b.y;
  const sx = (v: number) => ox + (v - ox) * k;
  const sy = (v: number) => oy + (v - oy) * k;
  if (it.t === "x") return { ...it, h: Math.max(8, Math.min(240, it.h * k)) };
  if (it.t === "k") return { ...it, s: Math.max(14, Math.min(400, it.s * k)) };
  if (it.t === "s") return { ...it, pts: it.pts.map((q) => [sx(q[0]), sy(q[1])] as Pt) };
  if (it.t === "l") return { ...it, a: [sx(it.a[0]), sy(it.a[1])], b: [sx(it.b[0]), sy(it.b[1])], ...(it.v ? { v: it.v.map((q) => [sx(q[0]), sy(q[1])] as Pt) } : {}) };
  return { ...it, x: sx(it.x), y: sy(it.y), bw: it.bw * k, bh: it.bh * k };
}

/** Um den Winkel ang (Bogenmaß) drehen: Texte, Haken und Formen merken sich den Winkel, Striche und Linien werden umgerechnet */
export function rotateItem(it: AnnItem, ang: number): AnnItem {
  if (it.t === "x" || it.t === "k" || it.t === "r" || it.t === "e") {
    let r = (((it.rot ?? 0) + (ang * 180) / Math.PI) % 360 + 360) % 360;
    if (r > 180) r -= 360;
    return { ...it, rot: Math.abs(r) < 0.05 ? undefined : r };
  }
  const b = itemBox(it);
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const rp = (p: Pt): Pt => [cx + (p[0] - cx) * c - (p[1] - cy) * s, cy + (p[0] - cx) * s + (p[1] - cy) * c];
  if (it.t === "s") return { ...it, pts: it.pts.map(rp) };
  if (it.t !== "l") return it;
  return { ...it, a: rp(it.a), b: rp(it.b), ...(it.v ? { v: it.v.map(rp) } : {}) };
}

/** Farbe setzen */
export const recolor = (it: AnnItem, c: string): AnnItem => (it.t === "x" && it.bd === undefined && !it.bg ? { ...it, c } : { ...it, c });

// ——— Radierer ———

const densify = (pts: Pt[], step: number, pr?: number[]): { pts: Pt[]; pr?: number[] } => {
  const out: Pt[] = [pts[0]!];
  const op: number[] | undefined = pr ? [pr[0]!] : undefined;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(l / step));
    for (let k = 1; k <= n; k++) {
      out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
      if (op && pr) op.push(pr[i - 1]! + (pr[i]! - pr[i - 1]!) * (k / n));
    }
  }
  return { pts: out, pr: op };
};

/** Linie oder Form als Strich, damit man Teile wegradieren kann */
function toStroke(it: AnnLine | AnnBox): AnnStroke {
  if (it.t === "l") return { t: "s", c: it.c, w: it.w, pts: lineSamples(it, 40), ...(it.d ? { d: it.d } : {}) };
  const b = normBox(it.x, it.y, it.bw, it.bh);
  let pts: Pt[];
  if (it.t === "r") pts = [[b.x, b.y], [b.x + b.bw, b.y], [b.x + b.bw, b.y + b.bh], [b.x, b.y + b.bh], [b.x, b.y]];
  else {
    pts = [];
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      pts.push([b.x + b.bw / 2 + (b.bw / 2) * Math.cos(a), b.y + b.bh / 2 + (b.bh / 2) * Math.sin(a)]);
    }
  }
  const s: AnnStroke = { t: "s", c: it.c, w: it.w, pts, ...(it.d ? { d: it.d } : {}) };
  // gedrehte Form: Punkte um die Mitte drehen
  const r = ((it.rot ?? 0) * Math.PI) / 180;
  if (r) {
    const cx = b.x + b.bw / 2;
    const cy = b.y + b.bh / 2;
    s.pts = pts.map((q) => [cx + (q[0] - cx) * Math.cos(r) - (q[1] - cy) * Math.sin(r), cy + (q[0] - cx) * Math.sin(r) + (q[1] - cy) * Math.cos(r)] as Pt);
  }
  return s;
}

/** Radieren mit Radius r entlang der Strecke from→p (ohne from: nur an der Stelle p): Striche werden an der Stelle durchtrennt, Linien und Formen werden dafür zu Strichen, Texte und Haken ganz entfernt. null = nichts getroffen */
export function eraseAt(list: AnnItem[], p: Pt, r: number, from?: Pt): AnnItem[] | null {
  const f = from ?? p;
  const sweep: Pt[] = [];
  const len = Math.hypot(p[0] - f[0], p[1] - f[1]);
  const k = Math.max(1, Math.ceil(len / Math.max(2, r * 0.5)));
  for (let i = 0; i <= k; i++) sweep.push([f[0] + ((p[0] - f[0]) * i) / k, f[1] + ((p[1] - f[1]) * i) / k]);
  const hitAny = (it: AnnItem, tol: number) => sweep.some((q) => hitItem(it, q, tol));
  // feine Schnittstellen: Punkte im Abstand von knapp einer Einheit, damit die Enden sauber am Rand des Radierers liegen
  const step = Math.max(0.35, Math.min(2, r / 6));
  let changed = false;
  const out: AnnItem[] = [];
  for (const it of list) {
    if (it.t === "x" || it.t === "k") {
      if (hitAny(it, r * 0.5)) {
        changed = true;
        continue;
      }
      out.push(it);
      continue;
    }
    let s: AnnStroke | null = null;
    if (it.t === "s") s = it;
    else if (hitAny(it, r * 0.8)) s = toStroke(it);
    if (!s) {
      out.push(it);
      continue;
    }
    const reach = r + s.w / 2;
    const near = s.pts.length === 1 ? dist(s.pts[0]!, f, p) < reach + s.w : s.pts.some((q) => dist(q, f, p) < reach + 30) || sweep.some((q) => polyDist(s!.pts, q) < reach);
    if (!near) {
      out.push(it);
      continue;
    }
    const dn = s.pts.length > 1 ? densify(s.pts, step, s.pr && s.pr.length === s.pts.length ? s.pr : undefined) : { pts: s.pts, pr: undefined };
    const pts = dn.pts;
    const runs: { pts: Pt[]; pr?: number[] }[] = [];
    let cur: Pt[] = [];
    let curPr: number[] = [];
    let hit = false;
    pts.forEach((q, i) => {
      if (dist(q, f, p) < reach) {
        hit = true;
        if (cur.length) runs.push({ pts: cur, pr: dn.pr ? curPr : undefined });
        cur = [];
        curPr = [];
      } else {
        cur.push(q);
        if (dn.pr) curPr.push(dn.pr[i]!);
      }
    });
    if (cur.length) runs.push({ pts: cur, pr: dn.pr ? curPr : undefined });
    if (!hit) {
      out.push(it);
      continue;
    }
    changed = true;
    for (const run of runs) {
      if (run.pts.length < 2) continue;
      const { pr: _pr, ...rest } = s;
      void _pr;
      out.push({ ...rest, pts: run.pts, ...(run.pr ? { pr: run.pr } : {}) });
    }
  }
  return changed ? out : null;
}

// ——— Zusammenrechnen ———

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
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const r = rotOf(it);
    if (r) {
      ctx.translate(r.cx, r.cy);
      ctx.rotate((r.rot * Math.PI) / 180);
      ctx.translate(-r.cx, -r.cy);
    }
    if (it.t === "x") drawText(ctx, it);
    else
      for (const p of itemParts(it)) {
        ctx.save();
        const path = new Path2D(p.d);
        if (p.blend) ctx.globalCompositeOperation = p.blend;
        if (p.fill) {
          ctx.globalAlpha = p.fo ?? 1;
          ctx.fillStyle = p.fill;
          ctx.fill(path);
        }
        if (p.c) {
          ctx.globalAlpha = p.so ?? 1;
          ctx.strokeStyle = p.c;
          ctx.lineWidth = p.w ?? 2;
          ctx.lineCap = p.cap ?? "round";
          ctx.setLineDash(p.dash ?? []);
          ctx.stroke(path);
        }
        ctx.restore();
      }
    ctx.restore();
  }
  return c.toDataURL(mime, 0.92);
}

function drawText(ctx: CanvasRenderingContext2D, it: AnnText) {
  const g = textGeom(it);
  const lh = lineStep(it);
  const rr = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };
  if (it.bg) {
    ctx.fillStyle = it.bg;
    rr(it.x - g.pad, it.y - g.pad * 0.6, g.w + g.pad * 2, g.h + g.pad * 1.2, g.pad * 0.7);
    ctx.fill();
  }
  if (it.bd) {
    ctx.strokeStyle = it.c;
    ctx.lineWidth = Math.max(1.5, it.h * 0.06);
    rr(it.x - g.pad, it.y - g.pad * 0.6, g.w + g.pad * 2, g.h + g.pad * 1.2, g.pad * 0.7);
    ctx.stroke();
  }
  ctx.fillStyle = it.c;
  ctx.font = fontStr(it.h, it.b, it.i, it.ff);
  ctx.textBaseline = "top";
  ctx.textAlign = it.al === "c" ? "center" : it.al === "r" ? "right" : "left";
  const ax = it.al === "c" ? it.x + g.w / 2 : it.al === "r" ? it.x + g.w : it.x;
  g.lines.forEach((ln, i) => {
    const q = lineParts(it, ln);
    if (q.dot) ctx.fillText("•", ax, it.y + i * lh);
    ctx.fillText(q.text, ax + q.ind, it.y + i * lh);
    if (it.u) {
      const lw = ctx.measureText(q.text).width;
      const x0 = it.al === "c" ? ax - lw / 2 : it.al === "r" ? ax - lw : ax + q.ind;
      ctx.fillRect(x0, it.y + i * lh + it.h * 1.02, lw, Math.max(1, it.h * 0.06));
    }
  });
}
