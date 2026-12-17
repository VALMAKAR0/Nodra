export type P = [number, number];

export type LineType = "breit" | "sehrbreit" | "schmal" | "verdeckt" | "mittel" | "zweipunkt" | "freihand" | "hilfs";

export type LayerId = "kanten" | "verdeckt" | "mittel" | "masse" | "schraffur" | "werkstoff" | "furnier" | "anleimer" | "verbinder" | "position" | "symbole" | "schnitt" | "text" | "stueckliste" | "hilfs";

export type HatchPattern = "holz-laengs" | "holz-quer" | "werkstoff" | "metall" | "glas" | "daemm";
import type { Mat } from "./material";
export type { Mat };

/** g: selbst gebildete Gruppe (Objekte zusammengefügt) */
type Base = { id: string; g?: string };

/** ch: Fase (beim Löschen wird die Ecke wieder geschlossen) */
export type LineEnt = Base & { t: "line"; a: P; b: P; lt: LineType; ch?: boolean; br?: boolean };
export type PolyEnt = Base & { t: "poly"; pts: P[]; closed: boolean; lt: LineType };
export type CircleEnt = Base & { t: "circle"; c: P; r: number; lt: LineType };
export type ArcEnt = Base & { t: "arc"; c: P; r: number; a0: number; a1: number; lt: LineType };
export type TextEnt = Base & { t: "text"; p: P; s: string; h: number; rot: number; al: "l" | "c" | "r" };
export type DimEnt = Base & {
  t: "dim";
  k: "h" | "v" | "al" | "d" | "r" | "ang";
  a: P;
  b: P;
  c?: P;
  o: P;
  txt?: string;
  h?: number;
  scl?: number;
};
/** seed: angetippter Punkt, damit die Schraffur der Kontur folgen kann */
export type HatchEnt = Base & { t: "hatch"; loops: P[][]; pat: HatchPattern; ang: number; sp: number; free: boolean; mat?: Mat; seed?: P };
export type SectEnt = Base & { t: "sect"; a: P; b: P; lab: string; side: 1 | -1 };
export type XlineEnt = Base & { t: "xline"; p: P; ang: number };
export type LeaderEnt = Base & { t: "leader"; a: P; b: P; s: string; end: "arrow" | "dot"; h?: number };

export type BomEnt = Base & { t: "bom"; p: P; rows: string[][] };
/** Positionsnummer: a im Teil (Punkt), b Mitte des Kreises; hid verknüpft die Werkstoff-Schraffur */
export type PosEnt = Base & { t: "pos"; a: P; b: P; n: number; hid?: string; h?: number };
export type FastKind = "duebel" | "schraube" | "nagel" | "flach" | "domino" | "topf" | "exzenter" | "konfirmat" | "muffe" | "boden";
/** Verbindungsmittel: a an der Oberfläche, b am Ende (Länge L), lp Knick der Hinweislinie */
/**
 * Verbindungsmittel. view „achse“: a an der Oberfläche, b am Ende (Länge L), Strichpunktlinie.
 * view „bohrung“: a Mitte der ersten Bohrung, b Mitte der letzten (Reihe aus n Bohrungen im Abstand sp).
 */
export type FastEnt = Base & {
  t: "fast";
  a: P;
  b: P;
  kind: FastKind;
  view?: "achse" | "bohrung";
  norm?: string;
  d?: number;
  L: number;
  depth?: number;
  art?: string;
  sort?: string;
  drive?: string;
  mat?: string;
  form?: string;
  nr?: string;
  n?: number;
  sp?: number;
  lp?: P;
  h?: number;
  /** Achse: nur Mittellinie (vereinfacht) oder Umriss mit Bohrung */
  draw?: "linie" | "umriss";
  /** Luft je Bohrungsende in mm */
  luft?: number;
  /** Setzen: erster Punkt ist die Mitte (Fuge) oder ein Ende */
  place?: "mitte" | "ende";
};
/** Furnier- bzw. Faserrichtung in der Ansicht. style: drei Striche (Faser, Berufsschule), Doppelpfeil (Furnier), Pfeil, Kreuz (Hirnholz) */
export type GrainEnt = Base & { t: "grain"; a: P; b: P; face: "oben" | "unten"; s?: string; h?: number; style?: "faser" | "doppel" | "pfeil" | "kreuz" };
export const BOM_HEAD = ["Pos.", "Menge", "Benennung", "Werkstoff", "Maße L × B × D"];
export const BOM_COLS = [12, 14, 52, 42, 60];

