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

  // V0.4 Block-System



  // V0.8 Freihand

  // V0.9 Mindmaps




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
