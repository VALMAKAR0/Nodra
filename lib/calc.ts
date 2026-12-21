// Werkstatt-Rechner: reine Rechenfunktionen ohne Oberfläche (Maße in mm, außer wo anders genannt)

/** Zahl aus Eingabe lesen: Komma oder Punkt, Leerzeichen und Tausenderpunkt egal; leer oder Unsinn gibt NaN */
export function readNum(s: string): number {
  const t = s.trim().replace(/\s/g, "").replace(/,/g, ".");
  if (!t) return NaN;
  const parts = t.split(".");
  // „1.250.000“ (mehrere Punkte) als Tausender lesen, „1.25“ und „1.250“ als Dezimalzahl
  const norm = parts.length > 2 ? parts.join("") : t;
  return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(norm) ? Number(norm) : NaN;
}

/** Deutsche Schreibweise mit Komma, ohne Nachkomma-Müll */
export function fmt(v: number, dec = 2): string {
  if (!Number.isFinite(v)) return "–";
  const r = Math.round(v * 10 ** dec) / 10 ** dec;
  return (Object.is(r, -0) ? 0 : r).toLocaleString("de-DE", { maximumFractionDigits: dec });
}

export const DENSITY: [string, number][] = [
  ["Fichte, Tanne", 450],
  ["Kiefer", 520],
  ["Lärche", 600],
  ["Buche", 720],
  ["Eiche", 700],
  ["Esche", 700],
  ["Ahorn", 650],
  ["Kirschbaum", 610],
  ["Nussbaum", 650],
  ["Spanplatte", 650],
  ["MDF", 750],
  ["Multiplex, Sperrholz", 680],
  ["OSB", 620],
];

export type PlateIn = { l: number; b: number; d: number; n: number; rho: number; price: number; waste: number };
export type PlateOut = { areaOne: number; area: number; vol: number; kg: number; cost: number; areaWaste: number };

/** Platte oder Brett: Fläche (m²), Volumen (m³), Gewicht (kg), Kosten nach Preis je m² und Verschnitt-Zuschlag in Prozent */
export function plate(i: PlateIn): PlateOut {
  const n = Number.isFinite(i.n) && i.n > 0 ? i.n : 1;
  const areaOne = (i.l * i.b) / 1e6;
  const area = areaOne * n;
  const vol = (i.l * i.b * i.d * n) / 1e9;
  const kg = Number.isFinite(i.rho) ? vol * i.rho : NaN;
  const areaWaste = area * (1 + (Number.isFinite(i.waste) ? i.waste : 0) / 100);
  const cost = Number.isFinite(i.price) ? areaWaste * i.price : NaN;
  return { areaOne, area, vol, kg, cost, areaWaste };
}

export type DivideIn = { total: number; n: number; gap: number; edge: number };
/** Gesamtmaß in n gleiche Teile mit Fugen teilen (Türen, Schubladen, Fächer); edge = Rand links und rechts */
export function divide(i: DivideIn): { part: number; check: number } {
  const part = (i.total - 2 * i.edge - i.gap * (i.n - 1)) / i.n;
  return { part, check: part * i.n + i.gap * (i.n - 1) + 2 * i.edge };
}

/** Umgekehrt: Teilmaß, Anzahl und Fuge → Gesamtmaß */
export function divideBack(part: number, n: number, gap: number, edge: number): number {
  return part * n + gap * (n - 1) + 2 * edge;
}

/** Gehrung: Sägewinkel für einen Rahmen mit n Ecken (4 → 45°) */
export function miter(n: number): { saw: number; inner: number } {
  return { saw: 180 / n, inner: 180 - 360 / n };
}

/** Diagonale eines Rechtecks und die erlaubte Abweichung (Differenz beider Diagonalen) */
export function diagonal(w: number, h: number): number {
  return Math.hypot(w, h);
}

/** Rechtwinklig? Zwei gemessene Diagonalen vergleichen. Gibt Differenz in mm und den Schiefstand in Grad (grob) */
export function squareCheck(w: number, h: number, d1: number, d2: number): { diff: number; expect: number; off: number } {
  const expect = diagonal(w, h);
  const diff = Math.abs(d1 - d2);
  // Näherung: Differenz der Diagonalen ≈ 2·(w·h/diag)·tan(Fehlwinkel) → Fehlwinkel in Grad
  const off = ((Math.atan(diff / (2 * ((w * h) / expect))) * 180) / Math.PI) || 0;
  return { diff, expect, off };
}

