"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { iconBtn } from "./styles";
import { useBack } from "@/lib/back";
import { calm, recentTap, SPRING } from "@/lib/motion";

type Props = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  /** Inhalt ohne Innenabstand (der Inhalt füllt den Rahmen selbst) */
  flush?: boolean;
  /** feste Höhe, damit der Rahmen beim Wechsel des Inhalts nicht springt */
  tall?: boolean;
  /** läuft beim Schließen mit (z. B. ein Bild fliegt zurück) */
  onLeave?: () => void;
};

const widths = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl", xl: "max-w-5xl" };
const sheet = () => window.matchMedia("(max-width: 639px)").matches;

export function Dialog({ title, onClose, children, footer, size = "md", flush = false, tall = false, onLeave }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const leaveRef = useRef(onLeave);
  leaveRef.current = onLeave;

  // Aufbauen: am Handy von unten, sonst aus der angetippten Stelle heraus
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || calm()) return;
    if (sheet()) {
      el.animate([{ transform: "translateY(100%)" }, { transform: "none" }], { duration: 380, easing: SPRING });
      return;
    }
    const t = recentTap();
    const r = el.getBoundingClientRect();
    const origin = t ? `${t.x - r.left}px ${t.y - r.top}px` : "50% 50%";
    el.animate(
      [
        { opacity: 0, transform: "scale(0.72)", transformOrigin: origin },
        { opacity: 1, transform: "none", transformOrigin: origin },
      ],
      { duration: 360, easing: SPRING },
    );
  }, []);

  // Schließen: erst zurückschrumpfen, dann wirklich weg
  const close = () => {
    if (leaving.current) return;
    const el = ref.current;
    if (!el || calm()) return closeRef.current();
    leaving.current = true;
    leaveRef.current?.();
    back.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: "forwards" });
    const a = el.animate(sheet() ? [{ transform: "none" }, { transform: "translateY(100%)" }] : [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(0.9)" }], {
      duration: 180,
      easing: "cubic-bezier(0.4, 0, 1, 1)",
      fill: "forwards",
    });
    const done = () => closeRef.current();
    a.finished.then(done, done);
  };
  const ask = useRef(close);
  ask.current = close;

  useBack(true, () => {
    ask.current();
    return true;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") ask.current();
    };
    window.addEventListener("keydown", onKey);
    // Hat schon etwas im Fenster den Fokus (Eingabefeld mit autoFocus), bleibt er dort
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus({ preventScroll: true });
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div ref={back} className="nodra-fade absolute inset-0 bg-black/50 backdrop-blur-[3px]" onClick={() => ask.current()} aria-hidden="true" />
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={
          "relative flex w-full flex-col overflow-hidden rounded-t-[28px] glass-raised shadow-[var(--shadow)] outline-none sm:rounded-[28px] " +
          (tall ? "h-[min(50rem,92dvh)] " : "max-h-[92dvh] ") +
          widths[size]
        }
      >
        <div className="flex items-center justify-between gap-3 py-3 pl-6 pr-4">
          <h2 className="truncate text-lg font-semibold">{title}</h2>
          <button type="button" aria-label="Schließen" onClick={() => ask.current()} className={iconBtn + " !rounded-full"}>
            <X size={18} />
          </button>
        </div>
        <div className={"scroll-thin min-h-0 flex-1 overflow-y-auto " + (flush ? "" : "px-6 pb-5 pt-1")}>{children}</div>
        {footer && <div className="flex justify-end gap-2 px-5 pb-5 pt-2">{footer}</div>}
      </div>
    </div>
  );
}
