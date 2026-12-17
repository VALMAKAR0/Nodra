import { sheetSize } from "./render";
import type { SheetDoc, Task } from "./types";

// Feld: alle Blätter der Zeichnung und die Blätter der Aufgabe (Notizblatt, Fotos) nebeneinander auf einer Fläche.
// Maße in Blatt-Millimetern, links oben beginnt das erste Blatt.

export const FIELD_GAP = 30;
/** Aufgabenblätter (Notiz und Fotos) sind A4 hoch */
export const TASK_SHEET: [number, number] = [210, 297];

export type FieldItem = {
  key: string;
  kind: "sheet" | "note" | "image";
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Zeichenblatt: Nummer im Buch */
  idx?: number;
  /** Aufgabenfoto: Anhang */
  img?: string;
  /** Notizblatt: Text */
  text?: string;
  /** Notizblatt: Nummer */
  note?: number;
};

/** Reihenfolge von links nach rechts: Aufgabe (Notizblätter, Fotos), dann die Zeichenblätter. Weitere Zeichnungen auf einem Blatt stehen auf diesem Blatt, nicht daneben. */
export function fieldLayout(sheets: SheetDoc[], task: Task | null | undefined): FieldItem[] {
  const out: FieldItem[] = [];
  let x = 0;
  const push = (it: Omit<FieldItem, "x" | "y">) => {
    out.push({ ...it, x, y: 0 });
    x += it.w + FIELD_GAP;
  };
  const notes = [task?.text ?? "", ...(task?.notes ?? [])];
  notes.forEach((t, i) => {
    if (t.trim()) push({ key: "note" + i, kind: "note", label: i === 0 ? "Aufgabe" : `Notizblatt ${i + 1}`, w: TASK_SHEET[0], h: TASK_SHEET[1], text: t, note: i });
  });
  (task?.images ?? []).forEach((id, i) => push({ key: "img" + id, kind: "image", label: `Aufgabenbild ${i + 1}`, w: TASK_SHEET[0], h: TASK_SHEET[1], img: id }));
  sheets.forEach((s, i) => {
    if (s.host) return;
    const [w, h] = sheetSize(s.sheet);
    push({ key: "s" + s.id, kind: "sheet", label: s.name, w, h, idx: i });
  });
  return out;
}

/** Rahmen um alle Blätter */
export function fieldBox(items: FieldItem[]): [number, number, number, number] {
  const x0 = Math.min(...items.map((i) => i.x));
  const y0 = Math.min(...items.map((i) => i.y));
  const x1 = Math.max(...items.map((i) => i.x + i.w));
  const y1 = Math.max(...items.map((i) => i.y + i.h));
  return [x0, y0, x1, y1];
}
