import type { JSONContent } from "@tiptap/core";

// Textbausteine: eingebaute (Datum, Uhrzeit, Tagesvorlage, Materialliste) und eigene aus den Einstellungen

export type Snippet = { id: string; name: string; text: string };
const KEY = "nodra-snippets";

export function loadSnippets(): Snippet[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]") as Snippet[];
    return Array.isArray(v) ? v.filter((s) => s && typeof s.id === "string") : [];
  } catch {
    return [];
  }
}
export function saveSnippets(list: Snippet[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {}
}

const WD = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const p2 = (n: number) => String(n).padStart(2, "0");

/** {datum} 14.12.2026, {wochentag} Montag, {uhrzeit} 14:05, {kw} KW 51 */
export function expand(text: string, now = new Date()): string {
  const t = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const kw = Math.ceil(((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  return text
    .replace(/\{datum\}/gi, `${p2(now.getDate())}.${p2(now.getMonth() + 1)}.${now.getFullYear()}`)
    .replace(/\{wochentag\}/gi, WD[now.getDay()] ?? "")
    .replace(/\{uhrzeit\}/gi, `${p2(now.getHours())}:${p2(now.getMinutes())}`)
    .replace(/\{kw\}/gi, `KW ${kw}`);
}

const para = (text: string): JSONContent => (text ? { type: "paragraph", content: [{ type: "text", text }] } : { type: "paragraph" });
const head = (level: number, text: string): JSONContent => ({ type: "heading", attrs: { level }, content: [{ type: "text", text }] });
const todo = (n: number): JSONContent => ({ type: "taskList", content: Array.from({ length: n }, () => ({ type: "taskItem", attrs: { checked: false }, content: [{ type: "paragraph" }] })) });

/** Text mit Zeilenumbrüchen als Absätze (eine Zeile bleibt Fließtext in der aktuellen Zeile) */
export function snippetContent(text: string, now = new Date()): JSONContent[] | string {
  const t = expand(text, now);
  return t.includes("\n") ? t.split("\n").map(para) : t;
}

/** Gerüst einer Tagesseite: Aufgaben und Notizen */
export function dailyContent(): JSONContent[] {
  return [head(2, "Aufgaben"), todo(3), head(2, "Notizen"), para("")];
}

export function materialTable(): JSONContent {
  const cell = (type: "tableHeader" | "tableCell", t = ""): JSONContent => ({ type, content: [para(t)] });
  const row = (type: "tableHeader" | "tableCell", cells: string[]): JSONContent => ({ type: "tableRow", content: cells.map((c) => cell(type, c)) });
  return { type: "table", content: [row("tableHeader", ["Menge", "Bezeichnung", "Maß / Werkstoff"]), row("tableCell", ["", "", ""]), row("tableCell", ["", "", ""]), row("tableCell", ["", "", ""])] };
}
