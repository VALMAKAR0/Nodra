// Aussehen: Farbwelt (Theme) mit passendem Akzent, eigener Akzent (fest oder frei), Rundungen, Glas, Hintergrund, Animationen. Liegt im Gerät (localStorage).

export type Theme = "tiefsee" | "glut" | "wald" | "ozean" | "violett" | "aubergine" | "kirsche" | "sand" | "graphit" | "kontrast";
export type Accent = "theme" | "violett" | "rosa" | "blau" | "petrol" | "gruen" | "bernstein" | "rot" | "graphit" | "frei";
export type Radius = "standard" | "eckig" | "rund";
export type Glass = "aus" | "dezent" | "mittel" | "stark";
export type Motion = "aus" | "dezent" | "lebendig";
/** Hintergrund der Seiten: ruhig (fast schwarz), Leuchten oder Netz aus Knoten */
export type Backdrop = "ruhig" | "leuchten" | "netz";
export type Look = { theme: Theme; accent: Accent; hue: number; radius: Radius; labels: boolean; glass: Glass; motion: Motion; bg: Backdrop };

/** Farbwelten: Name, Seite (dunkel), Fläche (dunkel), Akzent (dunkel), Zweitakzent (dunkel) für die Vorschau */
export const THEMES: [Theme, string, string, string, string, string][] = [
  ["tiefsee", "Tiefsee", "#070b0c", "#0f1d20", "#3fd6cc", "#ffb86b"],
  ["glut", "Glut", "#0b0706", "#1f1311", "#ff6a3d", "#ffc15e"],
  ["wald", "Wald", "#060b08", "#10201a", "#5fe3a1", "#d9f26a"],
  ["ozean", "Ozean", "#060912", "#101a33", "#5b9dff", "#35d0c8"],
  ["violett", "Violett", "#07060f", "#181433", "#8b7cff", "#ff6ba8"],
  ["aubergine", "Aubergine", "#0b060d", "#211327", "#e879f9", "#ffb86b"],
  ["kirsche", "Kirsche", "#0c0608", "#230f17", "#ff4d73", "#ffd1a8"],
  ["sand", "Sand", "#0b0906", "#211a0e", "#f2b25b", "#e86f51"],
  ["graphit", "Graphit", "#08090b", "#16191e", "#e4e7ee", "#8ab4ff"],
  ["kontrast", "Hoher Kontrast", "#000000", "#0b0b0f", "#ffd60a", "#5ac8ff"],
];
export const ACCENTS: [Exclude<Accent, "theme" | "frei">, string, string][] = [
  ["violett", "Violett", "#8b7cff"],
  ["rosa", "Rosa", "#ff6ba8"],
  ["blau", "Blau", "#6ea0ff"],
  ["petrol", "Petrol", "#35d0c8"],
  ["gruen", "Grün", "#5fe3a1"],
  ["bernstein", "Bernstein", "#f5a524"],
  ["rot", "Rot", "#ff5d7a"],
  ["graphit", "Graphit", "#cbd5e1"],
];
export const RADII: [Radius, string][] = [
  ["standard", "Standard"],
  ["eckig", "Eckig"],
  ["rund", "Rund"],
];
export const GLASSES: [Glass, string][] = [
  ["aus", "Aus, deckende Flächen"],
  ["dezent", "Dezent"],
  ["mittel", "Mittel"],
  ["stark", "Stark"],
];
export const MOTIONS: [Motion, string][] = [
  ["aus", "Aus"],
  ["dezent", "Dezent"],
  ["lebendig", "Lebendig"],
];
export const BACKDROPS: [Backdrop, string][] = [
  ["ruhig", "Ruhig, fast schwarz"],
  ["leuchten", "Leuchten"],
  ["netz", "Netz aus Knoten"],
];

const KEY = "nodra-look";
export const LOOK_DEFAULT: Look = { theme: "tiefsee", accent: "theme", hue: 175, radius: "standard", labels: false, glass: "mittel", motion: "dezent", bg: "ruhig" };

