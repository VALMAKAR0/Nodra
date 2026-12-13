"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { iconBtn } from "./styles";
import { useBack } from "@/lib/back";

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
};

const widths = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl", xl: "max-w-5xl" };

export function Dialog({ title, onClose, children, footer, size = "md", flush = false, tall = false }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useBack(true, () => {
    closeRef.current();
    return true;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    ref.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div className="nodra-fade absolute inset-0 bg-black/50 backdrop-blur-[3px]" onClick={onClose} aria-hidden="true" />
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={
          "pop relative flex w-full flex-col overflow-hidden rounded-t-2xl border border-line glass-raised shadow-[var(--shadow)] outline-none sm:rounded-2xl " +
          (tall ? "h-[min(50rem,92dvh)] " : "max-h-[92dvh] ") +
          widths[size]
        }
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="text-base font-semibold">{title}</h2>
          <button type="button" aria-label="Schließen" onClick={onClose} className={iconBtn}>
            <X size={18} />
          </button>
        </div>
        <div className={"scroll-thin min-h-0 flex-1 overflow-y-auto " + (flush ? "" : "px-5 py-4")}>{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3.5">{footer}</div>}
      </div>
    </div>
  );
}
