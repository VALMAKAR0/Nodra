import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";
import { add, angOf, boxOfPts, dist, entBox, inLoops, inPoly, mapEnt, polyArea, lineLine, mirror as mirrorEnt, mul, polar, rotate as rotateEnt, scaleEnt, sub, translate } from "@/lib/draw/geom";
import { findRegion, werkstoffParams } from "@/lib/draw/hatch";
import { centerMark, corner, explode, extend, extendArc, filletCurved, hitTest, nextLetter, offset as offsetEnt, splitOverlap, trim } from "@/lib/draw/ops";
import { defaultSnap, type SnapSettings } from "@/lib/draw/snap";
import { healCorners, normalizeLines } from "@/lib/draw/topo";
import { arrangeDims, autoPlace } from "@/lib/draw/place";
import { DOWEL_KINDS, FAST_DEFAULT, fastLabel, matHatch, panelFrame, roundThick } from "@/lib/draw/material";
import { findJoint, JOINT_KINDS, planJoint } from "@/lib/draw/joint";
import { areaToPolys as areaPolys, attachments, boolParts, detailCopy, gapCut, grooveRect, inArea, moveWith, partArea, partOf, selParts, type BoolOp } from "@/lib/draw/part";
import { segDist as segDistP } from "@/lib/draw/geom";
import pc from "polygon-clipping";
import { drawArea, frameOn, FRAME, sheetSize, sheetXf, tbSize, toPaper, fromPaper } from "@/lib/draw/render";
import { eid, isGeo, newSheet, rootOf, shareSheet, type Sheet, type HwKind, type FastEnt, type FastKind, type HatchEnt, type Mat, type Book, type DimEnt, type DrawingDoc, type Ent, type HatchPattern, type LineEnt, type LineType, type P, type SheetDoc, type Task } from "@/lib/draw/types";

export type ToolId =
  | "select" | "line" | "poly" | "rect" | "circle" | "arc" | "text"
  | "dim" | "dimd" | "dimr" | "dima"
  | "move" | "copy" | "rotate" | "mirror" | "scale" | "trim" | "extend" | "offset" | "fillet" | "chamfer" | "array" | "erase"
  | "xline" | "cmark" | "sect" | "hatch" | "leader" | "measure" | "mat" | "vlabel"
  | "pos" | "fast" | "grain" | "dimpart" | "dimrow" | "surf"
  | "piece" | "gap" | "groove" | "glue" | "hw" | "detail";

export const NEEDS_SEL: ToolId[] = ["move", "copy", "rotate", "mirror", "scale", "array"];

export type Opts = {
  lt: LineType;
  textH: number;
  textRot: number;
  pat: HatchPattern;
  hatchFlip: boolean;
  hatchSp: number | null;
  dimKind: "auto" | "h" | "v" | "al";
  xmode: "h" | "v" | "45" | "135";
  keep: boolean;
  filletR: number;
  chamferD: number;
  offsetD: number;
  /** Rechteck von der Mitte aus ziehen */
  rectCenter: boolean;
  arrN: number;
  arrDx: number;
  arrDy: number;
  arcFlip: boolean;
  leaderEnd: "arrow" | "dot";
  dimChain: boolean;
  lastMat: Mat | null;
  lastFast: Partial<FastEnt> & { kind: FastKind };
  /** zuletzt benutzte Einstellungen je Art */
  fastMem: Partial<Record<FastKind, Partial<FastEnt>>>;
  grainFace: "oben" | "unten";
  surfKind: "grund" | "abtrag" | "auftrag";
  surfText: string;
  rowTotal: boolean;
  /** Verbinder: Fuge erkennen und passend setzen */
  fastAuto: boolean;
  /** an der Fuge mittig oder an der Tippstelle */
  fastAt: "mitte" | "tipp";
  /** Schraube von der anderen Seite */
  fastFlip: boolean;
  /** Unterbrechung: Teil kürzen und Lücke auf dem Blatt (mm) */
  gapShorten: boolean;
  gapPaper: number;
  /** Nut: Breite, Tiefe (mm), mittig an der Kante oder an der Tippstelle */
  grooveW: number;
  grooveD: number;
  grooveAt: "mitte" | "tipp";
  /** Verklebung: ganze Fuge oder Teilstrecke, Klebstoff */
  glueKind: "voll" | "teil";
  glueText: string;
  /** Beschlag */
  hwKind: HwKind;
  /** Faserzeichen */
  grainStyle: "faser" | "doppel" | "pfeil" | "kreuz";
  /** Einzelheit: Vergrößerung gegenüber dem Blatt */
  detailK: number;
};

export type View = { z: number; x: number; y: number };

/** Verhalten beim Zeichnen, bleibt gespeichert */
export type Behave = {
  /** Rundung oder Fase löschen schließt die Ecke wieder */
  heal: boolean;
  /** Linien in einer Flucht verbinden */
  join: boolean;
  /** Linien an Abzweigen teilen */
  split: boolean;
  /** Auswahlrahmen: berührt reicht, ganz drin, oder nach Ziehrichtung */
  box: "touch" | "inside" | "dir";
  /** Form der Auswahl beim Ziehen */
  shape: "rect" | "lasso";
  /** Spurpunkte: Anzahl und Verweilzeit (ms) */
  trackMax: number;
  trackMs: number;
  /** neue Maße (Teil bemaßen, Maßkette) in freie Reihen legen */
  dimAuto: boolean;
  /** Linien an Kreuzungen teilen (nicht Maß-, Mittel- und Hilfslinien) */
  cross: boolean;
  /** Ziehen an einer Kante bewegt das ganze Teil mit allem, was daran hängt */
  /** beim Bewegen auch Verbundenes (ganzes Teil mit Maßen und Angaben) mitnehmen; sonst nur das Markierte */
  joined: boolean;
  /** Lupe beim Zeichnen mit dem Finger: an/aus, Vergrößerung, Größe (px), Lage zum Finger, Abstand (px) */
  loupe: boolean;
  loupeMag: number;
  loupeSize: number;
  loupePos: "oben" | "links" | "rechts" | "unten";
  loupeDist: number;
  /** Klicks außerhalb des Blattes sperren */
  limit: boolean;
  /** Warnung, wenn Striche über den Zeichenrahmen hinaus oder ins Schriftfeld reichen */
  warnEdge: boolean;
};

export const defaultBehave = (): Behave => ({ heal: true, join: true, split: true, box: "touch", shape: "rect", trackMax: 3, trackMs: 450, dimAuto: true, cross: true, joined: false, limit: true, warnEdge: true, loupe: true, loupeMag: 3, loupeSize: 124, loupePos: "oben", loupeDist: 70 });

const loadJson = <T extends object>(key: string, base: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...base, ...(JSON.parse(raw) as Partial<T>) } : base;
  } catch {
    return base;
  }
};
const saveJson = (key: string, v: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {}
};

type PickRef = { id: string; q: P };

/** ab 0.12.2: „Auf Linie“ ist Standard (vorher aus) */
const migrateSnap = (sn: SnapSettings): SnapSettings => (sn.v === 2 ? sn : { ...sn, near: true, v: 2 });

export type DrawState = {
  doc: DrawingDoc;
  past: DrawingDoc[];
  future: DrawingDoc[];
  sel: string[];
  tool: ToolId;
  pts: P[];
  picks: PickRef[];
  phase: "pick" | "run";
  opts: Opts;
  snap: SnapSettings;
  beh: Behave;
  grid: number;
  view: View;
  notice: string | null;
  noticeInfo: boolean;
  textDraft: { p: P; s: string; id?: string; leader?: { a: P; end: "arrow" | "dot" }; view?: string[] } | null;
  matDraft: { loops: P[][]; id?: string; seed?: P } | null;
  /** true: Art für neue Verbindungsmittel wählen, string: vorhandenes ändern */
  fastDraft: boolean | string;
  /** Maßkette: Punkte gesetzt, jetzt die Lage der Maßlinie */
  place: boolean;
  /** Hervorhebung beim Ändern einer Zahl: betroffene Kanten (Modell-mm) */
  hl: Highlight | null;
  /** gewählter Bezugspunkt im Lage-Feld (grüner Ring auf dem Blatt) */
  refP: P | null;
  /** gerade getippte Zahlen in der unteren Leiste (Vorschau) */
  typed: Record<string, number> | null;
  chain: { o: P; k: "h" | "v" } | null;
  cursor: P | null;
  rev: number;
  task: Task | null;
  setTask: (t: Task | null) => void;
  sheets: SheetDoc[];
  active: number;
  hist: Record<string, { past: DrawingDoc[]; future: DrawingDoc[] }>;
  /** Ziehen verschiebt die ganze Zeichnung auf dem Blatt (Versatz), nicht ihre Objekte */
  moveDraw: boolean;
  /** Ziehen irgendwo verschiebt die Auswahl direkt (Knopf „Verschieben“ in den Eigenschaften) */
  grab: boolean;
  /** gerade duplizierte Objekte: bewegen sich allein, egal was darunter liegt */
  solo: string[];
  /** Mehrfachauswahl: Antippen fügt hinzu oder nimmt weg, ohne Umschalttaste */
  multi: boolean;
  /** alle Zeichnungen eines Blatts gleich stark zeigen (sonst sind die nicht aktiven blass) */
  showAll: boolean;
  /** alle Blätter und Aufgabenblätter nebeneinander auf einem Feld */
  field: boolean;
  setField: (v: boolean) => void;
};

const initialOpts = (): Opts => ({
  lt: "breit",
  textH: 3.5,
  textRot: 0,
  pat: "holz-quer",
  hatchFlip: false,
  hatchSp: null,
  dimKind: "auto",
  xmode: "h",
  keep: true,
  filletR: 5,
  chamferD: 3,
  offsetD: 10,
  rectCenter: false,
  arrN: 3,
  arrDx: 50,
  arrDy: 0,
  arcFlip: false,
  leaderEnd: "arrow",
  dimChain: false,
  lastMat: null,
  lastFast: { kind: "duebel", ...FAST_DEFAULT.duebel },
  fastMem: {},
  grainFace: "oben",
  surfKind: "abtrag",
  surfText: "geschliffen",
  rowTotal: true,
  fastAuto: true,
  fastAt: "mitte",
  fastFlip: false,
  gapShorten: true,
  gapPaper: 6,
  grooveW: 8,
  grooveD: 10,
  grooveAt: "tipp",
  glueKind: "voll",
  glueText: "PVAC",
  hwKind: "topf_a",
  grainStyle: "faser",
  detailK: 5,
});

/** ghost: so sieht es nach dem Übernehmen aus (Vorschau beim Tippen), gestrichelt in Grün */
export type Highlight = { segs: [P, P][]; pts?: P[]; circles?: { c: P; r: number }[]; ghost?: { segs: [P, P][]; circles?: { c: P; r: number }[]; pts?: P[] } };
export type ToolState = Pick<DrawState, "doc" | "tool" | "pts" | "picks" | "phase" | "sel" | "opts" | "chain" | "place" | "typed">;

type Actions = {
  load: (book: Book) => void;
  book: () => Book;
  /** Blatt wechseln; mit `off` (Lage des neuen Blatts auf dem Feld, relativ zum alten) bleibt die Ansicht stehen */
  switchSheet: (i: number, off?: P) => void;
  addSheet: (dup?: boolean) => void;
  /** fertige Blätter (zum Beispiel aus einem PDF) hinter das aktuelle Blatt setzen und das erste öffnen */
  addSheets: (list: SheetDoc[]) => void;
  delSheet: (i: number) => void;
  renameSheet: (i: number, name: string) => void;
  moveSheet: (i: number, d: -1 | 1) => void;
  /** weitere Zeichnung mit eigenem Maßstab auf dem aktuellen Blatt */
  addDrawing: (scale: [number, number]) => void;
  /** eine Zeichnung vom Blatt nehmen (auch die erste, wenn es noch weitere gibt) */
  removeDrawing: (i: number) => void;
  setShowAll: (v: boolean) => void;
  /** ganze Zeichnung auf dem Blatt verschieben (Versatz in mm) */
  setDrawOff: (off: [number, number]) => void;
  /** Auswahl in eine andere Zeichnung desselben Blatts verschieben: gleiche Stelle auf dem Papier, echte Größe */
  moveSelToDrawing: (j: number) => void;
  copySel: (cut?: boolean) => void;
  paste: () => void;
  set: (p: Partial<DrawState>) => void;
  setOpts: (p: Partial<Opts>) => void;
  setSnap: (p: Partial<SnapSettings>) => void;
  setBeh: (p: Partial<Behave>) => void;
  /** Objekte löschen; Abrundungen und Fasen schließen die Ecke wieder */
  remove: (ids: string[]) => void;
  commit: (doc: DrawingDoc) => void;
  change: (add: Ent[], remove?: string[], select?: string[]) => void;
  update: (ents: Ent[]) => void;
  /** Maße einfügen und, wenn eingestellt, mit den vorhandenen ordnen */
  addDims: (ds: Ent[]) => void;
  undo: () => void;
  redo: () => void;
  setTool: (t: ToolId) => void;
  cancel: () => void;
  click: (p: P, raw: P, tol: number) => void;
  numeric: (vals: Record<string, number>) => void;
  finish: (close?: boolean) => void;
  deleteSel: () => void;
  flash: (msg: string, ms?: number, info?: boolean) => void;
  /** ganzes Teil (Kontur, Gruppe und Anhänge) auswählen */
  selectPart: (id: string) => void;
  /** Auswahl zu einem Objekt zusammenfügen bzw. lösen */
  groupSel: () => void;
  ungroupSel: () => void;
  /** Flächen verknüpfen */
  boolSel: (op: BoolOp) => void;
  /** Auswahl so verschieben, dass der Bezugspunkt bei x/y liegt */
  moveSelTo: (from: P, to: P) => void;
  /** Maßstab umrechnen: Zeichnung um k vergrößern, Maßstab um k verkleinern (Blatt bleibt gleich) */
  rescale: (k: number) => void;
  /** alle Kreuzungen auf dem Blatt teilen */
  crossAll: () => void;
  /** Symmetriezeichen (zwei kurze Striche quer) an beide Enden einer Mittellinie setzen */
  symMarks: (id: string) => string | null;
  /** Unterbrechung in der Mitte einer Strecke: danach ist sie auf dem Blatt sheetMm lang. Gibt eine Fehlermeldung zurück oder null. */
  autoGap: (id: string, origin: P, dir: P, length: number, sheetMm: number, keepLen?: boolean) => string | null;
};