/** alte Oberflächen (bis 0.13.3) auf die neuen Farbwelten abbilden */
const OLD_SURFACE: Record<string, Theme> = { nacht: "tiefsee", standard: "tiefsee", kuehl: "ozean", warm: "sand", graphit: "graphit", aubergine: "aubergine", tanne: "wald", kontrast: "kontrast" };

export function loadLook(): Look {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Look> & { surface?: string; net?: boolean };
    const l = { ...LOOK_DEFAULT, ...raw } as Look;
    if (!raw.theme && raw.surface && raw.surface in OLD_SURFACE) l.theme = OLD_SURFACE[raw.surface]!;
    if (!THEMES.some(([k]) => k === l.theme)) l.theme = LOOK_DEFAULT.theme;
    // das frühere Standard-Violett war nie eine eigene Wahl: jetzt passt der Akzent zum Theme
    if (!raw.theme && (raw.accent as string) === "violett") l.accent = "theme";
    if (!(l.hue >= 0 && l.hue <= 360)) l.hue = LOOK_DEFAULT.hue;
    if (!BACKDROPS.some(([k]) => k === l.bg)) l.bg = "ruhig";
    return l;
  } catch {
    return LOOK_DEFAULT;
  }
}

const FREE_VARS = ["--af", "--af-soft", "--af2", "--af-d", "--af-d-soft", "--af-d-c", "--af2-d"];

export function applyLook(l: Look) {
  const el = document.documentElement;
  const d = el.dataset;
  d.accent = l.accent;
  d.theme = l.theme;
  d.radius = l.radius;
  d.labels = l.labels ? "on" : "off";
  d.glass = l.glass;
  d.motion = l.motion;
  d.bg = l.bg;
  if (l.accent === "frei") {
    const h = Math.round(l.hue);
    const h2 = (h + 150) % 360;
    const v: Record<string, string> = {
      "--af": `hsl(${h} 72% 44%)`,
      "--af-soft": `hsl(${h} 100% 95%)`,
      "--af2": `hsl(${h2} 62% 44%)`,
      "--af-d": `hsl(${h} 100% 75%)`,
      "--af-d-soft": `hsl(${h} 45% 20%)`,
      "--af-d-c": `hsl(${h} 60% 10%)`,
      "--af2-d": `hsl(${h2} 100% 72%)`,
    };
    for (const k of FREE_VARS) el.style.setProperty(k, v[k]!);
  } else for (const k of FREE_VARS) el.style.removeProperty(k);
}

let fadeTimer: ReturnType<typeof setTimeout> | undefined;
export function saveLook(l: Look) {
  try {
    localStorage.setItem(KEY, JSON.stringify(l));
  } catch {}
  // Farben gleiten ineinander, statt zu springen
  const root = document.documentElement;
  if (root.dataset.motion !== "aus") {
    root.classList.add("nodra-theme-fade");
    clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => root.classList.remove("nodra-theme-fade"), 520);
  }
  applyLook(l);
  window.dispatchEvent(new Event("nodra-look"));
}

let lastPoint: { x: number; y: number } | null = null;
if (typeof window !== "undefined")
  window.addEventListener("pointerdown", (e) => (lastPoint = { x: e.clientX, y: e.clientY }), { capture: true, passive: true });

/** Hell/Dunkel wechseln mit einer Kreisblende vom zuletzt getippten Punkt aus */
export function animateTheme(apply: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (!doc.startViewTransition || reduce) {
    document.documentElement.classList.add("nodra-theme-fade");
    apply();
    setTimeout(() => document.documentElement.classList.remove("nodra-theme-fade"), 400);
    return;
  }
  const p = lastPoint ?? { x: window.innerWidth - 40, y: 28 };
  const r = Math.hypot(Math.max(p.x, window.innerWidth - p.x), Math.max(p.y, window.innerHeight - p.y));
  const t = doc.startViewTransition(apply);
  void t.ready
    .then(() =>
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${p.x}px ${p.y}px)`, `circle(${r}px at ${p.x}px ${p.y}px)`] },
        { duration: 480, easing: "cubic-bezier(.4,0,.2,1)", pseudoElement: "::view-transition-new(root)" },
      ),
    )
    .catch(() => {});
}
