import { entBox, fmtNum, parseNum, type Box } from "./geom";
import { dimValue, sheetSize, sheetXf, toPaper } from "./render";
import type { Book, DimEnt, DrawingDoc, Ent, HatchEnt, P } from "./types";
import { isGeo } from "./types";

/** Zeichnungs-Prüfer: sagt, was auffällt. Er liest nur und ändert nichts. */

export type Level = "wichtig" | "hinweis";

export type Finding = {
  id: string;
  level: Level;
  code: "leer" | "schriftfeld" | "keinMass" | "massText" | "kette" | "teilOhneMass" | "doppelt" | "kurz" | "ausserhalb" | "leerText" | "ohnePos";
  text: string;
  /** Erklärung, warum das auffällt, und was man tun kann */
  tip?: string;
  /** Blatt (Index im Buch) */
  sheet: number;
  sheetName: string;
  /** betroffene Objekte */
  ents: string[];
  /** Stelle im Modell (mm), zum Hinspringen */
  at?: P;
};

const TOL = 0.05;
const boxCenter = (b: Box): P => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
const near = (a: number, b: number, t = TOL) => Math.abs(a - b) <= t;

/** Maßzahl aus einem überschriebenen Text lesen („Ø30“, „R5“, „3 x 20“ → nur reine Zahlen) */
function typedValue(txt: string): number | null {
  const t = txt.replace(/[ØøR°]/g, "").trim();
  return parseNum(t);
}

function hatchBox(h: HatchEnt): Box | null {
  const loop = h.loops[0];
  if (!loop || loop.length < 3) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of loop) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return [x0, y0, x1, y1];
}

/** Teilmaße einer Reihe: aneinanderliegende Maße gleicher Richtung und Lage, die zusammen ein anderes Maß ergeben */
function chains(dims: DimEnt[], dec: number): { parts: DimEnt[]; total: DimEnt; sum: number }[] {
  const out: { parts: DimEnt[]; total: DimEnt; sum: number }[] = [];
  for (const k of ["h", "v"] as const) {
    const ds = dims.filter((d) => d.k === k && (d.scl ?? 1) === 1);
    const lo = (d: DimEnt) => Math.min(d.a[k === "h" ? 0 : 1], d.b[k === "h" ? 0 : 1]);
    const hi = (d: DimEnt) => Math.max(d.a[k === "h" ? 0 : 1], d.b[k === "h" ? 0 : 1]);
    const row = (d: DimEnt) => Math.round(d.o[k === "h" ? 1 : 0] * 2) / 2;
    for (const tot of ds) {
      // Teilmaße: andere Reihe, innerhalb des Gesamtmaßes, Ende an Anfang
      const cand = ds.filter((d) => d !== tot && row(d) !== row(tot) && lo(d) >= lo(tot) - TOL && hi(d) <= hi(tot) + TOL && hi(d) - lo(d) > TOL);
      const byRow = new Map<number, DimEnt[]>();
      for (const d of cand) byRow.set(row(d), [...(byRow.get(row(d)) ?? []), d]);
      for (const list of byRow.values()) {
        if (list.length < 2) continue;
        const s = [...list].sort((p, q) => lo(p) - lo(q));
        let ok = near(lo(s[0]!), lo(tot), 0.5) && near(hi(s[s.length - 1]!), hi(tot), 0.5);
        for (let i = 0; ok && i + 1 < s.length; i++) ok = near(hi(s[i]!), lo(s[i + 1]!), 0.5);
        if (!ok) continue;
        const f = 10 ** dec;
        const sum = s.reduce((a, d) => a + Math.round(dimValue(d) * f) / f, 0);
        const total = Math.round(dimValue(tot) * f) / f;
        if (Math.abs(sum - total) > 0.5 / f) out.push({ parts: s, total: tot, sum });
      }
    }
  }
  return out;
}