let flashTimer: ReturnType<typeof setTimeout> | undefined;
let clip: { ents: Ent[]; sheet: string } | null = null;

export const useDraw = create<DrawState & Actions>((set, get) => ({
  doc: { v: 1, sheet: undefined as never, ents: [], layers: undefined as never },
  past: [],
  future: [],
  sel: [],
  tool: "select",
  pts: [],
  picks: [],
  phase: "run",
  opts: initialOpts(),
  snap: typeof window === "undefined" ? defaultSnap() : migrateSnap(loadJson("nodra-draw-snap", defaultSnap())),
  beh: typeof window === "undefined" ? defaultBehave() : loadJson("nodra-draw-beh", defaultBehave()),
  grid: 0,
  view: { z: 2, x: 0, y: 0 },
  notice: null,
  noticeInfo: false,
  textDraft: null,
  matDraft: null,
  fastDraft: false,
  place: false,
  hl: null,
  refP: null,
  typed: null,
  chain: null,
  cursor: null,
  rev: 0,
  task: null,
  setTask: (task) => set((s) => ({ task: task && (task.text.trim() || task.images.length || task.notes?.some((n) => n.trim())) ? task : null, rev: s.rev + 1 })),
  sheets: [],
  active: 0,
  hist: {},
  moveDraw: false,
  grab: false,
  solo: [],
  multi: false,
  showAll: typeof window !== "undefined" && (() => { try { return localStorage.getItem("nodra-draw-showall") === "1"; } catch { return false; } })(),
  field: typeof window === "undefined" || (() => { try { return localStorage.getItem("nodra-draw-field") !== "0"; } catch { return true; } })(),
  setField: (v) => {
    try {
      localStorage.setItem("nodra-draw-field", v ? "1" : "0");
    } catch {}
    set({ field: v });
  },

  load: (book) =>
    set({
      sheets: book.sheets,
      task: book.task ?? null,
      active: 0,
      hist: {},
      moveDraw: false,
      doc: book.sheets[0]!,
      opts: { ...get().opts, textH: book.sheets[0]!.sheet.style.textDef },
      past: [],
      future: [],
      sel: [],
      tool: "select",
      pts: [],
      picks: [],
      phase: "run",
      textDraft: null,
      chain: null,
      notice: null,
      rev: 0,
    }),
  book: () => {
    const s = get();
    const cur = s.sheets.map((x, i) => (i === s.active ? ({ ...(s.doc as SheetDoc), id: x.id, name: x.name, ...(x.host ? { host: x.host } : {}) } as SheetDoc) : x));
    const sheets = shareSheet(cur, s.active);
    return s.task ? { v: 2, sheets, task: s.task } : { v: 2, sheets };
  },
  switchSheet: (i, off) => {
    const s = get();
    if (i === s.active || i < 0 || i >= s.sheets.length) return;
    const sheets = get().book().sheets;
    const cur = sheets[s.active]!;
    const hist = { ...s.hist, [cur.id]: { past: s.past, future: s.future } };
    const next = sheets[i]!;
    const h = hist[next.id] ?? { past: [], future: [] };
    const view = off ? { ...s.view, x: s.view.x + off[0] * s.view.z, y: s.view.y + off[1] * s.view.z } : s.view;
    set({ sheets, active: i, hist, doc: next, past: h.past, future: h.future, sel: [], pts: [], picks: [], chain: null, moveDraw: false, tool: s.tool === "select" ? "select" : s.tool, view });
    if (!off) window.dispatchEvent(new Event("nodra-draw-fit"));
  },
  addSheets: (list) => {
    const s = get();
    if (!list.length) return;
    const sheets = get().book().sheets;
    const cur = sheets[s.active]!;
    const rid = rootOf(cur);
    const ri = sheets.findIndex((x) => x.id === rid);
    const end = ri + sheets.filter((x) => rootOf(x) === rid).length;
    const added = list.map((d, k) => ({ ...newSheet({ ...d, host: undefined, ents: d.ents.map((e) => ({ ...e, id: eid() })) } as DrawingDoc, d.name || `Blatt ${sheets.filter((x) => !x.host).length + k + 1}`) }));
    const ns = added[0]!;
    const all = [...sheets.slice(0, end), ...added, ...sheets.slice(end)];
    set({ sheets: all, active: end, hist: { ...s.hist, [cur.id]: { past: s.past, future: s.future } }, doc: ns, past: [], future: [], sel: [], pts: [], picks: [], chain: null, moveDraw: false, rev: s.rev + 1 });
    window.dispatchEvent(new Event("nodra-draw-fit"));
  },
  addSheet: (dup) => {
    const s = get();
    const sheets = get().book().sheets;
    const cur = sheets[s.active]!;
    const rid = rootOf(cur);
    const ri = sheets.findIndex((x) => x.id === rid);
    const root = sheets[ri]!;
    const end = ri + sheets.filter((x) => rootOf(x) === rid).length;
    const fresh = (d: SheetDoc, name: string, host?: string): SheetDoc => ({ ...newSheet({ ...d, ents: d.ents.map((e) => ({ ...e, id: eid() })) }, name), ...(host ? { host } : {}) });
    let added: SheetDoc[];
    if (dup) {
      const nr = fresh({ ...root, sheet: { ...root.sheet, fields: { ...root.sheet.fields, sheet: "" } } }, `${root.name} (Kopie)`);
      const subs = sheets.filter((x) => x.host === rid).map((x) => fresh(x, x.name, nr.id));
      added = [nr, ...subs];
    } else {
      const base: DrawingDoc = { ...root, ents: [] };
      added = [newSheet({ ...base, sheet: { ...base.sheet, fields: { ...base.sheet.fields, sheet: "" }, off: undefined, picked: false } }, `Blatt ${sheets.filter((x) => !x.host).length + 1}`)];
    }
    const ns = added[0]!;
    const all = [...sheets.slice(0, end), ...added, ...sheets.slice(end)];
    set({ sheets: all, active: end, hist: { ...s.hist, [cur.id]: { past: s.past, future: s.future } }, doc: ns, past: [], future: [], sel: [], pts: [], picks: [], chain: null, moveDraw: false, rev: s.rev + 1 });
    window.dispatchEvent(new Event("nodra-draw-fit"));
  },
  delSheet: (i) => {
    const s = get();
    const all0 = get().book().sheets;
    const gone = all0[i];
    if (!gone) return;
    // Blatt mit allen weiteren Zeichnungen oder nur eine weitere Zeichnung
    const drop = new Set(gone.host ? [gone.id] : all0.filter((x) => rootOf(x) === gone.id).map((x) => x.id));
    const sheets = all0.filter((x) => !drop.has(x.id));
    if (!sheets.some((x) => !x.host)) return;
    const curId = all0[s.active]!.id;
    const same = !drop.has(curId);
    const keepId = same ? curId : gone.host ? gone.host : (sheets[Math.max(0, Math.min(i, sheets.length) - 1)] ?? sheets[0]!).id;
    const active = Math.max(0, sheets.findIndex((x) => x.id === keepId));
    const next = sheets[active]!;
    const h = s.hist[next.id] ?? { past: [], future: [] };
    set({ sheets, active, doc: same ? s.doc : next, past: same ? s.past : h.past, future: same ? s.future : h.future, sel: same ? s.sel : [], pts: [], picks: [], moveDraw: false, rev: s.rev + 1 });
    window.dispatchEvent(new Event("nodra-draw-fit"));
  },
  renameSheet: (i, name) => {
    const s = get();
    const sheets = s.sheets.map((x, j) => (j === i ? { ...x, name: name.trim() || x.name } : x));
    set({ sheets, rev: s.rev + 1 });
  },
  moveSheet: (i, d) => {
    const s = get();
    const sheets = get().book().sheets;
    const x = sheets[i];
    if (!x) return;
    const groups: SheetDoc[][] = [];
    for (const sh of sheets) {
      if (!sh.host) groups.push([sh]);
      else groups.find((g) => g[0]!.id === sh.host)?.push(sh);
    }
    const gi = groups.findIndex((g) => g.some((y) => y.id === x.id));
    const gj = gi + d;
    if (gi < 0 || gj < 0 || gj >= groups.length) return;
    [groups[gi], groups[gj]] = [groups[gj]!, groups[gi]!];
    const all = groups.flat();
    const curId = sheets[s.active]!.id;
    set({ sheets: all, active: all.findIndex((y) => y.id === curId), rev: s.rev + 1 });
  },
  addDrawing: (scale) => {
    const s = get();
    const sheets = get().book().sheets;
    const cur = sheets[s.active]!;
    const rid = rootOf(cur);
    const ri = sheets.findIndex((x) => x.id === rid);
    const root = sheets[ri]!;
    const grp = sheets.filter((x) => rootOf(x) === rid);
    const end = ri + grp.length;
    const off = freeSpot(grp, cur.sheet);
    const doc: DrawingDoc = { v: 1, sheet: { ...cur.sheet, scale, off, picked: cur.sheet.picked === false ? true : cur.sheet.picked }, ents: [], layers: { ...cur.layers } };
    const ns: SheetDoc = { ...doc, id: eid(), name: `${root.name} ${fmtScale(scale)}`, host: rid };
    const all = [...sheets.slice(0, end), ns, ...sheets.slice(end)];
    set({ sheets: all, active: end, hist: { ...s.hist, [cur.id]: { past: s.past, future: s.future } }, doc: ns, past: [], future: [], sel: [], pts: [], picks: [], chain: null, moveDraw: false, rev: s.rev + 1 });
    get().flash(`Neue Zeichnung ${fmtScale(scale)} auf diesem Blatt. Mit „Verschieben“ an die richtige Stelle ziehen.`, 5500, true);
  },
  setShowAll: (v) => {
    try {
      localStorage.setItem("nodra-draw-showall", v ? "1" : "0");
    } catch {}
    set({ showAll: v });
  },
  removeDrawing: (i) => {
    const s = get();
    const all0 = get().book().sheets;
    const gone = all0[i];
    if (!gone) return;
    const rid = rootOf(gone);
    if (all0.filter((x) => rootOf(x) === rid).length < 2) return;
    let sheets: SheetDoc[];
    let promoted: string | null = null;
    if (gone.host) sheets = all0.filter((x) => x.id !== gone.id);
    else {
      // erste Zeichnung entfernt: die nächste wird zum Blatt
      const first = all0.find((x) => x.host === gone.id)!;
      promoted = first.id;
      sheets = all0
        .filter((x) => x.id !== gone.id)
        .map((x) => {
          if (x.id === first.id) {
            const { host: _h, ...rest } = x;
            return { ...rest, name: gone.name } as SheetDoc;
          }
          return x.host === gone.id ? { ...x, host: first.id } : x;
        });
    }
    const curId = all0[s.active]!.id;
    const same = curId !== gone.id;
    const keepId = same ? curId : (gone.host ?? promoted)!;
    const active = Math.max(0, sheets.findIndex((x) => x.id === keepId));
    const base = sheets[active]!;
    const h = s.hist[base.id] ?? { past: [], future: [] };
    const { host: _h, ...rest } = s.doc as SheetDoc;
    const doc = same ? ({ ...rest, id: base.id, name: base.name, ...(base.host ? { host: base.host } : {}) } as SheetDoc) : base;
    set({ sheets, active, doc, past: same ? s.past : h.past, future: same ? s.future : h.future, sel: same ? s.sel : [], pts: [], picks: [], chain: null, moveDraw: false, rev: s.rev + 1 });
    get().flash(`Zeichnung ${fmtScale(gone.sheet.scale)} entfernt.`, 3500, true);
    window.dispatchEvent(new Event("nodra-draw-fit"));
  },
  setDrawOff: (off) => {
    const s = get();
    get().commit({ ...s.doc, sheet: { ...s.doc.sheet, off } });
  },
  moveSelToDrawing: (j) => {
    const s = get();
    if (!s.sel.length) return get().flash("Erst Objekte wählen.");
    const sheets = get().book().sheets;
    const to = sheets[j];
    const from = sheets[s.active]!;
    if (!to || j === s.active || rootOf(to) !== rootOf(from)) return;
    const ids = new Set(s.sel);
    const moved = s.doc.ents.filter((e) => ids.has(e.id));
    if (!moved.length) return;
    const b = moved.map(entBox).reduce((a, c) => [Math.min(a[0]!, c[0]!), Math.min(a[1]!, c[1]!), Math.max(a[2]!, c[2]!), Math.max(a[3]!, c[3]!)]);
    const c1: P = [(b[0]! + b[2]!) / 2, (b[1]! + b[3]!) / 2];
    const c2 = fromPaper(sheetXf(to.sheet), toPaper(sheetXf(s.doc.sheet), c1));
    const d = sub(c2, c1);
    const src: SheetDoc = { ...(from as SheetDoc), ...s.doc, id: from.id, name: from.name, ents: s.doc.ents.filter((e) => !ids.has(e.id)) };
    const dst: SheetDoc = { ...to, ents: [...to.ents, ...moved.map((e) => ({ ...translate(e, d), id: eid() }))] };
    const all = sheets.map((x, i) => (i === s.active ? src : i === j ? dst : x));
    set({ sheets: all, doc: src, past: [], future: [], hist: { ...s.hist, [to.id]: { past: [], future: [] } }, sel: [], pts: [], picks: [], rev: s.rev + 1 });
    get().flash(`${moved.length} ${moved.length === 1 ? "Objekt" : "Objekte"} nach ${fmtScale(to.sheet.scale)}. Der Rückgängig-Verlauf dieser Zeichnungen wurde geleert.`, 5500, true);
  },
  copySel: (cut) => {
    const s = get();
    const ents = s.doc.ents.filter((e) => s.sel.includes(e.id));
    if (!ents.length) return;
    clip = { ents: JSON.parse(JSON.stringify(ents)) as Ent[], sheet: (s.doc as SheetDoc).id };
    try {
      localStorage.setItem("nodra-draw-clip", JSON.stringify(clip));
    } catch {}
    if (cut) get().remove(s.sel);
    get().flash(`${ents.length} ${ents.length === 1 ? "Objekt" : "Objekte"} ${cut ? "ausgeschnitten" : "kopiert"}`, 2500, true);
  },
  paste: () => {
    let c = clip;
    if (!c) {
      try {
        const raw = localStorage.getItem("nodra-draw-clip");
        if (raw) c = JSON.parse(raw) as typeof clip;
      } catch {}
    }
    if (!c || !c.ents.length) return get().flash("Die Zwischenablage ist leer.");
    const s = get();
    const sc = scaleOf(s);
    const same = c.sheet === (s.doc as SheetDoc).id;
    const d: P = same ? [10 / sc, -10 / sc] : [0, 0];
    const copies = c.ents.map((e) => ({ ...translate(e, d), id: eid() }));
    if (same) clip = { ...c, ents: copies };
    get().setTool("select");
    get().change(copies, [], copies.map((e) => e.id));
  },
  set: (p) => set(p),
  setOpts: (p) => set((s) => ({ opts: { ...s.opts, ...p } })),
  setSnap: (p) =>
    set((s) => {
      const snap = { ...s.snap, ...p };
      saveJson("nodra-draw-snap", snap);
      return { snap };
    }),
  setBeh: (p) =>
    set((s) => {
      const beh = { ...s.beh, ...p };
      saveJson("nodra-draw-beh", beh);
      return { beh };
    }),
  commit: (doc) =>
    set((s) => {
      let d = reassoc(s.doc, normalizeLines(s.doc, doc, s.beh));
      // Linien ohne Länge sind nur Punkte auf dem Blatt: beim nächsten Speichern verschwinden sie
      if (d.ents.some(isDot)) d = { ...d, ents: d.ents.filter((e) => !isDot(e)) };
      const ids = new Set(d.ents.map((e) => e.id));
      return { doc: d, sel: s.sel.filter((id) => ids.has(id)), past: [...s.past.slice(-199), s.doc], future: [], rev: s.rev + 1 };
    }),
  remove: (ids) => {
    const s = get();
    if (!ids.length) return;
    const rm = new Set(ids);
    const healed = s.beh.heal ? healCorners(s.doc, rm) : [];
    const m = new Map(healed.map((e) => [e.id, e]));
    get().commit({ ...s.doc, ents: s.doc.ents.filter((e) => !rm.has(e.id)).map((e) => m.get(e.id) ?? e) });
    set({ sel: get().sel.filter((id) => !rm.has(id)) });
  },
  change: (addE, remove = [], select) => {
    const s = get();
    const rm = new Set(remove);
    const ents = [...s.doc.ents.filter((e) => !rm.has(e.id)), ...addE];
    get().commit({ ...s.doc, ents });
    if (s.beh.warnEdge && addE.length) {
      const w = edgeWarning(s.doc, addE);
      if (w) get().flash(w, 4500);
    }
    if (select) set({ sel: select });
    else if (remove.length) set({ sel: s.sel.filter((id) => !rm.has(id)) });
  },
  addDims: (ds) => {
    const s = get();
    if (!s.beh.dimAuto) return get().change(ds);
    const tmp = { ...s.doc, ents: [...s.doc.ents, ...ds] };
    const m = new Map(arrangeDims(tmp, new Set(ds.map((d) => d.id))).map((e) => [e.id, e]));
    get().commit({ ...tmp, ents: tmp.ents.map((e) => m.get(e.id) ?? e) });
  },
  update: (upd) => {
    const s = get();
    const m = new Map(upd.map((e) => [e.id, e]));
    get().commit({ ...s.doc, ents: s.doc.ents.map((e) => m.get(e.id) ?? e) });
    if (s.beh.warnEdge) {
      const moved = upd.filter((e) => JSON.stringify(e) !== JSON.stringify(s.doc.ents.find((x) => x.id === e.id)));
      const w = moved.length ? edgeWarning(s.doc, moved) : null;
      if (w) get().flash(w, 4500);
    }
  },
  undo: () => {
    const s = get();
    const prev = s.past[s.past.length - 1];
    if (!prev) return;
    const ids = new Set(prev.ents.map((e) => e.id));
    set({ doc: prev, past: s.past.slice(0, -1), future: [s.doc, ...s.future], sel: s.sel.filter((id) => ids.has(id)), pts: [], picks: [], rev: s.rev + 1 });
  },
  redo: () => {
    const s = get();
    const next = s.future[0];
    if (!next) return;
    const ids = new Set(next.ents.map((e) => e.id));
    set({ doc: next, past: [...s.past, s.doc], future: s.future.slice(1), sel: s.sel.filter((id) => ids.has(id)), pts: [], picks: [], rev: s.rev + 1 });
  },
  setTool: (t) => {
    const s = get();
    const needs = NEEDS_SEL.includes(t);
    set({ tool: t, moveDraw: false, grab: false, pts: [], picks: [], textDraft: null, matDraft: null, place: false, fastDraft: false, typed: null, hl: null, chain: null, phase: needs && !s.sel.length ? "pick" : "run", ...(needs || t === "select" ? {} : { sel: [] }) });
  },
  cancel: () => {
    const s = get();
    if (s.moveDraw) set({ moveDraw: false });
    else if (s.grab) set({ grab: false });
    else if (s.pts.length || s.picks.length || s.chain) set({ pts: [], picks: [], chain: null });
    else if (s.tool !== "select") set({ tool: "select", phase: "run" });
    else set({ sel: [] });
  },
  flash: (msg, ms = 4000, info = false) => {
    set({ notice: msg, noticeInfo: info });
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => set({ notice: null }), ms);
  },
  deleteSel: () => {
    const s = get();
    if (s.sel.length) get().remove(s.sel);
  },
  finish: (close) => {
    const s = get();
    if (s.tool === "dimrow") {
      if (!s.place && s.pts.length >= 2) set({ place: true });
      else set({ pts: [], place: false });
      return;
    }
    if (s.tool === "poly") {
      if (s.pts.length >= (close ? 3 : 2)) get().change([{ id: eid(), t: "poly", pts: s.pts, closed: !!close, lt: s.opts.lt }]);
      set({ pts: [] });
    } else if (s.tool === "line" && close && s.pts.length) {
      set({ pts: [] });
    } else if (NEEDS_SEL.includes(s.tool) && s.phase === "pick") {
      if (s.sel.length) set({ phase: "run" });
    } else set({ pts: [], picks: [], chain: null });
  },
  numeric: (v) => runNumeric(get, set, v),
  click: (p, raw, tol) => runClick(get, set, p, raw, tol),
  selectPart: (id) => {
    const s = get();
    const ids = partOf(s.doc, id);
    const att = attachments(s.doc, ids, scaleOf(s));
    set({ sel: [...ids, ...att.full] });
  },
  groupSel: () => {
    const s = get();
    if (s.sel.length < 2) return get().flash("Mindestens zwei Objekte wählen.");
    const g = eid();
    const sel = new Set(s.sel);
    get().commit({ ...s.doc, ents: s.doc.ents.map((e) => (sel.has(e.id) ? { ...e, g } : e)) });
    get().flash("Zu einem Objekt zusammengefügt", 2500, true);
  },
  ungroupSel: () => {
    const s = get();
    const sel = new Set(s.sel);
    get().commit({
      ...s.doc,
      ents: s.doc.ents.map((e) => {
        if (!sel.has(e.id) || !e.g) return e;
        const { g: _g, ...rest } = e;
        return rest as Ent;
      }),
    });
  },
  boolSel: (op) => {
    const s = get();
    const parts = selParts(s.doc, s.sel);
    const r = boolParts(s.doc, parts, op, scaleOf(s));
    if (r.msg) return get().flash(r.msg);
    get().change(r.add, r.remove, r.add.map((e) => e.id));
  },
  moveSelTo: (from, to) => {
    const s = get();
    const d = sub(to, from);
    if (Math.hypot(d[0], d[1]) < 1e-12 || !s.sel.length) return;
    get().update(moveWith(s.doc, new Set(s.sel), d, scaleOf(s)));
  },
  rescale: (k) => {
    const s = get();
    if (!(k > 0) || Math.abs(k - 1) < 1e-12) return;
    const sh = s.doc.sheet;
    const ratio = sh.scale[0] / sh.scale[1] / k;
    const scale: [number, number] = ratio >= 1 ? [Math.round(ratio * 1000) / 1000, 1] : [1, Math.round((1 / ratio) * 1000) / 1000];
    const ents = s.doc.ents.map((e) => rescaleEnt(e, k));
    get().commit({ ...s.doc, sheet: { ...sh, scale }, ents });
    get().flash(`Maßstab jetzt ${fmtScale(scale)}. Auf dem Blatt bleibt alles gleich, die Maße sind ${k > 1 ? "größer" : "kleiner"}.`, 4500, true);
  },
  autoGap: (id, origin, dir, length, sheetMm, keepLen) => {
    const s = get();
    const sc = scaleOf(s);
    const gapMm = s.opts.gapPaper;
    if (!(sheetMm > 0)) return keepLen ? "Gib an, wie groß die Lücke auf dem Blatt sein soll (mm)." : "Gib an, wie lang es auf dem Blatt sein soll (mm).";
    const onSheet = length * sc;
    const fmt = (v: number) => String(Math.round(v * 10) / 10).replace(".", ",");
    if (keepLen) {
      // Länge bleibt, aus der Mitte wird einfach ein Stück herausgeschnitten
      if (sheetMm >= onSheet - 1e-6) return `Die Lücke muss kleiner sein als die Linie (${fmt(onSheet)} mm auf dem Blatt).`;
      const G2 = sheetMm / sc;
      const q1 = add(origin, mul(dir, (length - G2) / 2));
      const q2 = add(origin, mul(dir, (length + G2) / 2));
      const r2 = gapCut(s.doc, gapPart(s.doc, id), q1, q2, false, gapMm, sc);
      if (!r2) return "Hier liegt nichts vom Teil in der Mitte.";
      const m2 = new Map(r2.update.map((e) => [e.id, e]));
      const rm2 = new Set(r2.remove);
      get().commit({ ...s.doc, ents: [...s.doc.ents.filter((e) => !rm2.has(e.id)).map((e) => m2.get(e.id) ?? e), ...r2.add] });
      get().flash(`Mittig ${fmt(sheetMm)} mm herausgeschnitten, die Länge bleibt.`, 3500, true);
      return null;
    }
    if (sheetMm >= onSheet - 1e-6) return `Auf dem Blatt ist es schon nur ${fmt(onSheet)} mm lang. Gib einen kleineren Wert ein.`;
    if (sheetMm <= gapMm + 1e-6) return `Zu klein: allein die Lücke braucht ${fmt(gapMm)} mm. Gib mehr ein.`;
    // aus der Mitte so viel herausnehmen, dass die Lücke (gapMm) bleibt und das Ganze sheetMm lang wird
    const keep = gapMm / sc;
    const G = length + keep - sheetMm / sc;
    const p1 = add(origin, mul(dir, (length - G) / 2));
    const p2 = add(origin, mul(dir, (length + G) / 2));
    const r = gapCut(s.doc, gapPart(s.doc, id), p1, p2, true, gapMm, sc);
    if (!r) return "Hier liegt nichts vom Teil in der Mitte.";
    const m = new Map(r.update.map((e) => [e.id, e]));
    const rm = new Set(r.remove);
    get().commit({ ...s.doc, ents: [...s.doc.ents.filter((e) => !rm.has(e.id)).map((e) => m.get(e.id) ?? e), ...r.add] });
    get().flash(`Unterbrochen: auf dem Blatt jetzt ${fmt(sheetMm)} mm. Maße zeigen weiter die echte Länge.`, 4000, true);
    return null;
  },
  symMarks: (id) => {
    const s = get();
    const e = s.doc.ents.find((x) => x.id === id);
    if (!e || e.t !== "line") return "Zuerst eine Mittellinie wählen.";
    const L = dist(e.a, e.b);
    if (L < 1e-6) return "Die Linie hat keine Länge.";
    const sc = scaleOf(s);
    const u = mul(sub(e.b, e.a), 1 / L);
    const n: P = [-u[1], u[0]];
    // nach Norm: zwei kurze, parallele, schmale Striche quer zur Achse an jedem Ende; hier 6 mm lang, 2,5 mm Abstand (auf dem Blatt)
    const len = 6 / sc / 2;
    const gap = 2.5 / sc;
    const marks: Ent[] = [];
    for (const [end, dir] of [[e.a, 1], [e.b, -1]] as const) {
      for (const k of [0, 1]) {
        const c = add(end, mul(u, dir * k * gap));
        marks.push({ id: eid(), t: "line", a: add(c, mul(n, len)), b: add(c, mul(n, -len)), lt: "schmal" } as Ent);
      }
    }
    get().change(marks, [], [id]);
    get().flash("Symmetriezeichen gesetzt: je zwei kurze Striche an den Enden.", 3500, true);
    return null;
  },
  crossAll: () => {
    const s = get();
    const lines = s.doc.ents.filter((e) => e.t === "line");
    if (!lines.length) return;
    const n0 = lines.length;
    const empty = { ...s.doc, ents: s.doc.ents.filter((e) => e.t !== "line") };
    const d = normalizeLines(empty, s.doc, { join: false, split: true, cross: true });
    const n1 = d.ents.filter((e) => e.t === "line").length;
    if (n1 === n0) return get().flash("Keine Kreuzungen zum Teilen gefunden.", 2500, true);
    set({ doc: d, past: [...s.past.slice(-199), s.doc], future: [], rev: s.rev + 1 });
    get().flash(`${n1 - n0} ${n1 - n0 === 1 ? "Teilung" : "Teilungen"} an Kreuzungen`, 2500, true);
  },
}));

