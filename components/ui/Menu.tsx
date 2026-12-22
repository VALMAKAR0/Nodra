"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, type LucideIcon } from "lucide-react";
import type { FeatureKey } from "@/lib/plannedFeatures";
import { useUi } from "@/store/ui";
import { useBack } from "@/lib/back";

export type MenuItem =
  | { divider: true }
  | {
      label: string;
      icon?: LucideIcon;
      onSelect?: () => void;
      feature?: FeatureKey;
      danger?: boolean;
      checked?: boolean;
      swatch?: string;
    };

type Props = {
  trigger: ReactNode;
  items: MenuItem[];
  label: string;
  className?: string;
  align?: "left" | "right";
  width?: number;
  keepFocus?: boolean;
};

export function Menu({ trigger, items, label, className, align = "left", width = 220, keepFocus }: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; origin: string } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const openFeature = useUi((s) => s.openFeature);
  useBack(open, () => {
    setOpen(false);
    return true;
  });

  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    const h = list.current?.offsetHeight ?? 200;
    let top = r.bottom + 6;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
    let left = align === "right" ? r.right - width : r.left;
    left = Math.min(Math.max(8, left), window.innerWidth - width - 8);
    setPos({ top, left, origin: `${align === "right" ? "right" : "left"} ${top < r.top ? "bottom" : "top"}` });
  }, [open, align, width]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (list.current?.contains(t) || btn.current?.contains(t)) return;
      if ((t as HTMLElement).closest?.('[role="listbox"]')) return;
      setOpen(false);
    };
    const opened = Date.now();
    // nur schließen, wenn sich der Auslöser wirklich verschoben hat (nicht bei jedem Scroll irgendwo)
    const onMove = (e: Event) => {
      if (Date.now() - opened < 250) return;
      const t = e.target;
      if (t instanceof Node && list.current?.contains(t)) return;
      if (e.type === "scroll" && t instanceof Node && t !== document && !t.contains(btn.current)) return;
      setOpen(false);
    };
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
  }, [open]);

  const select = (item: Exclude<MenuItem, { divider: true }>) => {
    setOpen(false);
    if (item.feature) openFeature(item.feature, btn.current);
    else item.onSelect?.();
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        className={className}
        onMouseDown={keepFocus ? (e) => e.preventDefault() : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        {trigger}
      </button>
      {open &&
        createPortal(
        <div
          ref={list}
          role="menu"
          onMouseDown={(e) => {
            e.stopPropagation();
            if (keepFocus) e.preventDefault();
          }}
          onTouchStart={(e) => e.stopPropagation()}
          style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, width, transformOrigin: pos?.origin }}
          className="pop fixed z-[80] rounded-2xl glass-raised p-1.5 shadow-[var(--shadow)]"
        >
          {items.map((item, i) =>
            "divider" in item ? (
              <div key={i} className="my-1 h-px bg-line" />
            ) : (
              <button
                key={i}
                type="button"
                role="menuitem"
                onClick={() => select(item)}
                className={
                  "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-surface2 [@media(pointer:coarse)]:py-3 " +
                  (item.danger ? "text-danger" : "text-text")
                }
              >
                {item.swatch !== undefined && (
                  <span className="h-4 w-4 shrink-0 rounded-full border border-line" style={{ background: item.swatch || "transparent" }} />
                )}
                {item.icon && <item.icon size={16} className={item.danger ? "" : "text-muted"} />}
                <span className="flex-1">{item.label}</span>
                {item.checked && <Check size={15} className="text-accent" />}
              </button>
            ),
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
