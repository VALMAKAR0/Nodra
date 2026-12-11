import type { JSONContent } from "@tiptap/react";
import { matHatch, panelFrame, type Mat } from "@/lib/draw/material";
import { eid, newBook, type Book, type Ent, type LineType, type P } from "@/lib/draw/types";

type M = { type: string; attrs?: Record<string, unknown> };
const t = (text: string, marks?: M[]): JSONContent => ({ type: "text", text, ...(marks ? { marks } : {}) });
const b = (text: string) => t(text, [{ type: "bold" }]);
const code = (text: string) => t(text, [{ type: "code" }]);
const p = (...c: JSONContent[]): JSONContent => (c.length ? { type: "paragraph", content: c } : { type: "paragraph" });
const h = (level: number, text: string): JSONContent => ({ type: "heading", attrs: { level }, content: [t(text)] });
const li = (...c: JSONContent[]): JSONContent => ({ type: "listItem", content: [p(...c)] });
const ul = (...items: JSONContent[]): JSONContent => ({ type: "bulletList", content: items });
const task = (done: boolean, ...c: JSONContent[]): JSONContent => ({ type: "taskItem", attrs: { checked: done }, content: [p(...c)] });
const callout = (kind: "info" | "tip" | "warn" | "important", ...c: JSONContent[]): JSONContent => ({ type: "callout", attrs: { type: kind }, content: [p(...c)] });
const toggle = (title: string, ...body: JSONContent[]): JSONContent => ({
  type: "details",
  attrs: { open: false },
  content: [{ type: "detailsSummary", content: [t(title)] }, { type: "detailsContent", content: body }],
});
const link = (id: string, title: string): JSONContent => ({ type: "pageLink", attrs: { id, title } });
const cell = (type: "tableHeader" | "tableCell", text: string): JSONContent => ({ type, content: [p(t(text))] });
const row = (type: "tableHeader" | "tableCell", ...texts: string[]): JSONContent => ({ type: "tableRow", content: texts.map((x) => cell(type, x)) });

export type DemoIds = { start: string; notes: string; drawing: string };

export const DEMO_TITLES = { start: "Willkommen in Nodra", notes: "Lernzettel: Holzverbindungen", drawing: "Beispiel: Korpus" };