/** Oberflächenangabe nach DIN EN ISO 1302: p Spitze auf der Fläche, ang Richtung nach außen (rad) */
export type SurfEnt = Base & { t: "surf"; p: P; ang: number; kind: "grund" | "abtrag" | "auftrag"; s?: string; h?: number };

/**
 * Verklebung nach DIN 919: an der Fuge kurze Freihandlinien quer zur Fuge.
 * voll: 4 Striche bei at; teil: dichte Striche von a bis b. s: Klebstoff (z. B. PVAC) an einer Hinweislinie bis lp.
 */
export type GlueEnt = Base & { t: "glue"; a: P; b: P; kind: "voll" | "teil"; at: P; s?: string; lp?: P; h?: number };
export type HwKind = "topf_a" | "topf_s" | "knopf" | "buegel" | "leiste" | "schloss";
/** Beschlag, vereinfacht dargestellt: p Bezugspunkt, ang Richtung der Kante (rad), flip zur anderen Seite; w, L Maße in mm */
export type HwEnt = Base & { t: "hw"; kind: HwKind; p: P; ang: number; flip?: boolean; w?: number; L?: number; s?: string; lp?: P; h?: number };
/** Kennzeichnung einer Einzelheit: Kreis (Volllinie schmal) mit Buchstabe */
export type DetailEnt = Base & { t: "detail"; c: P; r: number; lab: string };

export type Ent = LineEnt | PolyEnt | CircleEnt | ArcEnt | TextEnt | DimEnt | HatchEnt | SectEnt | XlineEnt | LeaderEnt | BomEnt | PosEnt | FastEnt | GrainEnt | SurfEnt | GlueEnt | HwEnt | DetailEnt;
export type Geo = LineEnt | PolyEnt | CircleEnt | ArcEnt;

export type Format = "A5" | "A4" | "A3" | "A2" | "A1" | "A0" | "frei";
export type Norm = "din919" | "din406";

export type Fields = {
  title: string;
  number: string;
  name: string;
  org: string;
  date: string;
  material: string;
  sheet: string;
  /** Geprüft (Schriftfeld der Berufsschule) */
  checked?: string;
};

export type Style = {
  textH: number;
  term: "slash" | "arrow" | "dot";
  termLen: number;
  extGap: number;
  extOver: number;
  dimFirst: number;
  dimNext: number;
  dec: number;
  dashScale: number;
  hatchSp: number;
  textDef: number;
  /** Abstand Maßzahl zur Maßlinie */
  dimGap: number;
  /** Hinweistexte (Hinweislinien, Werkstoff-, Furnier-, Kantenhinweise, Verbinder) */
  noteH: number;
  noteGap: number;
  /** Abstand der Hinweise vom Teil */
  noteOff: number;
  /** Kurzzeichen im Schnitt */
  matH: number;
  posH: number;
  viewH: number;
  coatLen: number;
  coatOff: number;
  /** Verbindungsmittel: Vorlauf vor dem Werkstück */
  fastPre: number;
  cmarkOver: number;
  tbH: number;
  tbTitleH: number;
  /** Schrift kursiv (ISO 3098 Schriftform B, 15°) */
  slant: boolean;
  /** Hinweislinie: endet mittig am Text (ISO 128-22) oder Bezugslinie unter dem Text */
  leadEnd: "mitte" | "linie";
  /** Ende der Hinweislinie an einer Kante: ohne Zeichen oder Pfeil */
  edgeTerm: "none" | "arrow";
  /** Stand der Standardwerte (Migration) */
  sv?: number;
};

