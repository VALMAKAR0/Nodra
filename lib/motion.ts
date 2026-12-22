import { useLayoutEffect, useRef, type RefObject } from "react";

// Kleine Bewegungen, die zeigen, was passiert ist: wohin etwas geht und woher es kommt.
// Alles über die Web Animations API; bei „Animationen aus“ oder reduzierter Bewegung passiert nichts.

export const SPRING = "cubic-bezier(0.2, 0.85, 0.25, 1)";

export function calm(): boolean {
  if (typeof window === "undefined") return true;
  return document.documentElement.dataset.motion === "aus" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export type Rect = { x: number; y: number; w: number; h: number };
const rectOf = (el: Element): Rect => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};

// ——— Woher kam der Tipp? Fenster und Seiten wachsen von dort aus ———

let tap: { x: number; y: number; rect: Rect; grow: boolean; t: number } | null = null;
let watching = false;
export function watchTaps() {
  if (watching || typeof window === "undefined") return;
  watching = true;
  window.addEventListener(
    "pointerdown",
    (e) => {
      const target = e.target as Element | null;
      // eine Karte zählt als Ganzes, auch wenn darin ein Knopf getroffen wurde
      const card = target?.closest?.("[data-grow]");
      const el = card ?? target?.closest?.("button, [role=menuitem], a");
      const rect = el ? rectOf(el) : { x: e.clientX, y: e.clientY, w: 0, h: 0 };
      tap = { x: e.clientX, y: e.clientY, rect, grow: !!card, t: performance.now() };
    },
    true,
  );
}
/** Der letzte Tipp, solange er frisch ist */
export const recentTap = (ms = 900) => (tap && performance.now() - tap.t < ms ? tap : null);

// ——— Gemeinsames Element: ein Bild fliegt von seinem Platz an den neuen ———

const marks = new Map<string, Rect>();
/** Merkt sich, wo ein Element gerade steht (z. B. das Profilbild in der Seitenleiste) */
export function mark(key: string, el: Element | null) {
  if (!el) return;
  const r = rectOf(el);
  if (r.w && r.h) marks.set(key, r);
}
export const marked = (key: string) => marks.get(key) ?? null;

/** Wo ein Element steht, wenn alle Bewegungen um es herum fertig sind (z. B. während das Fenster noch wächst) */
function settledRect(el: Element): Rect {
  const running: [Animation, number][] = [];
  for (let n: Element | null = el; n; n = n.parentElement)
    for (const a of n.getAnimations()) {
      const end = a.effect?.getComputedTiming().endTime;
      if (typeof end !== "number" || !Number.isFinite(end)) continue;
      running.push([a, Number(a.currentTime ?? 0)]);
      a.currentTime = end;
    }
  const r = rectOf(el);
  for (const [a, t] of running) a.currentTime = t;
  return r;
}

/**
 * Ein Abbild von `el` fliegt zwischen `from` und dem Platz von `el`. Das Abbild liegt über allem, so verzerrt
 * es nichts, wenn das Fenster darunter selbst gerade wächst. `reverse` fliegt von `el` zurück nach `from`.
 */
export function flyClone(el: HTMLElement, from: Rect, opts: { reverse?: boolean } = {}): Promise<void> {
  if (calm()) return Promise.resolve();
  // hin: an den endgültigen Platz; zurück: von dort, wo es gerade zu sehen ist
  const to = opts.reverse ? rectOf(el) : settledRect(el);
  if (!to.w || !from.w) return Promise.resolve();
  const clone = el.cloneNode(true) as HTMLElement;
  clone.removeAttribute("data-testid");
  clone.setAttribute("aria-hidden", "true");
  Object.assign(clone.style, { position: "fixed", left: to.x + "px", top: to.y + "px", width: to.w + "px", height: to.h + "px", margin: "0", zIndex: "95", pointerEvents: "none" });
  document.body.appendChild(clone);
  el.style.visibility = "hidden";
  const away = `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.w / to.w}, ${from.h / to.h})`;
  const frames: Keyframe[] = [
    { transform: away, transformOrigin: "0 0" },
    { transform: "none", transformOrigin: "0 0" },
  ];
  const anim = clone.animate(opts.reverse ? frames.reverse() : frames, { duration: opts.reverse ? 260 : 480, easing: SPRING, fill: "forwards" });
  const end = () => {
    clone.remove();
    if (!opts.reverse) el.style.visibility = "";
  };
  return anim.finished.then(end, end);
}

