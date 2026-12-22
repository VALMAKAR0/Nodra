import {
  Heading1, Heading2, Heading3, Info, ImageIcon as Image, ListChecks, List, ListCollapse, ListOrdered, Minus, Network, Paperclip, PenLine,
  ALargeSmall, Pilcrow, Quote, Ruler, Sigma, SquareCode, Table, FileSymlink, CalendarDays, Clock, ClipboardList, TextCursorInput, ChevronDownSquare, type LucideIcon,
} from "lucide-react";
import type { Editor } from "@tiptap/react";
import { applyType, type TypeId } from "@/lib/blocks";
import { pickFiles } from "@/lib/pickFiles";
import { insertDrawing } from "@/components/editor/drawingNode";
import { insertFreehand } from "@/components/editor/freehandNode";
import { insertMindmap } from "@/components/editor/mindmapNode";
import type { FeatureKey } from "@/lib/plannedFeatures";
import { useEditorStore } from "@/store/editor";
import { useUi } from "@/store/ui";
import { isPhoneNow } from "@/lib/phoneView";
import { TABLE_TEMPLATES, insertTemplate } from "@/components/editor/tableExtras";
import { insertSideNote } from "@/components/editor/textExtras";
import { insertChoice } from "@/components/editor/choiceNode";
import { dailyContent, loadSnippets, materialTable, snippetContent } from "@/lib/snippets";

export type SlashItem = {
  id: string;
  title: string;
  hint: string;
  keywords: string;
  icon: LucideIcon;
  group: string;
  run?: (e: Editor) => void;
  feature?: FeatureKey;
  badge?: string;
  type?: TypeId;
  color?: string;
};

const text = (id: TypeId, title: string, hint: string, keywords: string, icon: LucideIcon, group = "Text"): SlashItem => ({
  id, title, hint, keywords, icon, group, type: id, run: (e) => applyType(e, id, false),
});

const callout = (type: string, title: string, color: string): SlashItem => ({
  id: "callout-" + type,
  title: "Callout: " + title,
  hint: "Hervorgehobener Kasten",
  keywords: "callout hinweis box kasten " + title.toLowerCase(),
  icon: Info,
  group: "Einfügen",
  color,
  run: (e) => e.chain().focus().wrapIn("callout", { type }).run(),
});

export const slashItems: SlashItem[] = [
  text("p", "Text", "Normaler Absatz", "text absatz paragraph", Pilcrow),
  text("h1", "Überschrift 1", "Große Überschrift", "überschrift ueberschrift heading titel h1", Heading1),
  text("h2", "Überschrift 2", "Mittlere Überschrift", "überschrift ueberschrift heading h2", Heading2),
  text("h3", "Überschrift 3", "Kleine Überschrift", "überschrift ueberschrift heading h3", Heading3),
  text("ul", "Aufzählung", "Liste mit Punkten", "liste aufzählung aufzaehlung punkte bullet", List, "Listen"),
  text("ol", "Nummerierte Liste", "Liste mit Zahlen", "liste nummeriert zahlen nummer", ListOrdered, "Listen"),
  text("todo", "Checkliste", "Aufgaben zum Abhaken", "checkliste todo aufgaben abhaken checkbox", ListChecks, "Listen"),
  text("quote", "Zitat", "Eingerückter Zitatblock", "zitat quote blockquote", Quote, "Einfügen"),
  text("code", "Codeblock", "Code in fester Schrift", "code codeblock programm", SquareCode, "Einfügen"),
  { id: "sidenote", title: "Side Note", hint: "Grau, klein, kursiv, zum Beispiel „Stand 2026“", keywords: "side note sidenote nebenbei stand klein grau kursiv hinweis fussnote", icon: ALargeSmall, group: "Text", run: (e) => void insertSideNote(e) },
  {
    id: "hr", title: "Trennlinie", hint: "Waagrechte Linie", keywords: "trennlinie linie strich divider hr", icon: Minus, group: "Einfügen",
    run: (e) => e.chain().focus().setHorizontalRule().run(),
  },
  {
    id: "table", title: "Tabelle", hint: "3 × 3 mit Kopfzeile", keywords: "tabelle table raster", icon: Table, group: "Einfügen",
    run: (e) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  },
  {
    id: "pagelink", title: "Link zu Seite", hint: "Andere Seite verlinken", keywords: "link verlinken seite verweis wiki", icon: FileSymlink, group: "Einfügen",
    run: (e) => e.chain().focus().insertContent("[[").run(),
  },
  { id: "choice", title: "Auswahlliste", hint: "Dropdown im Text, z. B. Status", keywords: "auswahl auswahlliste dropdown status chip wahl", icon: ChevronDownSquare, group: "Einfügen", run: (e) => insertChoice(e) },
  { id: "image", title: "Bild", hint: "Aus Galerie oder Kamera", keywords: "bild foto image kamera galerie", icon: Image, group: "Einfügen", run: (e) => pickFiles(e, "image") },
  { id: "file", title: "Datei", hint: "Datei anhängen", keywords: "datei anhang pdf file", icon: Paperclip, group: "Einfügen", run: (e) => pickFiles(e, "file") },
  {
    id: "formula", title: "Formel", hint: "Mathe in eigener Zeile", keywords: "formel mathe latex gleichung", icon: Sigma, group: "Einfügen",
    run: () => {
      useEditorStore.getState().setFormula({ pos: null, latex: "", block: true });
      useUi.getState().setDialog("formula");
    },
  },
  callout("info", "Info", "#2563eb"),
  callout("tip", "Tipp", "#16a34a"),
  callout("warn", "Achtung", "#d97706"),
  callout("danger", "Wichtig", "#dc2626"),
  {
    id: "toggle", title: "Toggle", hint: "Ein- und ausklappbar", keywords: "toggle aufklappen ausklappen details", icon: ListCollapse, group: "Einfügen",
    run: (e) => e.chain().focus().setDetails().run(),
  },
  { id: "freehand", title: "Freihand-Fläche", hint: "Mit Stift, Finger oder Maus zeichnen", keywords: "freihand stift zeichnen skizze handschrift", icon: PenLine, group: "Einfügen", run: (e) => insertFreehand(e) },
  { id: "mindmap", title: "Mindmap", hint: "Knoten mit Seiten verlinken", keywords: "mindmap karte knoten ideen", icon: Network, group: "Einfügen", run: (e) => insertMindmap(e) },
  ...TABLE_TEMPLATES.filter((t) => t.id !== "leer").map<SlashItem>((t) => ({
    id: "table-" + t.id, title: "Tabelle: " + t.title, hint: t.hint, keywords: "tabelle vorlage raster " + t.title.toLowerCase(), icon: Table, group: "Einfügen", run: (e) => insertTemplate(e, t.id),
  })),
  { id: "drawing", title: "Zeichenblatt", hint: "Technische Zeichnung mit Maßstab", keywords: "zeichnung zeichenblatt technisch cad bemaßung", icon: Ruler, group: "Einfügen", run: (e) => insertDrawing(e) },
];

