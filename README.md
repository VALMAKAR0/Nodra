# Nodra

Notizen, Freihand und technisches Zeichnen in einem Workspace. Stand: V0.1, reine Design-Shell ohne Funktionen. Die Platzhalter erklären per Popup, was später dahinter steckt.

## Entwickeln

    npm install
    npm run dev

## Prüfen

    npm run typecheck
    npm run check:registry
    npm run build

`check:registry` stellt sicher, dass jeder Platzhalter einen Eintrag in `lib/plannedFeatures.ts` hat und jeder Eintrag einen Platzhalter. Wird eine Funktion gebaut, kommt ihr Eintrag aus der Registry raus.

## APK

Die Web-App steckt in einer Capacitor-Hülle. Der Workflow `.github/workflows/apk.yml` baut bei jedem Push auf `main` eine Debug-APK. Sie liegt danach unter Actions beim jeweiligen Lauf als Artefakt `nodra-apk`.

Lokal: `npm run android:sync`, danach `android/` in Android Studio öffnen.

## Icon tauschen

Neue Symbolform in `assets/glyph.svg.txt` (und `public/icon.svg`, `components/ui/Logo.tsx`) eintragen, dann `node scripts/android-assets.mjs` ausführen. Das Skript braucht Playwright.