export type Sheet = {
  format: Format;
  orient: "quer" | "hoch";
  size?: [number, number];
  scale: [number, number];
  group: number;
  norm: Norm;
  titleBlock: boolean;
  frame?: boolean;
  /** Format wurde beim Anlegen bewusst gewählt */
  picked?: boolean;
  /** Schriftfeld: Berufsschule (2 Zeilen) oder DIN EN ISO 7200 (3 Zeilen) */
  tb?: "schule" | "iso";
  fields: Fields;
  style: Style;
  /** Versatz des Modell-Nullpunkts auf dem Blatt (mm, y nach oben), für weitere Zeichnungen mit eigenem Maßstab */
  off?: [number, number];
};

export const styleFor = (norm: Norm, group = 0.5): Style => ({
  textH: group <= 0.35 ? 2.5 : group >= 0.7 ? 5 : 3.5,
  term: norm === "din919" ? "slash" : "arrow",
  termLen: group >= 0.7 ? 3 : 2.5,
  extGap: norm === "din919" ? 2 : 0,
  extOver: 2,
  dimFirst: 10,
  dimNext: 8,
  dec: 1,
  dashScale: 1,
  hatchSp: 3,
  textDef: 3.5,
  dimGap: 0.8,
  noteH: group <= 0.35 ? 1.8 : group >= 0.7 ? 3.5 : 2.5,
  noteGap: 0.8,
  noteOff: 6,
  matH: group <= 0.35 ? 1.8 : group >= 0.7 ? 3.5 : 2.5,
  posH: 5,
  viewH: 5,
  coatLen: 30,
  coatOff: 1,
  fastPre: 2,
  cmarkOver: 3,
  tbH: 3.5,
  tbTitleH: 5,
  slant: false,
  leadEnd: "mitte",
  edgeTerm: "none",
  sv: 2,
});

/** Alte Standardwerte der Hinweise (bis 0.11.2) durch die kleineren ersetzen, eigene Werte bleiben */
function migrateStyle(st: Partial<Style>, group: number): Partial<Style> {
  if (!st || st.sv === 2) return st;
  const old = group <= 0.35 ? 2.5 : group >= 0.7 ? 5 : 3.5;
  const neu = styleFor("din919", group);
  const out: Partial<Style> = { ...st, sv: 2 };
  if (st.noteH === old) out.noteH = neu.noteH;
  if (st.matH === old) out.matH = neu.matH;
  return out;
}

export type LayerState = { visible: boolean; print: boolean; lock?: boolean };

export type DrawingDoc = {
  v: 1;
  sheet: Sheet;
  ents: Ent[];
  layers: Record<LayerId, LayerState>;
  /** nur für Ausgabe: weitere Zeichnungen mit anderem Maßstab auf demselben Blatt */
  with?: DrawingDoc[];
  /** nur für Ausgabe: Maßstabsangabe im Schriftfeld, z. B. „1:10 / 1:1“ */
  scaleTxt?: string;
};

/** host: Blatt, auf dem diese Zeichnung mit eigenem Maßstab steht (fehlt bei normalen Blättern) */
export type SheetDoc = DrawingDoc & { id: string; name: string; host?: string };
export type Task = { text: string; images: string[]; /** weitere Notizblätter zur Aufgabe */ notes?: string[] };

export type Book = { v: 2; sheets: SheetDoc[]; task?: Task };

const normTask = (t: unknown): Task | undefined => {
  if (!t || typeof t !== "object") return undefined;
  const o = t as Partial<Task>;
  const text = typeof o.text === "string" ? o.text : "";
  const images = Array.isArray(o.images) ? o.images.filter((x): x is string => typeof x === "string") : [];
  const notes = Array.isArray(o.notes) ? o.notes.filter((x): x is string => typeof x === "string") : [];
  return text || images.length || notes.some((n) => n.trim()) ? { text, images, ...(notes.length ? { notes } : {}) } : undefined;
};