/** Eingebaute und eigene Textbausteine, bei jedem Öffnen des Menüs frisch gelesen */
function snippetItems(): SlashItem[] {
  const built: SlashItem[] = [
    { id: "sn-datum", title: "Datum", hint: "Heutiges Datum, zum Beispiel Montag, 14.12.2026", keywords: "datum heute tag baustein", icon: CalendarDays, group: "Bausteine", run: (e) => e.chain().focus().insertContent(snippetContent("{wochentag}, {datum}") as string).run() },
    { id: "sn-uhrzeit", title: "Uhrzeit", hint: "Aktuelle Uhrzeit", keywords: "uhrzeit zeit jetzt baustein", icon: Clock, group: "Bausteine", run: (e) => e.chain().focus().insertContent(snippetContent("{uhrzeit}") as string).run() },
    { id: "sn-due-heute", title: "Fällig heute", hint: "@heute hinter eine Aufgabe setzen", keywords: "fällig faellig heute aufgabe frist termin baustein", icon: CalendarDays, group: "Bausteine", run: (e) => e.chain().focus().insertContent("@heute ").run() },
    { id: "sn-due-morgen", title: "Fällig morgen", hint: "@morgen hinter eine Aufgabe setzen", keywords: "fällig faellig morgen aufgabe frist termin baustein", icon: CalendarDays, group: "Bausteine", run: (e) => e.chain().focus().insertContent("@morgen ").run() },
    { id: "sn-due-datum", title: "Fällig am …", hint: "@ tippen, dann Tag (fr) oder Datum (15.12.)", keywords: "fällig faellig datum aufgabe frist termin wochentag baustein", icon: CalendarDays, group: "Bausteine", run: (e) => e.chain().focus().insertContent("@").run() },
    { id: "sn-tag", title: "Tagesvorlage", hint: "Aufgaben und Notizen für den Tag", keywords: "tagesvorlage tag aufgaben notizen heute baustein", icon: ClipboardList, group: "Bausteine", run: (e) => e.chain().focus().insertContent(dailyContent()).run() },
    { id: "sn-material", title: "Materialliste", hint: "Tabelle mit Menge, Bezeichnung und Maß", keywords: "material liste tabelle holz baustein", icon: Table, group: "Bausteine", run: (e) => e.chain().focus().insertContent(materialTable()).run() },
  ];
  const own = loadSnippets().filter((s) => s.name.trim() && s.text.trim()).map<SlashItem>((s) => ({
    id: "sn-own-" + s.id, title: s.name.trim(), hint: s.text.trim().replace(/\s+/g, " ").slice(0, 60), keywords: "baustein eigener textbaustein " + s.text.slice(0, 80), icon: TextCursorInput, group: "Bausteine",
    run: (e) => e.chain().focus().insertContent(snippetContent(s.text)).run(),
  }));
  return [...built, ...own];
}

const norm = (s: string) => s.toLowerCase().replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u").replace(/ß/g, "ss");

export function filterSlash(query: string): SlashItem[] {
  const q = norm(query.trim());
  const phone = typeof window !== "undefined" && isPhoneNow();
  const pool = [...slashItems, ...snippetItems()].filter((it) => !(phone && it.id === "drawing"));
  if (!q) return pool;
  const words = q.split(/\s+/);
  return pool
    .map((it) => {
      const title = norm(it.title);
      const hay = title + " " + norm(it.keywords);
      if (!words.every((w) => hay.includes(w))) return null;
      return { it, score: title.startsWith(words[0] ?? "") ? 0 : title.includes(words[0] ?? "") ? 1 : 2 };
    })
    .filter((x): x is { it: SlashItem; score: number } => !!x)
    .sort((a, b) => a.score - b.score)
    .map((x) => x.it);
}

export const typeItems = slashItems.filter((i) => i.type);
