import type { JSONContent } from "@tiptap/react";

const t = (text: string, marks?: { type: string }[]): JSONContent => ({ type: "text", text, ...(marks ? { marks } : {}) });
const p = (...c: JSONContent[]): JSONContent => ({ type: "paragraph", content: c });
const li = (...c: JSONContent[]): JSONContent => ({ type: "listItem", content: [p(...c)] });
const cell = (type: "tableHeader" | "tableCell", text: string): JSONContent => ({ type, content: [p(t(text))] });
const row = (type: "tableHeader" | "tableCell", ...texts: string[]): JSONContent => ({
  type: "tableRow",
  content: texts.map((x) => cell(type, x)),
});

export const welcomeDoc: JSONContent = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 1 }, content: [t("Verbindungen im Möbelbau")] },
    p(t("Eine Beispielseite, damit du den Editor gleich ausprobieren kannst. Tippe irgendwo hinein, ändere etwas oder lösche alles."), t(" Alles wird sofort gespeichert.", [{ type: "bold" }])),
    { type: "callout", attrs: { type: "tip" }, content: [p(t("Tipp: ", [{ type: "bold" }]), t("Tippe „/“ für neue Blöcke. Mit dem Griff links neben einem Block verschiebst, kopierst oder wandelst du ihn um."))] },
    { type: "heading", attrs: { level: 2 }, content: [t("Wichtige Verbindungen")] },
    { type: "bulletList", content: [
      li(t("Zinkenverbindung", [{ type: "bold" }]), t(" für Schubkästen und Kisten")),
      li(t("Schlitz und Zapfen", [{ type: "bold" }]), t(" für Rahmen und Türen")),
      li(t("Runddübel", [{ type: "bold" }]), t(" für schnelle Plattenverbindungen")),
    ] },
    { type: "heading", attrs: { level: 2 }, content: [t("Vergleich")] },
    { type: "table", content: [
      row("tableHeader", "Verbindung", "Einsatz", "Festigkeit"),
      row("tableCell", "Zinken", "Schubkasten", "hoch"),
      row("tableCell", "Zapfen", "Rahmen", "hoch"),
      row("tableCell", "Dübel", "Korpus", "mittel"),
    ] },
    p(),
    { type: "heading", attrs: { level: 2 }, content: [t("Zum Lernen")] },
    { type: "taskList", content: [
      { type: "taskItem", attrs: { checked: true }, content: [p(t("Zinkenarten nachschlagen"))] },
      { type: "taskItem", attrs: { checked: false }, content: [p(t("Zeichnung zur Zinkung anfertigen"))] },
      { type: "taskItem", attrs: { checked: false }, content: [p(t("Abfrage für die Berufsschule üben"))] },
    ] },
    { type: "blockquote", content: [p(t("Eine gute Verbindung sieht man später nicht, man merkt sie nur daran, dass nichts wackelt."))] },
  ],
};
