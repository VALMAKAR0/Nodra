/**
 * Listen aus der Zeichnung: Zuschnitt, Material (Gewicht, Kosten), Kanten und Plattenaufteilung.
 * Alles hier liest nur. An der Zeichnung ändert nichts davon etwas.
 */
import { fmtNum, parseNum } from "./geom";
import { edgeLabel, type Edge } from "./material";
import type { Book, HatchEnt } from "./types";

export type Cut = {
  pos: string;
  n: number;
  name: string;
  mat: string;
  l: number;
  b: number;
  d: number;
  /** Faser des Teils: längs, quer oder leer (frei drehbar) */
  faser: "laengs" | "quer" | "";
  edge?: Edge;
  kante: string;
};

/** Maße „L × B × D“ in Zahlen, „–“ und Leeres werden zu NaN */
export function parseSize(t: string): [number, number, number] {
  const p = t.split(/[×x]/i).map((x) => parseNum(x.replace("–", "").trim()) ?? NaN);
  return [p[0] ?? NaN, p[1] ?? NaN, p[2] ?? NaN];
}

/** Schraffur je Positionsnummer (erste mit Werkstoff gewinnt) */
export function hatchByPos(book: Book): Map<string, HatchEnt> {
  const m = new Map<string, HatchEnt>();
  for (const sh of book.sheets)
    for (const e of sh.ents)
      if (e.t === "pos" && e.hid) {
        const h = sh.ents.find((x) => x.id === e.hid);
        if (h?.t === "hatch" && h.mat && !m.has(String(e.n))) m.set(String(e.n), h);
      }
  return m;
}

export function cutRows(rows: string[][], book: Book): { cuts: Cut[]; open: string[][] } {
  const hatchOf = hatchByPos(book);
  const cuts: Cut[] = [];
  const open: string[][] = [];
  for (const r of rows) {
    if (!r.slice(1).some((x) => x.trim())) continue;
    const [l, b, d] = parseSize(r[4] ?? "");
    if (Number.isNaN(l) && Number.isNaN(b) && Number.isNaN(d)) {
      open.push(r);
      continue;
    }
    const m = hatchOf.get((r[0] ?? "").trim())?.mat;
    cuts.push({
      pos: r[0] ?? "",
      n: Math.max(1, Math.round(parseNum(r[1] ?? "") ?? 1)),
      name: r[2] ?? "",
      mat: r[3] ?? "",
      l,
      b,
      d,
      faser: m?.faser ?? "",
      edge: m?.edge,
      kante: m?.edge ? edgeLabel(m.edge) : "",
    });
  }
  cuts.sort((a, b) => a.mat.localeCompare(b.mat, "de") || (b.l || 0) - (a.l || 0));
  return { cuts, open };
}

export const faserText = (f: Cut["faser"]) => (f === "laengs" ? "längs" : f === "quer" ? "quer" : "");
export const num = (x: number, dec = 1) => (Number.isNaN(x) ? "–" : fmtNum(x, dec));

/* ---------- Werkstoff-Datenbank ---------- */

export type MatInfo = {
  /** kg je m³ */
  density: number;
  /** Plattenformat in mm (Länge × Breite), nur bei Platten */
  plate?: [number, number];
  /** Preis in € je Platte bzw. je m³ bei Vollholz und Sonstigem */
  price?: number;
};

const DENSITY: Record<string, number> = {
  P2: 650, P3: 650, P5: 680, MDF: 750, HDF: 900, HB: 950, OSB: 620, VP: 680, ST: 480, STAE: 480, SWP: 480, LVL: 520,
  KI: 520, FI: 450, TA: 450, LA: 600, DGA: 530, BU: 720, EI: 710, ES: 700, AH: 660, BI: 650, ER: 530, KB: 600, NB: 650, LI: 530, PA: 450, RU: 680, ROB: 740, TEK: 650,
  GLAS: 2500, ESG: 2500, VSG: 2500, STAHL: 7850, ALU: 2700, KUNSTSTOFF: 1200, DÄMMSTOFF: 50,
};
const PLATE: Record<string, [number, number]> = {
  P2: [2800, 2070], P3: [2800, 2070], P5: [2800, 2070], MDF: [2800, 2070], HDF: [2800, 2070], HB: [2440, 1220],
  OSB: [2500, 1250], VP: [2500, 1250], ST: [2500, 1250], STAE: [2500, 1250], SWP: [2500, 1250], LVL: [2500, 1250],
};