export function checkDoc(doc: DrawingDoc, sheet: number, name: string, host = false): Finding[] {
  const res: Finding[] = [];
  let n = 0;
  const add = (f: Omit<Finding, "id" | "sheet" | "sheetName">) => res.push({ ...f, id: `${sheet}:${f.code}:${n++}`, sheet, sheetName: name });
  const ents = doc.ents;
  const geo = ents.filter(isGeo);
  const dims = ents.filter((e): e is DimEnt => e.t === "dim");
  const dec = doc.sheet.style.dec;

  if (!ents.length) {
    add({ level: "hinweis", code: "leer", text: "Das Blatt ist noch leer.", ents: [] });
    if (doc.sheet.titleBlock && !host) schriftfeld(doc, add);
    return res;
  }

  if (doc.sheet.titleBlock && !host) schriftfeld(doc, add);

  const segs = geo.reduce((n, e) => n + (e.t === "poly" ? (e.closed ? e.pts.length : e.pts.length - 1) : 1), 0);
  if (segs >= 3 && !dims.length) {
    add({ level: "wichtig", code: "keinMass", text: "Es sind noch keine Maße eingetragen.", tip: "Mit „Bemaßen“ lassen sich Teile in einem Zug bemaßen („Teil bemaßen“).", ents: [] });
  }

  // Maßzahl von Hand überschrieben und anders als gemessen
  const typed: { d: DimEnt; real: number }[] = [];
  for (const d of dims) {
    if (d.txt === undefined || d.txt.trim() === "" || d.txt.includes("<>")) continue;
    const v = typedValue(d.txt);
    const real = dimValue(d);
    if (v !== null && !near(v, real, 0.05)) typed.push({ d, real });
  }
  if (typed.length) {
    const first = typed[0]!.d;
    const ex = typed.slice(0, 3).map((t) => `„${t.d.txt!.trim()}“ statt ${fmtNum(t.real, Math.max(dec, 1))}`).join(", ");
    add({
      level: "hinweis",
      code: "massText",
      text: typed.length === 1 ? `Maßzahl ${ex}: von Hand überschrieben.` : `${typed.length} Maßzahlen sind von Hand überschrieben (${ex}${typed.length > 3 ? " …" : ""}).`,
      tip: "Bei Unterbrechungen und Halbdarstellung ist das gewollt. Sonst die Zahl zurücksetzen oder das Teil anpassen.",
      ents: typed.map((t) => t.d.id),
      at: [(first.a[0] + first.b[0]) / 2, (first.a[1] + first.b[1]) / 2],
    });
  }

  // Maßketten: Summe der Teilmaße stimmt nicht mit dem Gesamtmaß
  for (const c of chains(dims.filter((d) => !d.txt), dec)) {
    add({
      level: "wichtig",
      code: "kette",
      text: `Teilmaße ergeben ${fmtNum(c.sum, Math.max(dec, 1))}, das Gesamtmaß zeigt ${fmtNum(dimValue(c.total), Math.max(dec, 1))}.`,
      tip: "Die gezeigten Zahlen sind gerundet. Bei Bedarf mehr Nachkommastellen im Blatt einstellen oder ein Maß als Hilfsmaß in Klammern setzen.",
      ents: [c.total.id, ...c.parts.map((p) => p.id)],
      at: [(c.total.a[0] + c.total.b[0]) / 2, (c.total.a[1] + c.total.b[1]) / 2],
    });
  }

  // Werkstoff-Schraffuren (Teile): ohne jedes Maß, ohne Positionsnummer
  const poss = ents.filter((e) => e.t === "pos");
  for (const h of ents) {
    if (h.t !== "hatch" || !h.mat) continue;
    const b = hatchBox(h);
    if (!b) continue;
    const w = b[2] - b[0];
    const hh = b[3] - b[1];
    if (w < 0.5 || hh < 0.5) continue;
    const has = (len: number) => dims.some((d) => d.k !== "ang" && near(dimValue(d), len, 0.06));
    const label = `${h.mat.code || h.mat.kind} ${fmtNum(w, 1)} × ${fmtNum(hh, 1)}`;
    if (!has(w) && !has(hh)) {
      add({ level: "hinweis", code: "teilOhneMass", text: `Teil ${label} hat kein Maß für Länge oder Breite.`, tip: "„Teil bemaßen“ setzt beide Maße in freie Reihen.", ents: [h.id], at: boxCenter(b) });
    }
    if (poss.length && !poss.some((p) => p.t === "pos" && p.hid === h.id)) {
      add({ level: "hinweis", code: "ohnePos", text: `Teil ${label} hat keine Positionsnummer.`, tip: "Ohne Nummer fehlt das Teil in der Stückliste.", ents: [h.id], at: boxCenter(b) });
    }
  }

  // doppelte und winzige Linien
  const seen = new Map<string, string>();
  for (const e of geo) {
    if (e.t !== "line") continue;
    const L = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
    if (L < 0.2) {
      add({ level: "hinweis", code: "kurz", text: `Sehr kurze Linie (${fmtNum(L, 2)} mm).`, tip: "Meist ein Rest vom Zeichnen. Auswählen und löschen.", ents: [e.id], at: e.a });
      continue;
    }
    const p = e.a[0] < e.b[0] || (e.a[0] === e.b[0] && e.a[1] <= e.b[1]) ? [e.a, e.b] : [e.b, e.a];
    const key = `${e.lt}|${p[0]![0].toFixed(2)},${p[0]![1].toFixed(2)}|${p[1]![0].toFixed(2)},${p[1]![1].toFixed(2)}`;
    const other = seen.get(key);
    if (other) add({ level: "hinweis", code: "doppelt", text: "Zwei gleiche Linien liegen aufeinander.", tip: "Eine davon löschen, sonst druckt die Linie dicker.", ents: [e.id, other], at: e.a });
    else seen.set(key, e.id);
  }

  // leere Texte
  for (const e of ents) {
    if (e.t === "text" && !e.s.trim()) add({ level: "hinweis", code: "leerText", text: "Ein Textfeld ist leer.", ents: [e.id], at: e.p });
  }

  // außerhalb des Blatts
  const xf = sheetXf(doc.sheet);
  const [W, H] = sheetSize(doc.sheet);
  const out: Ent[] = [];
  for (const e of ents) {
    if (e.t === "bom" || e.t === "xline") continue;
    const b = entBox(e);
    if (!b.every(Number.isFinite)) continue;
    const p0 = toPaper(xf, [b[0], b[1]]);
    const p1 = toPaper(xf, [b[2], b[3]]);
    const x0 = Math.min(p0[0], p1[0]), x1 = Math.max(p0[0], p1[0]);
    const y0 = Math.min(p0[1], p1[1]), y1 = Math.max(p0[1], p1[1]);
    if (x1 < 0 || x0 > W || y1 < 0 || y0 > H) out.push(e);
  }
  if (out.length) {
    const b = out.map(entBox).reduce<Box>((a, c) => [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[2]), Math.max(a[3], c[3])], [Infinity, Infinity, -Infinity, -Infinity]);
    add({ level: "wichtig", code: "ausserhalb", text: out.length === 1 ? "Ein Objekt liegt ganz außerhalb des Blatts." : `${out.length} Objekte liegen ganz außerhalb des Blatts.`, tip: "Es wird nicht gedruckt. Zurückschieben oder löschen.", ents: out.map((e) => e.id), at: boxCenter(b) });
  }

  return res;
}

function schriftfeld(doc: DrawingDoc, add: (f: Omit<Finding, "id" | "sheet" | "sheetName">) => void) {
  const f = doc.sheet.fields;
  const miss: string[] = [];
  if (!f.title.trim()) miss.push("Benennung");
  if (!f.name.trim()) miss.push("Name");
  if (!f.date.trim()) miss.push("Datum");
  if (miss.length) {
    add({ level: "hinweis", code: "schriftfeld", text: `Im Schriftfeld fehlt: ${miss.join(", ")}.`, tip: "Unter „Blatt einrichten“ (Knopf oben) eintragen.", ents: [] });
  }
}

/** Alle Blätter des Buchs prüfen (Zeichnungen auf einem Blatt mit eigenem Maßstab zählen zum Wirtsblatt und werden einzeln mitgeprüft) */
export function checkBook(book: Book): Finding[] {
  return book.sheets.flatMap((s, i) => checkDoc(s, i, s.name || `Blatt ${i + 1}`, !!s.host));
}

export const LEVEL_LABEL: Record<Level, string> = { wichtig: "Wichtig", hinweis: "Hinweis" };