export const FORMATS: Record<Format, [number, number]> = {
  A5: [148, 210],
  A4: [210, 297],
  A3: [297, 420],
  A2: [420, 594],
  A1: [594, 841],
  A0: [841, 1189],
  frei: [210, 297],
};

export const GROUPS = [0.25, 0.35, 0.5, 0.7, 1];

export const SCALES: [number, number][] = [
  [10, 1], [5, 1], [2, 1], [1, 1], [1, 2], [1, 5], [1, 10], [1, 20], [1, 50], [1, 100],
];

export const LAYERS: { id: LayerId; label: string; hint: string; group: "Linien" | "Werkstoff" | "Beschriftung" }[] = [
  { id: "kanten", label: "Kanten", hint: "Sichtkanten, breite und schmale Volllinien", group: "Linien" },
  { id: "verdeckt", label: "Verdeckte Kanten", hint: "Strichlinien", group: "Linien" },
  { id: "mittel", label: "Mittellinien", hint: "Strichpunkt- und Strich-Zweipunktlinien", group: "Linien" },
  { id: "hilfs", label: "Hilfslinien", hint: "Konstruktion, Projektionslinien", group: "Linien" },
  { id: "schraffur", label: "Schraffur", hint: "Nur das Muster in der Schnittfläche", group: "Werkstoff" },
  { id: "werkstoff", label: "Werkstoff-Hinweise", hint: "Kurzzeichen und Hinweislinien der Werkstoffe", group: "Werkstoff" },
  { id: "furnier", label: "Furnier und Beschichtung", hint: "Beschichtungslinien und ihre Angaben", group: "Werkstoff" },
  { id: "anleimer", label: "Kanten und Anleimer", hint: "Eingezeichnete Kanten und ihre Hinweise", group: "Werkstoff" },
  { id: "verbinder", label: "Verbinder und Beschläge", hint: "Dübel, Schrauben, Bohrbilder, Scharniere, Griffe, Schlösser", group: "Werkstoff" },
  { id: "masse", label: "Bemaßung", hint: "Alle Maße", group: "Beschriftung" },
  { id: "position", label: "Positionsnummern", hint: "Nummern im Kreis", group: "Beschriftung" },
  { id: "symbole", label: "Symbole", hint: "Oberflächenzeichen, Faserrichtung, Verleimung", group: "Beschriftung" },
  { id: "schnitt", label: "Schnitte", hint: "Schnittverläufe und Einzelheiten mit Buchstaben", group: "Beschriftung" },
  { id: "text", label: "Text", hint: "Texte, Ansichtsnamen, Hinweislinien", group: "Beschriftung" },
  { id: "stueckliste", label: "Stückliste", hint: "Tabelle über dem Schriftfeld", group: "Beschriftung" },
];

export const LINE_TYPES: { id: LineType; label: string; hint: string }[] = [
  { id: "breit", label: "Volllinie breit", hint: "Sichtbare Kanten" },
  { id: "schmal", label: "Volllinie schmal", hint: "Lichtkanten, Hinweislinien" },
  { id: "verdeckt", label: "Strichlinie", hint: "Verdeckte Kanten" },
  { id: "mittel", label: "Strichpunktlinie", hint: "Mittel- und Symmetrielinien" },
  { id: "zweipunkt", label: "Strich-Zweipunktlinie", hint: "Angrenzende Teile, Grenzstellungen" },
  { id: "freihand", label: "Freihandlinie", hint: "Bruchkanten" },
  { id: "sehrbreit", label: "Volllinie sehr breit", hint: "Umgrenzende Bauteile" },
  { id: "hilfs", label: "Hilfslinie", hint: "Konstruktion, wird nicht gedruckt" },
];

export const PATTERNS: { id: HatchPattern; label: string; hint: string }[] = [
  { id: "holz-quer", label: "Holz quer (Hirnholz)", hint: "Freihand, 45°" },
  { id: "holz-laengs", label: "Holz längs", hint: "Freihand, parallel zur Faser" },
  { id: "werkstoff", label: "Holzwerkstoff", hint: "Quer zur Platte, Abstand ½ Dicke" },
  { id: "metall", label: "Allgemein / Metall", hint: "Gerade, 45°" },
  { id: "glas", label: "Glas", hint: "Kurze Schrägstriche in Gruppen" },
  { id: "daemm", label: "Dämmstoff", hint: "Zickzacklinie" },
];