/** Schlüssel (Kurzzeichen) aus einer Werkstoff-Angabe wie „MFB P2 19“ oder „BU, Furnier EI“ */
export function matCode(label: string): string {
  for (const t of label.split(/[\s,]+/)) {
    const k = t.toUpperCase();
    if (k in DENSITY) return k;
  }
  return "";
}

const KEY = "nodra-matdb";
export type MatOverrides = Record<string, Partial<MatInfo>>;
export const loadMatDb = (): MatOverrides => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as MatOverrides;
  } catch {
    return {};
  }
};
export const saveMatDb = (o: MatOverrides) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(o));
  } catch {}
};

/** Angaben zu einem Werkstoff: eigene Werte (je Angabe wie „MFB P2 19“) vor den Standardwerten des Kurzzeichens */
export function matInfo(label: string, db: MatOverrides): MatInfo {
  const code = matCode(label);
  const own = db[label] ?? {};
  return {
    density: own.density ?? DENSITY[code] ?? 0,
    plate: own.plate ?? PLATE[code],
    price: own.price,
  };
}

export type MatSum = { mat: string; area: number; volume: number; info: MatInfo; weight: number; cost: number | null; pieces: number };

/** Fläche, Volumen, Gewicht und (anteilig, ohne Verschnitt) Kosten je Werkstoff */
export function matSums(cuts: Cut[], db: MatOverrides): MatSum[] {
  const by = new Map<string, { area: number; volume: number; pieces: number }>();
  for (const c of cuts) {
    const cur = by.get(c.mat) ?? { area: 0, volume: 0, pieces: 0 };
    cur.pieces += c.n;
    if (!Number.isNaN(c.l) && !Number.isNaN(c.b)) {
      cur.area += (c.n * c.l * c.b) / 1e6;
      if (!Number.isNaN(c.d)) cur.volume += (c.n * c.l * c.b * c.d) / 1e9;
    }
    by.set(c.mat, cur);
  }
  return [...by.entries()].map(([mat, v]) => {
    const info = matInfo(mat, db);
    let cost: number | null = null;
    if (info.price) {
      if (info.plate) cost = (v.area / ((info.plate[0] * info.plate[1]) / 1e6)) * info.price;
      else cost = v.volume * info.price;
    }
    return { mat, ...v, info, weight: v.volume * info.density, cost };
  });
}

/* ---------- Kanten ---------- */

export type EdgeRow = { pos: string; name: string; art: string; seiten: number; meter: number | null; n: number };

/**
 * Kanten nach den Angaben in der Zeichnung: Eine Kante am Ende des Schnitts läuft über die Breite des Teils,
 * „beide Enden“ zählt doppelt. Ohne Breite lässt sich die Länge nicht angeben.
 */
export function edgeRows(cuts: Cut[]): { rows: EdgeRow[]; perArt: { art: string; meter: number; stuecke: number }[]; unknown: number } {
  const rows: EdgeRow[] = [];
  let unknown = 0;
  for (const c of cuts) {
    if (!c.edge) continue;
    const seiten = c.edge.ends === 3 ? 2 : 1;
    const meter = Number.isNaN(c.b) ? null : (c.n * seiten * c.b) / 1000;
    if (meter === null) unknown++;
    rows.push({ pos: c.pos, name: c.name, art: c.kante, seiten, meter, n: c.n });
  }
  const m = new Map<string, { meter: number; stuecke: number }>();
  for (const r of rows) {
    const cur = m.get(r.art) ?? { meter: 0, stuecke: 0 };
    cur.stuecke += r.n * r.seiten;
    if (r.meter !== null) cur.meter += r.meter;
    m.set(r.art, cur);
  }
  return { rows, perArt: [...m.entries()].map(([art, v]) => ({ art, ...v })), unknown };
}

/* ---------- Plattenaufteilung ---------- */

export type Placed = { x: number; y: number; w: number; h: number; pos: string; name: string; rotated: boolean };
export type PlatePlan = { items: Placed[]; used: number };
export type MatPlan = {
  mat: string;
  plate: [number, number];
  plates: PlatePlan[];
  /** nicht platzierbar, zum Beispiel größer als die Platte */
  misfits: Cut[];
  /** Ausnutzung 0 bis 1 über alle Platten */
  usage: number;
  pieces: number;
};

