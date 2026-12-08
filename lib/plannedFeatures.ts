export type FeatureVersion =
  | "V0.2" | "V0.3" | "V0.4" | "V0.5" | "V0.6" | "V0.7" | "V0.8"
  | "V0.9" | "V0.10" | "V0.11" | "V0.12" | "V0.13" | "später";

export type Feature = { title: string; description: string; version: FeatureVersion };

const f = (title: string, description: string, version: FeatureVersion): Feature => ({
  title,
  description,
  version,
});

export const features = {
  // V0.2 App Core
  newPage: f("Neue Seite", "Eine neue, leere Seite im aktuellen Workspace anlegen.", "V0.2"),
  pageRename: f("Seite umbenennen", "Titel einer Seite direkt ändern, in der Seitenliste oder auf der Seite.", "V0.2"),
  pageDuplicate: f("Seite duplizieren", "Eine Seite samt Inhalt kopieren.", "V0.2"),
  pageFavorite: f("Favoriten", "Seiten anpinnen, damit sie in der Seitenleiste und in der Bibliothek ganz oben stehen.", "V0.2"),
  pageMove: f("Seite verschieben", "Eine Seite in einen anderen Workspace verschieben.", "V0.2"),
  pageDelete: f("Seite löschen", "Seite in den Papierkorb verschieben. Von dort lässt sie sich wiederherstellen.", "V0.2"),
  pageReorder: f("Seiten sortieren", "Die Reihenfolge der Seiten in der Seitenleiste per Drag & Drop ändern.", "V0.2"),
  workspaceSwitch: f("Workspace-Wechsler", "Zwischen getrennten Workspaces wechseln, zum Beispiel Schule und Privat.", "V0.2"),
  workspaceNew: f("Neuer Workspace", "Einen weiteren, getrennten Workspace anlegen.", "V0.2"),
  trashRestore: f("Wiederherstellen", "Eine gelöschte Seite aus dem Papierkorb zurückholen.", "V0.2"),
  trashEmpty: f("Papierkorb leeren", "Alle Seiten im Papierkorb endgültig entfernen.", "V0.2"),
  localData: f("Lokale Datenbank", "Alle Daten liegen in der Datenbank deines Geräts (IndexedDB) und bleiben dort, auch ohne Internet.", "V0.2"),
  autosave: f("Automatisch speichern", "Änderungen werden laufend gespeichert, ohne dass du etwas drücken musst.", "V0.2"),
  pwaInstall: f("App installieren", "Nodra als eigene App auf Startbildschirm oder Desktop installieren.", "V0.2"),

  // V0.3 Editor Core
  textStyle: f("Absatzstil", "Zwischen Absatz und Überschriften (H1 bis H3) wechseln.", "V0.3"),
  bold: f("Fett", "Markierten Text fett formatieren.", "V0.3"),
  italic: f("Kursiv", "Markierten Text kursiv formatieren.", "V0.3"),
  underline: f("Unterstrichen", "Markierten Text unterstreichen.", "V0.3"),
  strike: f("Durchgestrichen", "Markierten Text durchstreichen.", "V0.3"),
  highlight: f("Hervorhebung", "Textstellen farbig hervorheben.", "V0.3"),
  textColor: f("Textfarbe", "Die Farbe von markiertem Text ändern.", "V0.3"),
  inlineCode: f("Code im Text", "Kurze Codeschnipsel oder Fachbegriffe in Code-Schrift setzen.", "V0.3"),
  listBullet: f("Aufzählung", "Eine Liste mit Punkten anlegen.", "V0.3"),
  listNumber: f("Nummerierte Liste", "Eine Liste mit Nummern anlegen.", "V0.3"),
  listCheck: f("Checkliste", "Aufgaben mit Kästchen zum Abhaken in die Seite schreiben.", "V0.3"),
  insertLink: f("Link einfügen", "Einen externen Link oder einen Verweis auf eine andere Seite einfügen.", "V0.3"),
  insertImage: f("Bild einfügen", "Ein Bild in die Seite einfügen, per Auswahl oder Drag & Drop.", "V0.3"),
  insertFile: f("Datei anhängen", "PDFs oder andere Dateien an eine Seite anhängen.", "V0.3"),
  insertTable: f("Tabelle", "Tabellen direkt im Editor einfügen und bearbeiten.", "V0.3"),
  insertFormula: f("Formel", "Mathematische Formeln sauber gesetzt einfügen.", "V0.3"),
  insertQuote: f("Zitat", "Einen Textabschnitt als Zitat hervorheben.", "V0.3"),
  insertCallout: f("Callout", "Einen farbigen Hinweis- oder Infokasten einfügen.", "V0.3"),
  insertToggle: f("Toggle-Block", "Einen ein- und ausklappbaren Abschnitt einfügen, zum Beispiel für Lösungswege.", "V0.3"),
  insertDivider: f("Trennlinie", "Eine horizontale Linie zwischen Abschnitten einfügen.", "V0.3"),
  insertCodeBlock: f("Codeblock", "Einen Block mit Code und Syntaxfarben einfügen.", "V0.3"),
  undo: f("Rückgängig", "Die letzte Änderung im Text zurücknehmen.", "V0.3"),
  redo: f("Wiederholen", "Eine zurückgenommene Änderung im Text wiederherstellen.", "V0.3"),
  editorText: f("Text bearbeiten", "Hier schreibst du später direkt. Der Editor kommt mit Tiptap.", "V0.3"),
  wordCount: f("Wortzähler und Statusleiste", "Wortzähler und Speicherstatus am unteren Rand des Editors.", "V0.3"),
  spellcheck: f("Rechtschreibprüfung", "Rechtschreibfehler im Editor markieren lassen.", "V0.3"),
  markdownShortcuts: f("Markdown-Kürzel", "Mit Kürzeln wie # oder ** direkt formatieren, wie du es von Markdown kennst.", "V0.3"),

  // V0.4 Block-System
  blockHandle: f("Block-Griff", "Blöcke verschieben, in einen anderen Typ umwandeln, duplizieren oder löschen.", "V0.4"),
  slashMenu: f("Slash-Befehle", "Mit „/“ einen neuen Block einfügen: Überschrift, Liste, Bild, Tabelle, Freihand und mehr.", "V0.4"),

  // V0.5 Knowledge Core
  backlinks: f("Backlinks", "Zeigt automatisch, welche anderen Seiten auf diese Seite verweisen.", "V0.5"),
  tags: f("Tags", "Seiten mit #Tags versehen und danach filtern.", "V0.5"),
  internalLink: f("Interner Link", "Mit [[Seitenname]] direkt auf eine andere Seite verlinken.", "V0.5"),
  search: f("Suche", "Volltextsuche über Titel, Text, Tags und Blöcke.", "V0.5"),

  // V0.6 Offline
  offlineMode: f("Offline-Modus", "Die App funktioniert vollständig ohne Internetverbindung, die Anzeige zeigt den Status.", "V0.6"),

  // V0.7 Suche & Organisation
  commandPalette: f("Command Palette", "Mit Strg+K Seiten öffnen, neue anlegen oder Aktionen ausführen.", "V0.7"),
  searchFilter: f("Suchfilter und Sortierung", "Suchergebnisse nach Tag, Datum und Inhalt filtern und sortieren.", "V0.7"),
  librarySort: f("Sortieren", "Die Bibliothek nach Name, zuletzt geändert oder erstellt sortieren.", "V0.7"),
  libraryFilter: f("Filtern", "Die Bibliothek nach Tag und Inhalt filtern: Seiten, Freihand, Zeichnungen, Mindmaps.", "V0.7"),
  historyRestore: f("Seitenverlauf", "Frühere Versionen einer Seite ansehen und wiederherstellen.", "V0.7"),
  pageArchive: f("Archivieren", "Eine Seite ins Archiv legen: nicht gelöscht, aber aus dem Weg.", "V0.7"),
  archiveRestore: f("Aus dem Archiv holen", "Eine archivierte Seite wieder in die normale Liste legen.", "V0.7"),

  // V0.8 Freihand
  freehandBlock: f("Freihand-Fläche", "Eine Fläche in der Seite, auf der du mit Stift, Maus oder Finger zeichnest und schreibst.", "V0.8"),
  newFreehand: f("Neue Freihand-Seite", "Eine Seite anlegen, die mit einer Freihand-Fläche beginnt.", "V0.8"),
  insertFreehand: f("Freihand-Fläche einfügen", "Eine Freihand-Fläche an dieser Stelle der Seite einfügen.", "V0.8"),
  penTool: f("Stift", "Freihand schreiben und zeichnen.", "V0.8"),
  markerTool: f("Marker", "Mit einem breiten, halbtransparenten Stift markieren.", "V0.8"),
  eraserTool: f("Radierer", "Gezeichnete Striche entfernen.", "V0.8"),
  lassoTool: f("Auswahl (Lasso)", "Gezeichnetes umranden, verschieben oder löschen.", "V0.8"),
  penColor: f("Farbe", "Die Farbe von Stift und Marker wählen.", "V0.8"),
  penWidth: f("Strichstärke", "Die Dicke von Stift und Marker einstellen.", "V0.8"),
  shapes: f("Formen und Linien", "Linien, Pfeile, Rechtecke und Kreise sauber einfügen.", "V0.8"),
  canvasBackground: f("Flächen-Hintergrund", "Hintergrund der Freihand-Fläche wählen: leer, kariert, liniert oder Punkte.", "V0.8"),
  freehandUndo: f("Rückgängig und Wiederholen", "Striche zurücknehmen und wiederherstellen.", "V0.8"),

  // V0.9 Mindmaps
  mindmapBlock: f("Mindmap-Block", "Eine Mindmap, deren Knoten direkt auf andere Seiten verweisen können.", "V0.9"),
  newMindmap: f("Neue Mindmap", "Eine Seite anlegen, die mit einer Mindmap beginnt.", "V0.9"),
  insertMindmap: f("Mindmap einfügen", "Eine Mindmap an dieser Stelle der Seite einfügen.", "V0.9"),

  // V0.10 Technisches Zeichnen
  drawingBlock: f("Zeichnungs-Block", "Eine maßstabsgetreue technische Zeichnung direkt in einer Seite.", "V0.10"),
  newDrawing: f("Neue Zeichnung", "Eine Seite anlegen, die mit einem Zeichenblatt beginnt.", "V0.10"),
  insertDrawing: f("Zeichenblatt einfügen", "Ein Zeichenblatt an dieser Stelle der Seite einfügen.", "V0.10"),
  sheetFormat: f("Zeichenblatt und Schriftfeld", "Blattformat von A4 bis A0 mit Rand und normgerechtem Schriftfeld.", "V0.10"),
  drawScale: f("Maßstab", "Die Zeichnung in einem gewählten Maßstab anlegen, zum Beispiel 1:10.", "V0.10"),
  gridSnap: f("Raster, Fang und Ortho", "Raster, Fang auf Punkte und Ortho-Modus für präzises Zeichnen.", "V0.10"),
  lineTypes: f("Linienarten", "Linienarten nach DIN: Sichtkante, Maßlinie, verdeckte Kante, Mittellinie, Bruchlinie.", "V0.10"),
  geometry: f("Geometrie", "Linie, Rechteck, Kreis, Bogen, Parallele, Abrunden und Fase zeichnen.", "V0.10"),
  modify: f("Bearbeiten", "Trimmen, Spiegeln, Drehen und Kopieren von Zeichnungsteilen.", "V0.10"),
  dimensioning: f("Bemaßung", "Längen, Durchmesser, Radien und Winkel automatisch bemaßen.", "V0.10"),
  views: f("Ansichten", "Vorderansicht, Draufsicht und Seitenansicht zueinander ausrichten.", "V0.10"),
  sections: f("Schnitte und Schraffur", "Schnittdarstellungen mit Schraffur, auch Holz längs und quer.", "V0.10"),
  layers: f("Layer", "Linien, Maße und Hilfslinien einzeln ein- und ausblenden.", "V0.10"),
  drawingExport: f("Zeichnung exportieren", "Die Zeichnung als SVG, PNG oder maßstabsgetreues PDF exportieren.", "V0.10"),

  // V0.11 Export / Import
  exportPdf: f("Export als PDF", "Seite mit Titel, Inhaltsverzeichnis und Bildern als PDF exportieren.", "V0.11"),
  exportMarkdown: f("Export als Markdown", "Seite als Markdown-Datei exportieren.", "V0.11"),
  exportText: f("Export als Text oder HTML", "Seite als einfache Textdatei oder als HTML-Datei exportieren.", "V0.11"),
  importFiles: f("Import", "Text-, Markdown- oder HTML-Dateien als Seiten importieren.", "V0.11"),
  fullBackup: f("Alle Daten sichern", "Den ganzen Workspace als Datei sichern und wieder einspielen.", "V0.11"),

  // V0.12 Claude
  aiAsk: f("Claude fragen", "Text zusammenfassen, umformulieren, erklären oder Fragen dazu stellen.", "V0.12"),
  aiFlashcards: f("Lernkarten erstellen", "Aus einer Notiz automatisch Lernkarten generieren lassen.", "V0.12"),
  aiQuiz: f("Quiz erstellen", "Aus einer Notiz automatisch ein Quiz zur Prüfungsvorbereitung erstellen.", "V0.12"),
  aiTags: f("Tags vorschlagen", "Claude schlägt passende Tags und verwandte Seiten vor.", "V0.12"),
  aiMindmap: f("Notiz zu Mindmap", "Claude erstellt aus einer Notiz eine Mindmap.", "V0.12"),
  aiModel: f("Claude-Modell", "Wählen, welches Claude-Modell antwortet.", "V0.12"),
  aiKey: f("API-Schlüssel", "Deinen eigenen Claude-API-Schlüssel hinterlegen.", "V0.12"),
  aiScope: f("Was geht an Claude", "Festlegen, was Claude sehen darf: nur markierter Text, die Seite oder der Workspace.", "V0.12"),

  // V0.13 Appearance
  accentColor: f("Akzentfarbe", "Eine eigene Akzentfarbe für die ganze Oberfläche festlegen.", "V0.13"),
  uiDetail: f("UI-Feinheiten", "Rundungen, Schatten, Blur, Transparenz und Dichte der Oberfläche anpassen.", "V0.13"),
  animations: f("Animationen", "Die Animationsstufe von aus bis dynamisch einstellen.", "V0.13"),
  editorTypography: f("Editor-Typografie", "Schriftart, Größe, Zeilenhöhe und Textbreite im Editor anpassen.", "V0.13"),

  // später
  cloudSync: f("Cloud-Sync", "Notizen geräteübergreifend synchronisieren. Lokal bleibt immer die Grundlage.", "später"),
  share: f("Teilen", "Eine Seite als Link teilen oder für gemeinsames Bearbeiten freigeben.", "später"),
  handwritingToText: f("Handschrift in Text", "Handschrift automatisch in getippten Text umwandeln.", "später"),
} satisfies Record<string, Feature>;

export type FeatureKey = keyof typeof features;

export const versionLabel = (v: FeatureVersion) => (v === "später" ? "Später, nach V1.0" : `Kommt in ${v}`);

export const versionOrder: FeatureVersion[] = [
  "V0.2", "V0.3", "V0.4", "V0.5", "V0.6", "V0.7", "V0.8",
  "V0.9", "V0.10", "V0.11", "V0.12", "V0.13", "später",
];