export const emptyFields = (): Fields => ({ title: "", number: "", name: "", org: "", date: "", material: "", sheet: "", checked: "" });

export const defaultLayers = (): Record<LayerId, LayerState> =>
  Object.fromEntries(LAYERS.map((l) => [l.id, { visible: true, print: l.id !== "hilfs" }])) as Record<LayerId, LayerState>;

export function newDrawing(opts?: Partial<Sheet>): DrawingDoc {
  return {
    v: 1,
    sheet: {
      format: "A4",
      orient: "quer",
      scale: [1, 1],
      group: 0.5,
      norm: "din919",
      titleBlock: true,
      frame: true,
      fields: emptyFields(),
      style: styleFor(opts?.norm ?? "din919", opts?.group ?? 0.5),
      ...opts,
    },
    ents: [],
    layers: defaultLayers(),
  };
}

export function normDoc(d: Partial<DrawingDoc>): DrawingDoc {
  const base = newDrawing();
  const sh = (d.sheet ?? {}) as Partial<Sheet>;
  const norm = sh.norm ?? "din919";
  return {
    v: 1,
    sheet: {
      ...base.sheet,
      ...sh,
      fields: { ...base.sheet.fields, ...(sh.fields ?? {}) },
      style: { ...styleFor(norm, sh.group ?? 0.5), ...migrateStyle(sh.style ?? {}, sh.group ?? 0.5) },
    },
    ents: Array.isArray(d.ents) ? d.ents : [],
    layers: { ...base.layers, ...(d.layers ?? {}) },
  };
}

export const newSheet = (d: DrawingDoc, name: string): SheetDoc => ({ ...d, id: eid(), name });

export function newBook(opts?: Partial<Sheet>): Book {
  return { v: 2, sheets: [newSheet(newDrawing(opts), "Blatt 1")] };
}

export function parseBook(json: string | null | undefined): Book {
  if (!json) return newBook();
  try {
    const d = JSON.parse(json) as Partial<Book> & Partial<DrawingDoc>;
    if (d.v === 2 && Array.isArray(d.sheets) && d.sheets.length)
      return { v: 2, sheets: fixHosts(d.sheets.map((x, i) => ({ ...normDoc(x), id: x.id || eid(), name: x.name || `Blatt ${i + 1}`, ...(typeof x.host === "string" ? { host: x.host } : {}) }))), task: normTask(d.task) };
    return { v: 2, sheets: [newSheet(normDoc(d), "Blatt 1")] };
  } catch {
    return newBook();
  }
}

/** host nur behalten, wenn das Blatt existiert und selbst keine weitere Zeichnung ist; weitere Zeichnungen stehen direkt hinter ihrem Blatt */
function fixHosts(list: SheetDoc[]): SheetDoc[] {
  const roots = new Set(list.filter((x) => !x.host).map((x) => x.id));
  const clean = list.map((x) => (x.host && !roots.has(x.host) ? (({ host: _h, ...r }) => r as SheetDoc)(x) : x));
  if (!clean.some((x) => !x.host)) return list.map((x) => (({ host: _h, ...r }) => r as SheetDoc)(x));
  const out: SheetDoc[] = [];
  for (const r of clean.filter((x) => !x.host)) out.push(r, ...clean.filter((x) => x.host === r.id));
  return out;
}

/** Eigenschaften, die alle Zeichnungen auf einem Blatt teilen (alles außer Maßstab und Versatz) */
const SHARED = ["format", "orient", "size", "frame", "picked", "tb", "titleBlock", "norm", "group", "fields", "style"] as const;

export const rootOf = (x: SheetDoc) => x.host ?? x.id;

