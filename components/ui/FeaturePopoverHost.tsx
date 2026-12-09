"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { features, versionLabel } from "@/lib/plannedFeatures";
import { useUi } from "@/store/ui";
import { useBack } from "@/lib/back";

export function FeaturePopoverHost() {
  const feature = useUi((s) => s.feature);
  const close = useUi((s) => s.closeFeature);
  const cardRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [sheet, setSheet] = useState(false);
  useBack(!!feature, () => {
    close();
    return true;
  });

  useLayoutEffect(() => {
    if (!feature) {
      setPos(null);
      return;
    }
    const narrow = window.innerWidth < 640;
    setSheet(narrow);
    if (narrow || !feature.trigger) return;
    const r = feature.trigger.getBoundingClientRect();
    const w = cardRef.current?.offsetWidth ?? 300;
    const h = cardRef.current?.offsetHeight ?? 150;
    let top = r.bottom + 8;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 8);
    const left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
    setPos({ top, left });
  }, [feature]);

  useEffect(() => {
    if (!feature) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (cardRef.current?.contains(t) || t.closest("[data-feature]")) return;
      close();
    };
    const onMove = () => close();
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [feature, close]);

  if (!feature) return null;
  const info = features[feature.key];

  return (
    <>
      {sheet && <div className="fixed inset-0 z-[90] bg-black/30" aria-hidden="true" />}
      <div
        ref={cardRef}
        role="dialog"
        aria-label={info.title}
        style={sheet ? undefined : { top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
        className={
          "pop fixed z-[100] rounded-xl border border-line bg-surface p-4 shadow-[var(--shadow)] " +
          (sheet ? "inset-x-3 bottom-3" : "w-[300px]")
        }
      >
        <div className="flex items-start gap-3 border-l-2 border-accent pl-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{info.title}</p>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">{info.description}</p>
          </div>
          <button
            type="button"
            aria-label="Schließen"
            onClick={close}
            className="-mr-1 -mt-1 inline-flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-surface2"
          >
            <X size={15} />
          </button>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 pl-3.5">
          <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent">
            {versionLabel(info.version)}
          </span>
          <span className="text-[11px] text-muted">Platzhalter, noch ohne Funktion</span>
        </div>
      </div>
    </>
  );
}