const fmtN = (v: number) => String(Math.round(v * 100) / 100).replace(".", ",");

/** nächstes Kantenobjekt (auch wenn innen in die Fläche getippt wurde) */
function nearestGeo(doc: DrawingDoc, q: P, tol: number): Ent | null {
  const h = hitTest(doc, q, tol, isGeo);
  if (h) return h;
  let best: Ent | null = null;
  let bd = Infinity;
  for (const e of doc.ents) {
    if (!isGeo(e) || e.lt === "hilfs" || e.lt === "mittel") continue;
    const b = entBox(e);
    if (q[0] < b[0] - 1e3 || q[0] > b[2] + 1e3) continue;
    const pts: P[] = e.t === "line" ? [e.a, e.b] : e.t === "poly" ? [...e.pts, ...(e.closed ? [e.pts[0]!] : [])] : [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const d = segDistP(q, pts[i]!, pts[i + 1]!);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
  }
  return best;
}

/** freie Stelle auf dem Blatt für den Nullpunkt einer neuen Zeichnung: rechts neben dem, was schon steht */
function freeSpot(docs: DrawingDoc[], sh: Sheet): [number, number] {
  const bx = frameOn(sh) ? FRAME.left : 0;
  const by = frameOn(sh) ? FRAME.other : 0;
  const area = drawArea(sh);
  let r: [number, number, number, number] | null = null;
  for (const d of docs) {
    const xf = sheetXf(d.sheet);
    for (const e of d.ents) {
      if (e.t === "xline" || e.t === "bom") continue;
      const b = entBox(e);
      const q: [number, number, number, number] = [xf.ox + b[0]! * xf.s, xf.oy + b[1]! * xf.s, xf.ox + b[2]! * xf.s, xf.oy + b[3]! * xf.s];
      r = r ? [Math.min(r[0], q[0]), Math.min(r[1], q[1]), Math.max(r[2], q[2]), Math.max(r[3], q[3])] : q;
    }
  }
  if (!r) return [0, 0];
  const x = Math.max(area.x0, Math.min(r[2] + 15, area.x1 - 60));
  const y = Math.max(area.y0 + 5, r[1]);
  return [Math.round(x - bx), Math.round(y - by)];
}

const fmtScale = (sc: [number, number]) => `${String(sc[0]).replace(".", ",")}:${String(sc[1]).replace(".", ",")}`;

/** Zeichnung um k vergrößern: Punkte, Radien, Maße von Verbindern und Plattendicken; Blattgrößen (Schrift, Schraffurabstand) bleiben */
function rescaleEnt(e: Ent, k: number): Ent {
  const f = (p: P): P => [p[0] * k, p[1] * k];
  const m = mapEnt(e, f, (a) => a, false);
  switch (m.t) {
    case "circle":
    case "arc":
      return { ...m, r: m.r * k };
    case "fast":
      return { ...m, L: m.L * k, ...(m.d ? { d: m.d * k } : {}), ...(m.depth ? { depth: m.depth * k } : {}), ...(m.sp ? { sp: m.sp * k } : {}), ...(m.luft ? { luft: m.luft * k } : {}) };
    case "hatch":
      return m.mat?.thick ? { ...m, mat: { ...m.mat, thick: Math.round(m.mat.thick * k * 100) / 100 } } : m;
    default:
      return m;
  }
}

type G = () => DrawState & Actions;
type S = (p: Partial<DrawState>) => void;

/** Teil, das eine Unterbrechung mitnimmt: das Teil selbst und Mittellinien in seinem Bereich */
function gapPart(doc: DrawingDoc, id: string): Set<string> {
  const part = partOf(doc, id);
  const pb = boxOfPts([...part].flatMap((pid) => { const x = doc.ents.find((q) => q.id === pid); if (!x) return []; const b = entBox(x); return [[b[0], b[1]], [b[2], b[3]]] as P[]; }));
  for (const e of doc.ents) {
    if (!isGeo(e) || part.has(e.id) || (e.lt !== "mittel" && e.lt !== "zweipunkt")) continue;
    const b = entBox(e);
    if (b[0] <= pb[2] && b[2] >= pb[0] && b[1] <= pb[3] && b[3] >= pb[1]) part.add(e.id);
  }
  return part;
}

const scaleOf = (s: ToolState) => s.doc.sheet.scale[0] / s.doc.sheet.scale[1];

export function dimKindFor(a: P, b: P, o: P, pref: Opts["dimKind"]): "h" | "v" | "al" {
  if (pref !== "auto") return pref;
  const x0 = Math.min(a[0], b[0]);
  const x1 = Math.max(a[0], b[0]);
  const y0 = Math.min(a[1], b[1]);
  const y1 = Math.max(a[1], b[1]);
  const outX = o[0] < x0 || o[0] > x1;
  const outY = o[1] < y0 || o[1] > y1;
  if (outX && !outY) return "v";
  if (outY && !outX) return "h";
  return Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? "h" : "v";
}

export function snapDimOffset(a: P, b: P, o: P, k: "h" | "v" | "al", s: number, first = 10, next = 8): P {
  const steps = (d: number) => {
    const paper = Math.abs(d) * s;
    for (let n = 0; n < 12; n++) {
      const t = first + next * n;
      if (Math.abs(paper - t) < 1.6) return (Math.sign(d) * t) / s;
    }
    return d;
  };
  if (k === "h") {
    const edge = o[1] >= Math.max(a[1], b[1]) ? Math.max(a[1], b[1]) : o[1] <= Math.min(a[1], b[1]) ? Math.min(a[1], b[1]) : null;
    return edge === null ? o : [o[0], edge + steps(o[1] - edge)];
  }
  if (k === "v") {
    const edge = o[0] >= Math.max(a[0], b[0]) ? Math.max(a[0], b[0]) : o[0] <= Math.min(a[0], b[0]) ? Math.min(a[0], b[0]) : null;
    return edge === null ? o : [edge + steps(o[0] - edge), o[1]];
  }
  const L = dist(a, b);
  if (L < 1e-9) return o;
  const n: P = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
  const d = (o[0] - a[0]) * n[0] + (o[1] - a[1]) * n[1];
  const d2 = steps(d);
  return add(o, mul(n, d2 - d));
}

export function makeDim(st: ToolState, o: P): DimEnt | null {
  const t = st.tool;
  if (t === "dim" && st.pts.length === 2) {
    const [a, b] = st.pts as [P, P];
    const k = dimKindFor(a, b, o, st.opts.dimKind);
    return { id: eid(), t: "dim", k, a, b, o: snapDimOffset(a, b, o, k, scaleOf(st), st.doc.sheet.style.dimFirst, st.doc.sheet.style.dimNext) };
  }
  if ((t === "dimd" || t === "dimr") && st.picks.length === 1) {
    const e = st.doc.ents.find((x) => x.id === st.picks[0]!.id);
    if (!e || (e.t !== "circle" && e.t !== "arc")) return null;
    const a = polar(e.c, e.r, 0);
    return { id: eid(), t: "dim", k: t === "dimd" ? "d" : "r", a, b: a, c: e.c, o };
  }
  if (t === "dima" && st.picks.length === 2) {
    const ls = st.picks.map((pk) => lineOf(st.doc, pk));
    if (!ls[0] || !ls[1]) return null;
    const X = lineLine(ls[0].a, ls[0].b, ls[1].a, ls[1].b, true);
    if (!X) return null;
    const far = (l: LineEnt, q: P) => {
      const da = (l.a[0] - X[0]) * (q[0] - X[0]) + (l.a[1] - X[1]) * (q[1] - X[1]);
      const db = (l.b[0] - X[0]) * (q[0] - X[0]) + (l.b[1] - X[1]) * (q[1] - X[1]);
      return da >= db ? l.a : l.b;
    };
    return { id: eid(), t: "dim", k: "ang", a: far(ls[0], st.picks[0]!.q), b: far(ls[1], st.picks[1]!.q), c: X, o };
  }
  return null;
}

function lineOf(doc: DrawingDoc, pk: PickRef): LineEnt | null {
  const e = doc.ents.find((x) => x.id === pk.id);
  if (!e) return null;
  if (e.t === "line") return e;
  if (e.t === "poly") {
    const parts = explode(e) as LineEnt[];
    let best = parts[0] ?? null;
    let bd = Infinity;
    for (const l of parts) {
      const d = Math.abs((l.b[0] - l.a[0]) * (l.a[1] - pk.q[1]) - (l.a[0] - pk.q[0]) * (l.b[1] - l.a[1])) / Math.max(1e-9, dist(l.a, l.b));
      const onSeg = Math.min(dist(pk.q, l.a), dist(pk.q, l.b)) <= dist(l.a, l.b) + 1e-9;
      if (onSeg && d < bd) {
        bd = d;
        best = l;
      }
    }
    return best;
  }
  return null;
}

export function hatchFor(st: ToolState, loops: P[][], seed?: P): Ent {
  const o = st.opts;
  let ang = 45;
  let sp = st.doc.sheet.style.hatchSp;
  let free = true;
  if (o.pat === "holz-laengs") ang = 0;
  if (o.pat === "metall") {
    sp = 2.5;
    free = false;
  }
  if (o.pat === "werkstoff") ({ ang, sp } = werkstoffParams(loops, scaleOf(st)));
  if (o.hatchFlip) ang = ang === 0 ? 90 : ang === 90 ? 0 : (180 - ang) % 180;
  if (o.hatchSp) sp = o.hatchSp;
  return { id: eid(), t: "hatch", loops, pat: o.pat, ang, sp, free, ...(seed ? { seed } : {}) };
}

/** Oberflächenzeichen: steht senkrecht auf der Kante unter dem ersten Punkt, zur Seite des zweiten */
export function surfFrom(st: ToolState, p: P, side: P): Ent | null {
  const e = hitTest(st.doc, p, 1 / scaleOf(st), (x) => x.t === "line" || x.t === "poly" || x.t === "arc" || x.t === "circle");
  let ang = Math.PI / 2;
  if (e && (e.t === "line" || e.t === "poly")) {
    const segs: [P, P][] = e.t === "line" ? [[e.a, e.b]] : e.pts.map((q, i) => [q, e.pts[(i + 1) % e.pts.length]!] as [P, P]).slice(0, e.closed ? e.pts.length : e.pts.length - 1);
    let best: [P, P] | null = null;
    let bd = Infinity;
    for (const [a, b] of segs) {
      const d = sub(b, a);
      const l2 = d[0] * d[0] + d[1] * d[1];
      if (l2 < 1e-12) continue;
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / l2));
      const q: P = [a[0] + d[0] * t, a[1] + d[1] * t];
      const dd = dist(q, p);
      if (dd < bd) {
        bd = dd;
        best = [a, b];
      }
    }
    if (best) {
      const d = sub(best[1], best[0]);
      const nrm: P = [-d[1], d[0]];
      const sgn = (side[0] - p[0]) * nrm[0] + (side[1] - p[1]) * nrm[1] >= 0 ? 1 : -1;
      ang = Math.atan2(nrm[1] * sgn, nrm[0] * sgn);
    }
  } else if (e && (e.t === "arc" || e.t === "circle")) {
    const out = dist(side, e.c) >= e.r ? 1 : -1;
    ang = Math.atan2((p[1] - e.c[1]) * out, (p[0] - e.c[0]) * out);
  } else if (dist(side, p) > 1e-9) ang = Math.atan2(side[1] - p[1], side[0] - p[0]);
  return { id: eid(), t: "surf", p, ang, kind: st.opts.surfKind, ...(st.opts.surfText ? { s: st.opts.surfText } : {}) };
}

