// Aussehen: Farbwelt (Theme) mit passendem Akzent, eigener Akzent (fest oder frei), Rundungen, Glas, Hintergrund, Animationen. Liegt im Gerät (localStorage).

export type Theme = "graphit" | "kohle" | "tiefsee" | "ozean" | "wald" | "violett" | "glut" | "kirsche" | "sand" | "aubergine" | "kontrast";
export type Accent = "theme" | "violett" | "rosa" | "blau" | "petrol" | "gruen" | "bernstein" | "rot" | "graphit" | "frei";
export type Radius = "standard" | "eckig" | "rund";
export type Glass = "aus" | "dezent" | "mittel" | "stark";
export type Motion = "aus" | "dezent" | "lebendig";
/** Hintergrund von Startseite und Bibliothek: ruhig (flach), Leuchten oder Netz aus Knoten. Dokumente bleiben immer ruhig und fast schwarz. */
export type Backdrop = "ruhig" | "leuchten" | "netz";
/** Helligkeit der dunklen Oberfläche: normal, heller (hellere Flächen, klarere Linien), Sonnenlicht (für draußen) oder Grau (zwischen Hell und Dunkel) */
export type Lift = "normal" | "heller" | "sonne" | "grau";
/** Was im Darstellungs-Knopf gewählt wird; „grau“ ist dunkel mit Lift „grau“ */
export type Mode = "light" | "grau" | "dark" | "system";
export type Look = { lift: Lift; theme: Theme; accent: Accent; hue: number; radius: Radius; labels: boolean; glass: Glass; motion: Motion; bg: Backdrop; /** Stand der Voreinstellungen */ v?: number };

/** Farbwelten: Name, Seite (dunkel), Fläche (dunkel), Akzent (dunkel), Zweitakzent (dunkel) für die Vorschau */
export const THEMES: [Theme, string, string, string, string, string][] = [
  ["graphit", "Graphit", "#09090a", "#1c1d1f", "#e8eaf0", "#8fb0ff"],
  ["kohle", "Kohle", "#080808", "#1b1b1b", "#ececec", "#b4b8c2"],
  ["tiefsee", "Tiefsee", "#080a0a", "#192122", "#4fcfc6", "#e8b36b"],
  ["ozean", "Ozean", "#08090a", "#191c22", "#6ea0ff", "#4fcfc6"],
  ["wald", "Wald", "#080a09", "#1a211e", "#62d99f", "#cfe66b"],
  ["violett", "Violett", "#09090a", "#1c1c21", "#9486ff", "#ff7ab0"],
  ["glut", "Glut", "#0a0909", "#211c1a", "#ff7a4d", "#ffc15e"],
  ["kirsche", "Kirsche", "#0a0809", "#211a1c", "#ff5c80", "#ffd1a8"],
  ["sand", "Sand", "#0a0909", "#211f1a", "#e9b162", "#e67e5f"],
  ["aubergine", "Aubergine", "#0a080a", "#201a21", "#df80f0", "#ffb86b"],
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
export const BRIGHTNESS: [Exclude<Lift, "grau">, string][] = [
  ["normal", "Normal"],
  ["heller", "Heller"],
  ["sonne", "Sonnenlicht"],
];
export const LIFTS: [Lift, string][] = [...BRIGHTNESS, ["grau", "Grau"]];
export const BACKDROPS: [Backdrop, string][] = [
  ["ruhig", "Ruhig"],
  ["leuchten", "Leuchten"],
  ["netz", "Netz aus Knoten"],
];

const KEY = "nodra-look";
export const LOOK_DEFAULT: Look = { lift: "normal", theme: "graphit", accent: "theme", hue: 215, radius: "standard", labels: false, glass: "mittel", motion: "lebendig", bg: "netz", v: 2 };

/** alte Oberflächen (bis 0.13.3) auf die neuen Farbwelten abbilden */
const OLD_SURFACE: Record<string, Theme> = { nacht: "graphit", standard: "graphit", kuehl: "ozean", warm: "sand", graphit: "graphit", aubergine: "aubergine", tanne: "wald", kontrast: "kontrast" };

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
    if (!LIFTS.some(([k]) => k === l.lift)) l.lift = "normal";
    // einmalig: wer noch den früheren Standard „Dezent“ hat, bekommt die neue, lebendigere Voreinstellung
    if ((raw.v ?? 1) < 2) {
      if (l.motion === "dezent") l.motion = "lebendig";
      l.v = 2;
    }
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
  d.lift = l.lift;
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
export function saveLook(l: Look, fade = true) {
  try {
    localStorage.setItem(KEY, JSON.stringify(l));
  } catch {}
  // Farben gleiten ineinander, statt zu springen
  const root = document.documentElement;
  if (fade && root.dataset.motion !== "aus") {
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

/** Hell, Grau, Dunkel und Helligkeit wechseln mit einer Kreisblende vom zuletzt getippten Punkt aus */
export function animateTheme(apply: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "aus";
  if (!doc.startViewTransition || reduce) {
    document.documentElement.classList.add("nodra-theme-fade");
    apply();
    setTimeout(() => document.documentElement.classList.remove("nodra-theme-fade"), 400);
    return;
  }
  const p = lastPoint ?? { x: window.innerWidth - 40, y: 28 };
  const r = Math.hypot(Math.max(p.x, window.innerWidth - p.x), Math.max(p.y, window.innerHeight - p.y));
  // Knöpfe blenden ihre Farben sonst noch nach, während die Kreisblende schon läuft
  const root = document.documentElement;
  root.classList.add("nodra-theme-switch");
  const t = doc.startViewTransition(apply);
  setTimeout(() => root.classList.remove("nodra-theme-switch"), 260);
  void t.ready
    .then(() =>
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${p.x}px ${p.y}px)`, `circle(${r}px at ${p.x}px ${p.y}px)`] },
        { duration: 480, easing: "cubic-bezier(.4,0,.2,1)", pseudoElement: "::view-transition-new(root)" },
      ),
    )
    .catch(() => {});
}