export type PackOpts = { kerf: number; margin: number };

/**
 * Regalverfahren: Teile nach Höhe sortiert in Streifen entlang der Plattenlänge legen (First Fit Decreasing).
 * Faser längs: Teillänge entlang der Plattenlänge. Faser quer: Teillänge quer dazu. Ohne Faser ist das Teil frei drehbar.
 */
export function packPlates(cuts: Cut[], mat: string, plate: [number, number], o: PackOpts): MatPlan {
  const [PL, PW] = plate;
  const AW = PL - 2 * o.margin + o.kerf;
  const AH = PW - 2 * o.margin + o.kerf;
  type Piece = { c: Cut; w: number; h: number; rot: boolean; fixed: boolean };
  const pieces: Piece[] = [];
  const misfits: Cut[] = [];
  let count = 0;
  for (const c of cuts) {
    if (c.mat !== mat) continue;
    if (Number.isNaN(c.l) || Number.isNaN(c.b)) {
      misfits.push(c);
      continue;
    }
    count += c.n;
    const fixed = c.faser !== "";
    // Ausgangslage: lange Seite entlang der Plattenlänge; Faser quer dreht das Teil fest um 90°
    const rot = c.faser === "quer" ? true : c.faser === "laengs" ? false : c.b > c.l;
    const [w, h] = rot ? [c.b, c.l] : [c.l, c.b];
    const fits = (ww: number, hh: number) => ww + o.kerf <= AW + 1e-6 && hh + o.kerf <= AH + 1e-6;
    if (!fits(w, h) && (fixed || !fits(h, w))) {
      misfits.push(c);
      count -= c.n;
      continue;
    }
    for (let i = 0; i < c.n; i++) pieces.push({ c, w, h, rot, fixed });
  }
  pieces.sort((a, b) => b.h - a.h || b.w - a.w);

  /** h: Höhe des Streifens samt Sägeschnitt, x: belegte Breite samt Sägeschnitt */
  type Shelf = { y: number; h: number; x: number };
  type Sheet = { shelves: Shelf[]; items: Placed[]; used: number; usedH: number };
  const sheets: Sheet[] = [];
  const put = (s: Sheet, sh: Shelf, p: Piece, w: number, h: number) => {
    s.items.push({ x: o.margin + sh.x, y: o.margin + sh.y, w, h, pos: p.c.pos, name: p.c.name, rotated: Math.abs(w - p.c.l) > 1e-6 });
    sh.x += w + o.kerf;
    s.used += w * h;
  };
  const eps = 1e-6;
  for (const p of pieces) {
    const orients: [number, number][] = p.fixed ? [[p.w, p.h]] : [[p.w, p.h], [p.h, p.w]];
    let done = false;
    for (const s of sheets) {
      for (const [w, h] of orients) {
        // 1. in einen vorhandenen Streifen
        const sh = s.shelves.find((x) => h + o.kerf <= x.h + eps && x.x + w + o.kerf <= AW + eps);
        if (sh) {
          put(s, sh, p, w, h);
          done = true;
          break;
        }
        // 2. neuer Streifen auf dieser Platte
        if (s.usedH + h + o.kerf <= AH + eps && w + o.kerf <= AW + eps) {
          const ns: Shelf = { y: s.usedH, h: h + o.kerf, x: 0 };
          s.shelves.push(ns);
          s.usedH += ns.h;
          put(s, ns, p, w, h);
          done = true;
          break;
        }
      }
      if (done) break;
    }
    if (!done) {
      // 3. neue Platte
      const s: Sheet = { shelves: [], items: [], used: 0, usedH: 0 };
      sheets.push(s);
      const [w, h] = orients.find(([ww, hh]) => ww + o.kerf <= AW + eps && hh + o.kerf <= AH + eps) ?? orients[0]!;
      const ns: Shelf = { y: 0, h: h + o.kerf, x: 0 };
      s.shelves.push(ns);
      s.usedH = ns.h;
      put(s, ns, p, w, h);
    }
  }
  const total = sheets.length * PL * PW;
  const used = sheets.reduce((a, s) => a + s.used, 0);
  return { mat, plate, plates: sheets.map((s) => ({ items: s.items, used: s.used })), misfits, usage: total ? used / total : 0, pieces: count };
}