/** Blatt-Eigenschaften der Zeichnung `from` auf alle anderen Zeichnungen desselben Blatts übertragen */
export function shareSheet(sheets: SheetDoc[], from: number): SheetDoc[] {
  const src = sheets[from];
  if (!src) return sheets;
  const root = rootOf(src);
  let any = false;
  const out = sheets.map((x, i) => {
    if (i === from || rootOf(x) !== root) return x;
    const sh = { ...x.sheet } as Record<string, unknown>;
    let diff = false;
    for (const k of SHARED) {
      const v = (src.sheet as Record<string, unknown>)[k];
      if (sh[k] !== v) {
        sh[k] = v;
        diff = true;
      }
    }
    if (!diff) return x;
    any = true;
    return { ...x, sheet: sh as unknown as Sheet };
  });
  return any ? out : sheets;
}

const n2 = (v: number) => String(Math.round(v * 100) / 100).replace(".", ",");
export const fmtScale = (sc: [number, number]) => `${n2(sc[0])}:${n2(sc[1])}`;

/** Maßstäbe eines Blatts für das Schriftfeld, z. B. „1:10 / 1:1“ (gleiche nur einmal) */
export const scaleTextOf = (docs: DrawingDoc[]) => [...new Set(docs.map((d) => fmtScale(d.sheet.scale)))].join(" / ");

/** Blatt `i` (ohne host) mit allen weiteren Zeichnungen darauf, zum Zeichnen und Ausgeben */
export function composePage(sheets: SheetDoc[], i: number): DrawingDoc {
  const root = sheets[i]!;
  const shared = shareSheet(sheets, i);
  const subs = shared.filter((x) => x.host === root.id);
  if (!subs.length) return root;
  return { ...root, with: subs, scaleTxt: scaleTextOf([root, ...subs]) };
}

/** Alle Blätter (ohne die weiteren Zeichnungen, die auf ihnen stehen) als fertige Seiten */
export const pages = (book: Book): DrawingDoc[] => book.sheets.flatMap((x, i) => (x.host ? [] : [composePage(book.sheets, i)]));

export function parseDrawing(json: string | null | undefined): DrawingDoc {
  return parseBook(json).sheets[0]!;
}

export function layerOf(e: Ent): LayerId {
  switch (e.t) {
    case "dim":
      return "masse";
    case "hatch":
      return "schraffur";
    case "text":
    case "leader":
      return "text";
    case "sect":
      return "schnitt";
    case "bom":
      return "stueckliste";
    case "pos":
      return "position";
    case "grain":
    case "surf":
    case "glue":
      return "symbole";
    case "hw":
      return "verbinder";
    case "detail":
      return "schnitt";
    case "fast":
      return "verbinder";
    case "xline":
      return "hilfs";
    default:
      return e.lt === "verdeckt" ? "verdeckt" : e.lt === "mittel" || e.lt === "zweipunkt" ? "mittel" : e.lt === "hilfs" ? "hilfs" : "kanten";
  }
}

/** Ebene sichtbar und nicht gesperrt: darf gewählt und geändert werden */
export const layerOpen = (doc: DrawingDoc, e: Ent) => {
  const ok = (id: LayerId) => {
    const l = doc.layers[id];
    return !!l && l.visible && !l.lock;
  };
  return ok(layerOf(e)) || (e.t === "hatch" && !!e.mat && ok("werkstoff"));
};

/** Ist irgendein Teil des Objekts sichtbar (Schraffur mit eigenen Ebenen für Hinweise) */
export const layerShown = (doc: DrawingDoc, e: Ent) =>
  doc.layers[layerOf(e)]?.visible !== false || (e.t === "hatch" && !!e.mat && (["werkstoff", "furnier", "anleimer"] as LayerId[]).some((l) => doc.layers[l]?.visible !== false));

export const isGeo = (e: Ent): e is Geo => e.t === "line" || e.t === "poly" || e.t === "circle" || e.t === "arc";

let n = 0;
export const eid = () => Date.now().toString(36) + (n++).toString(36) + Math.random().toString(36).slice(2, 6);
