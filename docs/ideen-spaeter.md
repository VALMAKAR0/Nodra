# Knowledge Workspace — Ideen für später (nach V1.0)

Reine Ideensammlung, nicht Teil des Arbeitsplans. V0.1–V1.0 (siehe `knowledge-workspace-plan.md`) bleiben unverändert — nichts hier verschiebt oder dupliziert etwas daraus. Gruppiert in Entwicklungsbereiche: Productivity → Documents → Capture → Learning → Automation → Collaboration → Platform.

Leitgedanke: Features sollten kombinierbar sein, nicht nur nebeneinander existieren.
- PDF importieren → OCR → Seite erstellen → Tags vorschlagen → verlinken → Lernkarten → Tasks → im Kalender verteilen.
- Audio aufnehmen → transkribieren → Claude fasst zusammen → Meeting-Seite → Aufgaben extrahieren → Teilnehmer verlinken.
- Website clippen → Claude fasst zusammen → verwandte Seiten finden → verlinken → als Lernmaterial markieren.

---

## Nodra für die Werkstatt (Ideen vom 14.12.2026, Markus' Richtung bestätigt)
Reihenfolge-Vorschlag: Stückliste → Vorlagen und Daily Notes → PDF annotieren → Rest. Cloud-Sync als eigenes großes Paket, wenn die App im Alltag trägt. Alles, was ins Zeichnen greift, nur lesend und erst nach Rückfrage (Zeichnen-Logik, DIN und Optik bleiben unangetastet).

**Zeichnen und Werkstatt**
- Stückliste und Zuschnittliste automatisch aus der Zeichnung (Teil, Maße, Werkstoff, Anzahl), Export PDF/CSV.
- Materialoptimierung: Plattenverschnitt-Planer (zum Beispiel 2800 × 2070), Teile auf Platten verteilen.
- Eigene Bauteil-Bibliothek: Verbindungen, Beschläge, Standardteile selbst speichern und per Tipp einfügen.
- Maßtoleranzen und Passungen an Maßen.
- Foto als Hintergrund unter der Zeichnung (Nachzeichnen, Abgleichen).
- Zeichenblatt-Vorlagen mit vorbelegtem Schriftfeld (Name, Klasse/Firma), dazu Projekt-Ordner (Zeichnung, Liste, Fotos, Notizen gebündelt).
- Werkstoff-Datenbank (Dichte, Plattenmaße): Gewicht und Kosten je Teil, Holzliste.
- Rechner in der App: Zuschnitt, Winkel, Verschnitt, m² und m³, Umrechnungen.
- Haptik beim Einrasten (leichtes Vibrieren am Tablet), Stiftdruck für Strichstärke.

**Schreiben und Lernen**
- Lernkarten mit Wiederholplan (Spaced Repetition) aus den KI-Karten.
- Vorlagen: Berichtsheft (Wochenbericht), Lernzettel, Projektplanung, Zeichnungsblatt.
- Daily Notes und Aufgaben mit Fälligkeit, auf der Startseite gesammelt.
- Wissens-Graph (Karte der Seiten über Links), Fachbegriffe-Glossar (Tischler).
- Seitenverlauf in die Sicherung aufnehmen.
- „Weiter, wo ich war“: Cursor- und Scroll-Stelle je Seite merken.
- Fokus-Modus (Leisten aus), Seite duplizieren, Wortziel.

**Stift und Tablet**
- Handschrift in Text.
- Stift-Kürzel (Doppeltipp wechselt Werkzeug oder Radierer), Handflächen-Ruhe.
- Split-View: Zeichnung und Notiz nebeneinander.
- PDF annotieren: Aufgabenblätter der Schule importieren, direkt darauf schreiben und zeichnen.
- Zweispalten-Layout am Tablet, App-weiter Zoom für die Bedienoberfläche.

**Anpassen**
- Eigene Kürzel für alle Aktionen (Text gibt es schon), Schriftart-Import per Datei, eigene Farbwelt bauen.
- Startseite mit Widgets (zuletzt benutzt, Favoriten, Aufgaben, Zeichnen-Schnellstart).
- Hell/Dunkel automatisch nach Tageszeit.

**Android und Alltag**
- App-Verknüpfungen beim langen Druck aufs Icon („Neue Notiz“, „Neue Zeichnung“).
- Teilen an Nodra: Bild, Text oder PDF aus anderen Apps direkt in eine Seite.
- Kamera-Scan und Sprachnotiz direkt in der Seite.
- Auto-Backup in einen Ordner, Sicherungs-Erinnerung („letzte Sicherung vor 14 Tagen“).
- Speicherübersicht (was belegt wie viel, KI-Modell, Anhänge) mit Aufräumen.
- Cloud-Sync mit Ende-zu-Ende-Verschlüsselung, danach Teilen.

