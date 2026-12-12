import { db, type Page } from "@/lib/db";

// Blattvorlage einer Textseite: Hintergrund (leer, liniert, kariert, gepunktet) und Darstellung in Seiten

export type SheetBg = "blank" | "lines" | "grid" | "dots";
export type SheetStyle = { bg: SheetBg; paged: boolean };

const KEY = "nodra-sheet-default";

export function sheetDefault(): SheetStyle {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<SheetStyle> | null;
    return { bg: v?.bg ?? "blank", paged: !!v?.paged };
  } catch {
    return { bg: "blank", paged: false };
  }
}

export function setSheetDefault(s: SheetStyle) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
  window.dispatchEvent(new Event("nodra-sheet-default"));
}

export const sheetOf = (p: Pick<Page, "sheet"> | undefined, def = sheetDefault()): SheetStyle => ({ bg: p?.sheet?.bg ?? def.bg, paged: p?.sheet?.paged ?? def.paged });

export async function setPageSheet(id: string, s: Partial<SheetStyle>) {
  const p = await db.pages.get(id);
  if (!p) return;
  await db.pages.update(id, { sheet: { ...sheetOf(p), ...s }, updated_at: Date.now() });
}

export const SHEET_BGS: [SheetBg, string][] = [
  ["blank", "Leer"],
  ["lines", "Liniert"],
  ["grid", "Kariert"],
  ["dots", "Gepunktet"],
];

/** Klassen und Hintergrund fürs Blatt */
export function sheetCss(s: SheetStyle): { cls: string } {
  return { cls: `nodra-sheet-${s.bg}${s.paged ? " nodra-paged" : ""}` };
}
