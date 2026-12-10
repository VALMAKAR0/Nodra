import { fmtNum } from "./geom";
import type { FastEnt, FastKind, HatchPattern, P } from "./types";

// Werkstoffangaben nach DIN 919-1 mit deutschen Kurzzeichen (Holzarten nach DIN 4076-1)
export type MatKind = "vollholz" | "platte" | "sonst";
export type Side = 1 | 2 | 3; // 1 = oben bzw. rechts, 2 = unten bzw. links, 3 = beide
/** len: „kurz“ = Ausschnitt ab der Kante (Länge aus Größen und Abstände), „ganz“ = ganze Länge */
export type Coat = { t: "furnier" | "hpl" | "mfb"; art?: string; d?: number; side: Side; over?: boolean; len?: "kurz" | "ganz"; faser?: "laengs" | "quer"; note?: "parallel" | "hinweis" };
export type EdgeKind = "anleimer" | "abs" | "furnier" | "melamin" | "hpl";
/** pos: „innen“ = Kante liegt im gezeichneten Umriss, „aussen“ = an den Umriss angesetzt; draw: false = nur beschriften */
export type Edge = { t: EdgeKind; art?: string; d?: number; ends: Side; pos?: "innen" | "aussen"; draw?: boolean; label?: boolean };

export const EDGE_D: Record<EdgeKind, number> = { anleimer: 5, abs: 2, furnier: 0.6, melamin: 0.4, hpl: 1 };
export type Mat = {
  kind: MatKind;
  code: string;
  thick?: number;
  faser?: "quer" | "laengs";
  kern?: "quer" | "laengs";
  coat?: Coat;
  edge?: Edge;
  extra?: string;
  label?: "auto" | "aus";
  lside?: 1 | 2;
  /** verschobene Hinweise (Knickpunkt), Modell-mm */
  lp?: { main?: P; coat?: P; e1?: P; e2?: P };
  /** eigene Schrifthöhe der Hinweise */
  h?: number;
};

export const HOLZARTEN: [string, string][] = [
  ["KI", "Kiefer"], ["FI", "Fichte"], ["TA", "Tanne"], ["LA", "Lärche"], ["DGA", "Douglasie"],
  ["BU", "Buche"], ["EI", "Eiche"], ["ES", "Esche"], ["AH", "Ahorn"], ["BI", "Birke"], ["ER", "Erle"],
  ["KB", "Kirschbaum"], ["NB", "Nussbaum"], ["LI", "Linde"], ["PA", "Pappel"], ["RU", "Rüster (Ulme)"], ["ROB", "Robinie"], ["TEK", "Teak"],
];

export const PLATTEN: [string, string][] = [
  ["P2", "Spanplatte, Möbel innen"], ["P3", "Spanplatte, feucht"], ["P5", "Spanplatte, tragend feucht"],
  ["MDF", "Mitteldichte Faserplatte"], ["HDF", "Hochdichte Faserplatte"], ["HB", "Hartfaserplatte"],
  ["OSB", "Grobspanplatte"], ["VP", "Furniersperrholz (Multiplex)"], ["ST", "Stabsperrholz (Tischlerplatte)"],
  ["STAE", "Stäbchensperrholz"], ["SWP", "Massivholzplatte (3-Schicht)"], ["LVL", "Furnierschichtholz"],
];

export const SONST: [string, string, HatchPattern][] = [
  ["Glas", "Floatglas", "glas"], ["ESG", "Einscheiben-Sicherheitsglas", "glas"], ["VSG", "Verbund-Sicherheitsglas", "glas"],
  ["Stahl", "Stahl", "metall"], ["Alu", "Aluminium", "metall"], ["Kunststoff", "Kunststoff", "metall"], ["Dämmstoff", "Dämmstoff", "daemm"],
];

export const EDGES: [EdgeKind, string][] = [
  ["anleimer", "Anleimer"], ["abs", "ABS-Kante"], ["furnier", "Furnierkante"], ["melamin", "Melaminkante"], ["hpl", "HPL-Kante"],
];

const n = (x: number) => fmtNum(x, 1);
// Schichtdicken immer mit einer Nachkommastelle (z. B. „ABS 2,0“, „HPL 0,8“)
const n1 = (x: number) => x.toFixed(1).replace(".", ",");

export function mainLabel(m: Mat): string {
  const t = m.thick ? " " + n(m.thick) : "";
  const x = m.extra ? " " + m.extra : "";
  if (m.kind === "platte") return (m.coat?.t === "mfb" ? "MFB " : "") + m.code + t + x;
  if (m.kind === "vollholz") return m.code + x;
  return m.code + t + x;
}