/** Rechtwinkliges Dreieck: fehlende Seite aus zwei bekannten (a, b Katheten, c Hypotenuse; NaN = gesucht) */
export function pythagoras(a: number, b: number, c: number): { a: number; b: number; c: number } | null {
  const k = [a, b, c].filter((x) => Number.isFinite(x) && x > 0).length;
  if (k !== 2) return null;
  if (!Number.isFinite(c)) return { a, b, c: Math.hypot(a, b) };
  if (!Number.isFinite(a)) return c > b ? { a: Math.sqrt(c * c - b * b), b, c } : null;
  return c > a ? { a, b: Math.sqrt(c * c - a * a), c } : null;
}

export type StairIn = { rise: number; target: number };
export type StairOut = { n: number; riser: number; tread: number; angle: number; run: number; rule: number };
/** Treppe: Anzahl der Steigungen aus Geschosshöhe und Wunsch-Steigung, Auftritt nach Schrittmaßregel 2s + a = 630 mm */
export function stairs(i: StairIn): StairOut | null {
  if (!(i.rise > 0) || !(i.target > 0)) return null;
  const n = Math.max(1, Math.round(i.rise / i.target));
  const riser = i.rise / n;
  const tread = 630 - 2 * riser;
  if (tread <= 0) return null;
  return { n, riser, tread, angle: (Math.atan(riser / tread) * 180) / Math.PI, run: (n - 1) * tread, rule: 2 * riser + tread };
}

/** Steigung aus Höhe und Länge: Winkel, Prozent, Verhältnis 1:x */
export function slope(rise: number, run: number): { angle: number; percent: number; ratio: number } {
  return { angle: (Math.atan2(rise, run) * 180) / Math.PI, percent: (rise / run) * 100, ratio: run / rise };
}

export type CutIn = { board: number; part: number; kerf: number };
/** Wie viele Teile gehen aus einem Brett, mit Sägefuge */
export function cutsFromBoard(i: CutIn): { n: number; rest: number } {
  if (!(i.board > 0) || !(i.part > 0)) return { n: 0, rest: i.board };
  const n = Math.max(0, Math.floor((i.board + i.kerf) / (i.part + i.kerf)));
  return { n, rest: i.board - n * i.part - Math.max(0, n - 1) * i.kerf };
}

export const LEN_UNITS: [string, string, number][] = [
  ["mm", "mm", 1],
  ["cm", "cm", 10],
  ["m", "m", 1000],
  ["in", "Zoll (″)", 25.4],
  ["ft", "Fuß (′)", 304.8],
];

/** Länge von einer Einheit in alle anderen */
export function lengths(v: number, from: string): Record<string, number> {
  const f = LEN_UNITS.find((u) => u[0] === from)?.[2] ?? 1;
  const mm = v * f;
  return Object.fromEntries(LEN_UNITS.map(([k, , u]) => [k, mm / u]));
}

/** Zoll als Bruch auf 1/16 gerundet: 3.3125 → „3 5/16″“ */
export function inchFraction(v: number, den = 16): string {
  if (!Number.isFinite(v)) return "–";
  const sign = v < 0 ? "-" : "";
  let w = Math.floor(Math.abs(v));
  let n = Math.round((Math.abs(v) - w) * den);
  let d = den;
  if (n === d) { w += 1; n = 0; }
  while (n > 0 && n % 2 === 0 && d % 2 === 0) { n /= 2; d /= 2; }
  return sign + (n === 0 ? `${w}″` : w === 0 ? `${n}/${d}″` : `${w} ${n}/${d}″`);
}

export type Grade = { note: number; weight: number };
/** Gewichteter Notendurchschnitt (Noten 1 bis 6, auch 1,3 usw.); ohne gültige Eingaben NaN */
export function gradeAvg(list: Grade[]): number {
  const ok = list.filter((g) => Number.isFinite(g.note) && g.note >= 1 && g.note <= 6 && Number.isFinite(g.weight) && g.weight > 0);
  const w = ok.reduce((s, g) => s + g.weight, 0);
  return w ? ok.reduce((s, g) => s + g.note * g.weight, 0) / w : NaN;
}

/** Note, die in der nächsten Arbeit nötig ist, um mit Gewicht w auf Zielschnitt zu kommen (NaN = unmöglich, außerhalb 1–6) */
export function gradeNeeded(list: Grade[], target: number, weight: number): number {
  const ok = list.filter((g) => Number.isFinite(g.note) && g.weight > 0);
  const w = ok.reduce((s, g) => s + g.weight, 0);
  const sum = ok.reduce((s, g) => s + g.note * g.weight, 0);
  if (!(weight > 0)) return NaN;
  const need = (target * (w + weight) - sum) / weight;
  return need >= 1 - 1e-9 && need <= 6 + 1e-9 ? Math.min(6, Math.max(1, need)) : NaN;
}