export function startDoc(ids: DemoIds): JSONContent {
  return {
    type: "doc",
    content: [
      p(t("Schön, dass du da bist. Diese Seite zeigt in fünf Minuten, was Nodra kann. Alles hier ist echt: tippe hinein, ändere etwas oder lösche die Seite, wenn du sie nicht mehr brauchst.")),
      callout("tip", b("Schnellstart: "), t("Tippe „/“ am Zeilenanfang. Es öffnet sich eine Liste mit allen Blöcken: Überschriften, Listen, Tabelle, Bild, Formel, Zeichenblatt und mehr.")),
      h(2, "Schreiben"),
      p(t("Über der Seite liegt die Leiste „Schreiben“ mit Formaten wie "), b("fett"), t(", "), t("kursiv", [{ type: "italic" }]), t(", "), t("markiert", [{ type: "highlight" }]), t(" und "), code("Code"), t(". Markdown-Kürzel gehen auch: "), code("# "), t(" für eine Überschrift, "), code("- "), t(" für eine Liste, "), code("[ ] "), t(" für eine Checkliste.")),
      p(t("Links neben jedem Block sitzt ein Griff. Antippen öffnet ein Menü zum Umwandeln, Verschieben, Duplizieren und Löschen, Ziehen verschiebt den Block.")),
      h(2, "Probier’s aus"),
      {
        type: "taskList",
        content: [
          task(true, t("Nodra öffnen")),
          task(false, t("Diesen Punkt abhaken")),
          task(false, t("Mit „/“ eine Tabelle einfügen")),
          task(false, t("Den Lernzettel öffnen: "), link(ids.notes, DEMO_TITLES.notes)),
          task(false, t("Die Beispiel-Zeichnung ansehen: "), link(ids.drawing, DEMO_TITLES.drawing)),
        ],
      },
      h(2, "Verknüpfen und ordnen"),
      ul(
        li(b("Links: "), t("Tippe "), code("[["), t(" und wähle eine Seite. Unter jeder Seite steht „Verlinkt von“, so findest du zurück.")),
        li(b("Tags: "), t("Schreib ein Wort mit Raute in den Text, zum Beispiel #beispiel, oder nutze „+ Tag“ unter dem Titel. In der Seitenleiste filterst du danach.")),
        li(b("Ordner: "), t("Diese Seiten liegen im Ordner „Willkommen“. Neue Ordner legst du mit dem Ordner-Symbol in der Seitenleiste an, Seiten ziehst du einfach hinein.")),
        li(b("Suchen: "), t("Strg+K oder die Lupe durchsucht Titel, Text und Tags.")),
      ),
      h(2, "Zeichnen"),
      p(t("Technische Zeichnungen nach DIN 919 entstehen entweder als eigene Seite („Neu“ → „Zeichnung“) oder als Zeichenblatt mitten im Text („/zeichnung“). Mit Maßstab, Fang, Bemaßung, Schnitten, Werkstoffen, Verbindungsmitteln und Stückliste.")),
      callout("tip", b("Einführung Zeichnen: "), t("Im Zeichner oben das Fragezeichen → „Einführung starten“. In 13 Schritten: Blatt, Fang und Spurpunkte (grüne Kreuze), Auswahl, Werkstoff, Verbinder, Bemaßen, Layer und die DIN-Übersicht.")),
      h(2, "Freihand und Mindmaps"),
      p(t("Oben auf „Freihand“ umschalten und mit Stift oder Finger direkt auf der Seite zeichnen, oder mit „/freihand“ eine Fläche einfügen. Marker, Radierer, Lasso, Formen und karierter Hintergrund sind dabei. Mindmaps kommen mit „/mindmap“, Knoten lassen sich mit Seiten verlinken.")),
      callout("tip", b("Einführung Freihand: "), t("Im Modus Freihand ganz rechts „Einführung“: Werkzeuge, Formen, Finger und Handballen in 7 Schritten.")),
      h(2, "Gut zu wissen"),
      toggle("Wo liegen meine Daten?", p(t("Nur auf diesem Gerät, im Speicher der App. Nichts geht ins Internet. In den Einstellungen unter „Daten & Sync“ siehst du, wie viel Platz belegt ist."))),
      toggle("Kann ich die Seite wie Papier sehen?", p(t("Ja: Seitenmenü (⋯ oben rechts) → „Weißes Blatt an“, oder dauerhaft in den Einstellungen unter Erscheinung."))),
      toggle("Kann ich einen älteren Stand zurückholen?", p(t("Ja: Seitenmenü (⋯ oben rechts) → „Verlauf“. Alle 10 Minuten wird ein Stand gesichert, „Stand jetzt sichern“ legt sofort einen an."))),
      toggle("Wie bekomme ich Updates?", p(t("In der Android-App erscheint beim Start oben ein Hinweis, wenn es eine neue Version gibt. Antippen zeigt, was neu ist, und installiert sie. Deine Seiten bleiben erhalten."))),
      callout("info", t("Diese Seiten kannst du jederzeit löschen. Neu anlegen geht in den Einstellungen unter „Über“.")),
      p(),
    ],
  };
}