export function coatLabel(c?: Coat): string {
  if (!c || c.t === "mfb") return "";
  const both = c.side === 3 ? ", beidseitig" : "";
  if (c.t === "hpl") return `HPL ${n1(c.d ?? 0.8)}${both}`;
  // Furnier: Dicke nur angeben, wenn sie von 0,5 mm abweicht
  const d = c.d && Math.abs(c.d - 0.5) > 1e-6 ? " " + n1(c.d) : "";
  return `Furnier ${c.art ?? "EI"}${d}${both}`;
}

/** Furnier-Angabe parallel zur Beschichtung: nur Holzart und Dicke (bzw. HPL und Dicke) */
export function coatShort(c: Coat): string {
  if (c.t === "hpl") return `HPL ${n1(c.d ?? 0.8)}`;
  return `${c.art ?? "EI"} ${n1(c.d ?? 0.5)}`;
}

export function edgeLabel(e?: Edge): string {
  if (!e) return "";
  switch (e.t) {
    case "anleimer":
      return `Anleimer ${e.art ?? "BU"} ${n(e.d ?? 5)}`;
    case "abs":
      return `ABS ${n1(e.d ?? 2)}`;
    case "furnier":
      return `Furnierkante ${e.art ?? "EI"}`;
    case "melamin":
      return "Melaminkante";
    case "hpl":
      return `HPL ${n1(e.d ?? 1)}`;
  }
}

export function fullLabel(m: Mat): string {
  return [mainLabel(m), coatLabel(m.coat), edgeLabel(m.edge)].filter(Boolean).join(" · ");
}

/** Hauptachsen einer Fläche: u entlang der längsten Kante, v senkrecht, zeigt nach oben bzw. rechts */
export type Frame = { c: P; u: P; v: P; len: number; thick: number; u0: number; u1: number; v0: number; v1: number };

export function panelFrame(loops: P[][]): Frame | null {
  let outer: P[] | null = null;
  let best = -1;
  for (const l of loops) {
    let a = 0;
    for (let i = 0; i < l.length; i++) {
      const p = l[i]!;
      const q = l[(i + 1) % l.length]!;
      a += p[0] * q[1] - q[0] * p[1];
    }
    if (Math.abs(a) > best) {
      best = Math.abs(a);
      outer = l;
    }
  }
  if (!outer || outer.length < 3) return null;
  let u: P = [1, 0];
  let lmax = 0;
  for (let i = 0; i < outer.length; i++) {
    const p = outer[i]!;
    const q = outer[(i + 1) % outer.length]!;
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (L > lmax + 1e-9) {
      lmax = L;
      u = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
    }
  }
  const proj = (d: P) => {
    let a = Infinity;
    let b = -Infinity;
    for (const p of outer!) {
      const t = p[0] * d[0] + p[1] * d[1];
      a = Math.min(a, t);
      b = Math.max(b, t);
    }
    return [a, b] as const;
  };
  let v: P = [-u[1], u[0]];
  let [u0, u1] = proj(u);
  let [v0, v1] = proj(v);
  if (v1 - v0 > u1 - u0) {
    [u, v] = [v, u];
    [u0, u1, v0, v1] = [v0, v1, u0, u1];
  }
  // Richtung festlegen: u nach rechts bzw. oben, v nach oben bzw. rechts
  const flipU = u[0] < -1e-9 || (Math.abs(u[0]) <= 1e-9 && u[1] < 0);
  if (flipU) {
    u = [-u[0], -u[1]];
    [u0, u1] = [-u1, -u0];
  }
  const flipV = v[1] < -1e-9 || (Math.abs(v[1]) <= 1e-9 && v[0] < 0);
  if (flipV) {
    v = [-v[0], -v[1]];
    [v0, v1] = [-v1, -v0];
  }
  const cu = (u0 + u1) / 2;
  const cv = (v0 + v1) / 2;
  return { c: [u[0] * cu + v[0] * cv, u[1] * cu + v[1] * cv], u, v, len: u1 - u0, thick: v1 - v0, u0, u1, v0, v1 };
}

