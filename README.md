# Nodra

Notizen, Freihand und technisches Zeichnen in einem Workspace. Stand: 1.0.14 (V0.2 bis V0.13 gebaut, dazu die Verbesserungen aus den Tests). Seiten, Workspaces, Ordner, Favoriten, Papierkorb, Archiv, Tags mit Verwaltung, Verlinkung mit Rückverweisen, Volltextsuche, Updates in der App, der Texteditor (Formatierung, Listen, Tabellen, Links, Bilder mit Bearbeitung, Dateien, Formeln, Callouts, Toggles), das Block-System (Slash-Menü, Block-Griff), Freihand-Flächen und -Seiten, Mindmaps, Seitenverlauf, Offline-Anzeige, Export und Import, die KI (über die Claude-App, auf dem Gerät oder per API) und das technische Zeichnen (Zeichenblatt, Maßstab, Fang, Bemaßung, Schnitte, Schraffur, Verbinder an der Fuge, Layer, PDF 1:1) funktionieren und liegen lokal im Gerät. Dazu der Sync zwischen Geräten (Ende-zu-Ende verschlüsselt, Anmeldung per E-Mail-Code). Alles andere ist noch Platzhalter und erklärt per Popup, was später dahinter steckt.

## Entwickeln

    npm install
    npm run dev

## Prüfen

    npm run typecheck
    npm run check:registry
    npm run build
    npm run test:e2e

`check:registry` stellt sicher, dass jeder Platzhalter einen Eintrag in `lib/plannedFeatures.ts` hat und jeder Eintrag einen Platzhalter. Wird eine Funktion gebaut, kommt ihr Eintrag aus der Registry raus.

`test:e2e` startet die gebaute App aus `out/` und lässt Playwright (Chromium) durch Start, Einstellungen, Roadmap und das Zeichnen laufen (Hinweisleiste, Blatt-Menü, Leistenposition, mehrere Maßstäbe). Die Tests liegen in `tests/e2e/*.test.mjs`; ein einzelner mit `npm run test:e2e -- zeichnen`. Auf GitHub läuft dasselbe bei jedem Push (`.github/workflows/test.yml`). Beim ersten Mal lokal: `npx playwright install chromium`.

## Rückmeldungen (Supabase)

Einstellungen → Über → „Rückmeldung geben“ schickt Fehler und Verbesserungsvorschläge direkt in die Tabelle `feedback` des Supabase-Projekts „nodra“ (EU, Frankfurt). Die App nutzt dafür nur einen `fetch`-Aufruf (`lib/feedbackApi.ts`), kein SDK, also ohne Mehrgewicht. Der Schlüssel in der App ist der öffentliche; die Zeilen-Sicherheit erlaubt damit nur Einsenden (Schema in `supabase/feedback.sql`). Gelesen wird im Supabase-Dashboard (Table Editor → feedback) oder über Claude. Es geht nur Text, Geräteinfo und letzte Fehler mit, nie der Inhalt von Seiten.

## APK

Die Web-App steckt in einer Capacitor-Hülle. Der Workflow `.github/workflows/apk.yml` baut bei jedem Push auf `main` eine APK. Sie liegt danach unter Actions beim jeweiligen Lauf als Artefakt `nodra-apk`.

Signiert wird mit einem eigenen Nodra-Schlüssel (nicht der von Gravo, sonst würden sich die Apps überschreiben). Er kommt über vier GitHub-Secrets: `ANDROID_KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`. Fehlen sie, entsteht stattdessen eine Debug-APK. Die Schlüsseldatei gehört nie ins Repo (`.gitignore` schließt sie aus). `versionCode` ist die Laufnummer des Workflows, damit sich jede neue APK über die alte installieren lässt.

Lokal: `npm run android:sync`, danach `android/` in Android Studio öffnen.

## Icon tauschen

Neue Symbolform in `assets/glyph.svg.txt` (und `public/icon.svg`, `components/ui/Logo.tsx`, Ladebildschirm in `app/layout.tsx`) eintragen, dann `node scripts/android-assets.mjs` (Android: Icons, adaptiver Hintergrund, Startbild) und `node scripts/pwa-icons.mjs` (Web-App) ausführen. Beide Skripte brauchen Playwright.

## Neue Version ausliefern

`VERSION` in `public/sw.js` bei jeder Version erhöhen, sonst behalten installierte Web-Apps alte Icons und Dateien im Offline-Speicher. Dazu `package.json` (und `package-lock.json`), `android/app/build.gradle` (`versionName`) und `lib/version.ts`. Die Patchnotes kommen oben in `release/notes.json`, sie erscheinen in der App auf der Update-Seite.

## Updates in der App

Beim Start fragt die Android-App `latest.json` im Zweig `releases` dieses Repos ab. Ist die Version neuer, erscheint oben ein Hinweis. Antippen öffnet die Update-Seite mit Patchnotes und „Installieren“: Nodra lädt die APK und übergibt sie dem Android-Installer (eigenes kleines Capacitor-Plugin `NodraUpdatePlugin.java`). Klappt das nicht, öffnet „Im Browser laden“ den Download. Die Seiten bleiben beim Update erhalten.

Einrichten: Das Repo muss **öffentlich** sein, sonst kommt die App nicht an `latest.json` und die APK. Eine Lizenzdatei gibt es bewusst nicht: Lesen kann jeder, benutzen oder übernehmen darf den Code niemand. Mehr ist nicht nötig, der Workflow nutzt seinen eingebauten Zugang (`permissions: contents: write`). Bei jeder **neuen** Versionsnummer legt er ein Release `v0.11.0` mit der APK an und schreibt `latest.json` in den Zweig `releases`. Gleiche Version zweimal ergibt kein neues Release.

Voraussetzungen: Die APK muss signiert sein (die vier Schlüssel-Secrets, sie bleiben auch im öffentlichen Repo geheim), sonst lässt Android das Update nicht über die alte App. Die erste Version mit Update-Funktion muss einmal von Hand installiert werden. Android fragt beim ersten Update, ob Nodra Apps installieren darf.

## Normschrift

Texte in Zeichnungen sind eine Strichschrift (Hershey „futural“, über das Paket `hersheytext`, MIT). Seit 0.10.7 setzt Nodra Abstände und Strichbreite nach DIN EN ISO 3098-1, Schriftform B: Strichbreite h/10, Zeichenabstand 0,2 h, Wortabstand 0,6 h, wahlweise senkrecht oder kursiv 15°. Die Zeichenformen bleiben die der Hershey-Schrift, die der Schriftform B sehr ähnlich, aber nicht Strich für Strich gleich sind. Sie wird als Linien gezeichnet, deshalb sieht sie im PDF, SVG und PNG gleich aus und braucht keine eingebettete Schriftdatei. Umlaute, ß, °, Ø, ±, × sind ergänzt. Neu erzeugen: `node scripts/hershey-font.mjs <pfad/zu/hersheytext.json>`.

## KaTeX-Schriften

`app/katex.css` ist eine gekürzte Kopie des KaTeX-Stylesheets (nur woff2). Nach einem KaTeX-Update neu erzeugen: `node scripts/katex-css.mjs`.

---

## Nodra — Projektplan

