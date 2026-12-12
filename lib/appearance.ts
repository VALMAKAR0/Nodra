// Aussehen: Akzentfarbe, Oberfläche, Rundungen, Gruppennamen in der Leiste. Liegt im Gerät (localStorage).

export type Accent = "violett" | "blau" | "petrol" | "gruen" | "bernstein" | "rot" | "graphit";
export type Surface = "standard" | "warm" | "kuehl" | "kontrast";
export type Radius = "standard" | "eckig" | "rund";
export type Look = { accent: Accent; surface: Surface; radius: Radius; labels: boolean };

export const ACCENTS: [Accent, string, string][] = [
  ["violett", "Violett", "#6d28d9"],
  ["blau", "Blau", "#2563eb"],
  ["petrol", "Petrol", "#0f766e"],
  ["gruen", "Grün", "#15803d"],
  ["bernstein", "Bernstein", "#b45309"],
  ["rot", "Rot", "#be123c"],
  ["graphit", "Graphit", "#334155"],
];
export const SURFACES: [Surface, string][] = [
  ["standard", "Standard"],
  ["warm", "Warm"],
  ["kuehl", "Kühl"],
  ["kontrast", "Hoher Kontrast"],
];
export const RADII: [Radius, string][] = [
  ["standard", "Standard"],
  ["eckig", "Eckig"],
  ["rund", "Rund"],
];

const KEY = "nodra-look";
export const LOOK_DEFAULT: Look = { accent: "violett", surface: "standard", radius: "standard", labels: false };

export function loadLook(): Look {
  try {
    return { ...LOOK_DEFAULT, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Look>) };
  } catch {
    return LOOK_DEFAULT;
  }
}

export function applyLook(l: Look) {
  const d = document.documentElement.dataset;
  d.accent = l.accent;
  d.surface = l.surface;
  d.radius = l.radius;
  d.labels = l.labels ? "on" : "off";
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