/** Schraffur nach DIN 919-1 für einen Werkstoff. sp in mm auf dem Blatt, ang in Grad */
export function matHatch(m: Mat, f: Frame | null, scale: number, hatchSp: number): { pat: HatchPattern; ang: number; sp: number; free: boolean } {
  const angU = f ? (Math.atan2(f.u[1], f.u[0]) * 180) / Math.PI : 0;
  const thickP = f ? f.thick * scale : 10;
  if (m.kind === "vollholz") {
    if (m.faser === "laengs") return { pat: "holz-laengs", ang: angU, sp: Math.min(hatchSp, Math.max(1, thickP / 4)), free: true };
    // kleinere Querschnitte enger schraffieren
    return { pat: "holz-quer", ang: angU + 45, sp: Math.min(hatchSp, Math.max(1, thickP / 4)), free: true };
  }
  if (m.kind === "platte") {
    // quer zur Plattenrichtung, Abstand halbe Dicke
    const t = (m.thick ?? (f ? f.thick : 19)) * scale;
    return { pat: "werkstoff", ang: angU + 90, sp: Math.max(1, Math.min(12, t / 2)), free: true };
  }
  const s = SONST.find((x) => x[0] === m.code);
  const pat = s?.[2] ?? "metall";
  if (pat === "glas") return { pat, ang: angU, sp: 6, free: false };
  if (pat === "daemm") return { pat, ang: angU, sp: Math.max(2, thickP), free: false };
  return { pat: "metall", ang: angU + 45, sp: 2, free: false };
}

export const roundThick = (t: number) => Math.round(t * 2) / 2;

// Verbindungsmittel: Angabe nach Norm (DIN 919-1: Norm statt Handelsname, wo es eine gibt)
export const FAST_KINDS: [FastKind, string][] = [
  ["duebel", "Runddübel"], ["schraube", "Schraube"], ["nagel", "Nagel"], ["flach", "Flachdübel"], ["domino", "Domino"],
  ["topf", "Topfband"], ["exzenter", "Exzenter"], ["konfirmat", "Konfirmat"], ["muffe", "Muffe"], ["boden", "Bodenträger"],
];
/** Holzschrauben nach DIN: Kopf und Antrieb stecken in der Norm */
export const SCREW_NORMS: [string, string, string[]][] = [
  ["DIN 7997", "Senkkopf, Kreuzschlitz", ["Z", "H"]],
  ["DIN 7996", "Halbrundkopf, Kreuzschlitz", ["Z", "H"]],
  ["DIN 7995", "Linsensenkkopf, Kreuzschlitz", ["Z", "H"]],
  ["DIN 97", "Senkkopf, Schlitz", []],
  ["DIN 96", "Halbrundkopf, Schlitz", []],
  ["DIN 95", "Linsensenkkopf, Schlitz", []],
  ["DIN 571", "Sechskant", []],
  ["Spanplattenschraube", "ohne DIN, Herstellerangabe", ["PZ", "TX", "PH"]],
];
export const NAIL_NORMS: [string, string][] = [
  ["DIN 1151 A", "Flachkopf, glatt"],
  ["DIN 1151 B", "Senkkopf, geriffelt"],
  ["DIN 1152", "Stauchkopf"],
];
export const FAST_MATS = ["St", "St verzinkt", "A2", "Ms"];
export const FAST_SIZES: Record<FastKind, { d?: number[]; L?: number[] }> = {
  duebel: { d: [5, 6, 8, 10, 12, 14, 16], L: [25, 30, 35, 40, 50, 60, 80] },
  schraube: { d: [2.5, 3, 3.5, 4, 4.5, 5, 6, 8], L: [12, 16, 20, 25, 30, 35, 40, 50, 60, 70, 80] },
  nagel: { d: [1.4, 1.6, 2, 2.2, 2.5, 2.8, 3.1], L: [20, 25, 30, 35, 40, 50, 60, 70] },
  flach: {},
  domino: { d: [4, 5, 6, 8, 10, 12, 14], L: [20, 30, 36, 40, 50, 60, 70, 100, 140] },
  topf: { d: [26, 35, 40] },
  exzenter: { d: [12, 15, 25] },
  konfirmat: { d: [5, 6.3, 7], L: [40, 50, 60, 70] },
  muffe: { d: [5, 6, 8, 10], L: [10, 13, 15, 20] },
  boden: { d: [5, 8] },
};
export const FAST_DEFAULT: Record<FastKind, Partial<FastEnt>> = {
  duebel: { d: 8, L: 40, art: "BU", view: "achse", draw: "umriss", luft: 1, place: "mitte" },
  schraube: { norm: "DIN 7997", d: 4, L: 30, drive: "Z", mat: "St", view: "achse" },
  nagel: { norm: "DIN 1151 A", d: 2.2, L: 45, mat: "St", view: "achse" },
  flach: { nr: "20", L: 20, view: "achse", draw: "umriss", luft: 1, place: "mitte" },
  domino: { d: 8, L: 40, view: "achse", draw: "umriss", luft: 1, place: "mitte" },
  topf: { d: 35, L: 13, view: "bohrung" },
  exzenter: { d: 15, L: 13.5, view: "bohrung" },
  konfirmat: { d: 7, L: 50, view: "achse" },
  muffe: { d: 6, L: 13, view: "achse" },
  boden: { d: 5, L: 12, n: 1, sp: 32, view: "bohrung" },
};
/** Dübelartige Verbinder: als Umriss mit Bohrung zeichnen (Standard) */
export const DOWEL_KINDS: FastKind[] = ["duebel", "domino", "flach"];
export const isUmriss = (e: Pick<FastEnt, "kind" | "view" | "draw">) => e.view !== "bohrung" && DOWEL_KINDS.includes(e.kind) && e.draw !== "linie";
/** Dicke des Umrisses im Schnitt: Dübel Ø, Domino Dicke, Flachdübel 4 mm */
export const dowelThick = (e: Pick<FastEnt, "kind" | "d">) => (e.kind === "flach" ? 4 : (e.d ?? 8));