Name: **Nodra** (Arbeitstitel war „Knowledge Workspace"). Dateinamen und Projektordner behalten den alten Namen. Icon: vorerst drei verbundene Punkte, als Platzhalter.

Local-first. Web-first. Editor-first. Knowledge-first. Sync-ready. KI als Erweiterung, nicht als Fundament.

**Stand:** 14.12.2026 (1.0.14, Vollversion mit Sync). V0.1 bis V0.12 sind gebaut: Design-Shell, App Core, Editor Core, Block-System, Knowledge Core (V0.5, mit 0.11), Offline-Anzeige (V0.6), Suche und Organisation samt Seitenverlauf (V0.7), Freihand (V0.8), Mindmaps (V0.9), das technische Zeichnen (V0.10, vorgezogen), Export/Import (V0.11) und die KI (V0.12). Mit 0.12.1 bis 0.13.0 kamen die Verbesserungen aus den Tests mit Testern (sechs Pakete, siehe „Verbesserungen aus den Tests“) und von V0.13 Akzentfarbe, Oberfläche und Rundungen. V0.13 (Anpassung) ist mit 0.13.10 fertig. Der erste Prototyp wurde verworfen.

**Priorität:** Nebenprojekt, kommt nach Gravo (früher FitCheck) und der Habits App. Die Reihenfolge von Habits und Workspace kann noch wechseln. Kein Zeitdruck.

**Produktbild:** Ein moderner Workspace als Mischung aus vier Vorbildern.
- **Google Drive:** Bibliothek als Startseite, Karten- und Listenansicht mit Vorschau, Sortieren, Suchen, Dateiverwaltung
- **Notion:** Seitenleiste, Block-Editor, Slash-Menü, verknüpftes Wissen
- **GoodNotes:** Notizbuch-Gefühl, Stift und Zeichnen, Miniaturen
- **Google Docs:** eine Seite mit Werkzeug-Modi, die je ein eigenes Menü öffnen (Schreiben, Freihand, Zeichnen)

Dazu kommt das **technische Zeichnen** als Alleinstellungsmerkmal: maßstabsgetreue Zeichnungen nach Normregeln direkt im Workspace. Das bietet keines der vier Vorbilder.

---

### Leitprinzipien

1. **Plan zuerst.** Kein Code, bevor der Plan steht.
2. **Design zuerst.** V0.1 ist eine Shell ohne Logik: alle Fenster, Tabs und Schaltflächen bis V1.0 sind da, damit das Design gefunden wird, bevor Funktionen gebaut werden.
3. **Stabiler Core vor großen Features.** Große Features setzen später auf Editor, Datenmodell und Knowledge-Struktur auf.
4. **Features sind kombinierbar.** Kein Nebeneinander von Notizen, Freihand, Zeichnen und KI, sondern Verknüpfung über Seiten, Links und Blöcke.
5. **Kosten.** Nur Free-Tier-Dienste. Alles, was Geld kosten könnte, wird vorher besprochen.

---

### Phase 0 — Architektur & Fundament

Ziel: eine Architektur, die später nicht weggeworfen werden muss.

**Stack**
- Next.js + React + TypeScript (strict), PWA
- Editor: Tiptap
- State: Zustand
- Styling: eigenes Design-System auf Tailwind-Basis, alle Farben/Radien als CSS-Variablen
- Freihand und Technisches Zeichnen: Engine offen (tldraw oder eigene Canvas-Basis), gemeinsame Entscheidung in V0.8
- Persistenz: IndexedDB über Dexie.js. Kein Vorab-Benchmark. Wechsel zu SQLite-WASM nur, falls ab V0.5 eine reale Grenze auftritt (komplexe Queries, Volltextsuche über viele Seiten).
- KI: ausschließlich Claude API, kein Multi-Provider-System
- Repo/Hosting: GitHub (privat) + Vercel (Free) ab V0.1. Supabase erst, wenn Cloud-Sync ansteht (Ideensammlung V1.17).
- Android-APK: die statisch exportierte Web-App in einer Capacitor-Hülle, gebaut per GitHub Actions. Das ist weiterhin die Web-App und kein React Native.

**Ordnerstruktur**
```
app/
├── ui/              (Shell, Komponenten, Design-System, FeaturePopover)
├── editor/          (Tiptap, Blocks, Extensions)
├── knowledge/       (Pages, Links, Backlinks, Tags)
├── data/            (Persistence, Sync)
├── freehand/        (Freihand)
├── drawing/         (technisches Zeichnen)
├── ai/              (Claude)
lib/
└── plannedFeatures  (zentrale Registry der Platzhalter, siehe V0.1)
```
UI, Editor und Datenmodell bleiben strikt getrennt.

---

### V0.1 — Design-Shell (keine Logik)

**Ziel:** Eine klickbare Projektbasis, in der alle Bereiche, Fenster und Schaltflächen bis V1.0 vorhanden sind, aber nichts davon funktioniert. Damit wird das Design gefunden und man sieht, was später entsteht. Danach geht es nur noch um Funktionen.

**Was in der Shell echt funktioniert:** Wechsel zwischen den Ansichten, Fenster/Dialoge öffnen und schließen, Hell/Dunkel-Umschalter, Beispieldaten im Arbeitsspeicher (nichts wird gespeichert).
**Alles andere:** Platzhalter mit Popup (siehe Feature-Popover-System).
**Nicht Teil der Shell:** Bereiche der Ideensammlung nach V1.0 (Tasks, Kalender, Templates usw.). Die bekommen ihre Shell, wenn sie an der Reihe sind.

#### Bereiche und Fenster

**Bibliothek (Startseite)**
- Aufbau wie Google Drive: Zuletzt geöffnet, Favoriten, alle Seiten
- Karten- und Listenansicht mit Vorschau-Miniaturen, Umschalter
- Sortieren und Filtern nach Tag und Inhalt (enthält Freihand, Zeichnung, Mindmap)
- „Neu"-Button: Seite, Freihand-Seite, Zeichnung, Mindmap, Import

**Sidebar**
- Startseite (Bibliothek)
- Workspace-Wechsler im Kopf (Liste, neuer Workspace)
- Favoriten
- Seitenliste mit „+"-Button, Kontextmenü pro Seite (umbenennen, duplizieren, favorisieren, verschieben, löschen), Sortieren per Drag & Drop
- Tags-Bereich mit Tag-Liste und Filter
- Papierkorb, Archiv
- Fußleiste: KI, Einstellungen

**Topbar**
- Breadcrumb
- Seitenmenü (⋯): umbenennen, Favorit, Export, Verlauf, löschen
- Suchen/Befehle (Strg+K)
- KI, Teilen, Hell/Dunkel-Umschalter

**Editor-Ansicht**
- Seitenkopf mit Titel und Tags-Zeile
- Modus-Leiste mit drei Menüs (siehe Werkzeug-Modi unten)
- Block-Griff links (verschieben, Typ ändern, duplizieren, löschen)
- Slash-Menü und „+ Block hinzufügen"
- Beispielseite mit allen Blocktypen als Platzhalter: Text, Formel, Callout, Checkliste, Toggle, Tabelle, Code, Zitat, Freihand-Fläche, Mindmap-Block, Zeichnungs-Block
- Fuß: Backlinks, Tags
- Statusleiste: Wortzähler, Speicherstatus, Offline-Anzeige
- Seitenverlauf als seitliches Panel

**Werkzeug-Modi (wie bei Google Docs)**
Über dem Seiteninhalt sitzt eine Leiste mit drei Modi: **Schreiben**, **Freihand**, **Zeichnen**. Ein Klick auf einen Modus öffnet dessen Menü mit allen Funktionen, in Gruppen sortiert, damit es übersichtlich bleibt. Es ist immer nur ein Menü offen.
- **Schreiben (Tastatur):** Überschriften und Absatz, Fett, Kursiv, Unterstrichen, Durchgestrichen, Hervorhebung, Textfarbe, Code, Listen (Punkte, Nummern, Checkliste), Einfügen (Link, Bild, Datei, Tabelle, Formel, Zitat, Callout, Toggle, Trennlinie, Mindmap)
- **Freihand:** Stift, Marker, Radierer, Farbe, Strichstärke, Auswahl (Lasso), Formen und Linien, Rückgängig/Wiederholen, Hintergrund der Fläche (leer, kariert, liniert, Punkte), Handschrift in Text (als „später" markiert)
- **Zeichnen:** Blatt (Format, Maßstab, Schriftfeld), Hilfen (Raster, Fang, Ortho), Linienarten, Geometrie, Bearbeiten (Trimmen, Spiegeln, Drehen, Kopieren), Bemaßung, Ansichten und Schnitte mit Schraffur, Layer, Export
- Beim Zeichnen zeigt die Statusleiste zusätzlich Koordinaten in mm und den Maßstab.

**Freihand-Fläche und Zeichenblatt:** Beide erscheinen als Blöcke in der Seite (siehe Beispielseite).

**Mindmap-Block (Bearbeitungsansicht):** Knoten hinzufügen, Knoten mit Seite verlinken, Layout wählen, Zoom. Erreichbar über Einfügen im Schreiben-Menü und über das Slash-Menü.

**Weitere Fenster**
- Command Palette
- Suchergebnis-Ansicht mit Filtern und Sortierung
- Papierkorb- und Archiv-Ansicht
- Einstellungen mit Tabs: Erscheinung, Editor, KI, Daten & Sync, Über
- KI-Panel mit Schnellaktionen und Eingabefeld
- Export-Dialog (TXT, Markdown, HTML, PDF mit PDF-Optionen) und Import-Dialog
- Teilen-Dialog (als „später" markiert)
- „App installieren"-Hinweis (PWA)
- Leerzustände: leere Seite, leerer Papierkorb, keine Suchergebnisse
- Layout für schmale Fenster (Sidebar als ausklappbares Menü)

**Optional (Idee):** Roadmap-Ansicht in den Einstellungen, die die Registry nach Version gruppiert zeigt.

#### Feature-Popover-System

An jeder Stelle, hinter der später eine Funktion steckt, öffnet ein Klick ein Popup mit Name der Funktion, Beschreibung der geplanten Funktion (ein bis zwei Sätze) und Zielversion als Badge.

- Eine Komponente `FeaturePopover` umschließt das Element. Schließen per Klick daneben oder Esc, per Tastatur bedienbar.
- Eine zentrale Registry (eine Datei) ordnet jedem Schlüssel Titel, Beschreibung und Version zu. Anhang A ist ein Abzug davon.
- **Regel 1:** Jede Platzhalterstelle bekommt einen eigenen, passenden Eintrag. Im ersten Prototyp zeigten die Whiteboard-Werkzeuge fälschlich die Text-Format-Einträge („Fett", „Kursiv" …). Das darf im Neubau nicht wieder passieren.
- **Regel 2:** Wird eine Funktion gebaut, ersetzt die echte Implementierung den Popover und der Registry-Eintrag wird gelöscht. Die Registry ist so immer die Restliste dessen, was noch offen ist.
- **Regel 3:** Die Versionen in der Registry folgen diesem Plan. Ändert sich der Plan, wird die Registry an dieser einen Stelle angepasst.

#### Design

**Richtung:** modern, aufgeräumt, viel Weißraum, Hell und Dunkel von Anfang an. Orientierung an Google Drive (Bibliothek, Karten), Google Docs (Werkzeugleiste mit Menüs), Notion (Seitenleiste, Blöcke) und GoodNotes (Notizbuch, Miniaturen, Stift). Ein eigener Look pro Projekt ist keine Vorgabe mehr. Palette, Schrift und Rundungen werden in V0.1 festgelegt.

**Umgesetzt in V0.1 (Entwurf 2, noch nicht abgenommen):** neutrale, helle Oberfläche mit violettem Akzent, passend zum Icon. Der warme Papier-Look aus Entwurf 1 ist verworfen.

| Token | Hell | Dunkel |
|---|---|---|
| Hintergrund | #f6f6f9 | #0f0f14 |
| Fläche | #ffffff | #17171e |
| Fläche 2 (Hover) | #f0f0f5 | #1f1f28 |
| Text | #17171c | #ececf2 |
| Text gedämpft | #6b6b78 | #9a9aaa |
| Linie | #e4e4ec | #2a2a35 |
| Akzent | #6d28d9 | #a78bfa |
| Akzent weich | #f0e9fe | #2a2142 |
| Warnung | #dc2626 | #f87171 |

Schrift (seit 0.13.3): Bricolage Grotesque für Titel, Instrument Sans für Oberfläche und Text (beide lokal eingebunden, damit die APK ohne Internet gut aussieht, vorher Inter). Radien 10/14/20 px. Popup: Kante links in Akzentfarbe, Version als Badge in „Akzent weich", auf schmalen Bildschirmen als Fenster am unteren Rand.

#### Technische Basis

Next.js (App Router) mit statischem Export (`output: "export"`, nötig für die APK), TypeScript strict, Tailwind 4 mit CSS-Variablen als Tokens, Dark Mode per Klasse, Schrift über `@fontsource-variable/inter` (kein Internet beim Build nötig). Capacitor 8 für Android (das Capacitor-CLI 9 braucht Node 24). Beim Start immer die aktuelle gepatchte Version nehmen und `npm audit` prüfen. Vor Auslieferung laufen Typcheck, `check:registry` und Build.

#### Status V0.1

Gebaut am 08.12.2026: alle Bereiche und Fenster, die drei Werkzeug-Modi mit ihren Menüs, Beispielseite mit Freihand-Fläche, Mindmap und Zeichenblatt, 104 Registry-Einträge, Android-Projekt und Workflow für die APK. Noch offen: APK-Build auf GitHub bestätigen, Vercel-Deployment, Abnahme des Designs.

Abweichungen vom ursprünglichen Plan: Der Seitenverlauf ist ein Panel mit Beispieleinträgen. Die Bibliothek mit Karten-/Listenumschalter und Vorschau-Miniaturen ist in der Shell schon echt (nur Beispieldaten). Der Papierkorb zeigt Beispielseiten, der leere Zustand ist im Archiv zu sehen.

#### Fertig, wenn

- Alle oben genannten Bereiche und Fenster sind erreichbar.
- Keine Platzhalterstelle ohne Popup, keine Stelle mit falschem Popup-Inhalt.
- Typcheck und Build laufen fehlerfrei.
- Live auf Vercel, Repo privat auf GitHub.
- Das Design ist von dir abgenommen.

---

### V0.2 — App Core

- Datenmodell: jedes relevante Objekt (Workspace, Page, Block, Tag, Attachment, Link) bekommt `id: UUID`, `created_at`, `updated_at`, `deleted_at` (Soft Delete). Kein Auto-Increment, damit Sync später kein Umbau ist.
- Persistenz über Dexie.js (IndexedDB)
- Seiten erstellen, umbenennen, löschen, Favoriten, Papierkorb
- Einstellungen: Hell/Dunkel/System, responsives Layout, PWA-Installation
- Platzhalter dieser Funktionen werden in der Shell durch echte ersetzt

#### Status V0.2

Gebaut am 08.12.2026:
- **Datenbank:** Dexie, Datenbank `nodra` mit den Tabellen `workspaces`, `pages`, `meta`. Felder in snake_case (`id` UUID, `created_at`, `updated_at`, `deleted_at`). Beim ersten Start entsteht ein Workspace mit einer Beispielseite (Feld `demo`, zeigt die Beispielblöcke).
- **Seiten:** anlegen (Seitenleiste, „Neu“ in der Bibliothek, `Strg+K`), umbenennen (Titel direkt auf der Seite, wird automatisch gespeichert, oder per Menü), duplizieren, Favoriten, in anderen Workspace verschieben, löschen, Papierkorb mit Wiederherstellen und endgültigem Leeren (mit Rückfrage), Reihenfolge per Ziehen in der Seitenleiste (Maus; am Handy langes Drücken).
- **Workspaces:** anlegen und wechseln, der aktive Workspace bleibt nach dem Neuladen erhalten.
- **Einstellungen:** Reiter „Daten & Sync“ zeigt Speicherort, dauerhaften Speicher (anfordern), Belegung und Seitenzahl.
- **PWA:** Manifest, Icons, Service Worker. Die App startet nach dem ersten Besuch auch ohne Netz (getestet). Der Installieren-Hinweis nutzt den Browser-Dialog (Chrome, Edge), am iPhone gibt es eine Anleitung.
- **APK:** eigener Signierschlüssel über GitHub-Secrets (siehe Abschnitt APK).
- 13 Registry-Einträge sind durch echte Funktionen ersetzt, übrig sind 90.

Bewusst so gelöst, mit Folgen für später:
- `updated_at` ändert sich bei Umbenennen, Favorit, Verschieben und Duplizieren, aber nicht beim Sortieren (sonst würfelt Ziehen die Bibliothek durcheinander). Für den Sync (V0.6) braucht die Reihenfolge eine eigene Änderungsmarke.
- Endgültiges Löschen entfernt die Zeile ohne Löschvermerk. Vor dem Sync (V0.6) muss daraus ein Vermerk werden, sonst taucht Gelöschtes auf anderen Geräten wieder auf.
- Der Papierkorb leert sich nicht von selbst.
- Das Feld `demo` und die Beispielblöcke sind mit V0.3 entfallen (siehe dort).
- Archivieren, Tags sowie Filter- und Sortier-Chips der Bibliothek sind weiter Platzhalter.

Noch nicht geprüft: APK-Build und Signierung auf GitHub (die Sandbox erreicht Gradle nicht) und die Installation auf einem echten Handy.

### V0.3 — Editor Core

Eigener Editor auf Tiptap-Basis.
Zuerst: Paragraph, Heading, Bold/Italic/Underline/Strike, Highlight, Textfarbe, Links, Bilder, horizontale Linie, Blockquote, Code/Codeblock, Listen, Checkbox, Tabellen.
Danach: Toggle, Callout, Divider, Datei, Embed, Formeln. Statusleiste mit Wortzähler.
Modus-Leiste mit dem Schreiben-Menü (Absatz, Stil, Listen, Einfügen). Freihand und Zeichnen bleiben bis V0.8 bzw. V0.10 Platzhalter mit Popup.

**Yjs nur hier:** Der Tiptap-Inhalt wird an ein `Y.Doc` gebunden. Nicht wegen Multiplayer, sondern damit das Editor-Dokumentmodell später synchronisierbar ist, ohne den Editor umzubauen. Pages, Tags und Links brauchen kein Y.Doc, dort reichen UUID + `updated_at`/`deleted_at` (Last-Write-Wins). So zieht sich die CRDT-Komplexität nicht durchs ganze Datenmodell.

#### Status V0.3

Gebaut am 08.12.2026 in zwei Teilen.

**Teil 1: Text**
- **Editor:** Tiptap 3, der Inhalt hängt an einem `Y.Doc` und wird als Yjs-Update in der Dexie-Tabelle `docs` gespeichert (500 ms nach der letzten Eingabe, zusätzlich beim Verlassen der Seite). Die Datenbank ist dafür auf Version 2.
- **Schreiben-Leiste:** Absatzstil (Absatz, H1 bis H3), Rückgängig/Wiederholen, Fett, Kursiv, Unterstrichen, Durchgestrichen, Hervorhebung und Textfarbe (je Farbpalette), Code im Text, Aufzählung, Nummerierung, Checkliste, Link, Tabelle, Zitat, Trennlinie, Codeblock. Steht der Cursor in einer Tabelle, erscheint die Gruppe „Tabelle“ (Zeile/Spalte hinzufügen oder löschen, Tabelle löschen) und scrollt auf dem Tablet ins Bild.
- **Statusleiste:** echter Wortzähler, „Speichert …“ und „Lokal gespeichert“.
- **Markdown-Kürzel** (`#`, `-`, `1.`, `[ ]`, `>` usw.) sind immer an. **Rechtschreibung** nutzt die des Browsers, schaltbar in den Einstellungen.
- **Beispielseite:** statt der alten Beispielblöcke bekommt die erste Seite einen echten Willkommenstext (Feld `seed: "welcome"`; Migration von `demo` läuft beim Update automatisch). Eine leere, nie bearbeitete Seite wird beim Öffnen nicht neu geschrieben. Duplizieren kopiert den Inhalt mit.
- Teil 1 hat 22 Registry-Einträge ersetzt.

**Teil 2: Bild, Datei, Formel, Callout, Toggle**
- **Anhänge:** Bilder und Dateien liegen als Blob in der neuen Dexie-Tabelle `attachments` (Datenbank Version 3), im Dokument steht nur die ID. Das hält das Yjs-Dokument klein. Eine Datei darf höchstens 25 MB groß sein, sonst erscheint ein Hinweis in der Statusleiste.
- **Bild:** über den Knopf (Auswahl, am Tablet auch Kamera), per Einfügen aus der Zwischenablage oder per Ziehen. Fotos werden vor dem Speichern auf höchstens 1920 px verkleinert. Ein markiertes Bild zeigt die Gruppe „Bild“ mit Breite 25, 50, 75 oder 100 Prozent und Entfernen. Ziehen an den Rändern gibt es bewusst nicht (Touch).
- **Datei:** erscheint als Karte mit Name, Größe und Öffnen-Knopf. Markiert zeigt die Leiste Öffnen und Entfernen.
- **Formel:** Dialog mit LaTeX-Eingabe, Bausteinen (x², a/b, √, Σ, π …) und Live-Vorschau, wahlweise im Text oder in eigener Zeile. Antippen einer Formel öffnet sie zum Bearbeiten. Gesetzt wird mit KaTeX, die Schriften (nur woff2, 296 KB) sind im Offline-Speicher.
- **Callout:** vier Arten (Info, Tipp, Achtung, Wichtig), Art wechselbar, zweimal Enter verlässt ihn.
- **Toggle:** ein- und ausklappbarer Block, der Zustand (offen oder zu) wird mitgespeichert.
- **Aufräumen:** beim Leeren des Papierkorbs und per Knopf in den Einstellungen (Daten & Sync) werden Anhänge entfernt, die keine Seite mehr benutzt. Anhänge der letzten 10 Minuten bleiben dabei immer stehen. Duplizierte Seiten teilen sich die Anhänge.
- Das Einfügen eines Bildes oder einer Datei bei markiertem Text oder Objekt hängt es dahinter an und überschreibt nichts.
- 5 weitere Registry-Einträge sind ersetzt, übrig sind 63.

**Bildbearbeitung (V0.3.2)**
- Ein markiertes Bild hat in der Gruppe „Bild“ den Knopf „Bearbeiten“. Er öffnet einen Vollbild-Editor mit vier Reitern.
- **Zuschneiden:** Ziehen der Ecken, Kanten oder des Rahmens, dazu Seitenverhältnis frei, Original, 1:1, 4:3, 3:4, 16:9, 9:16.
- **Drehen:** 90° links und rechts, Spiegeln, Kippen, Gerade ausrichten (−45° bis +45°, der Ausschnitt wird automatisch so gewählt, dass keine leeren Ränder entstehen).
- **Perspektive:** vier Punkte auf die Ecken eines Blatts ziehen, „Entzerren“ rechnet es gerade. Die Punkte müssen ein konvexes Viereck bilden.
- **Farbe:** Helligkeit, Kontrast, Sättigung, Wärme, Schwarzweiß, Dokument (gleicht Schatten aus, Papier wird weiß, Schrift bleibt dunkel) und Automatisch.
- **Nicht zerstörend:** der Editor merkt sich die Einstellungen (`edit`) und legt das Original (`original`) im Anhang ab. Erneutes Öffnen zeigt die letzten Einstellungen, „Zurücksetzen“ und „Fertig“ stellt das Original wieder her.
- **Copy-on-write:** Speichern legt einen neuen Anhang an und tauscht nur die ID im Bild. Duplizierte Seiten teilen sich Anhänge, deshalb darf ein bestehender nie verändert werden.
- Folge: bearbeitete Bilder brauchen etwa doppelt so viel Speicher (Original plus Ergebnis). Der Zähler in den Einstellungen rechnet das Original mit.
- Das Ergebnis wird in voller Größe (höchstens 2400 px) auf einem Canvas berechnet, Perspektive und Dokument-Modus laufen auf der CPU. Das ist auf schwachen Geräten spürbar, auf einem echten Tablet noch nicht gemessen.
- Bedienung per Pointer Events: Maus, Finger und Stift laufen über denselben Code, Griffe sind auf Touch 44 px groß.

**Tablet/Touch ist Pflicht** und wird bei jedem Schritt mitgeprüft:
- Werkzeugknöpfe nehmen dem Editor weder Fokus noch Tastatur (`mousedown` wird abgefangen), auf Touch-Geräten sind sie größer.
- Menüs liegen in einem eigenen Layer über der Seite (sonst schneidet sie das Layout ab), Hover-Knöpfe sind auf Touch immer sichtbar.
- Kein `prompt()`: Links werden in einem eigenen Dialog eingegeben.
- Die Tastatur verkleinert die Seite (`interactiveWidget: resizes-content`), die Shell nutzt `100dvh`.
- Getestet mit Playwright, Maus und simulierter Berührung, in Querformat und Hochformat (820 px).

Bewusst so gelöst, mit Folgen für später:
- Embed (YouTube und Ähnliches) ist vorerst gestrichen: es braucht Internet und passt nicht zu local-first. Kommt höchstens später als Link-Vorschau.
- Tabellen lassen sich nicht per Ziehen in der Breite ändern (am Touchscreen unzuverlässig), die Spalten teilen sich die Breite.
- Codeblöcke haben noch keine Syntaxfarben.
- Der Seiten-Vorschautext (`preview`) wird beim Speichern aus dem Text gebildet und liegt in `pages`.
- Der Inhalt liegt nur als Yjs-Update vor, nicht als lesbarer Text. Für Suche (V0.7) und Export (V0.11) wird er aus dem Dokument abgeleitet.
- Für Export und Sicherung (V0.11) müssen die Anhänge mitgenommen werden, sonst fehlen Bilder und Dateien nach dem Wiederherstellen.

Noch nicht geprüft: Verhalten mit der Bildschirmtastatur auf einem echten Tablet oder Handy (Simulation ersetzt das nicht), Stifteingabe, das Öffnen von Dateien in der APK (Download per Blob im WebView, kann sich anders verhalten als im Browser), APK-Build und Signierung auf GitHub.

### V0.4 — Block-System

Seite = Sequenz von Blöcken (Heading, Paragraph, Todo, Toggle, Image, Table, Callout, Code, …), erweiterbar um `/freihand`, `/mindmap`, `/zeichnung`, `/database`, `/quiz`, `/flashcards`. Das Slash-Menü (`/`) öffnet eine durchsuchbare Blockliste.

#### Status V0.4

Gebaut am 08.12.2026:
- **Slash-Menü:** „/“ am Zeilenanfang oder nach einem Leerzeichen öffnet eine durchsuchbare Liste (Text, Überschrift 1 bis 3, Aufzählung, Nummerierte Liste, Checkliste, Zitat, Codeblock, Trennlinie, Tabelle, Bild, Datei, Formel, vier Callouts, Toggle). Suche ignoriert Umlaute („ueb“ findet „Überschrift“). Bedienung mit Pfeiltasten, Enter, Tab, Esc oder per Antippen. In Codeblöcken und mitten im Wort („a/b“) öffnet es sich nicht.
- **Bald-Einträge:** Freihand-Fläche (V0.8), Mindmap (V0.9) und Zeichenblatt (V0.10) stehen schon im Menü und zeigen beim Auswählen das Popup mit der Zielversion.
- **Block hinzufügen:** der Knopf unter der Seite hängt einen neuen Block an und öffnet das Slash-Menü.
- **Block-Griff:** links neben dem Block. Mit der Maus folgt er dem Block unter dem Zeiger, auf Touch dem Block mit dem Cursor und ist immer sichtbar. Antippen öffnet das Menü: Block darunter einfügen, Umwandeln in (Text, Überschriften, Listen, Zitat, Codeblock), Nach oben, Nach unten, Duplizieren, Löschen.
- **Ziehen:** am Griff ziehen verschiebt den Block, eine violette Linie zeigt das Ziel, am Rand scrollt die Seite mit. Läuft über Pointer Events, also gleich für Maus, Finger und Stift (HTML-Drag-and-drop funktioniert auf Touch nicht).
- **Tastatur:** Alt+↑ und Alt+↓ verschieben den Block mit dem Cursor.
- Die Willkommensseite hat einen Tipp-Callout zu „/“ und zum Griff (nur für neue Installationen).
- 2 Registry-Einträge sind ersetzt, übrig sind 61.

Bewusst so gelöst, mit Folgen für später:
- Ein Block ist ein Element der obersten Ebene. Eine ganze Liste, Tabelle oder ein Callout ist ein Block. Einzelne Listenpunkte verschiebt man weiter mit Tab/Umschalt+Tab oder per Ausschneiden. Verschachtelte Blöcke mit eigenem Griff wären ein größerer Umbau.
- Am Ende der Seite steht immer ein leerer Absatz (Tiptap-Standard), damit man nach einer Tabelle oder Überschrift weiterschreiben kann.
- Auf dem Handy (unter 640 px) rückt der Text um 36 px ein, damit der Griff Platz hat. Ab Tablet-Breite sitzt er im Rand.

Noch nicht geprüft: Ziehen und Menü auf einem echten Tablet mit Finger und Stift, das Slash-Menü mit der Bildschirmtastatur (Android-Tastaturen melden „/“ teils anders), Bild- und Dateiauswahl über das Slash-Menü in der APK.

### V0.5 — Knowledge Core

Umgesetzt in 0.11 (siehe „Seit 0.11.0“ unter V0.10). Ursprünglicher Plan: Interne Links (`[[Seite]]` oder `@Seite`), automatische Backlinks, Tags (`#schule`), Grundsuche (Titel, Text, Tags, Blöcke). Links werden explizit als `Page A → Page B` gespeichert (Basis für einen späteren Graph).

> **Daily Driver — Meilenstein.** Ab hier ist die App für dich persönlich nutzbar: Editor, Links, Tags, Suche. Bewusster Zwischenstopp, bevor Freihand, Mindmap und Zeichnen (aufwendig, aber eher Zusatz) drankommen.

### V0.6 — Yjs / Offline-First

Die App funktioniert komplett ohne Internet. Y.Doc lokal, später an einen Sync-Server anbindbar.

#### Status V0.6

Gebaut am 10.12.2026 (0.11.3). Offline lief Nodra schon seit V0.2 (Service Worker, Daten in IndexedDB, APK mit allen Dateien). Neu ist die Anzeige:
- Statusleiste unten rechts: „Online“ oder „Offline“ (orange). Antippen erklärt, was ohne Netz geht (alles außer Update-Suche und später KI) und ob die App ohne Netz startet: in der APK immer, im Browser sobald der Service Worker die App gespeichert hat.
- Bricht die Verbindung weg oder kommt zurück, erscheint unten kurz ein Hinweis.
- Grundlage ist `navigator.onLine` mit den Ereignissen `online`/`offline` (`lib/online.ts`). Das meldet nur, ob ein Netz da ist, nicht ob das Internet wirklich erreichbar ist (z. B. WLAN ohne Internet zählt als online).

### V0.7 — Suche & Organisation

Bibliothek als Startseite mit Karten- und Listenansicht und Vorschau-Miniaturen, globale Suche mit Filtern, Suche innerhalb einer Seite, Tag-Filter, zuletzt geöffnet/geändert, Sortierung, Archivieren, Seitenhistorie, Command Palette (`Strg+K`: neue Seite, Seite suchen, Einstellungen, zuletzt geöffnet, Tag suchen, KI fragen). Favoriten und Papierkorb gibt es seit V0.2.

#### Status V0.7

Organisation, Suche, Filter und Archiv kamen mit 0.11.0 (siehe „Seit 0.11.0“). Der Seitenverlauf folgte am 10.12.2026 (0.11.3):
- Neue Dexie-Tabelle `versions` (Datenbank Version 5): kompletter Yjs-Stand der Seite, Wortzahl, Vorschau und Suchtext.
- Beim Speichern legt Nodra höchstens alle 10 Minuten einen Stand an, nur wenn sich etwas geändert hat; der erste entsteht 10 Minuten nach dem ersten Speichern. Je Seite bleiben die letzten 60.
- Seitenmenü → „Verlauf“: Liste nach Zeit mit Wortzahl und Unterschied zu jetzt, Antippen zeigt den Text, „Wiederherstellen“ fragt nach. Vorher wird der jetzige Stand gesichert („vor Wiederherstellen“), Wiederherstellen ist damit selbst umkehrbar. „Stand jetzt sichern“ legt sofort einen an.
- Wiederherstellen ersetzt den Inhalt im laufenden Yjs-Dokument (kein zweites Dokument), damit bleibt es sync-fähig. Gilt für Text-, Zeichnungs-, Freihand- und Mindmap-Seiten.
- Aufräumen von Anhängen berücksichtigt alte Stände, Bilder in früheren Versionen bleiben erhalten. Endgültiges Löschen einer Seite löscht ihre Stände mit. Die Sicherungsdatei (`.nodra`) nimmt den Verlauf nicht mit.

### V0.8 — Freihand

Freihand-Modus mit eigenem Menü: Stift, Marker, Radierer, Farbe und Strichstärke, Auswahl (Lasso) zum Verschieben und Löschen, Formen und Linien (Linie, Pfeil, Rechteck, Kreis), Rückgängig/Wiederholen, Zoom/Pan innerhalb der Fläche, Hintergrund der Fläche (leer, kariert, liniert, Punkte). Bedienung mit Stift, Maus und Touch. Die Freihand-Fläche ist ein **Block** in einer Seite (entschieden am 08.12.2026). Eine GoodNotes-artige Ebene über der ganzen Seite kommt später als Zusatz, wenn der Block nicht reicht. Dazu Vorschau-Miniaturen für die Bibliothek. Handschrift in Text umwandeln bleibt in der Ideensammlung (V1.8).

Das Whiteboard (unendliche Leinwand mit Sticky Notes, Ebenen und Gruppieren) ist gestrichen.

**Engine:** entschieden am 09.12.2026 mit V0.10: eigene SVG-Engine (`lib/draw`), kein tldraw. Freihand setzt darauf auf (Ansicht, Zoom/Pan, Pinch, Pointer Events, Export), Strichglättung zum Beispiel mit perfect-freehand.

#### Status V0.8

Gebaut am 10.12.2026 (0.11.3):
- **Freihand-Fläche als Block:** per „/freihand“, Knopf „Freihand“ unter der Seite oder im Freihand-Menü. Gezeichnet wird direkt in der Seite, sobald oben „Freihand“ gewählt ist (der Rahmen leuchtet violett). In „Schreiben“ steht unter der Fläche „Zeichnen“ und „Entfernen“.
- **Freihand-Seite:** „Neu“ → „Freihand-Seite“ oder im Freihand-Menü. Eine große Fläche, mit Vorschau-Miniatur in der Bibliothek. Filter „Freihand“ in der Bibliothek.
- **Werkzeuge (Freihand-Menü):** Stift (druckempfindlich mit Stift, sonst simuliert), Marker (breit, halbtransparent), Radierer (löscht ganze Striche, auch bei schnellem Wischen), Auswahl (Lasso, dann verschieben, duplizieren, löschen), Linie, Pfeil, Rechteck, Kreis (Umschalt: gerade, Quadrat, Kreis), sechs Farben, drei Stärken, Hintergrund leer, kariert, liniert, Punkte, „Mehr Platz unten“, Rückgängig und Wiederholen je Fläche.
- **Finger:** „Finger zeichnet“ (Standard) oder „Finger scrollt“, dann zeichnen nur Stift und Maus. Handballen werden ignoriert, solange der Stift aktiv war (0,7 s).
- **Technik:** Striche werden mit `perfect-freehand` (MIT, kostenlos) geglättet und als SVG-Pfad gezeichnet. Daten als JSON (`{ v, h, bg, items }`, logische Breite 800) im Attribut des Blocks bzw. im Element „freehand“ der Seite. Änderungen der Fläche gehen nicht in den Rückgängig-Verlauf des Textes, die Fläche hat einen eigenen. Die Fläche wächst automatisch, wenn man nahe am unteren Rand zeichnet. Werkzeug, Farbe, Stärke und Finger-Einstellung bleiben gespeichert.

Bewusst so gelöst: Die Fläche ist immer so breit wie die Seite, Zoom und Verschieben innerhalb der Fläche gibt es nicht (die Seite scrollt). Der Radierer löscht ganze Striche, nicht Teile davon. Handschrift in Text bleibt Platzhalter.

### V0.9 — Mindmaps

Mindmap-Block, dessen Knoten direkt auf Seiten (`[[Formeln]]`) zeigen können. Die Mindmap ist mit dem Knowledge-System verbunden, nicht nur eine Zeichnung.

#### Status V0.9

Gebaut am 10.12.2026 (0.11.3):
- **Als Block** („/mindmap“, Knopf unter der Seite, Schreiben-Menü) und **als Seite** („Neu“ → „Mindmap“). Neue Mindmaps starten mit dem Thema und zwei Ideen.
- **Bearbeiten:** Knoten antippen wählt ihn, oben erscheinen Kind, Daneben, Text, Seite, Farbe, Zuklappen, Löschen. Tastatur: Tab Kind, Enter daneben, F2 oder doppelt antippen Text, Entf löschen, Strg+Z/Umschalt+Strg+Z. Der gewählte Knoten bleibt im Bild.
- **Layout:** beidseitig (Standard), nach rechts oder frei. Einen Knoten ziehen schaltet auf frei und nimmt seine Unterknoten mit. Hauptäste bekommen eigene Farben, jeder Knoten kann eine feste haben.
- **Verlinken:** „Seite“ öffnet eine Suche, der Knoten zeigt danach ein Link-Zeichen und ohne eigenen Text den aktuellen Seitentitel. „Öffnen“ springt hin. Verlinkte Seiten zählen als Verlinkung, unter der Zielseite erscheint die Mindmap bei „Verlinkt von“. Knotentexte sind durchsuchbar.
- **Ansicht:** Hintergrund verschieben, Strg+Mausrad oder zwei Finger zoomen, „Einpassen“, Vollbild (Zurück-Geste beendet es).
- **Technik:** JSON (`{ v, nodes, layout, h }`) im Block-Attribut bzw. im Element „mindmap“ der Seite, eigener Rückgängig-Verlauf, Layout in `lib/mind/types.ts`.

Bewusst so gelöst: Knoten haben eine Zeile Text (lange Texte werden gekürzt angezeigt). Kein Export der Mindmap als Bild (kommt mit V0.11). „Notiz zu Mindmap“ bleibt KI (V0.12).

### V0.10 — Technisches Zeichnen

**Ziel:** Maßstabsgetreue 2D-Zeichnungen nach Normregeln direkt im Workspace, als Zeichenblatt-Block in einer Seite, bedient über den Modus **Zeichnen** mit eigenem Menü, zum Beispiel für die Berufsschule. Die Gruppen unten sind die Gruppen dieses Menüs. Freihand ist für freies Skizzieren, Zeichnen für präzise Zeichnungen.

**Zeichenblatt**
- Blattformate A4 bis A0, hoch und quer, Zeichenrand
- Schriftfeld (Titel, Maßstab, Datum, Name, Blattnummer)

**Maßstab und Koordinaten**
- Maßstäbe wie 1:1, 1:2, 1:5, 1:10, 1:20, 1:50 sowie Vergrößerungen (2:1, 5:1)
- Koordinatensystem in mm, Messen-Werkzeug

**Raster und Fang**
- Rasterweite einstellbar
- Fang auf Raster, Endpunkte, Mittelpunkte, Schnittpunkte
- Ortho-Modus und Winkelfang

**Linienarten (nach DIN)**
- Volllinie breit (Sichtkanten), Volllinie schmal (Maß- und Hilfslinien)
- Strichlinie (verdeckte Kanten), Strichpunktlinie (Mittellinien)
- Bruchlinie (Freihand)

**Geometrie**
- Linie, Polylinie, Rechteck, Kreis, Kreisbogen
- Parallele, Senkrechte, Abrunden, Fase
- Trimmen, Verlängern, Spiegeln, Drehen, Kopieren, Reihe

**Bemaßung**
- Längen, Durchmesser, Radien, Winkel
- Maßhilfslinien und Maßpfeile, Maßzahl automatisch in mm, Normschrift

**Ansichten und Schnitte**
- Vorderansicht, Draufsicht, Seitenansicht (Dreitafelprojektion) mit Ausrichtung
- Schnittdarstellung mit Schnittlinie, Beschriftung (A–A) und Schraffur
- Schraffurmuster, darunter Holz längs und quer

**Layer:** Sichtkanten, Maße, Schraffur, Hilfslinien einzeln ein- und ausblenden.

**Text:** Beschriftung in Normschrift, optional Stückliste als Tabelle.

**Knowledge-Verbindung:** Zeichnung als Block in jeder Seite, Zeichnungsteile mit `[[Seite]]` verlinkbar, Beschriftungen durchsuchbar, Vorschau-Miniatur für die Bibliothek.

**Export:** SVG, PNG und PDF, das PDF maßstabsgetreu (1:1 druckbar). Undo/Redo, Zoom und Pan.

**Nicht Ziel:** 3D, vollwertiges CAD, DXF/DWG-Import. DXF-Export wäre später denkbar.

**Engine:** eigene SVG-Engine, entschieden am 09.12.2026 (siehe Status V0.10).

#### Status V0.10

Gebaut am 09.12.2026, vor V0.5 bis V0.9 vorgezogen. Getestet mit Maus und simulierter Berührung, die Geometrie mit exakten Zahlen, das PDF mit einem PDF-Renderer.

**Wo gezeichnet wird**
- **Zeichnung als eigene Seite:** „Neu“ → „Zeichnung“ in der Bibliothek oder „Neue Zeichnung“ im Zeichnen-Reiter. Die Seite ist das ganze Blatt mit Werkzeugleiste.
- **Zeichenblatt in einer Textseite:** per „/zeichen“, Knopf im Zeichnen-Reiter oder „Zeichnung“ unter der Seite. In der Seite steht eine Vorschau des Blatts, Antippen öffnet den Zeichner im Vollbild. Markiert zeigt die Leiste „Bearbeiten“ und „Entfernen“.
- Gespeichert wird als JSON: beim Zeichenblatt im Attribut des Blocks, bei der Zeichnungsseite in einem Element des Yjs-Dokuments. Duplizieren, Papierkorb und spätere Sicherung laufen damit wie bei Text. Änderungen am Zeichenblatt landen nicht im Rückgängig-Verlauf des Textes. Zeichnungsseiten zeigen in der Bibliothek eine kleine Vorschau, die beim Verlassen der Seite neu erzeugt wird (Feld `thumb` in `pages`).

**Werkzeugleiste (seit 0.10.4, wie bei GoodNotes):** oben eine schmale Zeile mit Gruppen (Auswahl, Zeichnen, Bemaßen, Ändern, Ansichten, Werkstoff, Verbinder, Fang, Layer; seit 0.10.7 mit eigenen Reitern für Werkstoff und Verbinder), darunter eine Leiste nur mit den Werkzeugen der gewählten Gruppe, jeweils Symbol mit Beschriftung. Die aktive Gruppe nochmal antippen blendet die Leiste aus. Ein Tastenkürzel wechselt die Gruppe mit. Ist der Platz zu knapp (Handy, Tablet hochkant, Seitenleiste offen), stehen die Gruppen in einer eigenen Zeile. Rechts oben: Rückgängig, Wiederholen, Fang an/aus, Format und Maßstab des Blatts, Export, Hilfe, **Vollbild** (nur Zeichnung und Werkzeuge, auf Android und im Browser mit echtem Vollbild).

**Blätter:** eine Zeichnung kann mehrere Blätter haben (Reiter unten neben Koordinaten und Zoom). „+“ legt ein leeres Blatt mit gleichen Einstellungen an, das aktive Blatt antippen: Umbenennen, Duplizieren, nach links/rechts, Löschen. Jedes Blatt hat eigenes Format, eigenen Maßstab und eigenen Rückgängig-Verlauf. Im Schriftfeld steht automatisch „1/3“ usw. PDF-Export nimmt alle Blätter als Seiten oder nur das aktuelle. Gespeichert als `{ v: 2, sheets: [...] }`, alte Zeichnungen werden beim Öffnen übernommen.

**Mehrere Maßstäbe auf einem Blatt (seit 0.13.1):** Neben den Blatt-Reitern steht für jede Zeichnung ein Maßstab-Knopf (zum Beispiel `1:10` und `1:1`). Das Maßstab-Symbol daneben legt eine weitere Zeichnung mit eigenem Maßstab auf demselben Blatt an (Aufgabe 2.3: Hauptzeichnung 1:10 mit Teilschnitten 1:1). Antippen eines Knopfs wechselt die aktive Zeichnung, die übrigen stehen blass dahinter; der Augen-Knopf daneben zeigt alle Zeichnungen eines Blatts gleich stark (seit 0.13.2). Der aktive Knopf öffnet: Zeichnung verschieben (ganze Zeichnung ziehen), Maßstab ändern, Auswahl nach … (Objekte in echter Größe an dieselbe Stelle auf dem Papier einer anderen Zeichnung schieben, beide Rückgängig-Verläufe werden geleert), Zeichnung entfernen (auch die erste, wenn es weitere gibt; die nächste wird dann zum Blatt, bei Objekten mit Rückfrage). Alles bleibt in echten Millimetern; jede weitere Zeichnung ist ein eigener Eintrag in `sheets[]` mit `host` (Blatt-ID) und `sheet.off` (Versatz des Nullpunkts auf dem Papier in mm), Format, Norm, Schriftfeld und Stil teilen sich alle Zeichnungen eines Blatts. Das Schriftfeld zeigt alle Maßstäbe („1:10 / 1:1“), PDF, PNG, SVG und die Seitenvorschau geben alle Zeichnungen aus. *Grenzen:* Fang und Auswahl wirken nur in der aktiven Zeichnung, Maße über zwei Zeichnungen gibt es nicht, DXF enthält nur die gewählte Zeichnung, inaktive Zeichnungen sind nur am Bildschirm blass.

**Neue Zeichnung:** fragt zuerst nach dem Blatt (Kacheln A4 quer/hoch, A3 quer/hoch, A2, A5, A1, A0, Frei mit Breite × Höhe), Maßstab und Rahmen (mit Schriftfeld, nur Rahmen oder leeres Blatt).

**Blatt** (Knopf mit Format und Maßstab), drei Reiter. *Blatt:* A5 bis A0, hoch oder quer, freies Format, Rand nach DIN EN ISO 5457 (links 20 mm Heftrand, sonst 10 mm) abschaltbar, Maßstäbe 10:1 bis 1:100 und eigene, Liniengruppe 0,25 bis 1, Norm „DIN 919 Holz“ oder „DIN 406 allgemein“. Auf kleinen Blättern (A5, A4 hoch) wird das Schriftfeld passend verkleinert. *Größen und Abstände:* Maßzahl-Höhe, Maßbegrenzung (Schrägstrich, Pfeil, Punkt) und deren Größe, Nachkommastellen, Abstand der Maßhilfslinie zur Kante und Überstand, Abstand der ersten und weiterer Maßlinien (Einrasten), Standard-Texthöhe, Schraffurabstand, Strichlängen-Faktor, „Auf Norm zurücksetzen“. Einzelne Maße, Hinweise und Texte bekommen in der Auswahl eine eigene Schrifthöhe. Schriftfeld (vereinfacht nach DIN EN ISO 7200, 180 × 31 mm): Benennung, Zeichnungsnummer, Werkstoff, Name, Klasse/Firma, Datum (Knopf „Heute“), Maßstab (automatisch), Blatt. Beim Ändern des Maßstabs bleibt die Zeichnung an ihrer Stelle auf dem Blatt.

**Koordinaten:** alles wird in echten Millimetern gezeichnet (Modell), der Maßstab rechnet aufs Blatt um. Linienbreiten, Strichlängen, Schrift- und Pfeilgrößen sind Blattmaße und ändern sich mit dem Maßstab nicht. Nullpunkt ist die linke untere Ecke des Zeichenrahmens, y zeigt nach oben.

**Zeichnen:** Linie (in Folge), Polylinie (Fertig/Schließen), Rechteck, Kreis, Bogen (Mittelpunkt, Start, Ende, Richtung umschaltbar), Text (Höhe 2,5 bis 10 mm, waagrecht/senkrecht, Vorlagen wie „Vorderansicht“, „Schnitt A–A“). Zahleneingabe in der Leiste unten: Länge und Winkel, Breite und Höhe, Radius oder Ø; Rechnen mit `*` und `/` geht (`600/2`). Tippen einer Ziffer springt ins erste Feld.

**Linienarten (DIN EN ISO 128-20, seit 0.10.5):** Volllinie breit, schmal, sehr breit, Strichlinie (verdeckt), Strichpunktlinie (Mittellinie), Strich-Zweipunktlinie, Freihandlinie (Bruchkante), Hilfslinie (wird nicht gedruckt). Breiten aus der Liniengruppe (0,5: breit 0,5, schmal 0,25). Strichlängen als Vielfache der Linienbreite d: Strichlinie 12d Strich, 3d Lücke; Strichpunktlinie 24d Strich, 3d Lücke, Punkt, 3d Lücke; Strich-Zweipunktlinie entsprechend mit zwei Punkten (bei d = 0,25: Strich 6 mm, Lücke 0,75 mm). Die Striche werden geometrisch erzeugt, nicht als Strichmuster: jede Linie beginnt und endet mit einem langen Strich, Ecken liegen im Strich, die langen Striche werden gleichmäßig gestreckt, Lücken und Punkte bleiben gleich. Bevorzugt wird eine gerade Anzahl Perioden, damit die Mitte im Strich liegt und sich Mittellinien im Strich kreuzen. Sehr kurze Mittellinien (kleine Bohrungen) werden als schmale Volllinie gezeichnet. Der Faktor „Strichlängen ×“ im Blatt-Dialog bleibt.

**Fang (überarbeitet in 0.10.4, ähnlich Vectorworks):** Objektfang auf Endpunkt, Mitte, Mittelpunkt, Schnittpunkt, Quadrant, Lot, auf Objekt (einzeln schaltbar) greift nur in einem kleinen Radius (klein/mittel/groß wählbar, am Finger größer). Spurlinien ziehen nicht mehr ungefragt: erst wenn man etwa 0,5 s auf einem Punkt verweilt, merkt sich Nodra ihn (grünes Kreuz, höchstens 5, Esc löscht sie). Dann erscheinen gestrichelte Hinweislinien mit Beschriftung („waagrecht zum Punkt“, „senkrecht“, „30°“, „Schnitt der Spuren“), sobald man in Flucht oder im Winkel ist, und eingerastet wird nur, wenn man wirklich auf der Linie ist (wenige Pixel). Daneben präzise zeichnen geht damit. Winkelfang mit Schritt 5/15/30/45/90°, Ortho (F8), Raster (automatisch 5 mm auf dem Blatt oder fest; auf Hinweislinien rastet die Länge in Rasterschritten). Alles aus: Magnet oben oder F3, Alt gedrückt halten setzt einen Punkt frei. Spurlinien und Projektionslinien sind die Hilfe für Ansichten: Draufsicht und Seitenansicht richten sich so an der Vorderansicht aus. Am Finger zeigt eine Lupe die Stelle unter dem Finger, gesetzt wird beim Loslassen.

**Bemaßung:** Längenmaß (automatisch waagrecht/senkrecht oder fest, parallel), Kettenmaß (bemaßt in Folge auf derselben Maßlinie), Durchmesser, Radius, Winkel, Hinweislinie mit Pfeil (an einer Kante) oder Punkt (in einer Fläche) nach DIN 919, mit Vorlagen wie „Kiefer massiv“, „Spanplatte 19“, „Dübel Ø8×40“. Messen zeigt Abstand, Δx, Δy und Winkel zwischen zwei Punkten, ohne etwas zu zeichnen. DIN 919 (Holz): Schrägstriche als Maßbegrenzung, Maßlinie läuft 2 mm über, Maßhilfslinien 2 mm von der Kante abgesetzt und 2 mm über die Maßlinie. Die Maßlinie rastet bei 10 mm Abstand zur Kante und dann alle 8 mm ein. Maßzahl 3,5 mm hoch, über der Maßlinie, lesbar von unten und von rechts. Radien und Winkel immer mit Pfeil, Ø und R werden vorangestellt. Maßtext überschreibbar, `<>` steht für den Messwert (z. B. `4x <>`). Bei Platzmangel wandert die Zahl neben die Maßlinie. Liegt die Lage eines Durchmesser- oder Radiusmaßes außerhalb des Kreises, wird es als Hinweislinie mit Pfeil und waagrechter Maßzahl gezeichnet (gut für kleine Bohrungen, z. B. „2x Ø8“).

**Ändern:** Verschieben, Kopieren (mehrfach), Drehen (Winkel oder +90/−90/180), Spiegeln (Original behalten wahlweise), Skalieren (Faktor oder Referenzpunkt, wahlweise als Kopie; Maße zeigen danach weiter das echte Maß, gedacht für Einzelheiten 2:1 oder 5:1), Kopieren/Ausschneiden/Einfügen (Strg+C/X/V, auch zwischen Blättern und Zeichnungen), Alles auswählen (Strg+A), Trimmen, Verlängern, Parallele, Abrunden, Fase, Reihe (Anzahl, Abstand X/Y), Löschen, Auflösen (Polylinie zu Linien). Polylinien werden für Trimmen, Abrunden und Fase automatisch aufgelöst. Auswahl per Antippen (Umschalt/Strg für mehrere), Rahmen von links (ganz drin) oder rechts (berührt), Griffe an Punkten zum Ziehen. Ein Feld zeigt zur Auswahl Linienart, Text, Maßtext, Schraffur, Hinweistext und Aktionen, bei Linien Länge und Winkel, bei Kreisen und Bögen Radius und Ø zum direkten Ändern.

**Ansichten und Schnitte:** Projektionslinie (waagrecht, senkrecht, 45°, 135°, unendlich, nicht gedruckt), Mittellinienkreuz für Kreise (3 mm über den Rand), Schnittverlauf mit Buchstaben (A, B, …), breiten Enden und Pfeilen in Blickrichtung. Schraffur durch Antippen einer Fläche: die Fläche wird aus allen Kanten gesucht, Löcher darin werden ausgespart, Mittel- und verdeckte Linien zählen nicht als Grenze. Muster nach DIN 919: Holz quer (Hirnholz, 45°), Holz längs (parallel zur Faser), Holzwerkstoff (quer zur Platte, Abstand halbe Plattendicke) als schmale Freihandlinie, dazu „Allgemein/Metall“ als gerade 45°-Schraffur. Richtung wechselbar, Abstand automatisch (3 mm) oder fest.

**Werkstoff (seit 0.10.5, Werkzeug „Werkstoff“ unter Schnitte, Taste W):** in eine Schnittfläche tippen, Werkstoff wählen. Schraffur, Kurzzeichen und Hinweise entstehen daraus nach DIN 919-1, erneutes Antippen ändert sie. Deutsche Kurzzeichen.
- *Vollholz:* Holzarten nach DIN 4076-1 (KI, FI, TA, LA, DGA, BU, EI, ES, AH, BI, ER, KB, NB, LI, PA, RU, ROB, TEK), quer zur Faser 45°, längs parallel zur Faser, kleine Querschnitte enger.
- *Plattenwerkstoffe:* P2, P3, P5, MDF, HDF, HB, OSB, VP, ST, STAE, SWP, LVL. Schraffur quer zur Platte, Abstand halbe Dicke. Die Dicke wird aus der Zeichnung erkannt (auf 0,5 mm gerundet). Bei ST und STAE die Mittellage als Pfeil (längs) oder Kreuz (Hirnholz).
- *Sonstiges:* Glas, ESG, VSG (Gruppen kurzer Schrägstriche), Stahl, Alu, Kunststoff (gerade 45°), Dämmstoff (Zickzacklinie). Glas und Dämmstoff sind vereinfacht dargestellt.
- *Beschriftung:* das Kurzzeichen mit Nenndicke steht in der Schnittfläche (z. B. „P2 19“), die Schraffur ist dahinter ausgespart. Passt es nicht hinein, kommt es per Hinweislinie mit Punkt daneben. Freier Zusatz möglich. In der Auswahl: Beschriftung aus, Hinweise auf die andere Seite.
- *Oberfläche:* Furnier (Holzart, Dicke, angegeben nur wenn ≠ 0,5 mm), HPL (Dicke) und Melamin (MFB). Nachträglich beschichtet (Furnier, HPL): Linie 30 mm lang, 1 mm unter der Oberfläche auf der beschichteten Seite (oben/rechts, unten/links oder beide), Schraffur in diesem Streifen ausgespart, Hinweis „Furnier NB, beidseitig“. MFB: „MFB“ vor dem Kurzzeichen und Begleitlinien am Kurzzeichen auf den beschichteten Seiten.
- *Kanten:* Anleimer (Holzart, Dicke), ABS, Furnierkante, Melaminkante, HPL, je Ende oder beide, als Hinweislinie mit Pfeil an die Stirnseite (z. B. „ABS 2,0“, „Anleimer EI 5“).

**Seit 0.10.6:**
- *Hinweise verschiebbar:* Werkstoff-Schraffur oder Verbinder antippen, die Griffe an Kurzzeichen, Furnier- und Kantenhinweis ziehen. Liegt das Kurzzeichen danach in der Fläche, steht es dort ohne Hinweislinie. „Hinweise zurücksetzen“ stellt die automatische Lage wieder her.
- *Schraffur folgt Kanten:* jede Schraffur merkt sich den angetippten Punkt. Ändert sich eine Kante in ihrer Nähe (Griff, Verschieben, Trimmen, Löschen), wird die Fläche neu gesucht, Muster, Winkel und Abstand aus dem Werkstoff neu berechnet. Eine erkannte Plattendicke wird mitgeführt. Ist die Fläche danach offen oder fünfmal größer bzw. kleiner, bleibt die alte Schraffur stehen. Ältere Schraffuren ohne gespeicherten Punkt bekommen einen aus ihrer Fläche.
- *Bögen:* Tangentenfang (vom letzten Punkt an Kreis oder Bogen), Abrunden zwischen Linie und Bogen, Bogen und Bogen sowie mit Kreisen (Kreise bleiben ganz), Verlängern von Bögen bis zur nächsten Kante. Fase bleibt bei Linien.
- *Furnierrichtung (Taste U):* Doppelpfeil in der Ansicht, Sichtseite als Volllinie, Rückseite als Strichlinie, mit optionaler Beschriftung. Im Werkstoff-Fenster „Kante überfurniert“: die Beschichtungslinie läuft bis über die Kante.
- *Positionsnummern (Taste N):* ins Teil tippen (Punkt), dann Stelle der Nummer im Kreis. Die Nummer zählt hoch, ein Teil mit Werkstoff behält in allen Ansichten seine Nummer. In der Stückliste „Aus Positionen füllen“: Positionen aller Blätter, Werkstoff samt Furnier und Maße (Länge und Dicke bei Platten, Querschnitt bei Vollholz) aus der Schraffur, eigene Einträge bei Menge und Benennung bleiben.
- *Schneller bemaßen:* „Teil bemaßen“ (Q) setzt Länge unten und Breite rechts im ersten Maßlinienabstand. „Maßkette“ (Z) bemaßt beliebig viele Punkte auf einer Maßlinie, wahlweise mit Gesamtmaß eine Stufe weiter außen.
- *Verbindungsmittel (Taste V):* Runddübel, Schrauben (Spanplattenschraube, DIN 7997, DIN 7996, Antrieb PZ/TX/Schlitz), Nägel, Flachdübel Nr. 0/10/20, Domino, Topfband. Gezeichnet nach DIN 919 als Strichpunktlinie, die 2 mm vor dem Werkstück beginnt und so lang ist wie das Teil, mit Normangabe wie „4x Spanplattenschraube 4,0 x 30 PZ“ oder „Dübel Ø 8 x 40 - BU“.
- *DXF-Export (R12):* Kanten, Kreise und Bögen als echte DXF-Objekte in Modell-mm (1:1, für CNC und CAD), Linientypen nach ISO 128 (DASHED, CENTER, PHANTOM), Layer KANTEN, VERDECKT, MITTELLINIEN, BEMASSUNG, SCHRAFFUR, TEXT, RAHMEN. Beschriftung, Maße und Schraffur kommen als Linien mit, Hilfslinien nicht. Geprüft mit ezdxf.
- *Behoben:* Nach Änderungen unter „Größen und Abstände“ zeichneten vorhandene Maße und Texte erst nach ihrer nächsten Änderung neu (Zwischenspeicher ohne Stil im Schlüssel).

**Seit 0.10.7:**
- *Größen und Abstände:* zusätzlich einstellbar sind Schrifthöhe von Hinweisen, Werkstoff-Kurzzeichen, Positionsnummern, Ansichtsnamen und Schriftfeld (Werte und Benennung), Abstand der Maßzahl zur Maßlinie, Abstand und Höhe der Hinweistexte, Länge und Lage der Furnierlinie, Vorlauf der Verbinder, Überstand der Mittellinien, Schrift senkrecht oder kursiv. „Alle 1,8 … 10“ setzt die Schrifthöhen in einem Zug. Positionsnummern, Verbinder, Werkstoff-Hinweise, Furnierrichtung und Oberflächenzeichen haben zusätzlich je Objekt eine eigene Schrifthöhe.
- *Schriftfeld direkt bearbeiten:* ins Feld tippen (Name, Klasse, Datum, Blatt, Benennung, Werkstoff, Zeichnungsnummer), es erscheint ein Eingabefeld ohne Rahmen genau im Feld. Enter oder daneben tippen übernimmt, Esc verwirft. Datum ist mit heute vorbelegt. Maßstab öffnet die Blatt-Einstellungen.
- *Eigene Reiter:* „Werkstoff“ (Werkstoff, Schraffur, Furnierrichtung, Oberfläche, Position, Stückliste) und „Verbinder“ (je Art ein Knopf mit eigenem Symbol, „Maße, Norm“, Umschalter Achse/Bohrbild).
- *Verbindungsmittel nach Norm:* Holzdübel DIN 68150, Holzschrauben DIN 7997/7996/7995 (Antrieb Z oder H), DIN 97/96/95 (Schlitz), Sechskant-Holzschraube DIN 571, Spanplattenschraube (ohne DIN, PZ/TX/PH), Drahtstifte DIN 1151 Form A/B und DIN 1152, Flachdübel Gr. 0/10/20, Domino, Topfbandbohrung, Exzenterverbinder, Konfirmat, Einschraubmuffe, Bodenträgerbohrung. Ø und Länge frei oder aus üblichen Größen, Holzart, Werkstoff (St, St verzinkt, A2, Ms), Anzahl. Angabe zum Beispiel „Holzschraube DIN 7997 – 4 x 30 – Z – St“ oder „Holzdübel DIN 68150 – 8 x 40 – BU“. Darstellung als Achse (Strichpunktlinie, Schnitt und Seitenansicht) oder als Bohrbild (Kreis mit Mittellinienkreuz, Draufsicht), im Bohrbild auch als Reihe mit Abstand (z. B. 5 Bodenträgerbohrungen, Abstand 32). Die Stückliste übernimmt Verbinder als eigene Zeilen mit Gesamtanzahl.
- *Oberflächenangabe nach DIN EN ISO 1302:* Grundsymbol, Materialabtrag oder ohne Abtrag, mit Text wie „geschliffen“, „lackiert“, „Ra 3,2“. Steht senkrecht auf der angetippten Kante, auf der gewählten Seite.
- *Hervorheben beim Ändern von Zahlen:* In der Auswahl leuchtet orange auf, was sich ändert, solange man im Feld ist. Linien: Länge und Winkel, wahlweise mit festem Anfang, fester Mitte oder festem Ende. Rechtecke: Breite und Höhe. Andere Polylinien: jede Seite einzeln. Kreise und Bögen: Radius und Ø.
- *Maß ändert das Teil:* Ein Maß antippen, unter „Maß ändert das Teil“ den neuen Wert eingeben. Alle Ecken der Ansicht auf der bewegten Maßgrenze wandern mit (rechts/oben oder links/unten wählbar), andere Maße an diesen Kanten auch, Schraffuren folgen. Bei Ø- und R-Maßen ändert sich der Kreis.
- *Vorschau der Zahleneingabe:* Beim Tippen von Länge, Winkel, Breite, Höhe oder Radius unten zeigt das Blatt sofort, welche Linie entsteht.
- *Behoben:* Prüfung auf Rechteck las über das Ende der Punktliste hinaus, die App stürzte beim Auswählen eines Rechtecks ab (vor Auslieferung gefunden).

**Seit 0.11.0 (App, Schreiben, Organisation):**
- *Statusleiste:* Die ganze App hält oben Abstand zur Statusleiste des Tablets. Nodra liest den Wert von Android (CSS `env()` und die Variable `--safe-area-inset-top`, die Capacitor 8 setzt). Meldet die WebView nichts, nimmt Nodra in der APK 28 px. Zusätzlich einstellbar unter Einstellungen → Erscheinung → „Abstand oben“ (Auto, +8 … +32). Unten genauso für die Navigationsleiste.
- *Blöcke löschen:* Unter jeder Zeichnung stehen „Bearbeiten“ und „Entfernen“. Auf dem Tablet holt Antippen einer Zeichnung oder Datei auch den Block-Griff dorthin, „Löschen“ im Block-Menü geht damit für alle Blöcke.
- *Auswahl aufheben:* Tippen neben das Blatt, auf den Rand oder unter den Text hebt die Auswahl eines Bildes, einer Zeichnung oder Datei auf.
- *Weißes Blatt:* Einstellungen → Erscheinung oder Seitenmenü → „Weißes Blatt an“. Die Textseite wird weiß wie Papier mit schwarzer Schrift und Schatten, auch im dunklen Design.
- *Workspaces bearbeiten:* im Workspace-Menü oben links. Umbenennen, Reihenfolge, löschen (mit Bestätigung, löscht alle Seiten und Ordner darin endgültig; der letzte Workspace bleibt).
- *Ordner wie Google Drive:* beliebig verschachtelt, in der Seitenleiste als aufklappbarer Baum, in der Bibliothek als Kacheln mit Pfad oben. Seiten per Ziehen auf einen Ordner (Seitenleiste und Bibliothek, auf Touch lange drücken), per Menü „Verschieben“ (auch in einen anderen Workspace) oder direkt im Ordner neu anlegen. Ordner löschen legt die Seiten darin in den Papierkorb. Wiederhergestellte Seiten ohne Ordner landen oben.
- *Verlinkung:* `[[` tippen, Seite wählen oder neu anlegen. Der Link zeigt immer den aktuellen Titel, gelöschte Seiten erscheinen durchgestrichen. Auch über den Link-Dialog und das Slash-Menü („Link zu Seite“). Unter jeder Seite „Verlinkt von“ mit allen Rückverweisen.
- *Tags:* unter dem Titel mit „+ Tag“ (mit Vorschlägen) oder als `#wort` im Text (wird farbig). Seitenleiste zeigt alle Tags mit Anzahl, Antippen filtert die Bibliothek. Verwalten seit 0.11.4, siehe unten.
- *Suche:* Volltext über Titel, Text und Tags, mit Treffer-Ausschnitt und Markierung, Filter nach Tag und Art, Sortierung. Strg+K sucht ebenso, `#` sucht Tags. Ältere Seiten bekommen ihren Suchtext beim ersten Start einmalig nachgetragen.
- *Bibliothek:* Filter (Alle, Seiten, Zeichnungen) und Sortierung (zuletzt geändert, erstellt, Name, eigene Reihenfolge) funktionieren und bleiben gespeichert.
- *Archiv:* Seiten archivieren und zurückholen. Archivierte Seiten verschwinden aus Listen, bleiben aber verlinkbar.
- *Updates in der App:* siehe Abschnitt „Updates in der App“ oben. Die Version steht klein unten in der Seitenleiste.

**Seit 0.11.0 (Zeichnen):**
- *Schmalere Leisten:* obere Leiste, Gruppenreiter, Werkzeugleiste und Statuszeile sind flacher (auf dem Tablet zusammen etwa 40 px weniger). Im Vollbild sitzen die Gruppenreiter ab 1180 px Breite in der oberen Leiste, dann bleiben über dem Blatt nur noch 101 px.
- *Aufgabe:* Knopf „Aufgabe“ oben öffnet rechts ein Feld für Aufgabentext und Fotos vom Arbeitsblatt. Bild antippen zeigt es groß. Wird mit der Zeichnung gespeichert, ein Punkt am Knopf zeigt, dass es eine Aufgabe gibt.
- *Abrundung bleibt verbunden:* Radius eines Bogens ändern, der zwischen zwei Linien sitzt, rundet neu ab: Der Bogen bleibt tangential, die Linien werden passend gekürzt oder verlängert. Gilt auch für „Maß ändert das Teil“ an R-Maßen. Ist der Radius zu groß für die Linien, kommt eine Meldung.
- *Längen bleiben verbunden:* Länge einer Linie ändern streckt die Kontur wie in CAD: Kanten quer zur Bewegung wandern mit, parallele werden länger oder kürzer, Abrundungen wandern mit, Maße an den Punkten auch. Beim Winkel ziehen nur die anschließenden Endpunkte nach. Der feste Punkt (Anfang, Mitte, Ende) bleibt immer fest. Abschaltbar mit „Angeschlossene Kanten mitziehen“.

Bewusst so gelöst: Ordner sind alphabetisch sortiert und lassen sich per Menü verschieben, nicht per Ziehen. Links zeigen auf Seiten-IDs, ein umbenannter Titel stimmt deshalb immer. Abrunden neu berechnen geht nur zwischen zwei Linien, nicht zwischen Linie und Bogen. Das Strecken arbeitet über Endpunkte, die auf 0,01 mm übereinanderliegen, Polylinien und Rechtecke ziehen nur den berührten Punkt mit.

10 Registry-Einträge sind ersetzt, übrig sind 37.

Noch nicht geprüft: Update-Installation in der echten APK (das Plugin ist gegen die Capacitor-Schnittstellen geprüft, aber hier nicht mit dem Android-SDK gebaut), Statusleisten-Abstand auf deinem Tablet, Ziehen in Ordner mit echtem Finger.

**Seit 0.11.1:**
- *Willkommen-Ordner:* Neue Installationen starten direkt auf der Seite „Willkommen in Nodra“ (Anleitung mit Checkliste, Links, Tags, Toggles), dazu „Lernzettel: Holzverbindungen“ (Tabelle, Formeln, Tags, Rückverweis) und „Beispiel: Korpus“ (A3, M 1:5, Vorderansicht und Schnitt A–A, Werkstoff MFB P2 19 und HDF 3, Positionen, Stückliste, Aufgabe). Neu anlegen jederzeit unter Einstellungen → Über → Beispielseiten. Die alte Beispielseite bleibt bei bestehenden Installationen, wie sie ist.
- *Alle Daten sichern:* Einstellungen → Daten & Sync → „Sichern“ schreibt alle Workspaces, Ordner, Seiten, Zeichnungen und Anhänge in eine `.nodra`-Datei (gzip-JSON). „Datei wählen“ spielt sie ein: *Zusammenführen* behält alles Lokale, Neueres gewinnt, Seiteninhalte werden über Yjs vereint (nichts geht verloren); *Ersetzen* löscht alles auf dem Gerät vorher. Danach lädt die App neu. Das ist die Brücke zwischen Tablet und PC, bis es Sync gibt.
- *Dateien in der APK:* Sicherung und Zeichnungs-Exporte (PDF, SVG, PNG, DXF) landen in der App unter „Dokumente/Nodra“, klappt das nicht, öffnet sich Teilen. Dateien in Seiten öffnen sich über Teilen. Dafür die offiziellen Plugins `@capacitor/filesystem` und `@capacitor/share`. Im Browser bleibt es ein normaler Download.

Bewusst so gelöst: Zusammenführen auf zwei frisch installierten Geräten ergibt zwei Willkommen-Ordner, weil jede Installation eigene IDs hat. Endgültig Gelöschtes kann durch Zusammenführen zurückkommen (es gibt noch keinen Löschvermerk, siehe V0.2).

1 Registry-Eintrag ist ersetzt, übrig sind 36.

Noch nicht geprüft: Speichern unter „Dokumente/Nodra“ und Teilen in der echten APK.

**Seit 0.11.2 (Beobachtungen vom 09.12.2026, der Rest steht unter „Offene Beobachtungen“):**
- *Ecke schließen:* Eine Rundung oder Fase löschen (Entf, Radierer, Ausschneiden) führt die beiden Kanten wieder bis zur Ecke, wenn sie vorher verbunden waren. Rundungen erkennt Nodra an den tangential anschließenden Linien, Fasen am Merkmal `ch` (neu angelegte) oder, bei älteren, an gleich langen Schenkeln. Normale Kanten (Rechteck, Vieleck) bleiben offen.
- *Linien verbinden und teilen:* Zwei Linien gleicher Art in einer Flucht, die sich am Ende berühren und an deren Stoß nichts anderes hängt, werden eine Linie (die ältere behält ihre ID). Endet eine Linie gleicher Art mitten auf einer anderen, wird diese dort geteilt, in jedem Winkel. Wird der Abzweig gelöscht, wächst sie wieder zusammen. Geprüft wird nur um geänderte Punkte, im selben Rückgängig-Schritt. Mittellinien und andere Linienarten teilen keine Kanten. Polylinien und Rechtecke bleiben ein Objekt.
- *Auswahl:* Standard ist „berührt“: Der Rahmen muss ein Objekt nur streifen. Umschaltbar unter Auswahl auf „ganz drin“ oder „nach Richtung“ (wie bisher). Neu ist das Lasso: frei umkreisen statt Rechteck.
- *Spurpunkte:* höchstens 3 (einstellbar 1 bis 5), Verweilzeit 0,25 bis 1 s. Nochmal auf einem grünen Kreuz verweilen entfernt es. Oben links zeigt „Spuren 2/3“ die Anzahl, Antippen löscht alle (wichtig am Tablet ohne Esc).
- *Einstellungen bleiben:* Fang und Verhalten werden gespeichert (`nodra-draw-snap`, `nodra-draw-beh` in localStorage, je Gerät). Ecke schließen, Verbinden und Teilen sind unter Fang → Verhalten abschaltbar.
- *Furnierlinie:* beginnt jetzt an der Kante und läuft von dort 30 mm nach innen (statt mitten im Teil). Im Werkstoff-Fenster „Ganze Länge“ oder unter Größen und Abstände Länge 0 zieht sie über das ganze Teil. „Kante überfurniert“ führt sie über angesetzte Kanten.
- *Kanten werden gezeichnet:* Anleimer als Vollholz-Streifen mit Hirnholz-Schraffur, ABS, Melamin, HPL und Furnierkante als Linie an der Stirnseite. Wahlweise im Umriss (Standard, die Kante gehört zum gezeichneten Maß), angesetzt (außen an den Umriss) oder nur beschriftet.
- *Aufgabe:* Fotos in der Aufgabe haben „Bearbeiten“ und öffnen den Bildeditor (Zuschneiden, Drehen, Entzerren, Dokument-Modus). Das Ergebnis ersetzt das Bild, das Original bleibt im Anhang.
- *Zurück-Geste (Android):* schließt immer zuerst das Oberste: Menü, Fenster, Popup, Seitenleiste, Aufgabe; im Zeichner dann laufende Aktion, Werkzeug, Auswahl, Vollbild, Zeichenblatt. Danach geht es zur vorherigen Ansicht (Seite, Ordner, Bibliothek). Erst wenn nichts mehr offen ist, wird die App minimiert (nicht beendet). Dafür das offizielle Plugin `@capacitor/app` und ein Stapel in `lib/back.ts` (`useBack`).
- *DIN-Übersicht:* Knopf „DIN“ im Zeichner. Linien, Bemaßung, Schrift, Werkstoffe und Schraffur, Verbindungsmittel und Symbole, jeweils mit der echten Engine gezeichnet, mit Normbezug und den Werten des Blatts. Rechts lassen sich die zugehörigen Größen und Abstände ändern und je Bereich auf die Norm zurücksetzen.
- *Behoben:* Doppeltes Antippen im Linien-Werkzeug legte eine Linie der Länge 0 an, die später das Verbinden blockierte.
- *Icon und Ladebildschirm:* Das Icon bleibt in der Form, bekommt aber einen rosa Schein unten rechts, eine feine Lichtkante, einen Schein hinter dem oberen Knoten und ein Glanzlicht. Der Ladebildschirm hat jetzt wandernde Farbschleier, ein Zeichenraster, das zur Mitte ausläuft, Kanten, die sich zeichnen, Knoten, die nacheinander aufploppen, einen Glanzstreifen, pulsierende Ringe, den Schriftzug Buchstabe für Buchstabe und „Notizen · Zeichnen · Wissen“. Er steht mindestens 1,35 s statt 1,05 s. Bei „Bewegung reduzieren“ ist alles statisch.

Bewusst so gelöst: Verbinden und Teilen greifen nur bei Linien (nicht bei Polylinien) und nur bei gleicher Linienart. Bestehende Zeichnungen werden beim Öffnen nicht umgebaut, erst wenn an einer Stelle etwas geändert wird. Eine Kante „im Umriss“ verkürzt die Platte nicht, die Platte geht bis zur Trennlinie.

Noch nicht geprüft: Zurück-Geste in der echten APK (im Browser über `window.__nodraBack()` getestet), Lasso mit Finger und Stift auf dem Tablet.

**Seit 0.11.3 (Zeichnen, nach den Beobachtungen vom 09.12.2026):**
- *Hinweise kleiner:* Standard für Hinweise und Werkstoff-Kurzzeichen jetzt 2,5 mm bei Liniengruppe 0,5 (1,8 bei 0,35, 3,5 bei 0,7). Bestehende Blätter mit den alten Standardwerten werden beim Öffnen umgestellt, eigene Werte bleiben.
- *Hinweislinie nach ISO 128-22:* endet mit einem kurzen waagrechten Stück, der Text steht mittig dahinter (statt auf einer Unterstreichung). An Kanten ohne Zeichen, in Flächen mit Punkt. Beides umstellbar in der DIN-Übersicht unter Bemaßung („auf Bezugslinie“, „mit Pfeil“). Das Hinweis-Werkzeug behält den gewählten Pfeil.
- *Hinweise frei legen:* Werkstoff- und Verbinder-Hinweise sucht Nodra beim Anlegen einen Platz ohne Kreuzung mit Kanten, Schraffur, anderen Hinweisen und dem Teil selbst, innerhalb des Zeichenrahmens. Auch das Kurzzeichen in der Fläche weicht Dübeln aus. „Hinweise ordnen“ (Werkstoff und Verbinder) legt alle neu, „Hinweise neu legen“ in der Auswahl nur einen. Selbst verschobene bleiben, bis man neu legen lässt.
- *Furnier:* Standard ist jetzt Holzart und Dicke neben der Beschichtung (parallel, außen) mit Faserrichtung als Doppelpfeil (längs) oder Kreuz (quer). „Mit Hinweislinie“ zeigt die alte Langform.
- *Kanten nicht ausschreiben:* Eingezeichnete Anleimer und Kanten bekommen keinen Hinweis mehr, „Zusätzlich beschriften“ holt ihn zurück. Das Kurzzeichen der Platte sitzt in der Mitte ohne eingelassene Kanten.
- *Seiten einzeln:* Im Werkstoff-Fenster zeigt eine kleine Skizze das Teil in seiner Lage. Oberfläche (lange Seiten) und Kanten (Enden) einzeln antippen, die Beschreibung nennt oben, unten, links oder rechts. Auf dem Blatt leuchten die gewählten Seiten orange, solange das Fenster offen ist.
- *Dübel nach Norm:* Holzdübel, Domino und Flachdübel im Schnitt als Umriss (breite Volllinie, nicht geschnitten) mit Bohrung, die je Ende um die Luft tiefer ist, und durchgehender Mittellinie. Die Schraffur der Teile bleibt in der Bohrung frei. „Nur Mittellinie (vereinfacht)“ zeigt die alte Darstellung. Gesetzt wird mit der Mitte auf der Fuge (oder „Am Ende ansetzen“).
- *Länge und Luft:* Im Verbinder-Fenster Luft je Ende (0 bis 3 mm, frei), in der Auswahl direkt Ø, Länge und Luft. Beim Dübel auf der Fuge bleibt die Mitte fest.

Bewusst so gelöst: Die Darstellung der Dübel (Umriss, Bohrung mit Luft, keine Schraffur im Dübel) folgt der allgemeinen Regel, dass Stifte und Dübel im Längsschnitt nicht geschnitten werden, und den Lehrunterlagen. DIN 919-1 selbst lag nicht vor. Wenn die Berufsschule es anders zeigt, ist es über die Einstellungen schnell änderbar. Die automatische Lage der Hinweise ist eine Suche über Kandidaten (16 Richtungen, 6 Abstände), kein vollständiges Layout aller Hinweise gleichzeitig.

**Seit 0.11.4 (Tags und Maße):**
- *Tags verwalten:* Knopf neben „Tags“ in der Seitenleiste oder Strg+K → „Tags verwalten“. Liste mit Anzahl der Seiten, Suche, Sortierung nach Anzahl oder Name (wird gemerkt). Je Tag: Farbe (9 Farben oder Standard), Umbenennen, Löschen, Antippen zeigt die Seiten.
- *Umbenennen und Zusammenführen:* ein Ablauf. Heißt der neue Name wie ein vorhandener Tag, wird zusammengeführt (Knopf zeigt „Zusammenführen“). Geändert werden eigene Tags unter dem Titel und `#wörter` im Text, auch in Seiten, die gerade nicht offen sind. Fett, kursiv usw. bleiben, Code und Links werden nicht angefasst. Groß- und Kleinschreibung zählt nicht als Unterschied, außer man ändert genau sie.
- *Löschen:* entfernt den Tag von allen Seiten. Im Text bleibt das Wort stehen, nur ohne #.
- *Farben:* in der Seitenleiste und unter dem Seitentitel. Gespeichert in `meta` (Schlüssel `tagColors`), in der Sicherung enthalten (beim Zusammenführen einer Sicherung gewinnen die Farben im Gerät).
- *Maße ordnen:* Knopf in Bemaßen, bei gewählten Maßen auch in der Auswahl. Längenmaße (waagrecht, senkrecht) einer Seite einer Ansicht kommen nach DIN 406 in Reihen: erste Maßlinie im Abstand „Erste Maßlinie“ (10 mm) von der Ansicht, jede weitere „Weitere Maßlinien“ (8 mm) weiter außen. Kurze Maße innen, lange außen, Maßketten bleiben in einer Reihe, bei gleicher Länge Kette vor Gesamtmaß. Kurze Maße, deren Zahl außen steht, bekommen Platz dafür. Maße, die bewusst in der Ansicht stehen, bleiben. Mit Auswahl wird nur deren Seite geordnet. Doppelte Maße werden gemeldet.
- *Automatisch:* „Teil bemaßen“ und „Maßkette“ legen neue Maße gleich in die nächste freie Reihe, vorhandene bleiben stehen. Abschaltbar unter Fang → Verhalten.
- *Einführung (vorgezogen aus 0.12):* geführte Touren, die nacheinander die Bedienelemente hervorheben und die Regeln dazu erklären. Zeichnen: Fragezeichen → „Einführung starten“, 12 Schritte (Blatt, Gruppen, genaue Maße, Fang und Spurpunkte, Auswahl, Linien verbinden, Werkstoff, Verbinder, Bemaßen, DIN-Übersicht, Hilfe und Zurück-Geste). Freihand: Leiste Freihand → „Einführung“, 7 Schritte. Ein Punkt am Knopf zeigt, solange man sie noch nicht gesehen hat (je Gerät gemerkt). Weiter mit Knopf, Enter oder Pfeiltasten, Esc oder Zurück-Geste beendet. Die Willkommensseite nennt beide und erklärt jetzt auch Freihand, Mindmaps und den Verlauf (nur bei neuen Installationen oder Beispielseiten neu anlegen).

Bewusst so gelöst: Die Ansicht für „Maße ordnen“ ist dieselbe wie beim Benennen (zusammenhängende Kanten). Schräge, Durchmesser-, Radius- und Winkelmaße bleiben, wie sie sind. Der Seitenverlauf ist nicht in der Sicherung (die Datei bliebe sonst sehr groß).

**Seit 0.12.0 (Zeichnen):**
- *Verbinder an der Fuge:* Schalter „An Fuge“ im Reiter Verbinder (Standard an). Ein Tipp auf die Kante, an der zwei Teile aneinanderstoßen, genügt. Nodra sucht die beiden Teile (Werkstoff-Schraffuren, sonst geschlossene Flächen), den gemeinsamen Abschnitt der Fuge und wie tief jedes Teil in Achsrichtung ist. Lage: mittig auf der Fuge oder an der Tippstelle.
- *Regeln je Art:* Runddübel, Domino, Flachdübel sitzen verdeckt quer in der Fuge, in beiden Teilen; ins dünne Teil höchstens 2/3 der Dicke, Länge passend aus den Normgrößen (meist 40). Schrauben, Nägel, Konfirmat gehen von außen durch das dünnere Teil ins andere, nie durch; Schraube etwa 2,5-mal, Nagel 3-mal so lang wie das Teil dick ist. Umschalter „Vom dicken Teil“. Warnungen: Fuge zu schmal, Verbinder zu lang oder zu kurz, zweites Teil zu dünn, Schraube ins Hirnholz von Vollholz. Im Verbinder-Fenster steht die Regel zur gewählten Art.
- *Layer:* 15 statt 7, in drei Gruppen. Linien: Kanten, verdeckte Kanten, Mittellinien, Hilfslinien. Werkstoff: Schraffur (nur das Muster), Werkstoff-Hinweise, Furnier und Beschichtung, Kanten und Anleimer, Verbinder. Beschriftung: Bemaßung, Positionsnummern, Symbole, Schnitte, Text, Stückliste. Jeder Layer sichtbar, druckbar und sperrbar (gesperrt: sichtbar, aber nicht wählbar oder änderbar). Die Teile einer Werkstoff-Schraffur liegen auf eigenen Layern. „Alle einblenden und entsperren“. Im DXF eigene Layer.

Bewusst so gelöst: Ohne Werkstoff-Schraffur erkennt „An Fuge“ auch geschlossene Flächen, dann kann aber auch ein Hohlraum als Teil gelten. Gibt es in der Zeichnung Werkstoffe, braucht die Fuge auf beiden Seiten einen. Ausgesparte Schraffur unter einem ausgeblendeten Hinweis bleibt ausgespart. Ältere Zeichnungen übernehmen die neuen Layer eingeblendet. Verleimen fehlt noch, die Darstellung der Leimfuge wird erst belegt.

**Ansichten benennen (Werkzeug „Benennen“, Taste B):** in eine Ansicht tippen, Bezeichnung wählen. Vorschläge: alle Schnitte der Zeichnung („Schnitt A–A“, noch nicht benutzte zuerst), Vorderansicht, Draufsicht, Seitenansichten, Rückansicht, Untersicht, Einzelheit. Die Ansicht wird aus zusammenhängenden Kanten erkannt, die Bezeichnung steht mittig darunter (5 mm hoch), unter den Maßen.

**Stückliste:** Knopf in der Werkzeugleiste. Tabelle mit Pos., Menge, Benennung, Werkstoff, Maße L × B × D, Kopfzeile unten, sitzt bündig über dem Schriftfeld (180 mm breit) und lässt sich verschieben. Zu lange Einträge werden kleiner geschrieben und notfalls gekürzt.

**Layer:** Kanten, verdeckte Kanten, Mittellinien, Bemaßung, Schraffur, Text und Schnitte, Hilfslinien. Jeder Layer einzeln sichtbar und einzeln druckbar.

**Export:** PDF als Vektor in echter Blattgröße (eigener PDF-Schreiber, ohne Bibliothek), SVG in Millimetern, PNG mit 200 dpi. Zum Drucken „Tatsächliche Größe“ bzw. 100 % wählen. Dateinamen ohne Umlaute (ä wird ae, Ø wird D), weil manche Browser Umlaute in Download-Namen verwerfen.

**Bedienung:** Mit Stift wird gezeichnet und Handballen werden ignoriert (Berührungen bis 0,7 s nach dem Stift zählen nicht). Zwei Finger verschieben und zoomen, Mausrad zoomt am Zeiger, mittlere Maustaste oder Leertaste+Ziehen verschiebt, „Einpassen“ zeigt das ganze Blatt. Rückgängig/Wiederholen (Strg+Z/Y). Das Fragezeichen oben öffnet eine Kurzanleitung. Tastenkürzel: L Linie, P Polylinie, R Rechteck, C Kreis, A Bogen, T Text, D Maß, M Verschieben, K Kopieren, G Skalieren, O Parallele, X Trimmen, E Löschen, H Schraffur, S Auswahl, F Einpassen, F3 Fang, F8 Ortho, Esc Abbrechen, Enter Fertig, Entf löscht die Auswahl. Beim Drehen des Tablets oder Umschalten auf Vollbild bleibt die Ansicht eingepasst bzw. mittig.

**Logo und Ladebildschirm:** neues Logo mit Verlauf, facettiertem Dreieck und rosa Knoten (passend zu Gravo), für Web, PWA und Android (adaptives Icon mit Verlauf). Beim Start ein dunkler Ladebildschirm, in dem sich das Logo aufbaut, bis die Daten bereit sind (mindestens etwa 1 s). Das Android-Startbild hat die gleiche Farbe, der Übergang ist nahtlos.

**Sicher speichern (gilt auch für Text):** Jede Änderung am Zeichenblatt geht sofort ins Dokument. Text wird 0,5 s nach der letzten Eingabe gespeichert, beim Dauertippen spätestens alle 3 s. Wird die App geschlossen oder neu geladen, legt Nodra zusätzlich synchron eine Notfall-Kopie in `localStorage` ab, weil IndexedDB-Schreibvorgänge dabei abbrechen können. Beim nächsten Öffnen der Seite wird sie eingespielt (Yjs führt sie verlustfrei zusammen) und wieder gelöscht. Getestet mit Neuladen 0,15 s nach der letzten Änderung.

14 Registry-Einträge sind ersetzt, übrig sind 47.

Bewusst so gelöst, mit Folgen für später:
- Schraffuren folgen ihren Kanten nur, solange die Fläche geschlossen bleibt und ungefähr gleich groß ist (Faktor 5). Sonst bleibt die alte Schraffur stehen und muss neu gesetzt werden.
- Werkstoff-Hinweise werden zuerst automatisch platziert und können überlappen, lassen sich aber per Griff verschieben.
- Furnierrichtung als Doppelpfeil ist meine Auslegung von DIN 919-1 („auf einer Seite oben und unten darzustellen“), die Norm selbst lag nicht vor.
- DXF enthält Text als Linienzüge (Normschrift), nicht als bearbeitbaren DXF-Text. Positionsnummern zählen je Blatt.
- Die Werkstoffangabe folgt DIN 919-1 so weit, wie sie öffentlich zugänglich ist (Kurzzeichen im Schnitt, Beschichtungslinie 30 mm / 1 mm). Die Norm selbst lag nicht vor.
- Fase geht nur zwischen Linien. Die Stückliste dreht sich beim Drehen nicht mit, sie wird nur verschoben.
- Ab einigen hundert Objekten wird das Zeichnen langsamer (gemessen in 0.10.6: 480 Objekte etwa 0,6 ms Rechenzeit pro Bewegung am Rechner, auf dem Tablet mehr).

Noch nicht geprüft: echtes Tablet mit Finger und Stift (Lupe, Griffe, Pinch, Verweilen für Spurpunkte), Vollbild in der APK, Druck eines PDFs auf Papier mit Nachmessen, Downloads in der APK.

### V0.11 — Export / Import

Export: TXT, Markdown, HTML, PDF (Titel, Seitenzahlen, Inhaltsverzeichnis, Bilder, Tabellen, Freihand-Flächen und Zeichnungen als Bild, Hintergrund, eigenes Layout). Import: TXT, Markdown, HTML, später ggf. PDF und Bilder.

#### Status V0.11

Gebaut am 10.12.2026 (in 0.12.0).
- **Export:** Seitenmenü (⋯) → „Exportieren“, auch für Seiten in der Bibliothek, oder Strg+K → „Seite exportieren“. Vier Formate, die Wahl wird gemerkt. Gespeichert wird wie bei Zeichnungen (Browser: Download, APK: Dokumente/Nodra).
  - *PDF:* mit pdfmake (MIT), A4, Text bleibt markierbar. Wahlweise Titel mit Tags, Seitenzahlen, Inhaltsverzeichnis aus den Überschriften. Listen, Aufgabenlisten mit Kästchen, Tabellen, Zitate, Callouts in ihrer Farbe, Toggles aufgeklappt, Bilder, Zeichnungen als Vektor, Freihand und Mindmaps als Bild, Formeln in eigener Zeile als Bild (MathML gezeichnet). Formeln im Fließtext als lesbare Schreibweise (a² + b², √, α, ≤), weil pdfmake keine Bilder im Text kann. Pfeile und Emoji fehlen in der PDF-Schrift und werden ersetzt (→ wird ->).
  - *Zeichnungsseite als PDF:* standardmäßig maßstabsgetreu wie im Zeichner (jedes Blatt in echter Größe), abschaltbar.
  - *Markdown:* GitHub-Stil, Seitentitel als `#`, Überschriften eine Stufe tiefer, Aufgabenlisten `- [x]`, Tabellen, Callouts als `> [!TIP]`, Toggles als `<details>`, Formeln `$…$` und `$$…$$`, Seitenlinks `[[Titel]]`, Tags unter dem Titel. Bilder, Zeichnungen, Freihand und Mindmaps als eingebettete Bilder (data-URL), so bleibt es eine Datei.
  - *HTML:* eigenständige Seite mit eingebauter Gestaltung, Bilder eingebettet, Zeichnungen, Freihand und Mindmaps als SVG, Formeln als MathML (ohne Schriftdateien).
  - *Text:* reiner Text, Listen mit Strich, Tabellen mit Tabulator, Platzhalter wie „[Zeichnung]“.
- **Import:** Bibliothek → „Neu“ → „Importieren“ oder Strg+K. Mehrere Dateien auf einmal, per Auswahl oder Ziehen, jede wird eine Seite (im offenen Ordner). Erkannt werden Überschriften, Fett, Kursiv, Markierung (`==…==`), Code, Listen, Aufgabenlisten, Tabellen, Zitate, Callouts (GitHub/Obsidian `> [!NOTE]`), Toggles, Formeln, Bilder als data-URL oder Internet-Link (werden Anhänge), Seitenlinks `[[Titel]]` auf vorhandene Seiten. Eine einzelne erste Überschrift wird zum Seitentitel, eine Zeile nur mit `#tags` darunter zu Tags. Was Nodra selbst exportiert, kommt beim Import fast gleich zurück. Höchstens 20 MB je Datei, Skripte und eingebettete Fremdinhalte werden verworfen.
- Neue Pakete: `pdfmake` und `marked` (beide MIT, kostenlos). In der APK sind sie dabei. Als Web-App lädt Nodra sie kurz nach dem Start im Hintergrund vor (wenn online), damit PDF und Import später auch offline gehen.
- 4 Registry-Einträge sind ersetzt.

Bewusst so gelöst: Ein Bild aus dem Internet, das sich nicht laden lässt, wird beim Import zum Link. Freihand, Mindmaps und Zeichnungen kommen beim Import von Markdown oder HTML als Bild zurück, nicht als bearbeitbares Objekt. Die PDF-Schrift (Roboto) braucht etwa 1 MB. War die Web-App noch nie online, sagt der PDF-Export das, statt einfach zu scheitern.

### V0.12 — Claude

Erst jetzt KI-Integration, ausschließlich Claude, kein Provider-Abstraktionslayer auf Vorrat.
- Text: verbessern, umformulieren, vereinfachen, verlängern, kürzen, übersetzen
- Notizen: zusammenfassen, strukturieren, erklären, Fragen beantworten
- Schule: Lernkarten, Quiz, Prüfungsfragen, Lernzusammenfassung
- Knowledge: verwandte Seiten finden, Tags und Links vorschlagen
- Notiz → Mindmap
- Zeichnen: Hilfe zur Aufgabe (Aufgabe erklären, Zeichnung prüfen: fehlende Maße, Linienarten, Werkstoffangaben) und Entwurf zeichnen lassen (Claude schreibt Linien, Maße und Schraffuren als Daten, Nodra zeichnet sie normgerecht). Einfache Teile klappen gut, mehrere exakt zusammenpassende Ansichten muss man nachprüfen. Kostet wie alle Claude-Funktionen ein paar Cent pro Anfrage.

Standardmäßig geht nur der markierte Text an die KI. Ganze Seite oder ganzer Workspace nur auf ausdrückliche Einstellung.

#### Status V0.12

Gebaut am 10.12.2026 (in 0.12.0). Die KI hat drei Wege (entschieden am 10.12.2026), weil das Pro-Abo nicht für die API gilt:
- **Claude-App (Standard, über dein Abo):** Nodra schreibt die Anfrage fertig, samt Format für Lernkarten, Quiz, Tags und Mindmap. In der APK öffnet „An die Claude-App schicken“ das Teilen-Menü, im Browser wird die Anfrage kopiert und claude.ai geöffnet. Die Antwort kommt per Einfügen zurück, Nodra liest sie aus. Kostet nichts extra.
- **Auf dem Gerät:** offenes Modell (Qwen 3.5, klein 0,8 B, mittel 2 B, groß 4 B) über WebLLM (Apache 2.0) und WebGPU. Einmal herunterladen (0,5 bis 2,5 GB von Hugging Face), danach offline und kostenlos. Ohne f16 auf der Grafikeinheit nimmt Nodra die f32-Fassung. Laden und Löschen unter Einstellungen → KI.
- **Claude API:** eigener Schlüssel, nur auf dem Gerät gespeichert (localStorage, nicht in Sicherungen). Modelle Haiku 5.5 (Standard, 0,10 $ / 0,50 $ je 1 Mio. Tokens), Sonnet 5.5 (2 $ / 10 $), Opus 5.5 (4 $ / 20 $). Vor jeder Anfrage die geschätzten Kosten mit Bestätigung (abschaltbar), danach die echten Tokens und Kosten. Knopf „Testen“.

**Aufgaben** im KI-Panel (Knopf „KI“ oben oder unten in der Seitenleiste): Zusammenfassen, Verbessern, Einfacher, Erklären, Englisch, Lernkarten, Quiz, Tags, Mindmap, dazu freie Fragen unten im Panel. Es geht die Markierung an die KI, ohne Markierung die ganze Seite (umschaltbar). Ergebnisse:
- Text: Vorschau, dann „Ersetzen“ (bei Verbessern, Einfacher, Englisch), „Darunter einfügen“ oder „Kopieren“. Markdown in der Antwort wird zu echten Listen und Überschriften.
- Lernkarten: Überschrift „Lernkarten“, jede Karte ein Toggle (Frage, aufklappen zeigt Antwort).
- Quiz: nummerierte Fragen mit Antworten A bis D als Kästchen, darunter ein Toggle „Lösung“ mit Begründung.
- Tags: Vorschläge zum An- und Abwählen, dann zur Seite hinzufügen.
- Mindmap: als Mindmap-Block hinter der Markierung.

Bewusst so gelöst: Eine Anmeldung mit dem Pro-Abo in Nodra gibt es nicht, Anthropic erlaubt das nur in den eigenen Apps. Die Brücke braucht dafür zwei Mal Antippen mehr. Antworten ohne das verlangte Format (etwa Text statt JSON beim Quiz) ergeben eine klare Meldung. Hilfe beim Zeichnen (Zeichnung prüfen, Entwurf zeichnen lassen) ist noch nicht gebaut. 8 Registry-Einträge sind ersetzt, übrig sind 7.

Noch nicht geprüft: die KI auf dem Gerät mit echtem Modell (die Testumgebung hat weder WebGPU noch Zugang zu Hugging Face, geprüft ist der Ablauf mit einem Testmodell), das Teilen an die Claude-App in der APK, die echte Claude API (geprüft mit nachgebildeten Antworten).

### V0.13 — Appearance / Customization

Theme (Hell, Dunkel, System, Custom), frei wählbare Akzentfarbe mit Intensität und Sättigung, UI-Feinheiten (Rundungen, Schatten, Blur, Transparenz, Rahmen, Sidebar- und Editor-Breite, Dichte), Animationsstufen (aus, reduziert, normal, dynamisch), Editor-Typografie (Schriftart, -größe, Zeilenhöhe, maximale Breite, Absatzabstand, Code-Theme).

**Farbwelten, Icon und Bewegung (0.13.4/0.13.5, 13.12.2026):** Es gibt elf Farbwelten: Graphit (Standard) und Kohle sind neutral, dazu Tiefsee, Ozean, Wald, Violett, Glut, Kirsche, Sand, Aubergine und Hoher Kontrast; Hell und Dunkel gibt es für alle. Die Flächen sind abgestufte Grautöne mit höchstens einem Hauch Farbe, nur der Akzent ist bunt. Dunkel-Stufen (Token): `--page` (Dokument, fast schwarz) < `--bg` < `--chrome` (Seitenleiste, Kopfzeile, Klasse `glass`) < `--surface` (Karten) < `--surface-2` < `--raised` (Menüs und Fenster, Klasse `glass-raised`) < `--line`. Nur Dokumente (`view === "editor"`) bekommen `.nodra-page` und damit den ruhigen Grund; Startseite, Bibliothek und Suche zeigen Ruhig, Leuchten oder Knotennetz (`--net-op`, Standard Netz). Akzent: „Passend zur Farbwelt“, acht feste, „Frei“. Farbwechsel gleiten per Übergang (`nodra-theme-fade`). Logo und Icon: drei Glaskarten, auf der vordersten ein Knotennetz mit warmem Leuchtknoten, auf einem ruhigen Verlauf ohne Körnung und Vignette, in allen Farbwelten gleich (Quelle `assets/glyph.svg.txt`, erzeugt mit `scripts/pwa-icons.mjs` und `scripts/android-assets.mjs`). Bewegung: gestaffelte Karten, Seitenübergang, Seitenleiste gleitet ein, Druck-Feedback in Leisten, gleitende Umschalter und Reiter-Markierung in den Einstellungen (`.seg`, `.s-indicator`), bei „Lebendig“ wanderndes Knotennetz und atmendes Licht (Standard seit 0.13.9), alles ohne Überschwingen oder Wippen, abschaltbar und bei „weniger Bewegung“ aus. Altes `surface`/`net` aus dem Gerät wird übernommen.

**Editor-Typografie (0.13.10, 14.12.2026):** Einstellungen → Editor → „Schrift und Text“: Schriftart (Instrument Sans, Source Serif, Bricolage, System, Monospace) als Kacheln mit Vorschau, Schriftgröße 14 bis 20 px, Zeilenhöhe (eng 1,45, normal 1,7, luftig 1,95) und Textbreite (schmal 36 rem, normal 48 rem, breit 64 rem, voll) mit Live-Vorschau und „Zurücksetzen“. Gespeichert in localStorage `nodra-typo` (`lib/typography.ts`), angewendet als CSS-Variablen `--ed-font`, `--ed-size`, `--ed-lh`, `--ed-width` auf `<html>`. Wirkt nur auf Text im Editor (`.nodra-prose`, Überschriften skalieren mit); die Textbreite gilt nur ohne Papieransicht, Papier und Blätter behalten ihre Maße. Zeichnen, Export und Normen sind unberührt.

**Nachtglas (0.13.3, 13.12.2026):** Neue Optik mit Dunkel als Standard (Nachtblau `#0b0e1c`, Fläche `#141830`, Akzent Violett `#8b7cff`, Zweitakzent Rosa `#ff6ba8` für Verknüpfungen). Seitenleiste, Kopfzeile, Menüs und Fenster sind mattes Glas (Klasse `glass`, Blur und Durchsicht über `--glass-blur`/`--glass-a`), dahinter liegt ein sanftes Leuchten und ein feines Knotennetz in der Akzentfarbe (`.nodra-ambient`). Einstellungen → Erscheinung: Akzentfarbe (acht feste plus „Frei“ mit Farbton-Regler, die Gegenfarbe folgt), Oberfläche (Nachtblau, Graphit, Aubergine, Tanne, Hoher Kontrast; alte Werte werden übernommen), Glas (aus, dezent, mittel, stark), Hintergrundnetz, Animationen (Aus, Dezent, Lebendig: weiche Seitenübergänge, Federn und Drücken, bewegtes Leuchten; „weniger Bewegung“ im System schaltet ab), Rundungen, Zurücksetzen. Ausgenommen sind das Zeichnen, die Normen und das Aussehen der Zeichnungen. Der Platzhalter „Animationen“ ist damit ersetzt (Registry: 4 Einträge).

**Status (0.13.0, 12.12.2026):** Unter Einstellungen → Erscheinung gibt es sieben Akzentfarben (Violett, Blau, Petrol, Grün, Bernstein, Rot, Graphit, jeweils mit passender Dunkel-Fassung), die Oberfläche (Standard, warm, kühl, hoher Kontrast), Rundungen (Standard, eckig, rund) und den Schalter für die Gruppennamen der Schreibleiste (Standard aus, spart Höhe). Hell/Dunkel wechselt mit einer Kreisblende vom angetippten Knopf aus (View Transitions, sonst weiches Überblenden, bei „weniger Bewegung“ im System sofort). Alles liegt im Gerät (localStorage `nodra-look`). Das weiße Blatt nimmt die gewählte Akzentfarbe mit. Offen: freie Akzentfarbe mit Regler, Schatten, Blur, Dichte, Animationsstufen und Editor-Typografie (zwei Registry-Einträge sind ersetzt, übrig sind 5).

### V1.0 — Web/PWA Release

Notes, Rich Editor, Blocks, Links, Backlinks, Tags, Suche, Offline, Yjs-Grundlage, Freihand, Mindmaps, Technisches Zeichnen, Import/Export, Claude, PWA, Customization. Eine vollwertige Web-App, bevor Mobile überhaupt angefasst wird.

**Plan bis V1.0 und danach (14.12.2026):** V0.14 Fundament (Tests im Repo, Tablet-Test, schneller Start, vollständige Sicherung), V0.15 Stückliste und Zuschnitt (Stückliste als eigener Reiter), V0.16 Berichtsheft und Tagesnotizen (täglich eintragen, wöchentlich abgeben), V0.17 Tabellen, V0.18 Handy (Zeichnen dort gesperrt), dann V1.0. Danach V1.1/V1.2 3D, V1.3 Schule, V1.4 Stift und PDF, V1.5 Anpassen, V1.6 Sync und Sicherheit. Alles Weitere in [`docs/roadmap.md`](docs/roadmap.md), die Ideen dahinter in [`docs/ideen-spaeter.md`](docs/ideen-spaeter.md). In der App unter Einstellungen → Über.

---

### Danach: Mobile

Erst nach V1.0 entscheiden, ob React Native/Expo sich lohnt. Gemeinsamer Kern (Datenmodell) für Web und Mobile, aber die Engines für Freihand und Zeichnen werden nicht erzwungen. Freihand und Zeichnen bekommen auf Mobile ggf. eine eigene Implementierung (zum Beispiel React Native Skia).

### Danach: Ideensammlung

Alles nach V1.0 (Tasks, Daily Notes, Kalender, Templates, PDF-Workspace, Capture, OCR, Lernmodus, Automation, Graph, Collaboration, Cloud-Sync, Plugins, API, Claude-Berechtigungsmodell u. a.) steht in [`docs/ideen-spaeter.md`](docs/ideen-spaeter.md). Das ist eine Ideensammlung, kein Arbeitsplan; der Arbeitsplan mit Versionen steht in [`docs/roadmap.md`](docs/roadmap.md).

---

### Offene Beobachtungen (09.12.2026)

Gesammelt beim Durchsehen von 0.11.1. Leitregel: Jede Einzelheit soll einstellbar sein, und wo möglich passt Nodra sie automatisch an. Automatik ist Standard, jeder Wert lässt sich überschreiben und zurücksetzen. Erledigt in 0.11.2: Ecke schließen, Linien verbinden und teilen, Furnierlinie ab Kante, Kanten einzeichnen, Auswahl bei Berührung, Lasso, Spurpunkte, Zurück-Geste, Aufgaben-Bilder bearbeiten, DIN-Übersicht. Erledigt in 0.11.3: Beschriftung nach Norm, Seiten einzeln mit Markierung, Hinweise frei legen, Dübel als Umriss mit Länge und Luft. Erledigt in 0.11.4: Tags verwalten, Maße ordnen, Einführung für Zeichnen und Freihand. Erledigt in 0.12.0: Verbinder an der Fuge mit Regeln je Art, feinere Layer.

**Offen:** nichts. Das Verleimen nach Norm ist in 0.12.4 gebaut (nach Markus' Bild und dem DIN-919-Plakat).

**Als Nächstes:** V0.15 Stückliste und Zuschnitt, dann V0.16 bis V0.18 und V1.0 (siehe `docs/roadmap.md`). Die Liste aus den Tests ist abgearbeitet (siehe unten).

### Verbesserungen aus den Tests (12.12.2026, 0.12.1 bis 0.13.0)

Quelle: Markus' drei Testberichte vom 11.12.2026 und das Plakat „Technisches Zeichnen fast nach DIN 919“ (Ralf Streicher). Der Plan mit allen Festlegungen liegt im Projekt als `nodra-verbesserungen-plan.md`. Gebaut in sechs Paketen, je Paket ein Eintrag in den Release-Notizen.

**Paket 1, Fehler (0.12.1):** eigenes Auswahlfeld statt der Systemliste (öffnet und schließt per Tippen, Tippen daneben, Esc, Zurück-Geste); Bild abwählen wählt kein Nachbarbild mehr und springt nicht ans Ende; Freihand sperrt den Text; „Oben/Rechts wandert“ im Maß-Fenster bezieht sich auf den Punkt, der auf dem Blatt oben oder rechts liegt; Lupe zeichnet die Szene direkt (zeigt auch beim Verschieben etwas); bei Maus oder Touchpad am Tablet nur ein dünnes Fadenkreuz; größerer Block-Griff am Tablet; Strg+Z/Y im Text auch ohne Fokus, Strg+C/X/V und Entf in Freihand. „Winkel 276“ war kein Rechenfehler (es stand 270 da), die Winkelangabe folgt jetzt dem Blatt.

**Paket 2, Zeichnen bearbeiten (0.12.2):** Ein Teil ist eine zusammenhängende Kontur (ohne Hilfs-, Mittel- und Zweipunktlinien) oder eine selbst zusammengefügte Gruppe. Ziehen an einem ausgewählten Element verschiebt das ganze Teil samt Maßen (beide Enden am Teil; ein Ende am Teil zieht das Maß mit), Schraffur, Verbindern, Positionen, Faser, Hinweisen, Oberflächen- und Leimzeichen; Doppeltippen wählt das Teil. Lage per Koordinaten (X/Y ab Rahmen links unten) mit Bezugspunkt aus neun Rasterpunkten oder benannten Punkten (A, B …, auf dem Blatt angezeigt). Linien-Fenster: X/Y-Länge, Winkel 0° waagrecht bis 180°, „Fest bleibt Punkt A/Mitte/Punkt B“. Kreuzungen teilen Linien (Standard an, außer Maß-, Mittel-, Zweipunkt- und Hilfslinien, abschaltbar, „Alle Kreuzungen teilen“ für alte Blätter). Werkzeug „Stück löschen“ entfernt das Stück zwischen zwei Kreuzungen. Vereinigen, Ausschneiden (das zuletzt gezeichnete Teil schneidet aus den unteren) und Schnittmenge über `polygon-clipping` (MIT). Nut einfräsen (Breite, Tiefe, an Tippstelle). Lücke: kürzt ein Teil auf einen Rest von 6 mm auf dem Blatt (einstellbar), Maße darüber behalten die echte Länge als Text. Maßstab umrechnen (×/÷ 2, 10, 100 oder eigener Faktor) mit Vorschau, skaliert Geometrie, Verbinder und Werkstoffdicken, das Schriftfeld folgt. Linienart nachträglich änderbar. Eigenschaften-Fenster verschiebbar (merkt sich die Lage, Doppelklick setzt zurück). Lupe: Lage, Abstand, Vergrößerung, Größe.

**Paket 3, Zeichnen am Tablet (0.12.3):** Werkzeugleisten oben, links oder rechts (Ansicht im Verhalten-Menü). Kategorie wechseln wählt ihr erstes Werkzeug. Schriftfeld „Berufsschule“ mit zwei Zeilen (oben Benennung, Werkstoff/Bezeichnung, Nr.; unten Maßstab, Geprüft, Datum, Gezeichnet, Klasse) oder ISO 7200. Neues Blatt öffnet die Grundeinstellungen (Format, Maßstab, Norm, Liniengruppe, Schriftfeld, Spurpunkte, Raster, „Als Standard merken“). Aufgabe neben der Zeichnung statt darüber, Breite ziehbar, Bild mit Zoom (zwei Finger, Rad, Knöpfe, Doppeltippen) und Vollbild. Strg+C/X/V in der Mindmap.

**Paket 4, Norm (0.12.4):** nach dem Plakat abgeglichen, Zeichen selbst gezeichnet (keine Grafiken kopiert). Leimzeichen vollfugig (vier leicht freihändige Striche quer zur Fuge, 0,9 mm Abstand) und teilfugig (Striche alle 0,8 mm über die Strecke), Hinweislinie mit Klebstoff (Standard PVAC). Schnittverlauf mit Pfeilen in Blickrichtung auf den breiten Enden, Buchstaben aufrecht hinter den Enden. Faserzeichen: drei Striche mit längerem mittlerem (Standard), Doppelpfeil, Pfeil, Kreuz; Stab- und Stäbchensperrholz mit einfachem Pfeil längs und Kreuz quer. Beschläge vereinfacht mit Hinweis: Topfscharnier aufliegend und eingeschlagen (Ø35), Knopf, Bügelgriff, Griffleiste, Schloss. Detail: Kreis mit Buchstabe (Z, Y, X …) in der Ansicht, eine vergrößerte Kopie (Faktor wählbar, Maße zeigen die echten Werte) mit Titel „Einzelheit Z M r:1“. Bewusst weggelassen: Zylinderband mit Kröpfung (dafür fehlt eine Vorlage mit Maßen), weitere Schloss- und Bandarten.

**Paket 5, Schreiben (0.12.5):** Überschrift nur für die Zeile mit dem Cursor (Absätze mit Umschalt+Enter werden dort geteilt). Tab/Umschalt+Tab rückt Absätze und Überschriften ein (in Listen: Ebene). Tastenkürzel selbst belegen (Einstellungen → Tasten, Konflikte rot, „Alle zurücksetzen“, liegt in `nodra-keys`); Standard F6/F7/F8 Überschrift 1 bis 3, F2 markieren, F9 Aufzählung, F4 Inhaltsverzeichnis, Strg+F Suchen. Kürzel im Text `/b Text /b` (b, i, u, s, m markiert, c Code). Nummerierung 1, a, A, i, I. Inhaltsverzeichnis als Block (nummeriert, Antippen springt), Gliederung als Seitenleiste. Suchen in der Seite mit Trefferliste. Trennlinie anklickbar, 1 bis 5 px, 25 bis 100 %. Blattvorlage je Seite und als Standard: leer, liniert, kariert, gepunktet, dazu „In Seiten (DIN A4)“. Senkrechtes Menü zum markierten Text (Rechtsklick mit Maus, am Tablet nach dem Markieren; die Leiste des Android-Systems lässt sich in der WebView nicht ganz abschalten). Bilder: Anfasser unten rechts, frei ziehen, rastet bei 25, 33, 50, 66, 75 und 100 % ein; links, mittig, rechts, Textumfluss; Doppeltippen öffnet das Vollbild mit Zoom. „Ausfüllen“: Stift (vier Farben, drei Stärken), Textfelder und Löschen auf eigener Ebene (`ann` im Bildknoten), das Bild bleibt unverändert, PDF und HTML zeigen beides. „Blatt erkennen“: eigene Erkennung ohne Bibliothek (Otsu-Schwelle, größte helle Fläche, Hülle, Viereck), statt OpenCV.js mit 8 MB Download; die vier Ecken lassen sich danach von Hand nachziehen.

**Paket 6, Organisation und Aussehen (0.13.0):** Seitenleiste sortiert nach eigener Reihenfolge (Standard), Name, Änderung, Neueste oder Art. Ordner lassen sich ziehen: auf einen Ordner legt hinein, oberes Drittel (Seitenleiste) bzw. linkes Viertel (Bibliothek) sortiert davor; Ordner haben dafür ein Feld `order`. Bibliothek: eigene Reihenfolge per Ziehen, „Auswählen“ für Seiten und Ordner, gesammelt verschieben oder löschen. Ordner löschen listet vorher Unterordner und Seiten. Gelöschte Ordner sind jetzt nur markiert, Seiten behalten im Papierkorb ihren Ordner, Wiederherstellen holt die Ordnerkette zurück. Der Papierkorb leert sich beim Start nach 30 Tagen (7, 14, 90, nie; Einstellungen → Daten), jede Seite zeigt die Resttage. Anhänge aufräumen zeigt vorher die Liste mit Vorschau, Größe und Herkunft (neue Anhänge merken sich ihre Seite); wischen nach links löscht, nach rechts behält. Tags verwalten neu gestaltet, mit „Neuer Tag“ samt Farbe (auch ohne Seite, Liste in `meta.tagList`). Aussehen siehe V0.13.

**Nicht auf einem echten Gerät geprüft:** Lupe und Fadenkreuz am Tablet mit Stift, Wischen beim Aufräumen, senkrechtes Menü neben der Android-Auswahlleiste, die Blatterkennung mit echten Fotos (geprüft mit einem nachgebauten Foto), die Kreisblende im Android-WebView.

### Entscheidungen bisher

- Web-first. Mobile (React Native/Expo) wird erst nach V1.0 entschieden.
- Persistenz: IndexedDB mit Dexie. SQLite-WASM nur bei echter Grenze.
- Yjs nur für den Editor-Inhalt, nicht fürs ganze Datenmodell.
- KI: nur Claude, kein Multi-Provider.
- Knowledge Core (Links, Backlinks, Tags, Suche) vor Freihand, Mindmap und Zeichnen. Danach der Meilenstein „Daily Driver".
- Technisches Zeichnen ist als Zeichenblatt-Block mit eigenem Modus in V0.10 aufgenommen.
- Das Whiteboard ist gestrichen. Stattdessen gibt es drei Werkzeug-Modi wie bei Google Docs: Schreiben (Tastatur), Freihand und Zeichnen. Ein Klick auf einen Modus öffnet dessen Menü mit allen Funktionen.
- V0.1 ist eine reine Design-Shell mit Feature-Popovers. Echte Funktionen starten ab V0.2.
- Jede App bekommt einen eigenen Signierschlüssel (Nodra, Gravo, Habits getrennt). Gleiche Schlüssel oder gleiche App-ID würden sich auf dem Handy gegenseitig überschreiben.
- Design: modern, Mischung aus Google Drive, Google Docs, Notion und GoodNotes; Entwurf 2 (neutral, Violett, Inter) ist umgesetzt. Ein eigener Look pro Projekt ist keine Vorgabe mehr. Technisches Zeichnen ist das Alleinstellungsmerkmal.
- Name: Nodra. Logo: drei verbundene Punkte als facettiertes Dreieck mit Verlauf und rosa Knoten (seit V0.10), mit einer Datei tauschbar.
- Zeichnen-Engine: eigene SVG-Engine statt tldraw (09.12.2026). V0.10 wurde vor V0.5 bis V0.9 gezogen.
- Technisches Zeichnen folgt DIN 919 (Holz) als Standard, DIN 406 ist umschaltbar.
- APK schon für V0.1: Web-App in Capacitor-Hülle, Bau über GitHub Actions. Mobile als eigene App (React Native) bleibt eine Entscheidung nach V1.0.
- Anhänge liegen als Blob in IndexedDB, im Dokument steht nur die ID. Bilder werden vor dem Speichern auf 1920 px verkleinert.
- Bildbearbeitung ist nicht zerstörend: Original bleibt im Anhang, Bearbeitung erzeugt immer einen neuen Anhang.
- Freihand kommt als Block in die Seite. Eine Ebene über der ganzen Seite folgt höchstens später als Zusatz.
- Block-Griff: am Rand, auf Touch immer sichtbar, Antippen öffnet das Menü, Ziehen verschiebt.
- Tablet muss immer funktionieren: Touch-Bedienung ist bei jeder Version Abnahmekriterium, nicht nur die Maus.
- Life Planner ist komplett beendet.
- Ordner wie Google Drive: verschachtelt, eigene Tabelle `folders`, Seite trägt `folder_id` (09.12.2026).
- Updates über Releases im Nodra-Repo selbst, das dafür öffentlich wird, ohne Lizenzdatei (lesen ja, benutzen nein). Hinweis in der App beim Start statt Systembenachrichtigung (09.12.2026).
- Weißes Blatt ist eine Einstellung für die Textseite, unabhängig vom Design (09.12.2026).
- Desktop: am PC läuft Nodra als PWA über Chrome/Edge. Ein echtes Desktop-Programm (Tauri) und Cloud-Sync kommen erst nach V1.0; Kandidat für Sync ist Supabase (kostenloser Tarif). Vorher als Brücke „Alle Daten sichern“ als Datei, wird vorgezogen (09.12.2026, bestätigt).

- Freihand: Striche mit `perfect-freehand`, gezeichnet direkt in der Seite im Modus „Freihand“, Radierer löscht ganze Striche (10.12.2026).
- Seitenverlauf als eigene Tabelle mit vollen Yjs-Ständen, höchstens alle 10 Minuten und 60 je Seite, Wiederherstellen schreibt ins laufende Dokument (10.12.2026).
- Mindmap-Knoten verweisen auf Seiten-IDs und zählen als Verlinkung (10.12.2026).
- Hinweise im Zeichnen: Text mittig am Ende der Hinweislinie, an Kanten ohne Pfeil, automatische Lage; Dübel als Umriss mit Bohrung und Luft (10.12.2026, nach Rückmeldung zur Berufsschul-Darstellung).

- Export als PDF mit pdfmake (Text markierbar), Import über marked, beides erst bei Bedarf geladen (10.12.2026).
- KI über drei Wege: Claude-App mit Abo (Standard), Modell auf dem Gerät (WebLLM), eigener API-Schlüssel. Das Pro-Abo gilt nicht für die API (10.12.2026).
- Layer feiner: 15 Layer, Teile einer Schraffur auf eigenen Layern, sperrbar (10.12.2026).

### Offene Entscheidungen

1. **Design-Abnahme:** Entwurf 2 steht in der Shell. Palette, Schrift und Rundungen sind erst festgelegt, wenn du ihn abnimmst.
2. **Reihenfolge** Habits App vor oder nach dem Workspace.
3. **Mobile als eigene App** (React Native) ja oder nein, fällt nach V1.0. Die APK-Hülle der Web-App gibt es schon ab V0.1.

---

### Anhang A — Feature-Registry (Stand 0.13.0)

Die Registry liegt im Code unter `lib/plannedFeatures.ts` und ist die Quelle. Diese Tabelle ist ein Abzug davon. Jeder Eintrag erscheint in der Shell als Popup: Titel, Beschreibung, Version.

| Titel | Beschreibung | Version |
|---|---|---|
| Cloud-Sync | Notizen geräteübergreifend synchronisieren. Lokal bleibt immer die Grundlage. | später |
| Teilen | Eine Seite als Link teilen oder für gemeinsames Bearbeiten freigeben. | später |
| Handschrift in Text | Handschrift automatisch in getippten Text umwandeln. | später |