export function nextPos(doc: DrawingDoc) {
  return doc.ents.reduce((m, e) => (e.t === "pos" ? Math.max(m, e.n) : m), 0) + 1;
}

/** Bohrbild braucht nur bei einer Reihe eine Richtung */
export const fastOneClick = (st: ToolState) => st.opts.lastFast.view === "bohrung" && (st.opts.lastFast.n ?? 1) <= 1;

export function fastFrom(st: ToolState, a: P, toward: P | null): Ent | null {
  const f = { ...FAST_DEFAULT[st.opts.lastFast.kind], ...st.opts.lastFast };
  if (!f.L) return null;
  if (f.view === "bohrung") {
    const n = Math.max(1, f.n ?? 1);
    let b = a;
    if (n > 1 && toward) {
      const d = sub(toward, a);
      const l = Math.hypot(d[0], d[1]);
      if (l < 1e-9) return null;
      b = add(a, mul(d, ((f.sp ?? 32) * (n - 1)) / l));
    }
    return { id: eid(), t: "fast", ...f, a, b, L: f.L } as Ent;
  }
  if (!toward) return null;
  const d = sub(toward, a);
  const l = Math.hypot(d[0], d[1]);
  if (l < 1e-9) return null;
  // Dübel: erster Punkt ist die Mitte (Fuge), sonst das Ende an der Oberfläche
  if (f.place === "mitte" && DOWEL_KINDS.includes(f.kind)) {
    const h = mul(d, f.L / 2 / l);
    return { id: eid(), t: "fast", ...f, a: sub(a, h), b: add(a, h), L: f.L } as Ent;
  }
  return { id: eid(), t: "fast", ...f, a, b: add(a, mul(d, f.L / l)), L: f.L } as Ent;
}

