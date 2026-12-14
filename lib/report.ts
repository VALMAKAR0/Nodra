import { db, type ReportDay, type ReportPlace, type ReportWeek, type ReportWeekState } from "@/lib/db";

// Berichtsheft: Tage, Wochen, Status, Erinnerungen. Datum immer als lokales „JJJJ-MM-TT“.

export const PLACES: { id: ReportPlace; label: string; short: string; hours: number | null }[] = [
  { id: "betrieb", label: "Betrieb", short: "Betrieb", hours: 8 },
  { id: "schule", label: "Berufsschule", short: "Schule", hours: 8 },
  { id: "ueb", label: "Überbetrieblich", short: "ÜBA", hours: 8 },
  { id: "frei", label: "Frei / Urlaub", short: "Frei", hours: null },
  { id: "krank", label: "Krank", short: "Krank", hours: null },
];
export const placeLabel = (p: ReportPlace) => PLACES.find((x) => x.id === p)?.label ?? p;

export const STATES: { id: ReportWeekState; label: string }[] = [
  { id: "offen", label: "Offen" },
  { id: "fertig", label: "Fertig" },
  { id: "abgegeben", label: "Abgegeben" },
];

const pad = (n: number) => String(n).padStart(2, "0");
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDate = (s: string) => {
  const [y = 1970, m = 1, d = 1] = s.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
};
export const addDays = (s: string, n: number) => {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return isoDate(d);
};
export const mondayOf = (s: string) => {
  const d = parseDate(s);
  return addDays(s, -((d.getDay() + 6) % 7));
};
export const todayIso = () => isoDate(new Date());

/** Kalenderwoche nach ISO 8601 */
export function isoWeek(s: string): { year: number; week: number } {
  const d = parseDate(s);
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return { year: t.getUTCFullYear(), week: Math.ceil(((t.getTime() - y0.getTime()) / 86400000 + 1) / 7) };
}

