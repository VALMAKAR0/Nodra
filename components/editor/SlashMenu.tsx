"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSlash } from "@/store/slash";

const W = 300;

export function SlashMenu() {
  const { open, items, index, query, rect, command, set } = useSlash();
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; max: number } | null>(null);

  useLayoutEffect(() => {
    if (!open || !rect) return;
    const vh = window.innerHeight;
    const below = vh - rect.bottom - 12;
    const above = rect.top - 12;
    const h = Math.min(box.current?.scrollHeight ?? 320, 340);
    const up = below < Math.min(h, 220) && above > below;
    const max = Math.max(140, Math.min(340, up ? above : below));
    const top = up ? Math.max(8, rect.top - 6 - Math.min(h, max)) : rect.bottom + 6;
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - W - 8);
    setPos({ top, left, max });
  }, [open, rect, items.length, query]);

  useEffect(() => {
    box.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [index, items]);

  if (!open) return null;
  return createPortal(
    <div
      ref={box}
      role="listbox"
      aria-label="Blöcke einfügen"
      data-testid="slash-menu"
      onMouseDown={(e) => e.preventDefault()}
      style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: W, maxHeight: pos?.max ?? 340 }}
      className="pop scroll-thin fixed z-[80] overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-[var(--shadow)]"
    >
      {items.length === 0 && <p className="px-3 py-3 text-sm text-muted">Nichts gefunden</p>}
      {items.map((it, i) => (
        <Fragment key={it.id}>
          {!query && (i === 0 || items[i - 1]?.group !== it.group) && (
            <p className="px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted">{it.group}</p>
          )}
          <button
            type="button"
            role="option"
            aria-selected={i === index}
            data-item={it.id}
            onMouseMove={() => i !== index && set({ index: i })}
            onClick={() => command?.(it)}
            className={
              "flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left [@media(pointer:coarse)]:py-2.5 " +
              (i === index ? "bg-accent-soft" : "hover:bg-surface2")
            }
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-bg text-muted" style={it.color ? { color: it.color } : undefined}>
              <it.icon size={17} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-text">{it.title}</span>
              <span className="block truncate text-xs text-muted">{it.hint}</span>
            </span>
            {it.badge && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">{it.badge}</span>}
          </button>
        </Fragment>
      ))}
    </div>,
    document.body,
  );
}
