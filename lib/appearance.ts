// Aussehen: Akzentfarbe (fest oder frei), Oberfläche, Rundungen, Glas, Animationen, Hintergrundnetz. Liegt im Gerät (localStorage).

export type Accent = "violett" | "rosa" | "blau" | "petrol" | "gruen" | "bernstein" | "rot" | "graphit" | "frei";
export type Surface = "nacht" | "graphit" | "aubergine" | "tanne" | "kontrast";
export type Radius = "standard" | "eckig" | "rund";
export type Glass = "aus" | "dezent" | "mittel" | "stark";
export type Motion = "aus" | "dezent" | "lebendig";
export type Look = { accent: Accent; hue: number; surface: Surface; radius: Radius; labels: boolean; glass: Glass; motion: Motion; net: boolean };

export const ACCENTS: [Exclude<Accent, "frei">, string, string][] = [
  ["violett", "Violett", "#8b7cff"],
  ["rosa", "Rosa", "#ff6ba8"],
  ["blau", "Blau", "#5b8dff"],
  ["petrol", "Petrol", "#2fbfb0"],
  ["gruen", "Grün", "#4ade80"],
  ["bernstein", "Bernstein", "#f5a524"],
  ["rot", "Rot", "#fb5f7f"],
  ["graphit", "Graphit", "#94a3b8"],
];
export const SURFACES: [Surface, string][] = [
  ["nacht", "Nachtblau"],
  ["graphit", "Graphit"],
  ["aubergine", "Aubergine"],
  ["tanne", "Tanne"],
  ["kontrast", "Hoher Kontrast"],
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

const KEY = "nodra-look";
export const LOOK_DEFAULT: Look = { accent: "violett", hue: 262, surface: "nacht", radius: "standard", labels: false, glass: "mittel", motion: "dezent", net: true };

/** alte Oberflächen (bis 0.13.2) auf die neuen abbilden */
const OLD_SURFACE: Record<string, Surface> = { standard: "nacht", kuehl: "nacht", warm: "aubergine" };

export function loadLook(): Look {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Look> & { surface?: string };
    const l = { ...LOOK_DEFAULT, ...raw } as Look;
    const sf = String(raw.surface ?? "");
    if (sf in OLD_SURFACE) l.surface = OLD_SURFACE[sf]!;
    if (!SURFACES.some(([k]) => k === l.surface)) l.surface = "nacht";
    if (!(l.hue >= 0 && l.hue <= 360)) l.hue = LOOK_DEFAULT.hue;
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
  d.surface = l.surface;
  d.radius = l.radius;
  d.labels = l.labels ? "on" : "off";
  d.glass = l.glass;
  d.motion = l.motion;
  d.net = l.net ? "on" : "off";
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

export function saveLook(l: Look) {
  try {
    localStorage.setItem(KEY, JSON.stringify(l));
  } catch {}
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