/** Element bei seinem ersten Erscheinen vom gemerkten Platz einfliegen lassen */
export function useFlyIn<T extends HTMLElement = HTMLSpanElement>(key: string): RefObject<T | null> {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const from = marks.get(key);
    if (!el || !from) return;
    // nach dem ersten Bild messen: dann steht der Inhalt an seinem Platz
    void flyClone(el, from);
  }, [key]);
  return ref;
}

// ——— Seite oder Ordner öffnet sich aus der angetippten Karte ———

export function growInto(el: HTMLElement): boolean {
  const t = recentTap();
  if (calm() || !t?.grow) return false;
  const r = rectOf(el);
  const inset = [t.rect.y - r.y, r.x + r.w - (t.rect.x + t.rect.w), r.y + r.h - (t.rect.y + t.rect.h), t.rect.x - r.x].map((v) => Math.max(0, Math.round(v)) + "px");
  el.animate(
    [
      { clipPath: `inset(${inset.join(" ")} round 24px)`, opacity: 0.35 },
      { clipPath: "inset(0px 0px 0px 0px round 0px)", opacity: 1 },
    ],
    { duration: 420, easing: SPRING },
  );
  return true;
}

// ——— Löschen, Verschieben: Karten gehen sichtbar, der Rest rückt nach ———

const cardsOf = (ids: string[]) => ids.flatMap((id) => [...document.querySelectorAll(`[data-page-card="${id}"], [data-folder-tile="${id}"]`)]);

/** Karten ausblenden, bevor sich die Daten ändern. `toward` lässt sie in Richtung eines Ziels fliegen. */
export async function vanish(ids: string[], toward?: Element | null): Promise<void> {
  if (calm()) return;
  const goal = toward ? rectOf(toward) : null;
  const anims = cardsOf(ids).map((el, i) => {
    const r = rectOf(el);
    const to = goal ? `translate(${goal.x + goal.w / 2 - (r.x + r.w / 2)}px, ${goal.y + goal.h / 2 - (r.y + r.h / 2)}px) scale(0.15)` : "translateY(8px) scale(0.86)";
    return el.animate([{ opacity: 1 }, { opacity: 0, transform: to }], { duration: goal ? 300 : 200, delay: Math.min(i, 6) * 25, easing: "cubic-bezier(0.4, 0, 0.6, 1)", fill: "forwards" });
  });
  await Promise.all(anims.map((a) => a.finished.catch(() => {})));
  // falls die Elemente doch stehen bleiben (z. B. Abbruch), wieder sichtbar machen
  setTimeout(() => anims.forEach((a) => a.cancel()), 600);
}

/** Nachrücken: alle `[data-flip]` im Behälter gleiten von ihrem alten an den neuen Platz */
export function useFlip(ref: RefObject<HTMLElement | null>) {
  const prev = useRef(new Map<string, { x: number; y: number }>());
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const origin = root.getBoundingClientRect();
    const next = new Map<string, { x: number; y: number }>();
    root.querySelectorAll<HTMLElement>("[data-flip]").forEach((el) => {
      const r = el.getBoundingClientRect();
      const pos = { x: r.left - origin.left, y: r.top - origin.top };
      const key = el.dataset.flip!;
      next.set(key, pos);
      const old = prev.current.get(key);
      if (old && !calm() && (Math.abs(old.x - pos.x) > 2 || Math.abs(old.y - pos.y) > 2))
        el.animate([{ transform: `translate(${old.x - pos.x}px, ${old.y - pos.y}px)` }, { transform: "none" }], { duration: 320, easing: SPRING });
    });
    prev.current = next;
  });
}
