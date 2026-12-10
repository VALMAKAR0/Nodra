"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useBack } from "@/lib/back";

export type TourStep = {
  /** CSS-Selektor; der erste sichtbare Treffer wird hervorgehoben. Ohne: Karte in der Mitte */
  sel?: string;
  title: string;
  text: string;
  /** vor dem Schritt ausführen, z. B. eine Gruppe aufklappen */
  before?: () => void;
};

export const tourDone = (id: string) => {
  try {
    return localStorage.getItem("nodra-tour-" + id) === "1";
  } catch {
    return true;
  }
};
const markDone = (id: string) => {
  try {
    localStorage.setItem("nodra-tour-" + id, "1");
  } catch {}
};

const target = (sel: string): Element | null => {
  for (const el of document.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
};
const visible = (sel: string): DOMRect | null => {
  const el = target(sel);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.right > 0 && r.left < window.innerWidth && r.bottom > 0 && r.top < window.innerHeight ? r : null;
};

/** Geführte Einführung: hebt nacheinander Bedienelemente hervor und erklärt die Regeln dazu */
export function Tour({ id, steps, onClose }: { id: string; steps: TourStep[]; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [vw, setVw] = useState(() => (typeof window === "undefined" ? 1200 : window.innerWidth));
  const step = steps[i]!;

  const close = useCallback(() => {
    markDone(id);
    onClose();
  }, [id, onClose]);

  useBack(true, () => {
    close();
    return true;
  });

  useLayoutEffect(() => {
    step.before?.();
    let n = 0;
    let raf = 0;
    // nach before() kann das Ziel erst nach einem Moment erscheinen
    const look = () => {
      // Ziel in Sicht holen, z. B. in einer seitlich gescrollten Leiste
      if (n === 2 && step.sel) target(step.sel)?.scrollIntoView({ block: "nearest", inline: "nearest" });
      setRect(step.sel ? visible(step.sel) : null);
      setVw(window.innerWidth);
      if (++n < 20) raf = requestAnimationFrame(look);
    };
    look();
    const on = () => {
      setRect(step.sel ? visible(step.sel) : null);
      setVw(window.innerWidth);
    };
    window.addEventListener("resize", on);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", on);
    };
  }, [step]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight" || e.key === "Enter") i < steps.length - 1 ? setI(i + 1) : close();
      else if (e.key === "ArrowLeft" && i > 0) setI(i - 1);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [i, steps.length, close]);

  const pad = 6;
  const W = Math.min(340, vw - 24);
  let cardStyle: React.CSSProperties = { left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: W };
  if (rect) {
    const below = rect.bottom + 12 + 190 < window.innerHeight;
    const left = Math.max(12, Math.min(vw - W - 12, rect.left + rect.width / 2 - W / 2));
    cardStyle = below ? { left, top: rect.bottom + pad + 10, width: W } : { left, bottom: window.innerHeight - rect.top + pad + 10, width: W };
  }

  return createPortal(
    <div className="fixed inset-0 z-[120]" data-testid="tour" data-step={i}>
      {rect ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-lg ring-2 ring-accent transition-all duration-200"
          style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + 2 * pad, height: rect.height + 2 * pad, boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.5)" }}
        />
      ) : (
        <div aria-hidden="true" className="absolute inset-0 bg-black/50" />
      )}
      <div className="absolute inset-0" onPointerDown={(e) => e.preventDefault()} />
      <div role="dialog" aria-modal="true" aria-label={step.title} className="pop absolute rounded-xl border border-line bg-surface p-4 shadow-[var(--shadow)]" style={cardStyle}>
        <div className="mb-1 flex items-start justify-between gap-2">
          <h2 className="text-[15px] font-semibold text-text">{step.title}</h2>
          <button type="button" aria-label="Einführung beenden" onClick={close} className="-mr-1 -mt-1 rounded-md p-1 text-muted hover:bg-surface2 hover:text-text">
            <X size={16} />
          </button>
        </div>
        <p className="whitespace-pre-line text-sm leading-relaxed text-muted">{step.text}</p>
        <div className="mt-3 flex items-center gap-2">
          <span className="text-xs tabular-nums text-muted">
            {i + 1} / {steps.length}
          </span>
          <span className="flex-1" />
          {i > 0 && (
            <button type="button" onClick={() => setI(i - 1)} className="rounded-md border border-line px-3 py-1.5 text-sm font-medium text-text hover:bg-surface2 [@media(pointer:coarse)]:py-2.5">
              Zurück
            </button>
          )}
          <button
            type="button"
            data-testid="tour-next"
            onClick={() => (i < steps.length - 1 ? setI(i + 1) : close())}
            className="rounded-md bg-accent px-3.5 py-1.5 text-sm font-medium text-accent-contrast hover:opacity-90 [@media(pointer:coarse)]:py-2.5"
          >
            {i < steps.length - 1 ? "Weiter" : "Fertig"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
