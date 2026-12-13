/**
 * Editor-Typografie: Schriftart, Größe, Zeilenhöhe und Textbreite des Schreibens.
 * Gilt nur für Text im Editor – Zeichnen, Export und Blattmaße bleiben unberührt.
 * Die Werte landen als CSS-Variablen auf <html>.
 */
export type EdFont = "sans" | "serif" | "grotesk" | "system" | "mono";
export type EdSize = 14 | 16 | 18 | 20;
export type EdLine = "eng" | "normal" | "luftig";
export type EdWidth = "schmal" | "normal" | "breit" | "voll";

export type Typo = { font: EdFont; size: EdSize; line: EdLine; width: EdWidth };

export const TYPO_DEFAULT: Typo = { font: "sans", size: 16, line: "normal", width: "normal" };

export const FONTS: [EdFont, string, string][] = [
  ["sans", "Instrument Sans", '"Instrument Sans Variable", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'],
  ["serif", "Source Serif", '"Source Serif 4 Variable", Georgia, "Times New Roman", serif'],
  ["grotesk", "Bricolage", '"Bricolage Grotesque Variable", "Instrument Sans Variable", system-ui, sans-serif'],
  ["system", "System", 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'],
  ["mono", "Monospace", 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'],
];
export const SIZES: [EdSize, string][] = [[14, "14"], [16, "16"], [18, "18"], [20, "20"]];
export const LINES: [EdLine, string, string][] = [["eng", "Eng", "1.45"], ["normal", "Normal", "1.7"], ["luftig", "Luftig", "1.95"]];
export const WIDTHS: [EdWidth, string, string][] = [["schmal", "Schmal", "36rem"], ["normal", "Normal", "48rem"], ["breit", "Breit", "64rem"], ["voll", "Voll", "100%"]];

const KEY = "nodra-typo";

export function loadTypo(): Typo {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Typo>;
    const t = { ...TYPO_DEFAULT, ...raw };
    if (!FONTS.some(([k]) => k === t.font)) t.font = TYPO_DEFAULT.font;
    if (!SIZES.some(([k]) => k === t.size)) t.size = TYPO_DEFAULT.size;
    if (!LINES.some(([k]) => k === t.line)) t.line = TYPO_DEFAULT.line;
    if (!WIDTHS.some(([k]) => k === t.width)) t.width = TYPO_DEFAULT.width;
    return t;
  } catch {
    return TYPO_DEFAULT;
  }
}

export function applyTypo(t: Typo) {
  const s = document.documentElement.style;
  s.setProperty("--ed-font", FONTS.find(([k]) => k === t.font)![2]);
  s.setProperty("--ed-size", `${t.size / 16}rem`);
  s.setProperty("--ed-lh", LINES.find(([k]) => k === t.line)![2]);
  s.setProperty("--ed-width", WIDTHS.find(([k]) => k === t.width)![2]);
}

export function saveTypo(t: Typo) {
  try {
    localStorage.setItem(KEY, JSON.stringify(t));
  } catch {}
  applyTypo(t);
}