export function notesDoc(ids: DemoIds): JSONContent {
  return {
    type: "doc",
    content: [
      p(t("Ein Beispiel, wie ein Lernzettel für die Berufsschule aussehen kann. #holzverbindungen #lernfeld")),
      h(2, "Wichtige Verbindungen"),
      ul(
        li(b("Zinkenverbindung"), t(" für Schubkästen und Kisten, sehr fest, sichtbar")),
        li(b("Schlitz und Zapfen"), t(" für Rahmen und Türen")),
        li(b("Runddübel"), t(" nach DIN 68150 für Plattenverbindungen, z. B. Ø 8 × 40")),
        li(b("Flachdübel"), t(" Gr. 0, 10, 20 zum Ausrichten von Platten")),
      ),
      h(2, "Vergleich"),
      {
        type: "table",
        content: [
          row("tableHeader", "Verbindung", "Einsatz", "Festigkeit"),
          row("tableCell", "Zinken", "Schubkasten", "hoch"),
          row("tableCell", "Zapfen", "Rahmen", "hoch"),
          row("tableCell", "Dübel", "Korpus", "mittel"),
        ],
      },
      h(2, "Holzfeuchte"),
      p(t("Die Holzfeuchte bezieht sich auf die Darrmasse, also das völlig trockene Holz:")),
      { type: "blockMath", attrs: { latex: "u = \\frac{m_u - m_0}{m_0} \\cdot 100\\,\\%" } },
      p(t("Für Möbel im beheizten Raum sind etwa "), { type: "inlineMath", attrs: { latex: "8 \\pm 2\\,\\%" } }, t(" üblich.")),
      callout("warn", b("Prüfungstipp: "), t("Bei Korpusverbindungen immer Lage und Anzahl der Dübel bemaßen, siehe "), link(ids.drawing, DEMO_TITLES.drawing), t(".")),
      h(2, "Zum Lernen"),
      {
        type: "taskList",
        content: [task(true, t("Zinkenarten nachschlagen")), task(false, t("Zeichnung zur Zinkung anfertigen")), task(false, t("Abfrage üben"))],
      },
      { type: "blockquote", content: [p(t("Eine gute Verbindung sieht man später nicht, man merkt sie nur daran, dass nichts wackelt."))] },
      p(t("Zurück zu "), link(ids.start, DEMO_TITLES.start), t(".")),
    ],
  };
}

// Kleiner Text-Auszug für Suche und Vorschau, ohne Editor
export function plainText(doc: JSONContent): string {
  const out: string[] = [];
  const walk = (n: JSONContent) => {
    if (n.type === "text") out.push(n.text ?? "");
    else if (n.type === "pageLink") out.push(String(n.attrs?.title ?? ""));
    for (const c of n.content ?? []) walk(c);
    if (n.type && /paragraph|heading|listItem|taskItem|tableCell|tableHeader|detailsSummary/.test(n.type)) out.push("\n");
  };
  walk(doc);
  return out.join("").replace(/[ \t]+/g, " ").replace(/\n{2,}/g, "\n").trim();
}

export function linksIn(doc: JSONContent): string[] {
  const out = new Set<string>();
  const walk = (n: JSONContent) => {
    if (n.type === "pageLink" && n.attrs?.id) out.add(String(n.attrs.id));
    for (const c of n.content ?? []) walk(c);
  };
  walk(doc);
  return [...out];
}