/** Gesamtmaße eines Teils: Länge unten, Breite rechts, im ersten Maßlinienabstand */
export function partDims(st: ToolState, loops: P[][]): Ent[] {
  const outer = loops.reduce((a, l) => (Math.abs(polyArea(l)) > Math.abs(polyArea(a)) ? l : a), loops[0]!);
  const [x0, y0, x1, y1] = boxOfPts(outer);
  const k = scaleOf(st);
  const first = st.doc.sheet.style.dimFirst / k;
  const out: Ent[] = [];
  if (x1 - x0 > 1e-6) out.push({ id: eid(), t: "dim", k: "h", a: [x0, y0], b: [x1, y0], o: [(x0 + x1) / 2, y0 - first] });
  if (y1 - y0 > 1e-6) out.push({ id: eid(), t: "dim", k: "v", a: [x1, y0], b: [x1, y1], o: [x1 + first, (y0 + y1) / 2] });
  return out;
}

/** Maßkette über alle Punkte; Richtung nach der größeren Ausdehnung, Gesamtmaß weiter außen */
export function rowDims(st: ToolState, pts: P[], o: P): Ent[] {
  if (pts.length < 2) return [];
  const [x0, y0, x1, y1] = boxOfPts(pts);
  const k: "h" | "v" = x1 - x0 >= y1 - y0 ? "h" : "v";
  const sorted = [...pts].sort((a, b) => (k === "h" ? a[0] - b[0] : a[1] - b[1]));
  const sc = scaleOf(st);
  const sty = st.doc.sheet.style;
  const os = snapDimOffset(sorted[0]!, sorted[sorted.length - 1]!, o, k, sc, sty.dimFirst, sty.dimNext);
  const out: Ent[] = [];
  for (let i = 0; i + 1 < sorted.length; i++) {
    const a = sorted[i]!;
    const b = sorted[i + 1]!;
    if ((k === "h" ? Math.abs(b[0] - a[0]) : Math.abs(b[1] - a[1])) < 1e-6) continue;
    out.push({ id: eid(), t: "dim", k, a, b, o: k === "h" ? [(a[0] + b[0]) / 2, os[1]] : [os[0], (a[1] + b[1]) / 2] });
  }
  if (st.opts.rowTotal && out.length > 1) {
    const a = sorted[0]!;
    const b = sorted[sorted.length - 1]!;
    const step = sty.dimNext / sc;
    const away = k === "h" ? (os[1] < y0 ? -1 : 1) : os[0] < x0 ? -1 : 1;
    out.push({ id: eid(), t: "dim", k, a, b, o: k === "h" ? [(a[0] + b[0]) / 2, os[1] + away * step] : [os[0] + away * step, (a[1] + b[1]) / 2] });
  }
  return out;
}

/** Punkt sicher innerhalb einer Fläche (für Schraffuren ohne gespeicherten Saatpunkt) */
function interiorPoint(loops: P[][]): P | null {
  const outer = loops.reduce((a, l) => (Math.abs(polyArea(l)) > Math.abs(polyArea(a)) ? l : a), loops[0]!);
  if (!outer) return null;
  const [, y0, , y1] = boxOfPts(outer);
  for (const t of [0.5, 0.37, 0.63, 0.25, 0.75]) {
    const y = y0 + (y1 - y0) * t;
    const xs: number[] = [];
    for (const l of loops)
      for (let i = 0; i < l.length; i++) {
        const p = l[i]!;
        const q = l[(i + 1) % l.length]!;
        if (p[1] > y !== q[1] > y) xs.push(p[0] + ((y - p[1]) * (q[0] - p[0])) / (q[1] - p[1]));
      }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1]! - xs[i]! > 1e-6) return [(xs[i]! + xs[i + 1]!) / 2, y];
  }
  return null;
}

const boxHit = (a: number[], b: number[], pad: number) => a[0]! <= b[2]! + pad && a[2]! >= b[0]! - pad && a[1]! <= b[3]! + pad && a[3]! >= b[1]! - pad;
const loopKey = (l: P[][]) => l.map((x) => x.map((p) => `${Math.round(p[0] * 1e4)},${Math.round(p[1] * 1e4)}`).join(";")).join("|");

/** Schraffur folgt Kanten: betroffene Schraffuren aus dem Saatpunkt neu berechnen */
const isDot = (e: Ent) => e.t === "line" && dist(e.a, e.b) < 0.01;

function reassoc(prev: DrawingDoc, next: DrawingDoc): DrawingDoc {
  if (prev === next || !next.sheet) return next;
  const before = new Map(prev.ents.map((e) => [e.id, e]));
  const nextIds = new Set(next.ents.map((e) => e.id));
  const boxes: number[][] = [];
  const touched = new Set<string>();
  for (const e of next.ents) {
    const o = before.get(e.id);
    if (o === e) continue;
    touched.add(e.id);
    if (isGeo(e)) boxes.push(entBox(e));
    if (o && isGeo(o)) boxes.push(entBox(o));
  }
  for (const o of prev.ents) if (!nextIds.has(o.id) && isGeo(o)) boxes.push(entBox(o));
  if (!boxes.length) return next;
  const scale = next.sheet.scale[0] / next.sheet.scale[1];
  const pad = 1 / scale;
  let changed = false;
  const ents = next.ents.map((e) => {
    if (e.t !== "hatch" || touched.has(e.id)) return e;
    const hb = entBox(e);
    if (!boxes.some((b) => boxHit(hb, b, pad))) return e;
    const seed = e.seed && inLoops(e.seed, e.loops) ? e.seed : interiorPoint(e.loops);
    if (!seed) return e;
    const loops = findRegion(next, seed, scale);
    if (!loops) return e;
    if (loopKey(loops) === loopKey(e.loops)) return e;
    // Schutz: springt die Fläche auf etwas ganz anderes (Kontur weggezogen), alte Schraffur lassen
    const area = (l: P[][]) => l.reduce((s2, x) => s2 + Math.abs(polyArea(x)), 0);
    const ratio = area(loops) / Math.max(1e-9, area(e.loops));
    if (ratio < 0.2 || ratio > 5) return e;
    changed = true;
    let h: HatchEnt = { ...e, loops, seed };
    if (e.mat) {
      const f0 = panelFrame(e.loops);
      const f1 = panelFrame(loops);
      const mat = e.mat.kind === "platte" && f0 && f1 && e.mat.thick === roundThick(f0.thick) ? { ...e.mat, thick: roundThick(f1.thick) } : e.mat;
      h = { ...h, mat, ...matHatch(mat, f1, scale, next.sheet.style.hatchSp) };
    }
    return h;
  });
  return changed ? { ...next, ents } : next;
}

const VIEW_SKIP = new Set(["dim", "text", "leader", "bom", "sect", "xline"]);

/** Ansicht unter dem Finger finden (zusammenhängende Kanten) und die Stelle für die Bezeichnung darunter */
export function viewSpot(doc: DrawingDoc, raw: P, scale: number): P | null {
  const ents = doc.ents.filter((e) => !VIEW_SKIP.has(e.t) && (isGeo(e) || e.t === "hatch"));
  if (!ents.length) return null;
  const boxes = ents.map(entBox);
  const gap = 3 / scale;
  let seed = -1;
  let best = Infinity;
  boxes.forEach((b, i) => {
    const dx = Math.max(b[0] - raw[0], 0, raw[0] - b[2]);
    const dy = Math.max(b[1] - raw[1], 0, raw[1] - b[3]);
    const d = Math.hypot(dx, dy);
    const area = (b[2] - b[0]) * (b[3] - b[1]);
    if (d < best - 1e-9 || (d <= 1e-9 && best <= 1e-9 && area < (boxes[seed]![2] - boxes[seed]![0]) * (boxes[seed]![3] - boxes[seed]![1]))) {
      best = d;
      seed = i;
    }
  });
  if (seed < 0 || best > 15 / scale) return null;
  const inC = new Set([seed]);
  let box = [...boxes[seed]!];
  let grown = true;
  while (grown) {
    grown = false;
    boxes.forEach((b, i) => {
      if (inC.has(i)) return;
      if (b[0] <= box[2]! + gap && b[2] >= box[0]! - gap && b[1] <= box[3]! + gap && b[3] >= box[1]! - gap) {
        inC.add(i);
        box = [Math.min(box[0]!, b[0]), Math.min(box[1]!, b[1]), Math.max(box[2]!, b[2]), Math.max(box[3]!, b[3])];
        grown = true;
      }
    });
  }
  // Maße unter der Ansicht mit einbeziehen, damit die Bezeichnung darunter steht
  let ymin = box[1]!;
  for (const e of doc.ents) {
    if (e.t !== "dim" && e.t !== "leader") continue;
    const b = entBox(e);
    if (b[2] >= box[0]! && b[0] <= box[2]! && b[3] <= box[1]! + gap && b[1] >= box[1]! - 40 / scale) ymin = Math.min(ymin, b[1]);
  }
  return [(box[0]! + box[2]!) / 2, ymin - (doc.sheet.style.viewH + 6) / scale];
}

export function viewPresets(doc: DrawingDoc): string[] {
  const used = new Set(doc.ents.filter((e) => e.t === "text").map((e) => (e as { s: string }).s));
  const cuts = doc.ents.filter((e) => e.t === "sect").map((e) => `Schnitt ${(e as { lab: string }).lab}–${(e as { lab: string }).lab}`);
  const all = [...new Set(cuts), "Vorderansicht", "Draufsicht", "Seitenansicht von links", "Seitenansicht von rechts", "Rückansicht", "Untersicht", "Einzelheit Z (M 2:1)"];
  return [...all.filter((x) => !used.has(x)), ...all.filter((x) => used.has(x))];
}

/** Werkzeuge, die neue Striche setzen: nur dort wird außerhalb des Blattes gesperrt */
const DRAWS: ToolId[] = ["line", "poly", "rect", "circle", "arc", "text", "xline"];

/** Modellpunkt in Blatt-mm (y nach oben) */
const onSheet = (doc: DrawingDoc, p: P): P => {
  const xf = sheetXf(doc.sheet);
  return [xf.ox + p[0] * xf.s, xf.oy + p[1] * xf.s];
};

/** Ein Strich-Stück liegt (zum Teil) im Rechteck, mit kleinem Spielraum für Striche genau an der Kante */
function segInRect(a: P, b: P, r: [number, number, number, number], eps = 0.05): boolean {
  const [x0, y0, x1, y1] = [r[0] + eps, r[1] + eps, r[2] - eps, r[3] - eps];
  let t0 = 0;
  let t1 = 1;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  for (const [pp, qq] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]] as const) {
    if (Math.abs(pp) < 1e-12) {
      if (qq < 0) return false;
    } else {
      const t = qq / pp;
      if (pp < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
      if (t0 > t1) return false;
    }
  }
  return true;
}

/** Hinweis, wenn neue oder bewegte Striche über Blatt oder Zeichenrahmen hinausgehen oder im Schriftfeld liegen */
export function edgeWarning(doc: DrawingDoc, ents: Ent[]): string | null {
  const sh = doc.sheet;
  const [W, H] = sheetSize(sh);
  const framed = frameOn(sh);
  const x0 = framed ? FRAME.left : 0;
  const y0 = framed ? FRAME.other : 0;
  const x1 = framed ? W - FRAME.other : W;
  const y1 = framed ? H - FRAME.other : H;
  let tb: [number, number, number, number] | null = null;
  if (framed && sh.titleBlock) {
    const T = tbSize(sh);
    const k = Math.min(1, (x1 - x0) / T.w, (y1 - y0) / (T.h * 2));
    tb = [x1 - T.w * k, y0, x1, y0 + T.h * k];
  }
  let out = false;
  let inTb = false;
  for (const e of ents) {
    if (!isGeo(e)) continue;
    const segs: [P, P][] = [];
    if (e.t === "line") segs.push([onSheet(doc, e.a), onSheet(doc, e.b)]);
    else if (e.t === "poly") {
      const q = e.pts.map((x) => onSheet(doc, x));
      for (let i = 0; i + 1 < q.length; i++) segs.push([q[i]!, q[i + 1]!]);
      if (e.closed && q.length > 2) segs.push([q[q.length - 1]!, q[0]!]);
    } else {
      const b = entBox(e);
      const a = onSheet(doc, [b[0], b[1]]);
      const c = onSheet(doc, [b[2], b[3]]);
      const [lx, hx] = [Math.min(a[0], c[0]), Math.max(a[0], c[0])];
      const [ly, hy] = [Math.min(a[1], c[1]), Math.max(a[1], c[1])];
      segs.push([[lx, ly], [hx, ly]], [[hx, ly], [hx, hy]], [[hx, hy], [lx, hy]], [[lx, hy], [lx, ly]]);
    }
    for (const [a, b] of segs) {
      for (const q of [a, b]) if (q[0] < x0 - 0.05 || q[0] > x1 + 0.05 || q[1] < y0 - 0.05 || q[1] > y1 + 0.05) out = true;
      if (tb && segInRect(a, b, tb)) inTb = true;
    }
  }
  if (inTb) return "Achtung: Der Strich liegt im Schriftfeld.";
  if (out) return framed ? "Achtung: Der Strich ragt über den Zeichenrahmen hinaus." : "Achtung: Der Strich ragt über das Blatt hinaus.";
  return null;
}

