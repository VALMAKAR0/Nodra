"use client";

import { createPortal } from "react-dom";
import { X } from "lucide-react";
import type { Editor } from "@tiptap/react";
import { LINE_KINDS, lineOf, setLine, setLinePreset, type LineKind, type LineStyle, type Lines } from "@/components/editor/tableExtras";

const WIDTHS = [1, 2, 3, 4];
const STYLES: { id: LineStyle; label: string }[] = [
  { id: "solid", label: "Durchgezogen" },
  { id: "dashed", label: "Gestrichelt" },
  { id: "dotted", label: "Gepunktet" },
];
const COLORS: { c: string | null; label: string; css: string }[] = [
  { c: null, label: "Standard", css: "var(--line)" },
  { c: "var(--text)", label: "Text", css: "var(--text)" },
  { c: "var(--muted)", label: "Grau", css: "var(--muted)" },
  { c: "#3b82f6", label: "Blau", css: "#3b82f6" },
  { c: "#22c55e", label: "Grün", css: "#22c55e" },
  { c: "#f59e0b", label: "Gelb", css: "#f59e0b" },
  { c: "#ef4444", label: "Rot", css: "#ef4444" },
];

const chip = (on: boolean) =>
  "inline-flex h-7 min-w-7 items-center justify-center rounded-lg border px-1.5 text-xs transition-colors [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:min-w-9 " +
  (on ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:bg-surface2 hover:text-text");

/** Linien der Tabelle: jede Art lässt sich ausblenden und in Stärke, Strichart und Farbe ändern. Wirkt sofort auf die Tabelle. */
export function TableLinesPanel({ editor, lines, onClose }: { editor: Editor; lines: Lines | null; onClose: () => void }) {
  const preset = (p: Parameters<typeof setLinePreset>[1], label: string) => (
    <button key={p} type="button" className={chip(false) + " flex-1"} onClick={() => setLinePreset(editor, p)}>
      {label}
    </button>
  );
  // außerhalb der Leiste zeichnen: die Leiste hat am Rand eine Maske, die alles darin beschneidet
  return createPortal(
    <div
      role="dialog"
      aria-label="Tabellenlinien"
      data-testid="table-lines"
      className="fixed bottom-14 right-3 z-50 max-h-[70vh] w-[min(23rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-surface/95 p-3 shadow-[var(--shadow)] backdrop-blur-md"
      onMouseDown={(e) => {
        // der Cursor bleibt in der Tabelle, solange man hier einstellt
        if (!(e.target as HTMLElement).closest("input,textarea")) e.preventDefault();
      }}
    >
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">Linien</h3>
        <button type="button" aria-label="Schließen" onClick={onClose} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface2 [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10">
          <X size={16} />
        </button>
      </div>
      <div className="mb-3 flex gap-1.5">
        {preset("alle", "Alle")}
        {preset("waagerecht", "Nur waagerecht")}
        {preset("rahmen", "Nur Rahmen")}
        {preset("keine", "Keine")}
      </div>
      <div className="space-y-3">
        {LINE_KINDS.map((k) => (
          <Section key={k.id} kind={k.id} label={k.label} hint={k.hint} editor={editor} lines={lines} />
        ))}
      </div>
    </div>,
    document.body,
  );
}

function Section({ kind, label, hint, editor, lines }: { kind: LineKind; label: string; hint: string; editor: Editor; lines: Lines | null }) {
  const l = lineOf(lines, kind);
  return (
    <section className="rounded-xl border border-line/70 p-2.5">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium">{label}</div>
          <div className="truncate text-[11px] text-muted">{hint}</div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={l.on}
          aria-label={label + (l.on ? " ausblenden" : " einblenden")}
          onClick={() => setLine(editor, kind, { on: !l.on })}
          className={"relative h-6 w-10 shrink-0 rounded-full transition-colors " + (l.on ? "bg-accent" : "bg-surface2 ring-1 ring-line")}
        >
          <span className={"absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all " + (l.on ? "left-[1.1rem]" : "left-0.5")} />
        </button>
      </div>
      {l.on && (
        <div className="mt-2.5 space-y-2">
          <div className="flex items-center gap-1">
            {WIDTHS.map((w) => (
              <button key={w} type="button" aria-label={`Stärke ${w}`} aria-pressed={l.w === w} className={chip(l.w === w)} onClick={() => setLine(editor, kind, { w })}>
                <span className="block w-4 rounded-full bg-current" style={{ height: w }} />
              </button>
            ))}
            <span className="mx-0.5 h-5 w-px bg-line" />
            {STYLES.map((s) => (
              <button key={s.id} type="button" aria-label={s.label} aria-pressed={l.st === s.id} className={chip(l.st === s.id)} onClick={() => setLine(editor, kind, { st: s.id })}>
                <span className="block w-5" style={{ borderTop: `2px ${s.id} currentColor` }} />
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {COLORS.map((c) => (
              <button
                key={c.label}
                type="button"
                aria-label={c.label}
                aria-pressed={l.c === c.c}
                title={c.label}
                onClick={() => setLine(editor, kind, { c: c.c })}
                className={"h-5 w-5 rounded-full border-2 transition-transform active:scale-90 [@media(pointer:coarse)]:h-7 [@media(pointer:coarse)]:w-7 " + (l.c === c.c ? "border-accent" : "border-transparent ring-1 ring-line")}
                style={{ background: c.css }}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