// Beispiel-Zeichnung: Korpus 600 × 720 × 560, M 1:5 auf A3, Vorderansicht und Schnitt A–A
export function demoBook(): Book {
  const book = newBook({ format: "A3", orient: "quer", scale: [1, 5] });
  const sh = book.sheets[0]!;
  const sp = sh.sheet.style.hatchSp;
  const ents: Ent[] = [];
  const line = (a: P, b2: P, lt: LineType = "breit") => ents.push({ id: eid(), t: "line", a, b: b2, lt });
  const rect = (x0: number, y0: number, x1: number, y1: number, lt: LineType = "breit") => {
    line([x0, y0], [x1, y0], lt);
    line([x1, y0], [x1, y1], lt);
    line([x1, y1], [x0, y1], lt);
    line([x0, y1], [x0, y0], lt);
  };
  const hatch = (x0: number, y0: number, x1: number, y1: number, mat: Mat) => {
    const loops: P[][] = [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]];
    ents.push({ id: eid(), t: "hatch", loops, ...matHatch(mat, panelFrame(loops), 0.2, sp), mat, seed: [(x0 + x1) / 2, (y0 + y1) / 2] });
  };
  const dim = (dir: "h" | "v", a: P, b2: P, o: P) => ents.push({ id: eid(), t: "dim", k: dir, a, b: b2, o });

  // Vorderansicht
  const X = 200;
  const Y = 450;
  rect(X, Y, X + 600, Y + 720);
  line([X + 19, Y + 19], [X + 19, Y + 701]);
  line([X + 581, Y + 19], [X + 581, Y + 701]);
  line([X + 19, Y + 19], [X + 581, Y + 19]);
  line([X + 19, Y + 701], [X + 581, Y + 701]);
  line([X + 19, Y + 341], [X + 581, Y + 341]);
  line([X + 19, Y + 360], [X + 581, Y + 360]);
  dim("h", [X, Y], [X + 600, Y], [X + 300, Y - 50]);
  dim("v", [X, Y], [X, Y + 720], [X - 50, Y + 360]);
  dim("v", [X + 600, Y + 19], [X + 600, Y + 341], [X + 650, Y + 180]);
  ents.push({ id: eid(), t: "sect", a: [X + 150, Y + 770], b: [X + 150, Y - 110], lab: "A", side: -1 });
  ents.push({ id: eid(), t: "text", p: [X + 340, Y + 860], s: "Vorderansicht", h: 5, rot: 0, al: "c" });

  // Schnitt A–A (Blick von rechts nach links, Vorderkante links)
  const S = 1150;
  const D = 557;
  const P2: Mat = { kind: "platte", code: "P2", thick: 19, coat: { t: "mfb", side: 3 } };
  rect(S, Y, S + D, Y + 720);
  rect(S, Y, S + D, Y + 19);
  rect(S, Y + 701, S + D, Y + 720);
  rect(S + 20, Y + 341, S + D, Y + 360);
  rect(S + D, Y, S + 560, Y + 720);
  hatch(S, Y + 701, S + D, Y + 720, P2);
  hatch(S, Y, S + D, Y + 19, { ...P2, label: "aus" });
  hatch(S + 20, Y + 341, S + D, Y + 360, { ...P2, label: "aus" });
  hatch(S + D, Y, S + 560, Y + 720, { kind: "platte", code: "HDF", thick: 3 });
  dim("h", [S, Y], [S + 560, Y], [S + 280, Y - 50]);
  dim("v", [S + 560, Y], [S + 560, Y + 720], [S + 620, Y + 360]);
  ents.push({ id: eid(), t: "text", p: [S + 280, Y + 860], s: "Schnitt A–A", h: 5, rot: 0, al: "c" });

  // Positionen
  ents.push({ id: eid(), t: "pos", a: [X + 9, Y + 520], b: [X - 120, Y + 640], n: 1 });
  ents.push({ id: eid(), t: "pos", a: [S + 300, Y + 710], b: [S + 500, Y + 880], n: 2 });
  ents.push({ id: eid(), t: "pos", a: [S + 300, Y + 350], b: [S - 100, Y + 520], n: 3 });
  ents.push({ id: eid(), t: "pos", a: [S + 558.5, Y + 200], b: [S + 760, Y + 200], n: 4 });

  ents.push({
    id: eid(),
    t: "bom",
    p: [1050, 155],
    rows: [
      ["4", "1", "Rückwand", "HDF", "720 × 600 × 3"],
      ["3", "1", "Fachboden", "MFB P2", "562 × 537 × 19"],
      ["2", "2", "Deckel, Boden", "MFB P2", "562 × 557 × 19"],
      ["1", "2", "Seite", "MFB P2", "720 × 557 × 19"],
    ],
  });

  sh.ents = ents;
  sh.sheet.fields = { ...sh.sheet.fields, title: "Korpus Beistellschrank", material: "MFB P2 19, HDF 3", number: "NOD-001", name: "Nodra", sheet: "1/1" };
  book.task = {
    text: "Aufgabe (Beispiel): Zeichne den Korpus eines Beistellschranks 600 × 720 × 560 mm im Maßstab 1:5. Seiten und Deckel/Boden aus melaminbeschichteter Spanplatte P2 19 mm, Rückwand HDF 3 mm hinten aufgesetzt, ein Fachboden 20 mm zurückgesetzt. Darzustellen: Vorderansicht, Schnitt A–A, Stückliste.",
    images: [],
  };
  return book;
}