function runClick(get: G, set: S, p: P, raw: P, tol: number) {
  const s = get();
  const o = s.opts;
  const hit = (f?: (e: Ent) => boolean) => hitTest(s.doc, raw, tol, f);

  if (s.beh.limit && DRAWS.includes(s.tool)) {
    const u = onSheet(s.doc, p);
    const [W, H] = sheetSize(s.doc.sheet);
    if (u[0] < -0.05 || u[0] > W + 0.05 || u[1] < -0.05 || u[1] > H + 0.05) return get().flash("Außerhalb des Blattes wird nicht gezeichnet.");
  }

  if (NEEDS_SEL.includes(s.tool) && s.phase === "pick") {
    const e = hit();
    if (e) set({ sel: s.sel.includes(e.id) ? s.sel.filter((x) => x !== e.id) : [...s.sel, e.id] });
    return;
  }
  switch (s.tool) {
    case "line":
      if (s.pts.length && dist(p, s.pts[0]!) < 0.01) return;
      if (s.pts.length) {
        const ne: LineEnt = { id: eid(), t: "line", a: s.pts[0]!, b: p, lt: o.lt };
        // liegt die neue Linie ganz auf einer vorhandenen, wird diese geteilt: an dem Punkt entsteht eine Abzweigung
        const sp = splitOverlap(s.doc, ne);
        if (sp) get().change(sp.add, sp.remove);
        else get().change([ne]);
      }
      // eine Linie je zwei Punkte: danach neuer Startpunkt, nicht weiter verbunden ziehen
      set({ pts: s.pts.length ? [] : [p] });
      return;
    case "poly":
      if (s.pts.length >= 3 && dist(p, s.pts[0]!) < 1e-9) return get().finish(true);
      set({ pts: [...s.pts, p] });
      return;
    case "rect":
      if (!s.pts.length) return set({ pts: [p] });
      {
        const c = s.pts[0]!;
        if (Math.abs(p[0] - c[0]) < 1e-9 || Math.abs(p[1] - c[1]) < 1e-9) return;
        // von der Mitte: erster Punkt ist die Mitte, der zweite eine Ecke
        const a: P = o.rectCenter ? [2 * c[0] - p[0], 2 * c[1] - p[1]] : c;
        get().change([{ id: eid(), t: "poly", pts: [a, [p[0], a[1]], p, [a[0], p[1]]], closed: true, lt: o.lt }]);
        set({ pts: [] });
      }
      return;
    case "circle":
      if (!s.pts.length) return set({ pts: [p] });
      if (dist(p, s.pts[0]!) > 1e-9) get().change([{ id: eid(), t: "circle", c: s.pts[0]!, r: dist(p, s.pts[0]!), lt: o.lt }]);
      set({ pts: [] });
      return;
    case "arc":
      if (s.pts.length < 2) {
        if (s.pts.length === 1 && dist(p, s.pts[0]!) < 1e-9) return;
        return set({ pts: [...s.pts, p] });
      }
      {
        const [c, st] = s.pts as [P, P];
        let a0 = angOf(sub(st, c));
        let a1 = angOf(sub(p, c));
        if (o.arcFlip) [a0, a1] = [a1, a0];
        get().change([{ id: eid(), t: "arc", c, r: dist(st, c), a0, a1, lt: o.lt }]);
        set({ pts: [] });
      }
      return;
    case "pos": {
      if (!s.pts.length) return set({ pts: [p] });
      const a = s.pts[0]!;
      const h = [...s.doc.ents].reverse().find((x) => x.t === "hatch" && inLoops(a, x.loops));
      const same = h ? s.doc.ents.find((x) => x.t === "pos" && x.hid === h.id) : undefined;
      const n = same && same.t === "pos" ? same.n : nextPos(s.doc);
      get().change([{ id: eid(), t: "pos", a, b: p, n, ...(h ? { hid: h.id } : {}) }]);
      set({ pts: [] });
      return;
    }
    case "fast": {
      if (!s.pts.length && o.fastAuto && JOINT_KINDS.includes(o.lastFast.kind) && o.lastFast.view !== "bohrung") {
        const k = scaleOf(s);
        const j = findJoint(s.doc, p, k, 3 / k);
        const f = { ...FAST_DEFAULT[o.lastFast.kind], ...o.lastFast };
        const plan = j && planJoint(j, f.kind, { L: f.L, d: f.d, flip: o.fastFlip }, o.fastAt === "tipp" ? p : undefined);
        if (plan) {
          const e = { id: eid(), t: "fast", ...f, a: plan.a, b: plan.b, L: plan.L, place: plan.place } as Ent;
          get().change([autoPlace(s.doc, e)]);
          get().flash([`${fastLabel(e as FastEnt)}, ${plan.note}.`, ...plan.warn].join(" "), plan.warn.length ? 6000 : 3000, !plan.warn.length);
          return;
        }
        get().flash("Keine Fuge zwischen zwei Teilen gefunden. Punkt und Richtung tippen.", 3500, true);
      }
      if (!s.pts.length && fastOneClick(s)) {
        const e1 = fastFrom(s, p, null);
        if (e1) get().change([autoPlace(s.doc, e1)]);
        return;
      }
      if (!s.pts.length) return set({ pts: [p] });
      const e = fastFrom(s, s.pts[0]!, p);
      if (e) get().change([autoPlace(s.doc, e)]);
      set({ pts: [] });
      return;
    }
    case "surf": {
      if (!s.pts.length) return set({ pts: [p] });
      const e = surfFrom(s, s.pts[0]!, p);
      if (e) get().change([e]);
      set({ pts: [] });
      return;
    }
    case "grain":
      if (!s.pts.length) return set({ pts: [p] });
      if (dist(p, s.pts[0]!) < 1e-6) return;
      get().change([{ id: eid(), t: "grain", a: s.pts[0]!, b: p, face: o.grainFace, style: o.grainStyle }]);
      set({ pts: [] });
      return;
    case "dimpart": {
      const inside = (l: P[][]) => inLoops(raw, l);
      const ex = [...s.doc.ents].reverse().find((x) => x.t === "hatch" && inside(x.loops));
      const loops = ex && ex.t === "hatch" ? ex.loops : findRegion(s.doc, raw, scaleOf(s));
      if (!loops) return get().flash("Hier ist keine geschlossene Fläche.");
      get().addDims(partDims(s, loops));
      return;
    }
    case "dimrow":
      if (s.place) {
        const ds = rowDims(s, s.pts, p);
        if (ds.length) get().addDims(ds);
        set({ pts: [], place: false });
        return;
      }
      if (s.pts.length && dist(p, s.pts[s.pts.length - 1]!) < 1e-9) return;
      set({ pts: [...s.pts, p] });
      return;
    case "mat": {
      const inside = (l: P[][]) => l.reduce((k, loop) => k + (inPoly(raw, loop) ? 1 : 0), 0) % 2 === 1;
      const ex = [...s.doc.ents].reverse().find((x) => x.t === "hatch" && inside(x.loops));
      if (ex && ex.t === "hatch") return set({ matDraft: { loops: ex.loops, id: ex.id, seed: ex.seed ?? raw } });
      const loops = findRegion(s.doc, raw, scaleOf(s));
      if (!loops) return get().flash("Hier ist keine geschlossene Fläche. Prüfe, ob die Kanten sich treffen.");
      set({ matDraft: { loops, seed: raw } });
      return;
    }
    case "vlabel": {
      const v = viewSpot(s.doc, raw, scaleOf(s));
      if (!v) return get().flash("Tippe in oder auf eine Ansicht.");
      set({ textDraft: { p: v, s: "", view: viewPresets(s.doc) } });
      return;
    }
    case "text": {
      const e = hit((x) => x.t === "text");
      if (e && e.t === "text") set({ textDraft: { p: e.p, s: e.s, id: e.id } });
      else set({ textDraft: { p, s: "" } });
      return;
    }
    case "dim":
      if (s.chain && s.pts.length === 1) {
        if (dist(p, s.pts[0]!) < 1e-9) return;
        get().change([{ id: eid(), t: "dim", k: s.chain.k, a: s.pts[0]!, b: p, o: s.chain.o }]);
        set({ pts: [p] });
        return;
      }
      if (s.pts.length < 2) {
        if (s.pts.length === 1 && dist(p, s.pts[0]!) < 1e-9) return;
        return set({ pts: [...s.pts, p] });
      }
      {
        const d = makeDim(s, p);
        if (d) get().change([d]);
        if (d && o.dimChain && d.k !== "al") set({ pts: [d.b], chain: { o: d.o, k: d.k as "h" | "v" } });
        else set({ pts: [] });
      }
      return;
    case "leader":
      if (!s.pts.length) return set({ pts: [p] });
      if (dist(p, s.pts[0]!) < 1e-9) return;
      set({ pts: [], textDraft: { p, s: "", leader: { a: s.pts[0]!, end: o.leaderEnd } } });
      return;
    case "measure": {
      if (!s.pts.length) return set({ pts: [p] });
      const a = s.pts[0]!;
      const f = (n: number) => (Math.round(n * 100) / 100).toString().replace(".", ",");
      let ang = (Math.atan2(p[1] - a[1], p[0] - a[0]) * 180) / Math.PI;
      if (ang < 0) ang += 360;
      get().flash(`Abstand ${f(dist(a, p))} mm · Δx ${f(p[0] - a[0])} · Δy ${f(p[1] - a[1])} · ${f(ang)}°`, 15000, true);
      set({ pts: [] });
      return;
    }
    case "dimd":
    case "dimr":
      if (!s.picks.length) {
        const e = hit((x) => x.t === "circle" || x.t === "arc");
        if (!e) return get().flash("Tippe auf einen Kreis oder Bogen.");
        return set({ picks: [{ id: e.id, q: raw }] });
      }
      {
        const d = makeDim(s, p);
        if (d) get().change([d]);
        set({ picks: [] });
      }
      return;
    case "dima":
      if (s.picks.length < 2) {
        const e = hit((x) => x.t === "line" || x.t === "poly");
        if (!e) return get().flash("Tippe auf eine Linie.");
        return set({ picks: [...s.picks, { id: e.id, q: raw }] });
      }
      {
        const d = makeDim(s, p);
        if (d) get().change([d]);
        else get().flash("Die Linien sind parallel, dort gibt es keinen Winkel.");
        set({ picks: [] });
      }
      return;
    case "move":
    case "copy":
      if (!s.pts.length) return set({ pts: [p] });
      {
        const d = sub(p, s.pts[0]!);
        const ents = s.doc.ents.filter((e) => s.sel.includes(e.id));
        if (s.tool === "move") {
          // ganzes Teil mit Maßen und Angaben, wie beim Ziehen
          const ids = new Set(s.sel);
          if (s.beh.joined && !(s.solo.length > 0 && s.sel.length === s.solo.length && s.sel.every((q) => s.solo.includes(q)))) for (const id of s.sel) if (isGeo(s.doc.ents.find((x) => x.id === id)!)) for (const x of partOf(s.doc, id)) ids.add(x);
          get().update(moveWith(s.doc, ids, d, scaleOf(s)));
          set({ pts: [], tool: "select" });
        } else {
          const copies = ents.map((e) => ({ ...translate(e, d), id: eid() }));
          get().change(copies, [], s.sel);
        }
      }
      return;
    case "rotate":
      if (!s.pts.length) return set({ pts: [p] });
      {
        const a = angOf(sub(p, s.pts[0]!));
        applyRotate(get, set, a);
      }
      return;
    case "scale":
      if (!s.pts.length) return set({ pts: [p] });
      {
        const c = s.pts[0]!;
        const ents = s.doc.ents.filter((e) => s.sel.includes(e.id));
        const b = ents.map(entBox).reduce((a, x) => [Math.min(a[0], x[0]), Math.min(a[1], x[1]), Math.max(a[2], x[2]), Math.max(a[3], x[3])]);
        const ref = Math.max(1e-9, Math.hypot(b[2] - b[0], b[3] - b[1]) / 2);
        const k = Math.max(0.01, dist(p, c) / ref);
        get().update(ents.map((e) => scaleEnt(e, c, k)));
        set({ pts: [], tool: "select" });
      }
      return;
    case "mirror":
      if (!s.pts.length) return set({ pts: [p] });
      if (dist(p, s.pts[0]!) < 1e-9) return;
      {
        const ents = s.doc.ents.filter((e) => s.sel.includes(e.id));
        const m = ents.map((e) => mirrorEnt(e, s.pts[0]!, p));
        if (o.keep) {
          const copies = m.map((e) => ({ ...e, id: eid() }));
          get().change(copies, [], copies.map((e) => e.id));
        } else get().update(m);
        set({ pts: [], tool: "select" });
      }
      return;
    case "trim": {
      const e = hit(isGeo);
      if (!e) return;
      const r = trim(s.doc, e, raw);
      if (r) get().change(r.add, [r.remove]);
      return;
    }
    case "extend": {
      const e = hit((x) => x.t === "line" || x.t === "arc");
      if (!e) return;
      const r = e.t === "arc" ? extendArc(s.doc, e, raw) : extend(s.doc, e, raw);
      if (r) get().update([r]);
      else get().flash("Keine Kante in Verlängerung gefunden.");
      return;
    }
    case "offset":
      if (!s.picks.length) {
        const e = hit((x) => x.t === "line" || x.t === "poly" || x.t === "circle" || x.t === "arc");
        if (!e) return get().flash("Tippe auf eine Linie, einen Kreis oder Bogen.");
        return set({ picks: [{ id: e.id, q: raw }] });
      }
      {
        const e = s.doc.ents.find((x) => x.id === s.picks[0]!.id);
        const r = e ? offsetEnt(e, o.offsetD, raw) : null;
        if (r) get().change([r]);
        else get().flash("Der Abstand ist zu groß.");
        set({ picks: [] });
      }
      return;
    case "fillet":
    case "chamfer": {
      let e = hit((x) => x.t === "line" || x.t === "poly" || (s.tool === "fillet" && (x.t === "arc" || x.t === "circle")));
      if (!e) return get().flash(s.tool === "fillet" ? "Tippe auf eine Linie, einen Bogen oder Kreis." : "Tippe auf eine Linie.");
      if (e.t === "poly") {
        const parts = explode(e);
        get().change(parts, [e.id]);
        const st2 = get();
        e = hitTest(st2.doc, raw, tol, (x) => x.t === "line" && parts.some((pp) => pp.id === x.id));
        if (!e) return;
      }
      const cur = get();
      if (!cur.picks.length) return set({ picks: [{ id: e.id, q: raw }] });
      const l1 = cur.doc.ents.find((x) => x.id === cur.picks[0]!.id);
      const roundable = (x?: Ent): x is LineEnt | Extract<Ent, { t: "arc" | "circle" }> => !!x && (x.t === "line" || x.t === "arc" || x.t === "circle");
      if (s.tool === "fillet" && roundable(l1) && roundable(e) && l1.id !== e.id && (l1.t !== "line" || e.t !== "line")) {
        const rr = filletCurved(l1, cur.picks[0]!.q, e, raw, o.filletR);
        if (typeof rr === "string") get().flash(rr);
        else {
          const [n1, n2, arc] = rr as [Ent, Ent, Ent];
          const st3 = get();
          const m = new Map([[n1.id, n1], [n2.id, n2]]);
          get().commit({ ...st3.doc, ents: [...st3.doc.ents.map((x) => m.get(x.id) ?? x), arc] });
        }
        set({ picks: [] });
        return;
      }
      if (!l1 || l1.t !== "line" || l1.id === e.id || e.t !== "line") {
        set({ picks: [{ id: e.id, q: raw }] });
        return;
      }
      const r = corner(l1, cur.picks[0]!.q, e, raw, s.tool === "fillet" ? o.filletR : o.chamferD, s.tool === "fillet" ? "fillet" : "chamfer");
      if (typeof r === "string") get().flash(r);
      else {
        const upd = r.filter((x) => x.id === l1.id || x.id === e!.id);
        const extra = r.filter((x) => x.id !== l1.id && x.id !== e!.id);
        const st3 = get();
        const m = new Map(upd.map((x) => [x.id, x]));
        get().commit({ ...st3.doc, ents: [...st3.doc.ents.map((x) => m.get(x.id) ?? x), ...extra] });
      }
      set({ picks: [] });
      return;
    }
    case "erase": {
      const e = hit();
      if (e) get().remove([e.id]);
      return;
    }
    case "piece": {
      const e = hit(isGeo);
      if (!e) return get().flash("Auf das Stück einer Linie tippen, das weg soll.");
      const r = trim(s.doc, e, raw);
      if (r) get().change(r.add, [r.remove]);
      return;
    }
    case "gap": {
      if (!s.pts.length) {
        const e = nearestGeo(s.doc, raw, tol * 4);
        if (!e) return get().flash("Auf oder in das Teil tippen, wo die Lücke beginnt.");
        return set({ pts: [p], picks: [{ id: e.id, q: raw }] });
      }
      const pick = s.picks[0];
      if (!pick) return set({ pts: [], picks: [] });
      const part = gapPart(s.doc, pick.id);
      const r = gapCut(s.doc, part, s.pts[0]!, p, o.gapShorten, o.gapPaper, scaleOf(s));
      set({ pts: [], picks: [] });
      if (!r) return get().flash("Hier liegt nichts vom Teil zwischen den beiden Punkten.");
      const m = new Map(r.update.map((e) => [e.id, e]));
      const rm = new Set(r.remove);
      get().commit({ ...s.doc, ents: [...s.doc.ents.filter((e) => !rm.has(e.id)).map((e) => m.get(e.id) ?? e), ...r.add] });
      get().flash(o.gapShorten ? "Unterbrochen und gekürzt. Maße über die Lücke zeigen weiter die echte Länge." : "Stück herausgenommen.", 4000, true);
      return;
    }
    case "glue": {
      const sc = scaleOf(s);
      const j = findJoint(s.doc, raw, sc, tol * 3);
      const seg: [P, P] | null = j ? [j.a, j.b] : (() => {
        const g = nearestGeo(s.doc, raw, tol * 3);
        if (!g || (g.t !== "line" && g.t !== "poly")) return null;
        const segs: [P, P][] = g.t === "line" ? [[g.a, g.b]] : g.pts.map((q, i) => [q, g.pts[(i + 1) % g.pts.length]!] as [P, P]);
        return segs.reduce((m, x) => (segDistP(raw, x[0], x[1]) < segDistP(raw, m[0], m[1]) ? x : m), segs[0]!);
      })();
      const onSeg = (q: P, a: P, b: P): P => {
        const d = sub(b, a);
        const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]) / Math.max(1e-12, d[0] * d[0] + d[1] * d[1])));
        return add(a, mul(d, t));
      };
      if (o.glueKind === "voll") {
        if (!seg) return get().flash("Auf die Fuge zwischen zwei Teilen tippen.");
        const at = onSeg(raw, seg[0], seg[1]);
        get().change([{ id: eid(), t: "glue", kind: "voll", a: seg[0], b: seg[1], at, ...(o.glueText.trim() ? { s: o.glueText.trim() } : {}) }]);
        return;
      }
      if (!s.pts.length) {
        if (!seg) return get().flash("Anfang der verleimten Strecke auf der Fuge tippen.");
        return set({ pts: [onSeg(raw, seg[0], seg[1])], picks: [{ id: "seg", q: seg[0] }, { id: "seg", q: seg[1] }] });
      }
      const [pa, pb] = [s.picks[0]?.q, s.picks[1]?.q];
      const a = s.pts[0]!;
      const b = pa && pb ? onSeg(p, pa, pb) : p;
      set({ pts: [], picks: [] });
      if (dist(a, b) < 1e-6) return;
      get().change([{ id: eid(), t: "glue", kind: "teil", a, b, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ...(o.glueText.trim() ? { s: o.glueText.trim() } : {}) }]);
      return;
    }
    case "hw": {
      // Richtung von der nächsten Kante; ins Teil hinein zeigt die y-Achse des Beschlags
      const g = nearestGeo(s.doc, raw, tol * 6);
      let ang = 0;
      let flip = false;
      let at = p;
      if (g && (g.t === "line" || g.t === "poly")) {
        const segs: [P, P][] = g.t === "line" ? [[g.a, g.b]] : g.pts.map((q, i) => [q, g.pts[(i + 1) % g.pts.length]!] as [P, P]);
        const sg = segs.reduce((m, x) => (segDistP(raw, x[0], x[1]) < segDistP(raw, m[0], m[1]) ? x : m), segs[0]!);
        ang = Math.atan2(sg[1][1] - sg[0][1], sg[1][0] - sg[0][0]);
        if (ang > Math.PI / 2 + 1e-6 || ang <= -Math.PI / 2 + 1e-6) ang += ang > 0 ? -Math.PI : Math.PI;
        const near = segDistP(raw, sg[0], sg[1]) <= tol * 2;
        const area = partArea(s.doc, partOf(s.doc, g.id), scaleOf(s));
        const n: P = [-Math.sin(ang), Math.cos(ang)];
        const probe = add(raw, mul(n, Math.max(1, 3 / scaleOf(s))));
        if (area.length && !inArea(area, probe, 0)) flip = true;
        // an der Kante: Bezugspunkt auf die Kante legen (Schnitt, Schloss)
        if (near && (o.hwKind === "topf_s" || o.hwKind === "schloss")) {
          const d = sub(sg[1], sg[0]);
          const t = Math.max(0, Math.min(1, ((raw[0] - sg[0][0]) * d[0] + (raw[1] - sg[0][1]) * d[1]) / Math.max(1e-12, d[0] * d[0] + d[1] * d[1])));
          at = add(sg[0], mul(d, t));
        }
      }
      get().change([{ id: eid(), t: "hw", kind: o.hwKind, p: at, ang, ...(flip ? { flip } : {}) }]);
      return;
    }
    case "detail": {
      if (s.pts.length === 0) return set({ pts: [p] });
      if (s.pts.length === 1) {
        const r = dist(p, s.pts[0]!);
        if (r < 1e-6) return;
        return set({ pts: [s.pts[0]!, p] });
      }
      const c = s.pts[0]!;
      const r = dist(s.pts[1]!, c);
      const used = new Set(s.doc.ents.filter((e) => e.t === "detail").map((e) => (e as { lab: string }).lab));
      const lab = ["Z", "Y", "X", "W", "V", "U"].find((l) => !used.has(l)) ?? "Z";
      const copy = detailCopy(s.doc, c, r, o.detailK, p);
      const sc = scaleOf(s);
      const ratio = sc * o.detailK;
      const mtxt = ratio >= 1 ? `${fmtN(ratio)}:1` : `1:${fmtN(1 / ratio)}`;
      const title = { id: eid(), t: "text" as const, p: [p[0], p[1] + r * o.detailK + 6 / sc] as P, s: `Einzelheit ${lab}  M ${mtxt}`, h: s.doc.sheet.style.viewH, rot: 0, al: "c" as const };
      set({ pts: [] });
      get().change([{ id: eid(), t: "detail", c, r, lab }, ...copy, title]);
      get().flash(`Einzelheit ${lab} im Maßstab ${mtxt} angelegt. Maße zeigen die echten Werte.`, 4000, true);
      return;
    }
    case "groove": {
      const e = hit(isGeo);
      if (!e || (e.t !== "line" && e.t !== "poly")) return get().flash("Auf die Kante tippen, in die die Nut kommt.");
      const segs: [P, P][] = e.t === "line" ? [[e.a, e.b]] : e.pts.map((q, i) => [q, e.pts[(i + 1) % e.pts.length]!] as [P, P]).slice(0, e.closed ? e.pts.length : e.pts.length - 1);
      let best: [P, P] | null = null;
      let bd = Infinity;
      for (const [a, b] of segs) {
        const d = segDistP(raw, a, b);
        if (d < bd) {
          bd = d;
          best = [a, b];
        }
      }
      if (!best) return;
      const part = partOf(s.doc, e.id);
      const sc = scaleOf(s);
      const area = partArea(s.doc, part, sc);
      if (!area.length) return get().flash("Die Nut braucht ein Teil mit geschlossener Kontur.");
      const at: P = o.grooveAt === "mitte" ? [(best[0][0] + best[1][0]) / 2, (best[0][1] + best[1][1]) / 2] : raw;
      const rect = grooveRect(best[0], best[1], at, o.grooveW, o.grooveD, area);
      if (!rect) return;
      try {
        const r = pc.difference(area as never, [[rect]] as never) as unknown as P[][][];
        if (!r.length) return get().flash("Die Nut wäre größer als das Teil.");
        const lt = (s.doc.ents.find((x) => part.has(x.id) && isGeo(x)) as Extract<Ent, { lt: LineType }> | undefined)?.lt ?? "breit";
        const polys = areaPolys(r, lt);
        const geoIds = [...part].filter((id) => isGeo(s.doc.ents.find((x) => x.id === id)!));
        get().change(polys, geoIds, polys.map((x) => x.id));
        get().flash(`Nut ${fmtN(o.grooveW)} × ${fmtN(o.grooveD)} eingefräst`, 2500, true);
      } catch {
        get().flash("Die Nut ließ sich hier nicht einfräsen.");
      }
      return;
    }
    case "xline": {
      const ang = o.xmode === "h" ? 0 : o.xmode === "v" ? Math.PI / 2 : o.xmode === "45" ? Math.PI / 4 : (3 * Math.PI) / 4;
      get().change([{ id: eid(), t: "xline", p, ang }]);
      return;
    }
    case "cmark": {
      const e = hit((x) => x.t === "circle" || x.t === "arc");
      if (!e) return get().flash("Tippe auf einen Kreis oder Bogen.");
      get().change(centerMark(e, scaleOf(s), s.doc.sheet.style.cmarkOver));
      return;
    }
    case "sect":
      if (s.pts.length < 2) {
        if (s.pts.length === 1 && dist(p, s.pts[0]!) < 1e-9) return;
        return set({ pts: [...s.pts, p] });
      }
      {
        const [a, b] = s.pts as [P, P];
        const side = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0 ? 1 : -1;
        get().change([{ id: eid(), t: "sect", a, b, lab: nextLetter(s.doc), side }]);
        set({ pts: [] });
      }
      return;
    case "hatch": {
      const loops = findRegion(s.doc, raw, scaleOf(s));
      if (!loops) return get().flash("Hier ist keine geschlossene Fläche. Prüfe, ob die Kanten sich treffen.");
      get().change([hatchFor(s, loops, raw)]);
      return;
    }
    default:
      return;
  }
}

