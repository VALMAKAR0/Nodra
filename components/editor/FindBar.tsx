"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, List, X } from "lucide-react";
import { useEditorStore } from "@/store/editor";
import { useBack } from "@/lib/back";
import { findKey, setFind } from "@/components/editor/textExtras";

/** Suche in der Seite: Treffer markieren, springen, Übersicht mit Textstelle */
export function FindBar() {
  const editor = useEditorStore((s) => s.editor);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [list, setList] = useState(true);
  const [, force] = useState(0);
  const inp = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const on = (e?: Event) => {
      const q0 = (e as CustomEvent<{ q?: string }> | undefined)?.detail?.q;
      if (q0) setQ(q0);
      setOpen(true);
      setTimeout(() => {
        inp.current?.focus();
        inp.current?.select();
      }, 0);
    };
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f" && !document.querySelector('[role="dialog"]')) {
        e.preventDefault();
        on();
      }
    };
    window.addEventListener("nodra-find", on);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("nodra-find", on);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    if (!editor) return;
    const u = () => force((x) => x + 1);
    editor.on("transaction", u);
    return () => {
      editor.off("transaction", u);
    };
  }, [editor]);
  const close = () => {
    setOpen(false);
    if (editor && !editor.isDestroyed) setFind(editor, "");
  };
  useBack(open, () => {
    close();
    return true;
  });
  if (!open || !editor) return null;
  const st = findKey.getState(editor.state);
  const hits = st?.hits ?? [];
  const cur = st?.cur ?? 0;
  const go = (i: number) => {
    if (!hits.length) return;
    setFind(editor, q, (i + hits.length) % hits.length);
  };
  const snippet = (h: { from: number; to: number }) => {
    const $p = editor.state.doc.resolve(h.from);
    const par = $p.parent;
    const start = $p.start();
    const txt = par.textBetween(0, par.content.size, " ", " ");
    const a = h.from - start;
    const b = h.to - start;
    return { pre: txt.slice(Math.max(0, a - 28), a), hit: txt.slice(a, b), post: txt.slice(b, b + 40), cut: a > 28 };
  };
  return (
    <div data-testid="find-bar" className="pop absolute right-3 top-2 z-30 flex w-[min(380px,calc(100%-24px))] flex-col rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
      <div className="flex items-center gap-1 p-1.5">
        <input
          ref={inp}
          aria-label="In der Seite suchen"
          data-testid="find-input"
          placeholder="In der Seite suchen …"
          className="h-9 min-w-0 flex-1 rounded-md bg-surface2 px-2.5 text-sm text-text outline-none [@media(pointer:coarse)]:h-10"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setFind(editor, e.target.value, 0);
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") go(e.shiftKey ? cur - 1 : cur + 1);
            if (e.key === "Escape") close();
          }}
        />
        <span className="min-w-12 text-center font-mono text-xs text-muted" data-testid="find-count">
          {q ? (hits.length ? `${cur + 1}/${hits.length}` : "0") : ""}
        </span>
        <button type="button" aria-label="Vorheriger Treffer" className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-surface2" onClick={() => go(cur - 1)}>
          <ChevronUp size={16} />
        </button>
        <button type="button" aria-label="Nächster Treffer" className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-surface2" onClick={() => go(cur + 1)}>
          <ChevronDown size={16} />
        </button>
        <button type="button" aria-label="Trefferliste" aria-pressed={list} className={"inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-surface2 " + (list ? "text-accent" : "text-muted")} onClick={() => setList(!list)}>
          <List size={16} />
        </button>
        <button type="button" aria-label="Suche schließen" className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-surface2" onClick={close}>
          <X size={16} />
        </button>
      </div>
      {list && q && hits.length > 0 && (
        <div className="scroll-thin max-h-[45vh] overflow-y-auto border-t border-line p-1" data-testid="find-list">
          {hits.slice(0, 200).map((h, i) => {
            const s = snippet(h);
            return (
              <button key={h.from} type="button" onClick={() => go(i)} className={"block w-full truncate rounded-md px-2 py-1.5 text-left text-xs [@media(pointer:coarse)]:py-2.5 " + (i === cur ? "bg-accent-soft text-text" : "text-muted hover:bg-surface2")}>
                {s.cut && "… "}
                {s.pre}
                <mark className="rounded bg-yellow-200 px-0.5 text-black">{s.hit}</mark>
                {s.post}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
