"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Check, type LucideIcon } from "lucide-react";
import type { FeatureKey } from "@/lib/plannedFeatures";
import { useUi } from "@/store/ui";

export type MenuItem =
  | { divider: true }
  | {
      label: string;
      icon?: LucideIcon;
      onSelect?: () => void;
      feature?: FeatureKey;
      danger?: boolean;
      checked?: boolean;
    };

type Props = {
  trigger: ReactNode;
  items: MenuItem[];
  label: string;
  className?: string;
  align?: "left" | "right";
  width?: number;
};

export function Menu({ trigger, items, label, className, align = "left", width = 220 }: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const openFeature = useUi((s) => s.openFeature);

  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    const h = list.current?.offsetHeight ?? 200;
    let top = r.bottom + 6;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
    let left = align === "right" ? r.right - width : r.left;
    left = Math.min(Math.max(8, left), window.innerWidth - width - 8);
    setPos({ top, left });
  }, [open, align, width]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (list.current?.contains(t) || btn.current?.contains(t)) return;
      setOpen(false);
    };
    const onMove = () => setOpen(false);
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
        onClick={() => setOpen((o) => !o)}
      >
        {trigger}
      </button>
      {open && (
        <div
          ref={list}
          role="menu"
          style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, width }}
          className="pop fixed z-[80] rounded-xl border border-line bg-surface p-1.5 shadow-[var(--shadow)]"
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
                  "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm hover:bg-surface2 " +
                  (item.danger ? "text-danger" : "text-text")
                }
              >
                {item.icon && <item.icon size={16} className={item.danger ? "" : "text-muted"} />}
                <span className="flex-1">{item.label}</span>
                {item.checked && <Check size={15} className="text-accent" />}
              </button>
            ),
          )}
        </div>
      )}
    </>
  );
}
