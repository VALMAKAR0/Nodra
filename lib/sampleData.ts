export type PageKind = "text" | "freehand" | "drawing" | "mindmap" | "empty";

export type SamplePage = {
  id: string;
  title: string;
  kind: PageKind;
  tags: string[];
  updated: string;
  favorite: boolean;
};

export const pages: SamplePage[] = [
  { id: "p1", title: "Willkommen bei Nodra", kind: "text", tags: ["Beispiel"], updated: "Heute, 12:40", favorite: true },
  { id: "p2", title: "Zinkenverbindung", kind: "drawing", tags: ["Schule", "Zeichnen"], updated: "Heute, 09:15", favorite: true },
  { id: "p3", title: "Lernzettel Statik", kind: "text", tags: ["Schule"], updated: "Gestern", favorite: false },
  { id: "p4", title: "Skizze Regal", kind: "freehand", tags: ["Projekt", "Idee"], updated: "Gestern", favorite: false },
  { id: "p5", title: "Möbelbau Ideenkarte", kind: "mindmap", tags: ["Idee"], updated: "Mo, 01.12.", favorite: false },
  { id: "p6", title: "Schrank 1:10", kind: "drawing", tags: ["Projekt", "Zeichnen"], updated: "Fr, 28.11.", favorite: false },
  { id: "p7", title: "Leere Seite", kind: "empty", tags: [], updated: "Fr, 28.11.", favorite: false },
];

export const trashed: SamplePage[] = [
  { id: "t1", title: "Altes Konzept", kind: "text", tags: ["Projekt"], updated: "Gelöscht am 02.12.", favorite: false },
  { id: "t2", title: "Notiz ohne Titel", kind: "text", tags: [], updated: "Gelöscht am 30.11.", favorite: false },
];

export const tagList = ["Schule", "Tischlerei", "Projekt", "Idee", "Zeichnen", "Beispiel"];

export const workspaces = [
  { id: "w1", name: "Mein Workspace" },
  { id: "w2", name: "Schule" },
];

export const history = [
  { when: "Heute, 12:40", what: "Aktuelle Version" },
  { when: "Heute, 11:02", what: "Abschnitt „Verbindungen“ ergänzt" },
  { when: "Gestern, 17:30", what: "Zeichnung eingefügt" },
  { when: "Mo, 01.12.", what: "Seite angelegt" },
];

export const backlinksSample = ["Lernzettel Statik", "Möbelbau Ideenkarte"];
