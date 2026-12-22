"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Contrast, Monitor, Moon, Sun, SunDim, SunMedium, type LucideIcon } from "lucide-react";
import { useAppearance } from "@/lib/useAppearance";
import { BRIGHTNESS, type Mode } from "@/lib/appearance";
import { useBack } from "@/lib/back";
import { iconBtn } from "@/components/ui/styles";

const MODES: [Mode, string, LucideIcon][] = [
  ["light", "Hell", Sun],
  ["grau", "Grau", SunDim],
  ["dark", "Dunkel", Moon],
  ["system", "Auto", Monitor],
];
const WIDTH = 292;

/** Ein Knopf für Hell, Grau, Dunkel und die Helligkeit; öffnet ein kleines Fenster */
export function AppearanceButton() {
  const { mode, lift, dark, setMode, setLift } = useAppearance();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useBack(open, () => {
    setOpen(false);
    return true;
  });

  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const place = () => {
      const r = btn.current!.getBoundingClientRect();
      setPos({ top: r.bottom + 8, left: Math.max(8, Math.min(r.right - WIDTH, window.innerWidth - WIDTH - 8)) });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!box.current?.contains(t) && !btn.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Knopf zeigt, was gerade gilt
  const Icon = !dark ? Sun : mode === "grau" || lift === "grau" ? SunDim : lift === "sonne" ? Contrast : lift === "heller" ? SunMedium : Moon;
  const modeAt = Math.max(0, MODES.findIndex(([k]) => k === mode));
  const liftAt = Math.max(0, BRIGHTNESS.findIndex(([k]) => k === lift));
  const canBrighten = dark && mode !== "grau";

  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-label="Darstellung"
        title="Darstellung: Hell, Grau, Dunkel und Helligkeit"
        aria-haspopup="dialog"
        aria-expanded={open}
        data-testid="appearance"
        onClick={() => setOpen((o) => !o)}
        className={iconBtn + " max-sm:hidden" + (open ? " !bg-surface2 !text-text" : "")}
      >
        <Icon key={Icon.displayName} size={19} className="nodra-icon-turn" />
      </button>
      {open &&
        createPortal(
          <div
            ref={box}
            role="dialog"
            aria-label="Darstellung"
            data-testid="appearance-menu"
            style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: WIDTH, transformOrigin: "right top" }}
            className="pop fixed z-[80] rounded-2xl glass-raised p-2.5 shadow-[var(--shadow)]"
          >
            <div role="radiogroup" aria-label="Design" className="relative grid grid-cols-4 rounded-xl bg-surface2/60 p-1">
              <span aria-hidden="true" className="nodra-slide absolute bottom-1 left-1 top-1 rounded-lg bg-raised shadow-[var(--shadow-soft)]" style={{ width: "calc((100% - 0.5rem) / 4)", transform: `translateX(${modeAt * 100}%)` }} />
              {MODES.map(([k, label, I]) => (
                <button key={k} type="button" role="radio" aria-checked={mode === k} data-testid={`mode-${k}`} onClick={() => setMode(k)} className={"relative flex flex-col items-center gap-1 rounded-lg py-2 text-xs transition-colors " + (mode === k ? "text-text" : "text-muted hover:text-text")}>
                  <I size={19} className={mode === k ? "nodra-icon-turn" : ""} />
                  {label}
                </button>
              ))}
            </div>
            {/* Helligkeit klappt nur auf, wenn es dunkel ist */}
            <div className={"nodra-fold-row grid " + (canBrighten ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")} aria-hidden={!canBrighten}>
              <div className="min-h-0 overflow-hidden">
                <p className="px-1 pb-1.5 pt-3 text-xs text-muted">Erhellen</p>
                <div role="radiogroup" aria-label="Erhellen" className="relative grid grid-cols-3 rounded-xl bg-surface2/60 p-1">
                  <span aria-hidden="true" className="nodra-slide absolute bottom-1 left-1 top-1 rounded-lg bg-raised shadow-[var(--shadow-soft)]" style={{ width: "calc((100% - 0.5rem) / 3)", transform: `translateX(${liftAt * 100}%)` }} />
                  {BRIGHTNESS.map(([k, label]) => (
                    <button key={k} type="button" role="radio" aria-checked={lift === k} data-testid={`lift-${k}`} tabIndex={canBrighten ? 0 : -1} disabled={!canBrighten} onClick={() => setLift(k)} className={"relative rounded-lg py-2 text-xs transition-colors " + (lift === k ? "text-text" : "text-muted hover:text-text")}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