function applyRotate(get: G, set: S, a: number) {
  const s = get();
  const c = s.pts[0];
  if (!c) return;
  const ents = s.doc.ents.filter((e) => s.sel.includes(e.id));
  get().update(ents.map((e) => rotateEnt(e, c, a)));
  set({ pts: [], tool: "select" });
}

function runNumeric(get: G, set: S, v: Record<string, number>) {
  const s = get();
  const cur = s.cursor;
  const last = s.pts[s.pts.length - 1];
  const dirTo = (from: P, angDeg?: number): P => {
    if (angDeg !== undefined) return [Math.cos((angDeg * Math.PI) / 180), Math.sin((angDeg * Math.PI) / 180)];
    if (cur && dist(cur, from) > 1e-9) {
      const d = sub(cur, from);
      const l = Math.hypot(d[0], d[1]);
      return [d[0] / l, d[1] / l];
    }
    return [1, 0];
  };
  const tol = 1e-6;
  switch (s.tool) {
    case "line":
    case "poly":
    case "move":
    case "copy": {
      if (!last || v.L === undefined) return;
      const p = add(last, mul(dirTo(last, v.W), v.L));
      return get().click(p, p, tol);
    }
    case "rect": {
      if (!last || v.B === undefined || v.H === undefined) return;
      const sx = cur && cur[0] < last[0] ? -1 : 1;
      const sy = cur && cur[1] < last[1] ? -1 : 1;
      const k = s.opts.rectCenter ? 0.5 : 1;
      const p: P = [last[0] + sx * v.B * k, last[1] + sy * v.H * k];
      return get().click(p, p, tol);
    }
    case "circle": {
      if (!last) return;
      const r = v.R ?? (v.D !== undefined ? v.D / 2 : undefined);
      if (!r || r <= 0) return;
      const p = add(last, mul(dirTo(last), r));
      return get().click(p, p, tol);
    }
    case "arc": {
      if (s.pts.length === 1 && v.R) {
        const p = add(s.pts[0]!, mul(dirTo(s.pts[0]!), v.R));
        return get().click(p, p, tol);
      }
      if (s.pts.length === 2 && v.W !== undefined) {
        const c = s.pts[0]!;
        const a0 = angOf(sub(s.pts[1]!, c));
        const p = polar(c, dist(s.pts[1]!, c), a0 + (v.W * Math.PI) / 180);
        return get().click(p, p, tol);
      }
      return;
    }
    case "rotate":
      if (s.pts.length && v.W !== undefined) applyRotate(get, set, (v.W * Math.PI) / 180);
      return;
    case "scale": {
      if (!s.pts.length || !v.F || v.F <= 0) return;
      const c = s.pts[0]!;
      const ents = s.doc.ents.filter((e) => s.sel.includes(e.id));
      if (v.K === 1) {
        const copies = ents.map((e) => ({ ...scaleEnt(e, c, v.F!), id: eid() }));
        get().change(copies, [], copies.map((e) => e.id));
      } else get().update(ents.map((e) => scaleEnt(e, c, v.F!)));
      set({ pts: [], tool: "select" });
      return;
    }
    case "offset":
      if (v.D && v.D > 0) get().setOpts({ offsetD: v.D });
      return;
    case "fillet":
      if (v.R !== undefined && v.R >= 0) get().setOpts({ filletR: v.R });
      return;
    case "chamfer":
      if (v.D !== undefined && v.D > 0) get().setOpts({ chamferD: v.D });
      return;
    case "array": {
      const n = Math.round(v.N ?? s.opts.arrN);
      const dx = v.X ?? s.opts.arrDx;
      const dy = v.Y ?? s.opts.arrDy;
      get().setOpts({ arrN: n, arrDx: dx, arrDy: dy });
      if (n < 2 || !s.sel.length) return;
      const ents = s.doc.ents.filter((e) => s.sel.includes(e.id));
      const copies: Ent[] = [];
      for (let i = 1; i < n; i++) for (const e of ents) copies.push({ ...translate(e, [dx * i, dy * i]), id: eid() });
      get().change(copies, [], s.sel);
      set({ tool: "select" });
      return;
    }
    default:
      return;
  }
}

