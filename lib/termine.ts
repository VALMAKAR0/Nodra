// Termine auf der Startseite: Prüfung, Abgabe, Klassenarbeit. Liegen im Gerät (wie die Rechner-Eingaben).

export type Termin = { id: string; title: string; date: string; kind: "pruefung" | "abgabe" | "sonst" };

const KEY = "nodra-termine";

export const KIND_LABEL: Record<Termin["kind"], string> = { pruefung: "Prüfung", abgabe: "Abgabe", sonst: "Termin" };

export function loadTermine(): Termin[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((t): t is Termin => !!t && typeof t === "object" && typeof (t as Termin).title === "string" && /^\d{4}-\d{2}-\d{2}$/.test((t as Termin).date))
      .map((t) => ({ id: String(t.id), title: t.title, date: t.date, kind: t.kind === "pruefung" || t.kind === "abgabe" ? t.kind : "sonst" }));
  } catch {
    return [];
  }
}

export function saveTermine(list: Termin[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    window.dispatchEvent(new Event("nodra-termine"));
  } catch {}
}

const day = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y!, m! - 1, d!) / 86400000;
};

/** Tage von heute (lokales Datum) bis zum Termin; negativ = vorbei */
export function daysUntil(iso: string, now = new Date()): number {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000;
  return Math.round(day(iso) - today);
}

export function whenText(days: number): string {
  if (days === 0) return "heute";
  if (days === 1) return "morgen";
  if (days === -1) return "gestern";
  if (days < 0) return `vor ${-days} Tagen`;
  if (days < 14) return `in ${days} Tagen`;
  if (days < 70) return `in ${Math.round(days / 7)} Wochen`;
  return `in ${Math.round(days / 30.4)} Monaten`;
}

/** Anstehende zuerst nach Datum, vorbeigegangene bis 3 Tage danach noch sichtbar, ältere fallen raus */
export function upcoming(list: Termin[], now = new Date()): Termin[] {
  return list
    .filter((t) => daysUntil(t.date, now) >= -3)
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, "de"));
}

export function newTermin(title: string, date: string, kind: Termin["kind"]): Termin {
  return { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title: title.trim(), date, kind };
}