/** Bohrungsdurchmesser im Bohrbild */
export function fastHole(e: Pick<FastEnt, "kind" | "d" | "nr">): number {
  if (e.kind === "flach") return e.nr === "0" ? 4 : 4;
  return e.d ?? 8;
}

const n1c = (x: number) => x.toFixed(1).replace(".", ",");
const nn = (x: number) => fmtNum(x, 1);
const dd = (x: number) => (Number.isInteger(x) ? String(x) : n1c(x));

export function fastLabel(e: Pick<FastEnt, "kind" | "d" | "L" | "art" | "norm" | "drive" | "mat" | "nr" | "n" | "sp" | "view" | "depth">): string {
  const pre = e.n && e.n > 1 ? `${e.n}x ` : "";
  const tail = e.view === "bohrung" && e.n && e.n > 1 && e.sp ? `, Abstand ${nn(e.sp)}` : "";
  const m = e.mat ? ` – ${e.mat}` : "";
  switch (e.kind) {
    case "duebel":
      return `${pre}Holzdübel DIN 68150 – ${dd(e.d ?? 8)} x ${nn(e.L)}${e.art ? " – " + e.art : ""}${tail}`;
    case "schraube": {
      const nm = e.norm ?? "DIN 7997";
      if (nm === "Spanplattenschraube") return `${pre}Spanplattenschraube ${n1c(e.d ?? 4)} x ${nn(e.L)}${e.drive ? " – " + e.drive : ""}${m}${tail}`;
      const kind = nm === "DIN 571" ? "Sechskant-Holzschraube" : "Holzschraube";
      return `${pre}${kind} ${nm} – ${dd(e.d ?? 4)} x ${nn(e.L)}${e.drive ? " – " + e.drive : ""}${m}${tail}`;
    }
    case "nagel": {
      const nm = e.norm ?? "DIN 1151 A";
      const form = nm.endsWith(" A") ? "A " : nm.endsWith(" B") ? "B " : "";
      return `${pre}Drahtstift ${nm.replace(/ [AB]$/, "")} – ${form}${n1c(e.d ?? 2.2)} x ${nn(e.L)}${m}${tail}`;
    }
    case "flach":
      return `${pre}Flachdübel Gr. ${e.nr ?? "20"}${tail}`;
    case "domino":
      return `${pre}Domino ${dd(e.d ?? 8)} x ${nn(e.L)}${tail}`;
    case "topf":
      return `${pre}Topfbandbohrung Ø ${dd(e.d ?? 35)} x ${nn(e.L)}${tail}`;
    case "exzenter":
      return `${pre}Exzenterverbinder Ø ${dd(e.d ?? 15)} x ${nn(e.L)}${tail}`;
    case "konfirmat":
      return `${pre}Konfirmat ${dd(e.d ?? 7)} x ${nn(e.L)}${tail}`;
    case "muffe":
      return `${pre}Einschraubmuffe M${dd(e.d ?? 6)} x ${nn(e.L)}${tail}`;
    case "boden":
      return `${pre}Bodenträgerbohrung Ø ${dd(e.d ?? 5)} x ${nn(e.L)}${tail}`;
  }
}
