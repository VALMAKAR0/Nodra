import * as Y from "yjs";
import { db, type Page, type TaskRef } from "@/lib/db";
import { addDays, isoDate, mondayOf, parseDate, todayIso, weekdayShort } from "@/lib/report";
import { liveDoc, loadDoc, saveDoc } from "@/lib/docStore";

// Aufgaben: Checklisten-Punkte aus allen Seiten, Fälligkeit als „@morgen“, „@fr“ oder „@15.12.“ im Text

export const DUE_RE = /(^|\s)(@(?:heute|morgen|übermorgen|uebermorgen|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|mo|di|mi|do|fr|sa|so|\d{1,2}\.\d{1,2}\.(?:\d{4}|\d{2})?))(?=$|[\s,;!?])/i;
const WD: Record<string, number> = { so: 0, mo: 1, di: 2, mi: 3, do: 4, fr: 5, sa: 6, sonntag: 0, montag: 1, dienstag: 2, mittwoch: 3, donnerstag: 4, freitag: 5, samstag: 6 };

/** Datum zu „@…“: „@heute“, „@morgen“, „@fr“ (nächster Freitag, heute zählt), „@15.12.“, „@15.12.2026“ */
export function resolveToken(token: string, today = todayIso()): string | null {
  const t = token.replace(/^@/, "").toLowerCase();
  if (t === "heute") return today;
  if (t === "morgen") return addDays(today, 1);
  if (t === "übermorgen" || t === "uebermorgen") return addDays(today, 2);
  if (t in WD) {
    const d = parseDate(today).getDay();
    return addDays(today, (WD[t]! - d + 7) % 7);
  }
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})?$/.exec(t);
  if (!m) return null;
  const day = Number(m[1]);
  const mon = Number(m[2]);
  let year = m[3] ? Number(m[3]) : parseDate(today).getFullYear();
  if (m[3] && m[3].length === 2) year += 2000;
  const d = new Date(year, mon - 1, day, 12);
  if (d.getMonth() !== mon - 1 || d.getDate() !== day) return null;
  let iso = isoDate(d);
  // ohne Jahr: liegt das Datum schon lange zurück, ist das nächste Jahr gemeint
  if (!m[3] && iso < addDays(today, -180)) iso = isoDate(new Date(year + 1, mon - 1, day, 12));
  return iso;
}

export const isRelative = (token: string) => /^@(heute|morgen|übermorgen|uebermorgen|mo|di|mi|do|fr|sa|so|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)$/i.test(token);

/** Text ohne „@…“ und das aufgelöste Datum */
export function parseDue(raw: string, today = todayIso()): { text: string; due?: string; token?: string } {
  const m = DUE_RE.exec(raw);
  if (!m) return { text: raw.trim() };
  const token = m[2]!;
  const due = resolveToken(token, today) ?? undefined;
  if (!due) return { text: raw.trim() };
  return { text: raw.replace(DUE_RE, "$1").replace(/\s{2,}/g, " ").trim(), due, token };
}

/** Relative Angaben („@morgen“) behalten das Datum vom Schreiben, auch wenn die Seite später wieder gespeichert wird */
export function withDue(tasks: TaskRef[], prev: TaskRef[] | undefined, today = todayIso()): TaskRef[] {
  const old = new Map<string, string>();
  for (const p of prev ?? []) if (p.due) old.set(p.raw, p.due);
  return tasks.map((t) => {
    const m = DUE_RE.exec(t.raw);
    if (!m) return { ...t, due: undefined };
    const keep = isRelative(m[2]!) ? old.get(t.raw) : undefined;
    return { ...t, due: keep ?? resolveToken(m[2]!, today) ?? undefined };
  });
}

// ——— Lesen und Schreiben im Yjs-Dokument ———

const stripTags = (s: string) => s.replace(/<[^>]+>/g, "");

function textOf(node: Y.XmlElement | Y.XmlFragment | Y.XmlText | Y.XmlHook): string {
  if (node instanceof Y.XmlText) return stripTags(node.toString());
  if (node instanceof Y.XmlElement) {
    if (node.nodeName === "taskList") return "";
    if (node.nodeName === "pageLink") return String(node.getAttribute("title") ?? "");
    return node.toArray().map((c) => textOf(c as Y.XmlElement)).join("");
  }
  return "";
}

/** Alle Checklisten-Punkte in Dokumentreihenfolge (verschachtelte zählen mit) */
export function taskItems(frag: Y.XmlFragment): Y.XmlElement[] {
  const out: Y.XmlElement[] = [];
  const walk = (n: Y.XmlFragment | Y.XmlElement) => {
    for (const c of n.toArray()) {
      if (!(c instanceof Y.XmlElement)) continue;
      if (c.nodeName === "taskItem") out.push(c);
      walk(c);
    }
  };
  walk(frag);
  return out;
}

const isDone = (el: Y.XmlElement) => {
  const v = el.getAttribute("checked") as unknown;
  return v === true || v === "true";
};

export function tasksFromY(ydoc: Y.Doc): TaskRef[] {
  return taskItems(ydoc.getXmlFragment("default"))
    .map((el, i) => ({ i, raw: textOf(el).replace(/\s+/g, " ").trim(), done: isDone(el) }))
    .filter((t) => t.raw);
}

/** Häkchen von der Startseite aus setzen: ändert den Punkt im Dokument der Seite */
export async function setTaskDone(pageId: string, task: TaskRef, done: boolean): Promise<boolean> {
  const open = liveDoc(pageId);
  const ydoc = open ?? (await loadDoc(pageId)).ydoc;
  try {
    const items = taskItems(ydoc.getXmlFragment("default"));
    const same = (el: Y.XmlElement) => textOf(el).replace(/\s+/g, " ").trim() === task.raw;
    const el = items[task.i] && same(items[task.i]!) ? items[task.i]! : items.find((x) => same(x) && isDone(x) !== done);
    if (!el) return false;
    (el as unknown as { setAttribute: (k: string, v: unknown) => void }).setAttribute("checked", done);
    const page = await db.pages.get(pageId);
    await saveDoc(pageId, ydoc, page?.preview ?? "", { text: page?.text ?? "", links: page?.links ?? [], htags: page?.htags ?? [], tasks: tasksFromY(ydoc) });
    return true;
  } finally {
    if (!open) ydoc.destroy();
  }
}

// ——— Sammlung über alle Seiten ———

export type TaskRow = TaskRef & { page: Page; text: string; due?: string };

export function collectTasks(pages: Page[]): TaskRow[] {
  const out: TaskRow[] = [];
  for (const page of pages) {
    if (page.deleted_at || page.archived_at) continue;
    for (const t of page.tasks ?? []) out.push({ ...t, page, text: parseDue(t.raw).text || t.raw });
  }
  return out;
}

export type TaskGroup = "ueberfaellig" | "heute" | "woche" | "spaeter" | "ohne" | "erledigt";

export function groupOf(t: TaskRow, today = todayIso()): TaskGroup {
  if (t.done) return "erledigt";
  if (!t.due) return "ohne";
  if (t.due < today) return "ueberfaellig";
  if (t.due === today) return "heute";
  if (t.due <= addDays(mondayOf(today), 6)) return "woche";
  return "spaeter";
}

export function dueLabel(due: string, today = todayIso()): string {
  if (due === today) return "Heute";
  if (due === addDays(today, 1)) return "Morgen";
  if (due === addDays(today, -1)) return "Gestern";
  const d = parseDate(due);
  const dm = `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.`;
  return due < today ? dm : `${weekdayShort(due)} ${dm}`;
}