export const TOOL_FIELDS: Partial<Record<ToolId, (s: ToolState) => { key: string; label: string; unit: string; def?: number }[]>> = {
  line: (s) => (s.pts.length ? [{ key: "L", label: "Länge", unit: "mm" }, { key: "W", label: "Winkel", unit: "°" }] : []),
  poly: (s) => (s.pts.length ? [{ key: "L", label: "Länge", unit: "mm" }, { key: "W", label: "Winkel", unit: "°" }] : []),
  move: (s) => (s.phase === "run" && s.pts.length ? [{ key: "L", label: "Abstand", unit: "mm" }, { key: "W", label: "Winkel", unit: "°" }] : []),
  copy: (s) => (s.phase === "run" && s.pts.length ? [{ key: "L", label: "Abstand", unit: "mm" }, { key: "W", label: "Winkel", unit: "°" }] : []),
  rect: (s) => (s.pts.length ? [{ key: "B", label: "Breite", unit: "mm" }, { key: "H", label: "Höhe", unit: "mm" }] : []),
  circle: (s) => (s.pts.length ? [{ key: "R", label: "Radius", unit: "mm" }, { key: "D", label: "Ø", unit: "mm" }] : []),
  arc: (s) => (s.pts.length === 1 ? [{ key: "R", label: "Radius", unit: "mm" }] : s.pts.length === 2 ? [{ key: "W", label: "Winkel", unit: "°" }] : []),
  rotate: (s) => (s.phase === "run" && s.pts.length ? [{ key: "W", label: "Winkel", unit: "°" }] : []),
  scale: (s) => (s.phase === "run" && s.pts.length ? [{ key: "F", label: "Faktor", unit: "×", def: 2 }] : []),
  offset: (s) => [{ key: "D", label: "Abstand", unit: "mm", def: s.opts.offsetD }],
  fillet: (s) => [{ key: "R", label: "Radius", unit: "mm", def: s.opts.filletR }],
  chamfer: (s) => [{ key: "D", label: "Fase", unit: "mm", def: s.opts.chamferD }],
  array: (s) =>
    s.phase === "run"
      ? [
          { key: "N", label: "Anzahl", unit: "", def: s.opts.arrN },
          { key: "X", label: "Abstand X", unit: "mm", def: s.opts.arrDx },
          { key: "Y", label: "Abstand Y", unit: "mm", def: s.opts.arrDy },
        ]
      : [],
};

export function prompt(s: ToolState): string {
  if (NEEDS_SEL.includes(s.tool) && s.phase === "pick") return s.sel.length ? `${s.sel.length} gewählt. Weitere antippen oder „Weiter“.` : "Objekte antippen, die bearbeitet werden sollen.";
  const n = s.pts.length;
  switch (s.tool) {
    case "select":
      return s.sel.length ? `${s.sel.length} ausgewählt` : "Antippen zum Auswählen, Ziehen für einen Rahmen";
    case "line":
      return n ? "Endpunkt tippen oder Länge eingeben" : "Startpunkt tippen";
    case "poly":
      return n ? "Nächsten Punkt tippen. „Fertig“ oder „Schließen“ beendet." : "Startpunkt tippen";
    case "rect":
      return s.opts.rectCenter ? (n ? "Eine Ecke tippen oder Maße eingeben (ab Mitte)" : "Mitte des Rechtecks tippen") : n ? "Gegenüberliegende Ecke tippen oder Maße eingeben" : "Erste Ecke tippen";
    case "circle":
      return n ? "Radius tippen oder eingeben" : "Mittelpunkt tippen";
    case "arc":
      return n === 0 ? "Mittelpunkt tippen" : n === 1 ? "Startpunkt (Radius) tippen" : "Endpunkt tippen, der Bogen läuft gegen den Uhrzeigersinn";
    case "text":
      return "Auf die Stelle für den Text tippen, oder auf einen Text zum Ändern";
    case "mat":
      return "In eine Schnittfläche tippen: Werkstoff, Schraffur und Beschriftung";
    case "pos":
      return n ? "Stelle für die Nummer tippen" : "In das Teil tippen, auf das die Positionsnummer zeigt";
    case "fast":
      if (s.opts.lastFast.view === "bohrung") return n ? "Richtung der Reihe tippen" : "Mitte der Bohrung tippen";
      if (!n && s.opts.fastAuto && JOINT_KINDS.includes(s.opts.lastFast.kind)) return "Auf die Fuge zwischen zwei Teilen tippen, Nodra setzt den Verbinder passend";
      if (s.opts.lastFast.place === "mitte" && DOWEL_KINDS.includes(s.opts.lastFast.kind)) return n ? "Richtung des Dübels tippen" : "Mitte des Dübels tippen (auf der Fuge)";
      return n ? "Richtung tippen (ins Material)" : "Punkt an der Oberfläche tippen";
    case "grain":
      return n ? "Ende des Richtungspfeils tippen" : "Anfang des Richtungspfeils tippen";
    case "surf":
      return n ? "Seite tippen, auf der das Zeichen steht" : "Punkt auf der Kante tippen";
    case "dimpart":
      return "In ein Teil tippen: Länge und Breite werden bemaßt";
    case "piece":
      return "Das Stück einer Linie antippen, das weg soll (bis zur nächsten Kreuzung oder Ecke)";
    case "gap":
      return n ? "Ende der Lücke tippen (quer zum Teil)" : "Anfang der Lücke auf dem Teil tippen";
    case "groove":
      return "Auf die Kante tippen, in die die Nut kommt";
    case "glue":
      return s.opts.glueKind === "voll" ? "Auf die verleimte Fuge tippen" : n ? "Ende der verleimten Strecke tippen" : "Anfang der verleimten Strecke auf der Fuge tippen";
    case "hw":
      return "Auf die Stelle tippen (nahe der Kante richtet sich der Beschlag aus)";
    case "detail":
      return n === 0 ? "Mitte der Einzelheit tippen" : n === 1 ? "Radius des Kreises tippen" : "Stelle für die vergrößerte Einzelheit tippen";
    case "dimrow":
      return s.place ? "Lage der Maßlinie tippen" : n < 2 ? "Punkte der Maßkette nacheinander tippen" : `${n} Punkte. Weitere tippen oder „Fertig“`;
    case "vlabel":
      return "In eine Ansicht tippen, die Bezeichnung kommt darunter";
    case "leader":
      return n ? "Knickpunkt tippen, danach Text eingeben" : "Punkt tippen, auf den der Hinweis zeigt";
    case "measure":
      return n ? "Zweiten Punkt tippen" : "Ersten Punkt tippen, das Ergebnis steht unten";
    case "dim":
      if (s.chain) return "Nächsten Punkt der Maßkette tippen, Esc beendet";
      return n === 0 ? "Ersten Punkt tippen" : n === 1 ? "Zweiten Punkt tippen" : "Lage der Maßlinie tippen (rastet bei 10 mm und 8 mm Abstand ein)";
    case "dimd":
      return s.picks.length ? "Lage der Maßlinie tippen" : "Kreis oder Bogen antippen";
    case "dimr":
      return s.picks.length ? "Lage der Maßlinie tippen" : "Bogen oder Kreis antippen";
    case "dima":
      return s.picks.length === 0 ? "Erste Linie antippen" : s.picks.length === 1 ? "Zweite Linie antippen" : "Lage des Maßbogens tippen";
    case "move":
      return n ? "Zielpunkt tippen oder Abstand eingeben" : "Basispunkt tippen";
    case "copy":
      return n ? "Zielpunkt tippen, mehrfach möglich" : "Basispunkt tippen";
    case "rotate":
      return n ? "Winkel eingeben oder Richtung tippen" : "Drehpunkt tippen";
    case "mirror":
      return n ? "Zweiten Punkt der Spiegelachse tippen" : "Ersten Punkt der Spiegelachse tippen";
    case "scale":
      return n ? "Faktor eingeben (z. B. 2 für 2:1). Maße zeigen weiter das echte Maß." : "Bezugspunkt tippen";
    case "trim":
      return "Das Stück antippen, das weg soll";
    case "extend":
      return "Linie nahe dem Ende antippen, das verlängert werden soll";
    case "offset":
      return s.picks.length ? "Seite antippen" : "Linie, Kreis oder Bogen antippen";
    case "fillet":
      return s.picks.length ? "Zweite Linie antippen" : "Erste Linie antippen";
    case "chamfer":
      return s.picks.length ? "Zweite Linie antippen" : "Erste Linie antippen";
    case "array":
      return "Anzahl und Abstände eingeben, dann „Ausführen“";
    case "erase":
      return "Objekte antippen, die gelöscht werden sollen";
    case "xline":
      return "Punkt antippen, durch den die Hilfslinie läuft";
    case "cmark":
      return "Kreis oder Bogen antippen";
    case "sect":
      return n === 0 ? "Anfang des Schnittverlaufs tippen" : n === 1 ? "Ende des Schnittverlaufs tippen" : "Seite tippen, in die geschaut wird";
    case "hatch":
      return "In die Fläche tippen, die schraffiert werden soll";
  }
}

type Full = DrawState & Actions;
const omit = <K extends keyof Full>(s: Full, keys: K[]): Omit<Full, K> => {
  const o = { ...s } as Partial<Full>;
  for (const k of keys) delete o[k];
  return o as Omit<Full, K>;
};
export const useDrawCanvas = () => useDraw(useShallow((s) => omit(s, ["cursor", "notice", "noticeInfo"])));
export const useDrawUi = () => useDraw(useShallow((s) => omit(s, ["cursor", "notice", "noticeInfo", "view"])));