**Qualität und Technik**
- Die Playwright-Tests (Zeichnen, Maßstäbe, Farbwelten, Einstellungen) ins Repo holen und in der CI laufen lassen; bisher liegen sie nur lokal.
- `DrawingEditor.tsx` (rund 3500 Zeilen) und `Canvas.tsx` in kleinere Teile aufteilen, ohne Verhalten zu ändern.
- Ladezeit prüfen: schwere Pakete (KI, PDF) erst bei Gebrauch laden.
- Glas-Leistung auf dem Tablet messen, bei Ruckeln automatisch auf „Dezent“ schalten.
- „Problem melden“: Fehlerprotokoll und Geräteinfo zum Kopieren, für Tester.

---

## Mehr Ideen zum Bauen (14.12.2026, zweite Runde)

**Zeichnen (nur lesend oder als Zusatz, Logik und DIN bleiben unangetastet)**
- Zeichnungs-Prüfer: zeigt Hinweise, aber ändert nichts. Fehlt ein Maß? Ist das Schriftfeld leer? Stimmt die Maßkette (Summe der Teilmaße gleich Gesamtmaß)? Gibt es Widersprüche? Gut für die Berufsschule.
- Kachel-Druck: große Zeichnungen 1:1 auf mehrere A4-Seiten verteilen, mit Klebemarken zum Zusammensetzen (PDF 1:1 gibt es schon).
- Verbindungs-Assistent: Zinken, Zapfen, Dübel, Schlitz und Zapfen aus Parametern erzeugen, danach normal bearbeitbar.
- Parametrischer Korpus: Breite, Höhe, Tiefe, Plattenstärke eingeben, daraus Zeichnung, Stückliste und Zuschnitt.
- Foto vermessen: Strecke bekannter Länge auf einem Foto markieren, danach Maße im Foto abgreifen (Raum, Werkstück, Einbausituation).
- Zeitraffer: die Zeichnung Schritt für Schritt abspielen, für Präsentationen und zum Lernen.
- DXF-Import, nicht nur Export; Kantenliste für Anleimer und ABS.

**Schule und Ausbildung**
- Prüfungs-Countdown (Gesellenprüfung, Klausuren) mit Lernplan, der rückwärts rechnet.
- Berichtsheft-Assistent: aus Stichworten des Tages einen Wochenbericht formulieren (KI), mit Vorlage und Export.
- Notenrechner und Stundenplan, Erinnerungen (Benachrichtigung) für Abgaben.
- Quiz aus den eigenen Notizen, mit Fortschritt je Fach.
- Foto von Tafel oder Skript zu Text (OCR), danach in die Seite einfügen.