const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const WD_LONG = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
export const weekdayShort = (s: string) => WD[parseDate(s).getDay()];
export const weekdayLong = (s: string) => WD_LONG[parseDate(s).getDay()];
export const fmtShort = (s: string) => {
  const d = parseDate(s);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.`;
};
export const fmtFull = (s: string) => `${fmtShort(s)}${parseDate(s).getFullYear()}`;
export const weekTitle = (monday: string) => {
  const { year, week } = isoWeek(monday);
  return `KW ${week} / ${year}`;
};
export const weekRange = (monday: string, days = 5) => `${fmtShort(monday)} – ${fmtFull(addDays(monday, days - 1))}`;
export const hoursText = (h: number) => (Number.isInteger(h) ? String(h) : h.toFixed(1).replace(".", ",")) + " h";
/** Zahl aus Eingabe wie „7,5“ */
export const parseHours = (t: string): number | null => {
  const n = Number(t.trim().replace(",", "."));
  return t.trim() && Number.isFinite(n) && n >= 0 && n <= 24 ? Math.round(n * 4) / 4 : null;
};

export const dayId = (pageId: string, date: string) => `${pageId}:${date}`;
export const weekId = (pageId: string, monday: string) => `${pageId}:${monday}`;

/** Ein Tag zählt als ausgefüllt, wenn etwas beschrieben ist oder er als frei oder krank markiert ist */
export const isFilled = (d: ReportDay | undefined) => !!d && (d.text.trim().length > 0 || d.place === "frei" || d.place === "krank");

export function weekStats(monday: string, days: ReportDay[], today = todayIso(), span = 5) {
  const by = new Map(days.map((d) => [d.date, d]));
  const dates = Array.from({ length: span }, (_, i) => addDays(monday, i));
  const missing = dates.filter((d) => d <= today && !isFilled(by.get(d)));
  const hours = days.reduce((a, d) => a + (d.place === "frei" || d.place === "krank" ? 0 : d.hours ?? 0), 0);
  return { dates, missing, hours };
}

export async function saveDay(pageId: string, date: string, patch: Partial<Pick<ReportDay, "place" | "hours" | "text">>) {
  const id = dayId(pageId, date);
  // in einer Transaktion, damit zwei schnelle Änderungen (Text und Ort) sich nicht überschreiben
  await db.transaction("rw", db.reportDays, async () => {
    const cur = await db.reportDays.get(id);
    await db.reportDays.put({ id, page_id: pageId, date, place: "betrieb", hours: null, text: "", ...cur, ...patch, updated_at: Date.now() });
  });
  await refreshPage(pageId);
}

/** Vorschau und Suchtext der Seite aus den Einträgen (damit sie in Bibliothek und Suche auftaucht) */
async function refreshPage(pageId: string) {
  const days = (await db.reportDays.where("page_id").equals(pageId).toArray()).filter(isFilled).sort((a, b) => b.date.localeCompare(a.date));
  const text = days.map((d) => `${fmtShort(d.date)} ${d.text.trim()}`).join("\n").slice(0, 50000);
  const last = days[0];
  await db.pages.update(pageId, { text, preview: last ? `${weekTitle(mondayOf(last.date))}: ${last.text.trim().slice(0, 120) || placeLabel(last.place)}` : "", updated_at: Date.now() });
}

export async function saveWeek(pageId: string, monday: string, patch: Partial<Pick<ReportWeek, "state" | "summary">>) {
  const id = weekId(pageId, monday);
  await db.transaction("rw", db.reportWeeks, async () => {
    const cur = await db.reportWeeks.get(id);
    const next: ReportWeek = { id, page_id: pageId, week: monday, state: "offen", summary: "", ...cur, ...patch, updated_at: Date.now() };
    if (patch.state === "abgegeben") next.submitted_at = Date.now();
    else if (patch.state) delete next.submitted_at;
    await db.reportWeeks.put(next);
  });
}

const SYS =
  "Du hilfst einem Auszubildenden (Tischler) beim Wochenbericht fürs Berichtsheft. Schreibe auf Deutsch mit echten Umlauten, in der Ich-Form, sachlich und knapp, wie ein Azubi es abgeben würde. Erfinde nichts, was nicht in den Stichworten steht.";

/** Anfrage für den Wochenbericht aus den Tagesstichworten */
export function weekPrompt(monday: string, days: ReportDay[]) {
  const lines = days
    .filter((d) => d.text.trim() || d.place === "frei" || d.place === "krank")
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => `${weekdayLong(d.date)} ${fmtShort(d.date)} (${placeLabel(d.place)}${d.hours ? ", " + hoursText(d.hours) : ""}): ${d.text.trim() || "–"}`);
  return {
    system: SYS,
    user: `Schreibe aus den Stichworten einen zusammenhängenden Wochenbericht (${weekTitle(monday)}) von 80 bis 150 Wörtern. Nenne, was gemacht und gelernt wurde, ordne nach Tagen nur, wenn es passt. Gib nur den Bericht zurück.\n\n<woche>\n${lines.join("\n")}\n</woche>`,
    maxTokens: 700,
  };
}

/** Erinnerung: was fehlt gerade? Nur wenn es eine Berichtsheft-Seite gibt und schon einmal etwas eingetragen wurde. */
export type Reminder = { kind: "today" | "week"; text: string; pageId: string; monday: string };

export async function checkReminder(now = new Date()): Promise<Reminder | null> {
  const pages = (await db.pages.toArray()).filter((p) => p.kind === "report" && !p.deleted_at && !p.archived_at).sort((a, b) => b.updated_at - a.updated_at);
  const page = pages[0];
  if (!page) return null;
  const days = await db.reportDays.where("page_id").equals(page.id).toArray();
  const weeks = await db.reportWeeks.where("page_id").equals(page.id).toArray();
  const first = days.filter(isFilled).map((d) => d.date).sort()[0];
  if (!first) return null;
  const today = isoDate(now);
  const dow = (now.getDay() + 6) % 7; // 0 = Montag
  const thisMonday = mondayOf(today);
  // Vergangene Wochen (seit der ersten mit Einträgen), die nicht abgegeben sind
  const state = new Map(weeks.map((w) => [w.week, w.state]));
  for (let m = addDays(thisMonday, -7); m >= mondayOf(first) && m >= addDays(thisMonday, -56); m = addDays(m, -7)) {
    if (state.get(m) !== "abgegeben") {
      const st = weekStats(m, days.filter((d) => d.date >= m && d.date < addDays(m, 7)), today);
      return { kind: "week", pageId: page.id, monday: m, text: st.missing.length ? `${weekTitle(m)} ist nicht abgegeben, ${st.missing.length === 1 ? "ein Tag fehlt" : st.missing.length + " Tage fehlen"}.` : `${weekTitle(m)} ist fertig geschrieben, aber noch nicht abgegeben.` };
    }
  }
  if (dow <= 4 && now.getHours() >= 15 && !isFilled(days.find((d) => d.date === today))) {
    return { kind: "today", pageId: page.id, monday: thisMonday, text: "Für heute fehlt noch ein Eintrag im Berichtsheft." };
  }
  return null;
}
