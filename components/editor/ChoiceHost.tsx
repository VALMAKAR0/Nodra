"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Plus, SlidersHorizontal, X } from "lucide-react";
import { CHOICE_FILLS, choiceColors, closeChoice, parseOptions, setChoiceOptions, setChoiceValue, useChoice, type ChoiceOption } from "@/components/editor/choiceNode";
import { useBack } from "@/lib/back";
import { inkOn } from "@/lib/color";

const WIDTH = 248;

function Pill({ o }: { o: ChoiceOption }) {
  const c = choiceColors([o], o.t);
  return (
    <span className="nodra-choice is-static" style={c ? { background: c.bg, color: c.ink } : undefined}>
      <span>{o.t}</span>
    </span>
  );
}

export function ChoiceHost() {
  const open = useChoice((s) => s.open);
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState("");
  const [, setTick] = useState(0);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useBack(!!open, () => {
    closeChoice();
    return true;
  });

  useEffect(() => {
    setEdit(false);
    setName("");
    if (!open) return;
    const bump = () => setTick((t) => t + 1);
    open.editor.on("update", bump);
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (box.current?.contains(t) || open.el.contains(t)) return;
      closeChoice();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeChoice();
    };
    const at = open.el.getBoundingClientRect().top;
    // erst schließen, wenn der Chip wirklich weggescrollt ist
    const onScroll = () => {
      if (!open.el.isConnected || Math.abs(open.el.getBoundingClientRect().top - at) > 40) closeChoice();
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      open.editor.off("update", bump);
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  const at = open?.pos();
  const node = open && at !== undefined ? open.editor.state.doc.nodeAt(at) : null;
  const options = node?.type.name === "choice" ? parseOptions(node.attrs.options) : [];

  useLayoutEffect(() => {
    if (!open || !box.current) return;
    const r = open.el.getBoundingClientRect();
    const h = box.current.offsetHeight;
    let top = r.bottom + 6;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
    const left = Math.min(Math.max(8, r.left), window.innerWidth - WIDTH - 8);
    setPos((p) => (p && p.top === top && p.left === left ? p : { top, left }));
  });

  if (!open || node?.type.name !== "choice") return null;
  const value = String(node.attrs.value ?? "");
  const title = String(node.attrs.name ?? "");
  const rename = (i: number, t: string) => {
    const next = t.trim();
    const old = options[i]!.t;
    if (!next || next === old || options.some((o) => o.t === next)) return false;
    setChoiceOptions(options.map((o, k) => (k === i ? { ...o, t: next } : o)), [old, next]);
    return true;
  };
  const add = () => {
    const t = name.trim();
    if (!t || options.some((o) => o.t === t)) return;
    setChoiceOptions([...options, { t, b: null }]);
    setName("");
  };
  const recolor = (i: number) => {
    const cur = CHOICE_FILLS.indexOf(options[i]!.b ?? null);
    const b = CHOICE_FILLS[(cur + 1) % CHOICE_FILLS.length] ?? null;
    setChoiceOptions(options.map((o, k) => (k === i ? { t: o.t, b, f: b ? inkOn(b) : null } : o)));
  };

  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-label={title || "Auswahl"}
      data-testid="choice-menu"
      style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: WIDTH }}
      className="pop fixed z-[80] max-h-[60vh] overflow-y-auto scroll-thin rounded-2xl glass-raised p-1.5 shadow-[var(--shadow)]"
    >
      {title && <p className="px-2.5 pb-1 pt-1.5 text-xs text-muted">{title}</p>}
      {edit ? (
        <>
          {options.map((o, i) => (
            <div key={o.t} className="flex items-center gap-1.5 px-1 py-1">
              <button type="button" aria-label={`Farbe von ${o.t}`} title="Farbe wechseln" onClick={() => recolor(i)} className="h-7 w-7 shrink-0 rounded-full border border-line" style={{ background: o.b ?? "var(--surface-2)" }} />
              <input
                defaultValue={o.t}
                aria-label="Text der Auswahl"
                className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-2 py-1.5 text-sm text-text outline-none focus:border-accent"
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                onBlur={(e) => {
                  if (!rename(i, e.target.value)) e.target.value = o.t;
                }}
              />
              <button type="button" aria-label={`${o.t} entfernen`} onClick={() => setChoiceOptions(options.filter((_, k) => k !== i))} className="rounded-lg p-1.5 text-muted hover:bg-surface2 hover:text-danger">
                <X size={16} />
              </button>
            </div>
          ))}
          <div className="flex items-center gap-1.5 px-1 py-1">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && add()}
              placeholder="Neuer Wert"
              aria-label="Neuer Wert"
              className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-2 py-1.5 text-sm text-text outline-none focus:border-accent"
            />
            <button type="button" aria-label="Wert hinzufügen" onClick={add} className="rounded-lg bg-accent p-1.5 text-accent-contrast">
              <Plus size={16} />
            </button>
          </div>
          <p className="px-2 pb-1 pt-0.5 text-xs text-muted">Gilt für alle gleichen Auswahlen auf der Seite.</p>
        </>
      ) : (
        <>
          {options.map((o) => (
            <button
              key={o.t}
              type="button"
              role="option"
              aria-selected={o.t === value}
              onClick={() => {
                setChoiceValue(o.t);
                closeChoice();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-surface2 [@media(pointer:coarse)]:py-3"
            >
              <Pill o={o} />
              <span className="flex-1" />
              {o.t === value && <Check size={15} className="text-accent" />}
            </button>
          ))}
          <div className="my-1 h-px bg-line" />
          <button type="button" onClick={() => setEdit(true)} className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm text-text hover:bg-surface2 [@media(pointer:coarse)]:py-3">
            <SlidersHorizontal size={16} className="text-muted" /> Werte bearbeiten
          </button>
        </>
      )}
    </div>,
    document.body,
  );
}