**Notizen und Organisation**
- Gespeicherte Suchen als Smart-Ordner (zum Beispiel „alle Zeichnungen mit Tag #Schule“).
- Kanban-Seite (Spalten und Karten), Tabellen mit einfachen Formeln, Diagramm-Block.
- Mehrere Seiten nebeneinander oder in Tabs, Seiten als Bildschirm-Widgets (Android).
- Zitat- und Quellenblock, Zeitleiste für Projekte.
- Tag-Hierarchie (#Schule/Möbelbau), Kürzel für häufige Texte.
- Entwurf wiederherstellen nach Absturz, „zuletzt gelöscht“ direkt in der Seite.
- Stoppuhr und Lernintervalle (Pomodoro) in der Seitenleiste.

**KI**
- KI liest eine Zeichnung und erklärt sie oder fragt nach fehlenden Angaben (zusammen mit dem Zeichnungs-Prüfer).
- Fachbegriffe erklären (markieren, Frage stellen), Texte vereinfachen oder kürzen.
- Seiten automatisch zusammenfassen und verschlagworten (mit Bestätigung).

**App und Bedienung**
- „Was ist neu“ nach jedem Update (die Notizen aus `release/notes.json` zeigen).
- Tastenkürzel-Übersicht (Strg+/), mehr Befehle in der Befehlspalette.
- App-Sperre (PIN oder Fingerabdruck) und einzelne Seiten verschlüsseln.
- Mehrere Dateien per Ziehen und Ablegen importieren.
- Installationshinweis für iOS (PWA zum Home-Bildschirm), Barrierefreiheit (Screenreader, Kontrast).
- Desktop-Programm (Tauri) für den PC.

---

## V1.1 — Tasks & Productivity
Aufgaben (unabhängig oder verknüpft mit Seiten/Blöcken), Priorität, Fälligkeitsdatum, Status, Unteraufgaben, Labels, Filter/Sortierung, „Heute“/„Überfällig“/„Demnächst“.
Quick Capture: schnelle Notiz ohne volles Öffnen der App, später Share-Sheet-Anbindung.

## V1.2 — Daily Workspace
Automatische Tagesseiten (Ansicht, kein echter Ordner) mit Tagesaufgaben, -notizen, -zusammenfassung, Navigation zwischen Tagen, Vorlage für Tagesseite.

## V1.3 — Kalender & Zeit
Monats-/Wochen-/Tagesansicht, Aufgaben & Daily Notes im Kalender, Termine mit Seiten verknüpfbar, Wiederholungen (täglich/wöchentlich/monatlich/individuell).

## V1.4 — Templates
Seiten-Templates (Schulnotiz, Projekt, Meeting, Lernzettel, Buch, Person, Idee, Tages-/Wochenplanung), Block-Templates mit fertiger Struktur, Variablen (`{{date}}`, `{{time}}`, `{{title}}`, `{{weekday}}`).

## V1.5 — Dokumente & Dateien
Attachments (PDF, Bilder, Video, Audio, ZIP, beliebig), Vorschau, Dateiinfo, Drag & Drop, Einstellungen für maximale Größe/Komprimierung.

## V1.6 — PDF & Dokumenten-Workspace
PDF importieren/ansehen, Markierungen/Kommentare/Zeichnungen, Markierung direkt mit einer Seite verknüpfbar, Zweispalten-Ansicht (Seitenleiste + PDF).

## V1.7 — Capture
Web Clipper (ganze Seite/Auswahl/Screenshot/Link), Inbox als Sammelbecken vor dem Einsortieren.

## V1.8 — OCR & Handschrift
Bild/PDF → Text erkennen, durchsuchbar machen, optional als Notiz übernehmen. Handschrift aus dem Freihand-Modus (V0.8): behalten oder in Text umwandeln — Nutzer entscheidet.

## V1.9 — Audio & Voice Notes
Aufnahme, Wiedergabe, Marker, Transkription zu Textblock, Sprung von Textstelle zur passenden Audiostelle.

## V1.10 — Learning Workspace
Flashcards aus Blöcken (Frage/Antwort), Spaced Repetition, Quiz (Multiple Choice/Freitext/Wahr-Falsch/Zuordnung), Lernmodus mit Statistiken (Erfolgsquote, Lernzeit, Streak).

## V1.11 — Automation
Regeln „Wenn X, dann Y“ (z. B. neue Seite mit `#schule` → Template + Tag automatisch), automatische Archivierung, wiederkehrende Aufgaben.

## V1.12 — Advanced Search
Filter-Syntax (`tag:schule`, `type:page`, `modified:7d`, kombinierbar mit AND), Suche nach Beziehungen, später semantische Suche.

## V1.13 — Knowledge Graph
Globale und Seiten-bezogene Graph-Ansicht, Tags als Nodes, Zoom/Pan, Fokus auf aktuelle Seite.

## V1.14 — Präsentationsmodus
Seite → Slides, Fullscreen, Übergänge, Presenter-Notizen, Freihand-Flächen und Zeichnungen als Slide, PDF-Export der Präsentation.

## V1.15 — Collaboration
> Eigenes Teilprojekt für sich (Server-Infrastruktur, Konfliktauflösung) — kein „einfach eine weitere Version“.

Gemeinsame Seiten, Bearbeitungsrechte (Read-only/gemeinsam), Cursor anderer Nutzer, Kommentare, Rollen (Owner/Editor/Commenter/Viewer). Yjs, das ab V0.3 im Editor steckt, wird hier erst wirklich relevant.

## V1.16 — Sharing
Seiten veröffentlichen (privat → geteilt → öffentlich), Link/Passwort/Ablaufdatum, Read-only Export als statische Webseite.

## V1.17 — Cloud Sync
Account, Geräte, Backup, Konfliktbehandlung, selektiver Sync. Grundsatz: Local-first bleibt — Cloud ist Erweiterung, kein Zwang.

## V1.18 — Security & Privacy
Lokale Verschlüsselung, verschlüsselte Backups/Cloud-Daten, optional E2EE, App Lock (PIN/biometrisch sobald Mobile existiert), Telemetrie/Analytics vollständig optional.

## V1.19 — Plugins & Extensions
Plugin-System für neue Blocktypen (Kanban, Pomodoro, Mermaid, GitHub, YouTube, Spotify, Diagramme), Plugin-API (Blocks/Commands/Menüs/Events/Datenzugriff), Sandboxing & Permissions.

## V1.20 — Integrations
Nur bei echtem Bedarf: Google Calendar, GitHub, Discord, Google Drive, OneDrive, Dropbox, Spotify, YouTube.

---

## V2.0 — Claude Workspace
Claude arbeitet nicht mehr nur auf einzelnem Text, sondern mit dem ganzen Workspace: durchsuchen, Zusammenhänge erkennen, Lernpläne erstellen, Tasks/Karteikarten daraus generieren — ausschließlich mit expliziter Nutzer-Berechtigung (siehe Berechtigungsmodell unten).

## V2.1 — Smart Workspace
Automatisch: ähnliche/doppelte Seiten erkennen, fehlende Links & Tags vorschlagen, veraltete Seiten markieren, Inbox automatisch sortieren, Tasks aus Fließtext erkennen.

## V2.2 — Databases
`/database`-Block aus V0.4 wird real: Tabellen mit Spalten (Status, Priorität, …), mehrere Ansichten (Tabelle, Board, Liste, Kalender, Gallery).

## V2.3 — Mobile
Android/iOS, native Gesten, Touch-Optimierung, Stift, Offline, Share Sheet, Widgets. Freihand und Zeichnen bekommen auf Mobile ggf. eine eigene Canvas-Implementierung (die Web-Engine muss nicht portiert werden).

## V2.4 — Mobile Productivity
Home-Screen-Widgets (Quick Capture, neue Aufgabe/Notiz), Reminder, Share-to-Workspace, Kamera→OCR, Audio Quick Capture, Stiftmodus.

## V2.5 — API
Programmierbarer Zugriff auf Pages, Blocks, Tags, Tasks, Search, Attachments, Links.

## V2.6 — Developer Platform
Plugin Marketplace, Developer SDK, Plugin Permissions, Webhooks, Automations-API, Custom Blocks/Commands.

## V2.7 — Advanced Backup
Vollständige/inkrementelle/automatische Backups, Backup-Historie, Wiederherstellung einzelner Seiten/Versionen. Langfristig: portables `workspace.kws`-Exportformat für Geräteumzug.

## V2.8 — Advanced Version History
Änderungen pro Seite mit Zeitstempeln ansehen, Diff, Version wiederherstellen, auch auf Block-Ebene, automatische Snapshots.

## V2.9 — Accessibility & Power User
Vollständige Tastatursteuerung, Screenreader, hoher Kontrast, reduzierte Animation, Fokus-Modus, konfigurierbare Shortcuts, optional Vim-Keybindings, globale Hotkeys.

## V3.0 — Platform Release
Kein normales Feature-Update mehr, sondern eigene Stufe: Notes + Productivity + Knowledge + AI zusammen, auf Web/Android/iOS, mit offener API/Plugin-Plattform darunter.

---

## Claude-Berechtigungsmodell (wichtig, sobald V2.0 ansteht)

```
Claude darf:
○ Nur lesen
○ Lesen + Vorschläge
○ Lesen + neue Inhalte erstellen
○ Seiten bearbeiten
○ Tasks erstellen
○ Vollzugriff
```
Zusätzlich: welche Workspaces/Seiten Claude überhaupt sehen darf, Bestätigung vor Änderungen. Ohne so ein Modell ist KI-Schreibzugriff auf Jahre an persönlichen Notizen der größte Einzelrisikopunkt im ganzen Plan — sollte nicht optional sein, sondern von Anfang an bei V2.0 mitgebaut werden.

## Zusätzliche Einstellungen (kommen jeweils mit dem zugehörigen Feature, keine eigene Version nötig)
- **Allgemein:** Sprache, Region, Datum/Uhrzeit/Zeitzone, Start-Workspace, Autosave-Intervall
- **Navigation:** Sidebar-Verhalten/-Breite, Startansicht, Breadcrumbs, Tab-Verhalten
- **Editor:** Schrift/-größe/-höhe, maximale Breite, Block-Abstand, Markdown-Unterstützung, Smart Quotes, Rechtschreibprüfung
- **Datenschutz:** lokale Speicherung, Cloud-Sync, KI-Datenübertragung, Telemetrie, automatische Backups, Verschlüsselung, App Lock
- **Performance:** Animationen, Blur/Schatten, Hardwarebeschleunigung, Bildqualität, Cache-Größe
- **KI:** Modell, Antwortlänge, Kreativität, Kontextumfang, erlaubte Workspaces/Seiten, Bestätigung vor Änderungen
