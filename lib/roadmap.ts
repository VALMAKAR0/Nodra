/**
 * Roadmap für die Anzeige in der App (Einstellungen → Über).
 * Ausführlicher steht der Plan in docs/roadmap.md. Wer etwas ändert, ändert beides.
 */
export type RoadmapItem = { title: string; text: string };
export type RoadmapStep = {
  version: string;
  name: string;
  /** fertig = ausgeliefert, jetzt = in Arbeit, geplant = noch offen */
  state: "fertig" | "jetzt" | "geplant";
  items: RoadmapItem[];
};

const i = (title: string, text: string): RoadmapItem => ({ title, text });

export const roadmap: RoadmapStep[] = [
  {
    version: "V0.13",
    name: "Anpassung",
    state: "fertig",
    items: [
      i("Farbwelten und Akzente", "Elf Farbwelten, freie Akzentfarbe, Hintergrund, Glas, Rundungen."),
      i("Bewegung", "Animationsstufen, gleitende Umschalter, ohne Wippen."),
      i("Editor-Typografie", "Schriftart, Größe, Zeilenhöhe und Textbreite."),
      i("Zeichnen: Bedienung (0.13.11)", "Leistenposition oben, links oder rechts per Knopf, aufgeräumte Hinweisleiste mit Schrittanzeige, Blatt-Menü öffnet sauber nach oben."),
    ],
  },
  {
    version: "V0.14",
    name: "Fundament",
    state: "fertig",
    items: [
      i("Tests im Repository (erledigt, 0.13.12)", "Zwölf Prüfungen für Start, Einstellungen, Roadmap und Zeichnen laufen mit `npm run test:e2e` und bei jedem Push auf GitHub."),
      i("Tablet-Test", "Glas-Leistung, Stift und Touch auf dem echten Gerät prüfen. Liegt bei Markus und läuft nebenher."),
      i("Schneller Start (geprüft, 0.13.15)", "KI (6 MB) und PDF laden schon erst bei Gebrauch, der Start braucht etwa 2,5 MB Code. Weiteres Verschlanken lohnt erst, wenn Messungen am Tablet es zeigen."),
      i("Was ist neu (erledigt, 0.13.14)", "Nach einem Update zeigt Nodra die Neuerungen, auch unter Einstellungen → Über."),
      i("Rückmeldung: Fehler und Vorschläge (erledigt, 0.13.14)", "Ein Fenster für beides. Bei Vorschlägen optional: warum es praktisch wäre und was dafür nötig sein könnte. Geräteinfo und Protokoll sind vorher sichtbar und abwählbar. „Senden“ geht direkt zu uns (Supabase), „Kopieren“ und „Teilen“ bleiben bei dir. Noch offen: Status zurück an den Absender, Bild anhängen."),
      i("Vollständige Sicherung (erledigt, 0.13.14 und 0.13.15)", "Seitenverlauf ist in der Sicherung, die letzte Sicherung und der Speicher werden angezeigt. Nach 14 Tagen ohne Sicherung erinnert ein Hinweis oben (erledigt, 0.13.15)."),
      i("Absturz-Wiederherstellung (geprüft, 0.13.15)", "Texte und Zeichnungen werden laufend gespeichert und beim Verlassen oder Wegwischen der App sofort geschrieben; ein eigener Entwurfsspeicher ist nicht nötig."),
    ],
  },
  {
    version: "V0.15",
    name: "Stückliste und Zuschnitt",
    state: "fertig",
    items: [
      i("Stückliste als Reiter (erledigt, 0.14.0)", "Der Reiter „Liste“ neben den Zeichen-Menüs zeigt die Stückliste neben der Zeichnung: aus Positionsnummern und Verbindern füllen (nur lesend), von Hand ergänzen, als CSV laden, aufs Blatt legen. Teile ohne Positionsnummer werden aus den Werkstoff-Schraffuren gelesen (0.14.1)."),
      i("Zuschnittliste (erledigt, 0.14.2)", "Zweite Ansicht im Reiter „Liste“: Teile mit Länge, Breite, Dicke, Faser und Kanten, nach Werkstoff sortiert, mit Fläche je Werkstoff und CSV. Faser und Kanten kommen über die Positionsnummer aus der Schraffur."),
      i("Export (erledigt, 0.15.0)", "CSV für Stückliste, Zuschnitt und Kanten, PDF einzeln oder als Heft mit allen Listen und den Plattenplänen."),
      i("Werkstoff-Datenbank (erledigt, 0.15.0)", "Ansicht „Material“: Dichte und Plattenformat je Werkstoff (anpassbar, wird gemerkt), daraus Gewicht und Kosten."),
      i("Plattenverschnitt-Planer (erledigt, 0.15.0)", "Ansicht „Platten“: Teile werden auf Platten verteilt (Streifenverfahren, Faser beachtet), mit Skizze, Ausnutzung, Sägeschnitt und Rand. Ein Vorschlag, kein Optimum."),
      i("Kantenliste (erledigt, 0.15.0)", "Ansicht „Kanten“: Anleimer und ABS je Teil, in Metern gesamt, mit CSV."),
    ],
  },
  {
    version: "V0.16",
    name: "Berichtsheft und Tagesnotizen",
    state: "fertig",
    items: [
      i("Berichtsheft-Seite (erledigt, 0.16.0)", "Jeder Tag hat einen Eintrag: Datum, Tätigkeit, Stunden, Ort (Betrieb, Schule, überbetrieblich)."),
      i("Wochenansicht und Abgabe (erledigt, 0.16.0)", "Eine Woche besteht aus ihren Tagen und wird wöchentlich abgegeben. Status offen, fertig oder abgegeben; fehlende Tage sind markiert."),
      i("Erinnerungen (erledigt, 0.16.0)", "Hinweis oben ab 15 Uhr, wenn heute noch nichts steht, und wenn eine Woche nicht abgegeben ist. Als Banner in der App, ohne Benachrichtigung von außen."),
      i("Wochenbericht-Assistent (erledigt, 0.16.0)", "Aus den Stichworten der Tage formuliert die KI einen Entwurf, du bestätigst."),
      i("Export (erledigt, 0.16.0)", "Wochenblatt als PDF: Tage, Ort, Stunden, Tätigkeit, Wochenbericht, Unterschriftenzeilen."),
      i("Tagesnotizen und Aufgaben (erledigt, 0.16.3)", "„Heute“ öffnet oder legt die Tagesseite an (Ordner Tagesnotizen, mit Aufgaben und Notizen). Fälligkeit mit „@heute“, „@morgen“, „@fr“ oder „@15.12.“ im Text; alle Aufgaben stehen gesammelt auf der Startseite und lassen sich dort abhaken."),
    ],
  },
  {
    version: "V0.17",
    name: "Tabellen",
    state: "fertig",
    items: [
      i("Schöneres Aussehen (erledigt, 0.17.0)", "Kopfzeile, Zebra-Streifen, feine Linien, Rundungen und Abstände passend zur Farbwelt."),
      i("Zellen gestalten (erledigt, 0.17.0)", "Zellfarben, Ausrichtung, Spaltenbreite ziehen, Zeilen und Spalten verschieben."),
      i("Zahlen und Formeln (erledigt, 0.17.0)", "Zahlen rechtsbündig, Summe, Mittelwert, einfache Formeln."),
      i("Sortieren und Filtern (erledigt, 0.17.0)", "Nach Spalte sortieren, Zeilen ausblenden."),
      i("Tabellen-Vorlagen (erledigt, 0.17.0)", "Fertige Tabellen, etwa Zeitplan, Materialliste, Notenübersicht."),
      i("Am Handy lesbar (erledigt, 0.17.0)", "Breite Tabellen scrollen sauber, mit festgehaltener erster Spalte."),
    ],
  },
  {
    version: "V0.18",
    name: "Handy",
    state: "fertig",
    items: [
      i("Handy-Ansicht (erledigt, 0.18.0)", "Untere Leiste, größere Ziele, Daumen-Bedienung; Seiten und Notizen stehen im Mittelpunkt."),
      i("Schnellnotiz (erledigt, 0.18.0)", "Ein Knopf öffnet sofort die Tagesnotiz, zum Mitschreiben in Schule und Betrieb."),
      i("Mitschreib-Ansicht (erledigt, 0.18.0)", "Ruhiger Fokus-Modus mit großer Schrift, schnelle Überschriften und Listen."),
      i("Zeichnung nur ansehen (erledigt, 0.17.1)", "Am Handy bleibt alles sichtbar (Zeichnung, Stückliste, Material, Aufgabe), aber ohne Zeichenwerkzeuge, Menüs und Anklicken von Linien. Die App ist dort aufs Schreiben ausgelegt; Freihand bleibt möglich."),
      i("Android-Verknüpfungen (erledigt, 0.18.1)", "Langer Druck aufs Icon: Neue Notiz, Tagesnotiz. Teilen an Nodra aus anderen Apps."),
      i("Foto (erledigt, 0.18.0)", "Der Kamera-Knopf über der Tastatur legt ein Foto direkt in die Seite."),
      i("Sprachnotiz (erledigt, 0.18.1)", "Mikrofon-Knopf nimmt auf und legt die Aufnahme als Audiodatei mit Player in die Seite. Sprache-zu-Text bräuchte ein Android-Plugin."),
    ],
  },
  {
    version: "V1.0",
    name: "Sync und Vollversion",
    state: "fertig",
    items: [
      i("Anmeldung (erledigt, 1.0.0)", "E-Mail-Adresse und Code per Mail, kein Passwort nötig."),
      i("Ende-zu-Ende-Verschlüsselung (erledigt, 1.0.0)", "Passphrase und Wiederherstellungsschlüssel; der Server sieht nie Titel, Text oder Bilder."),
      i("Abgleich (erledigt, 1.0.0)", "Seiten, Ordner, Zeichnungen, Anhänge und Berichtsheft zwischen Handy, Tablet und Browser; Texte werden zusammengeführt."),
      i("Offline zuerst (erledigt, 1.0.0)", "Lokal bleibt die Grundlage, der Abgleich holt nach, sobald Netz da ist."),
      i("Bild ausfüllen (erledigt, 1.0.3)", "Auswählen, Marker, Formen, Haken und Kreuz, Textgröße; Bewegen und Zoomen neben dem Blatt, ohne dass ein Werkzeug auslöst."),
      i("Notizen als eigene Seitenart (erledigt, 1.0.4)", "Eigenes Icon, Titel aus der ersten Zeile, Bereich Notizen."),
      i("Zwei Seiten nebeneinander (erledigt, 1.0.5)", "Zweite Seite im eigenen Fenster neben der offenen, beide bearbeitbar, Breite verstellbar; ab 900 px Breite."),
      i("Zeichner: Abzweigung, Greifen, Spiegeln (erledigt, 1.0.6)", "Linie auf Linie teilt sie in zwei; Auswahl direkt verschieben und spiegeln ohne Werkzeugwechsel."),
      i("Zeichner: flüssig auch auf schwachen Geräten (erledigt, 1.0.7)", "Ziehen vieler Objekte ohne Hängen, keine Punkt-Reste an Endpunkten."),
      i("Zeichner und Schreiben überarbeitet (erledigt, 1.0.8)", "Linie einzeln, Parallele unter Zeichnen, Lasso wie Freihand, Eigenschaften mit Vorschau; Tab nur für die Cursorzeile, Strg+B nur fett."),
      i("Zeichner: Mitten, Teilen, Mehrfach (erledigt, 1.0.9)", "Mittelpunkte sichtbar, Rechteck von der Mitte, Linien in n Stücke teilen, Mehrfachauswahl-Schalter, Fanghinweise nicht unter dem Finger."),
      i("Zeichner: Lupe mit Fangpunkten (erledigt, 1.0.10)", "Enden, Mitten und Kreismitten in der Lupe, Zahlenanzeige mit fester Breite."),
      i("Notizen und Berichtsheft getrennt (erledigt, 1.0.11)", "Beides nur auf der Seite Notizen, nicht unter den normalen Seiten in Seitenleiste und Bibliothek."),
      i("Ausfüllen überarbeitet (erledigt, 1.0.12)", "Radierer, Marker, Halten macht gerade, Kurven für Linie und Pfeil, Haken und Kreuz neu, Drehen ohne Auswählen, Textstil mit feinem Zeilenabstand und Hilfslinie, Nur-Stift-Schalter."),
      i("Ausfüllen: Feinschliff (erledigt, 1.0.13)", "Weicherer Radierer in sechs Größen, echte Kurven mit mehreren Punkten, Textfelder beim Schreiben verschieben und drehen, Stift ohne ungewolltes Geradeziehen."),
      i("Ausfüllen: Stiftarten (erledigt, 1.0.14)", "Pinsel, Kalligrafie, Bleistift und Kreide, Druck nur beim Pinsel, Strichlinien bleiben gestrichelt, schönere Schriftauswahl."),
      i("Bilder: Kontextmenü (erledigt, 1.0.15)", "Halten auf ein Bild: kopieren mit oder ohne Ausgefülltes, ausschneiden, einfügen; Ausgefülltes bleibt bearbeitbar."),
      i("Ausfüllen: Textfeld und Bedienung (erledigt, 1.0.16)", "Textfeld ohne Umbruch in der Vorschau, Blatt verschieben ohne Nebenwirkung, Größe tippbar und in Einerschritten."),
      i("Ausfüllen: Abwählen neben dem Blatt (erledigt, 1.0.17)", "Antippen neben dem Blatt hebt die Auswahl auf und beendet die Eingabe."),
      i("Pfeile und sichtbarer Cursor (erledigt, 1.0.18)", "-> wird in Docs ein schöner Pfeil; im Textfeld beim Ausfüllen zeigt ein Cursor, wo man schreibt."),
      i("Mehr Pfeile, schlanker Cursor (erledigt, 1.0.19)", "In Docs: <-> ↔, L> ↳ und gestylte Linienpfeile; im Ausfüllen-Textfeld ein schmalerer Cursor und volle Textbreite."),
      i("Formel-Kurzschreibweise, Sprung in der Leiste (erledigt, 1.0.20)", "a/b wird ein Bruch, * ein Malpunkt, h\"k\" ein tiefes k; verdeckte Leistengruppen springen per Symbol am Rand."),
      i("Editor-Feinschliff (erledigt, 1.0.21)", "Tabellen mit Kopfspalte und einstellbaren Linien, Überschrift und Umschalt+Enter wie gewünscht, Lupe beim Markieren, Pfad mit Ordner oben."),
      i("Markier-Menü und Tabellen-Nachbesserung (erledigt, 1.0.22)", "Neues Menü mit Text/H1–H3, zuverlässiges Öffnen beim Markieren, Kopf-/Inhaltsausrichtung auch für vorhandene Tabellen, runde Punkte in Zellen."),
      i("Markier-Menü: ruhiger und mächtiger (erledigt, 1.0.23)", "Menü erst nach dem Loslassen, Teilmarkierung einer Überschrift zu Text, ausgebautes Markier-Menü (Block, Farben, Formel, Suchen)."),
      i("Freihand-Vollbild-Editor (erledigt, 1.0.24)", "Doppeltipp öffnet die Freihand-Fläche im Vollbild mit allen Stiften, Radierer, Formen, Text und wählbarem Papier."),
      i("Side Notes (erledigt, 1.0.25)", "Side Notes: grauer, kursiver, kleinerer Text als leise Randbemerkung, auch in Überschriften (Menü, Leiste, ((…)), /n, Slash)."),
      i("Sonnenlicht, Entzerr-Qualität, Linien-Fix (erledigt, 1.0.26)", "Sonnenlicht-Ansicht für draußen, schärferes Entzerren mit höherer Bildauflösung, Linien verbinden sich nach dem Verschieben wieder."),
      i("Profil, Login-Upgrade, Einleitung, Textfeld (erledigt, 1.0.27)", "Eigenes Profil mit Avatar und Anmeldung, Einleitung beim ersten Öffnen, ruhigeres Textfeld im Ausfüllen."),
      i("Google-Drive-Dateiweg (erledigt, 1.0.28)", "Word (.docx) und Google-ZIP importieren, Seiten als Word exportieren, Teilen direkt nach Drive."),
      i("Profil mit Banner, Einleitung mit Vorführungen (erledigt, 1.0.29)", "Profilbild und Banner aus der Galerie, persönlichere Einleitung mit animierten Vorschauen, Linien-Fix nach dem Verschieben von Rechtecken."),
      i("Unterbrechung im Panel, Feld mit allen Blättern (erledigt, 1.0.30)", "Unterbrechung per Größe auf dem Blatt, alle Blätter und die Aufgabe (Notizblätter, Fotos) nebeneinander auf einem Feld."),
      i("Direkt zeichnen im Feld, Symmetriezeichen, Bewegen nur Markiertes (erledigt, 1.0.31)", "Auf jedem Blatt im Feld direkt zeichnen; Unterbrechung auch mit „Länge behalten“; Symmetriezeichen an Mittellinien; Bewegen nimmt nur das Markierte mit (Schalter „Verbunden“ für Verbundenes); Duplizieren bewegt nur die Kopie."),
      i("Rechner für Werkstatt und Schule (erledigt, 1.0.35)", "Platte (Fläche, Gewicht, Kosten), Teilen mit Fugen, Gehrung, Rechtwinkligkeit, Pythagoras, Steigung, Treppe, Zuschnitt mit Sägefuge, Umrechnen und Notenschnitt; Eingaben bleiben gespeichert."),
      i("PDF importieren (erledigt, 1.0.34)", "PDF aus Nodra kommt als volle Zeichnung zurück und lässt sich weiterzeichnen, fremde Vektor-PDFs werden als Linien übernommen; auch als zusätzliches Blatt in eine offene Zeichnung."),
    ],
  },
  {
    version: "V1.1",
    name: "3D-Umgebung",
    state: "jetzt",
    items: [
      i("3D-Ansicht", "Teile der Zeichnung als Körper zeigen (aus Schraffur, Werkstoff und Dicke), drehen, zoomen, verschieben."),
      i("Zusammenbau", "Teile an Fugen zusammensetzen, auseinanderziehen (Explosion), Schnittebene durchs Möbel."),
      i("Oberflächen", "Holzart und Beschichtung als Material, Licht und Schatten."),
      i("Export", "Bild und 3D-Datei zum Teilen."),
    ],
  },
  {
    version: "V1.2",
    name: "3D-Bau",
    state: "geplant",
    items: [
      i("Korpus-Assistent", "Breite, Höhe, Tiefe und Plattenstärke eingeben: Zeichnung, 3D, Stückliste und Zuschnitt entstehen zusammen."),
      i("Verbindungs-Assistent", "Zinken, Zapfen, Dübel und Schlitz aus Parametern erzeugen."),
      i("Zeichnungs-Prüfer (erledigt, 1.0.35)", "Reiter „Prüfen“ in der Liste: fehlende Maße, leeres Schriftfeld, Maßketten, doppelte und winzige Linien, Teile ohne Maß oder Nummer. Ändert nichts, „Zeigen“ springt zur Stelle."),
    ],
  },
  {
    version: "V1.3",
    name: "Schule und Lernen",
    state: "geplant",
    items: [
      i("Lernkarten mit Wiederholplan", "Die KI-Karten kommen in sinnvollen Abständen wieder."),
      i("Quiz und Prüfungs-Countdown (Countdown erledigt, 1.0.36)", "Termine mit Countdown stehen auf der Startseite. Offen: Fragen aus eigenen Notizen, Lernplan rückwärts vom Prüfungstermin."),
      i("Vorlagen", "Lernzettel, Projektplanung, Zeichnungsblatt."),
      i("Notenrechner (erledigt, 1.0.35), Stundenplan, Glossar", "Kleine Werkzeuge für den Schulalltag. Der Notenschnitt steckt im neuen Rechner."),
      i("Text aus Fotos", "Tafel oder Skript fotografieren und als Text einfügen."),
    ],
  },
  {
    version: "V1.4",
    name: "Stift und PDF",
    state: "geplant",
    items: [
      i("PDF annotieren (erledigt, 1.0.36)", "Importieren → „PDF zum Beschriften“: jede Seite wird ein Bild, darauf schreiben und zeichnen mit „Ausfüllen“."),
      i("Handschrift in Text", "Handschrift in getippten Text umwandeln."),
      i("Stift-Kürzel", "Doppeltipp wechselt Werkzeug oder Radierer."),
    ],
  },
  {
    version: "V1.5",
    name: "Anpassen und Organisation",
    state: "geplant",
    items: [
      i("Eigene Kürzel", "Tasten und Stift-Aktionen frei belegen."),
      i("Eigene Schrift und Farbwelt", "Schriftart per Datei, Farbwelt selbst bauen."),
      i("Startseite mit Schnellstart (erledigt, 1.0.35)", "Gruß, Schnellstart-Kacheln und „Weitermachen“ mit der zuletzt bearbeiteten Seite; Aufgaben und Zuletzt-Liste darunter."),
      i("Android-Widgets", "Startbildschirm-Widgets: heutige Notiz, Aufgaben und Schnellstart für neue Seite oder Zeichnung."),
      i("Benachrichtigungen", "Erinnerungen an Aufgaben und Berichtsheft auch außerhalb der App, einzeln einstellbar."),
      i("Direkte Google-Drive-Anbindung", "Seiten ohne Umweg über Dateien aus Drive holen und dorthin sichern (braucht Google-Anmeldung per OAuth)."),
      i("Wissens-Graph (erledigt, 1.0.37)", "Karte der Seiten mit Verweisen und Tags, ziehen, zoomen, antippen öffnet."),
      i("Bereiche und neue Startseite (erledigt, 1.0.38)", "Ordner in Bereichen, neue Startseite, lange halten zum Auswählen, fließende Übergänge und aufgeräumte Einstellungen mit bewegten Vorschauen."),
      i("Smart-Ordner", "Gespeicherte Suchen, Tag-Hierarchie."),
      i("Zeichnen: Zeitraffer (erledigt, 1.0.36)", "Blattmenü → „Zeitraffer abspielen“: die Zeichnung baut sich Objekt für Objekt auf, mit Regler und Geschwindigkeit."),
    ],
  },
  {
    version: "V1.6",
    name: "Sync und Sicherheit",
    state: "geplant",
    items: [
      i("Cloud-Sync", "Mehrere Geräte, Ende-zu-Ende-verschlüsselt, lokal bleibt die Grundlage."),
      i("Auto-Backup", "Automatische Sicherung in einen Ordner oder in die Cloud."),
      i("App-Sperre", "PIN oder Fingerabdruck, einzelne Seiten verschlüsseln."),
      i("Teilen", "Seiten als Link teilen, später gemeinsam bearbeiten."),
    ],
  },
];
