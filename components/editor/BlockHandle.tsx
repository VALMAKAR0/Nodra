"use client";

import { useBack } from "@/lib/back";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, Check, ChevronRight, Copy, GripVertical, Plus, Trash2 } from "lucide-react";
import type { Editor } from "@tiptap/react";
import { convertBlock, deleteBlock, duplicateBlock, insertSlashBelow, isTextBlock, moveBlock, selectedIndex } from "@/lib/blocks";
import { typeItems } from "@/lib/slashItems";

type Props = { editor: Editor; wrap: React.RefObject<HTMLDivElement | null> };

function currentType(editor: Editor, i: number): string {
  const n = editor.state.doc.child(i);
  switch (n.type.name) {
    case "paragraph": return "p";
    case "heading": return "h" + String(n.attrs.level);
    case "bulletList": return "ul";
    case "orderedList": return "ol";
    case "taskList": return "todo";
    case "blockquote": return "quote";
    case "codeBlock": return "code";
    default: return "";
  }
}

export function BlockHandle({ editor, wrap }: Props) {
  const [sel, setSel] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const [top, setTop] = useState<number | null>(null);
  const [menu, setMenu] = useState<{ left: number; top: number } | null>(null);
  const [types, setTypes] = useState(false);
  const [drag, setDrag] = useState<{ to: number; y: number } | null>(null);
  const [ghost, setGhost] = useState<{ top: number; height: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const idx = hover ?? sel;
  const g = useRef<{ id: number; y0: number; from: number; on: boolean; y: number; raf: number } | null>(null);

  const blocks = useCallback((): HTMLElement[] => {
    if (editor.isDestroyed) return [];
    const kids = [...editor.view.dom.children].filter(
      (c): c is HTMLElement => c instanceof HTMLElement && !c.classList.contains("ProseMirror-gapcursor") && !c.classList.contains("ProseMirror-widget"),
    );
    return kids.length === editor.state.doc.childCount ? kids : [];
  }, [editor]);

  const layout = useCallback(() => {
    const w = wrap.current;
    const el = blocks()[idx];
    if (!w || !el) return setTop(null);
    const wr = w.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const lh = parseFloat(getComputedStyle(el).lineHeight);
    const off = Number.isFinite(lh) ? Math.max(0, (lh - 32) / 2) : 0;
    setTop(r.top - wr.top + off);
  }, [blocks, idx, wrap]);

  useLayoutEffect(layout, [layout]);

  useEffect(() => {
    const onSel = () => {
      if (editor.isDestroyed || !editor.state.doc.childCount) return;
      setSel(selectedIndex(editor));
      requestAnimationFrame(layout);
    };
    onSel();
    editor.on("transaction", onSel);
    const ro = new ResizeObserver(() => layout());
    if (!editor.isDestroyed) ro.observe(editor.view.dom);
    window.addEventListener("resize", layout);
    return () => {
      editor.off("transaction", onSel);
      ro.disconnect();
      window.removeEventListener("resize", layout);
    };
  }, [editor, layout]);

  useEffect(() => {
    const w = wrap.current;
    if (!w) return;
    const at = (y: number) => {
      const bs = blocks();
      let best = -1;
      let bd = Infinity;
      bs.forEach((b, i) => {
        const r = b.getBoundingClientRect();
        const d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      return best;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || menu || g.current?.on) return;
      if (btn.current?.contains(e.target as Node)) return;
      const i = at(e.clientY);
      setHover(i >= 0 ? i : null);
    };
    // Antippen auf Touch: Blöcke ohne Textcursor (Zeichnung, Datei) bekommen trotzdem den Griff
    const onTouch = (e: PointerEvent) => {
      if (e.pointerType === "mouse" || btn.current?.contains(e.target as Node)) return;
      const i = blocks().findIndex((b) => b.contains(e.target as Node));
      const n = i >= 0 && i < editor.state.doc.childCount ? editor.state.doc.child(i) : null;
      setHover(n && n.isAtom && !n.isTextblock ? i : null);
    };
    const onLeave = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && !menu && !g.current?.on) setHover(null);
    };
    w.addEventListener("pointermove", onMove);
    w.addEventListener("pointerleave", onLeave);
    w.addEventListener("pointerdown", onTouch);
    return () => {
      w.removeEventListener("pointerdown", onTouch);
      w.removeEventListener("pointermove", onMove);
      w.removeEventListener("pointerleave", onLeave);
    };
  }, [wrap, blocks, menu, editor]);

  useBack(!!menu, () => {
    setMenu(null);
    return true;
  });

  useEffect(() => {
    if (!menu) return;
    const close = () => {
      setMenu(null);
      setTypes(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        btn.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (list.current?.contains(t) || btn.current?.contains(t)) return;
      close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", close);
    };
  }, [menu]);

  useLayoutEffect(() => {
    if (!menu || !btn.current || !list.current) return;
    const r = btn.current.getBoundingClientRect();
    const h = list.current.offsetHeight;
    let t = r.bottom + 6;
    if (t + h > window.innerHeight - 8) t = Math.max(8, r.top - h - 6);
    const l = Math.min(Math.max(8, r.left), window.innerWidth - 240 - 8);
    if (Math.abs(t - menu.top) > 1 || Math.abs(l - menu.left) > 1) setMenu({ left: l, top: t });
  }, [menu, types]);

  const scroller = () => {
    let n: HTMLElement | null = wrap.current;
    while (n && n !== document.body) {
      const o = getComputedStyle(n).overflowY;
      if ((o === "auto" || o === "scroll") && n.scrollHeight > n.clientHeight) return n;
      n = n.parentElement;
    }
    return null;
  };

  const target = (y: number) => {
    const bs = blocks();
    for (let i = 0; i < bs.length; i++) {
      const r = bs[i]!.getBoundingClientRect();
      if (y < r.top + r.height / 2) return i;
    }
    return bs.length;
  };

  const dropY = (to: number) => {
    const w = wrap.current;
    const bs = blocks();
    if (!w || !bs.length) return 0;
    const wr = w.getBoundingClientRect();
    if (to >= bs.length) return bs[bs.length - 1]!.getBoundingClientRect().bottom - wr.top + 2;
    return bs[to]!.getBoundingClientRect().top - wr.top - 2;
  };

  const tick = () => {
    const s = g.current;
    if (!s || !s.on) return;
    const sc = scroller();
    if (sc) {
      const r = sc.getBoundingClientRect();
      const edge = 70;
      if (s.y < r.top + edge) sc.scrollTop -= Math.ceil((r.top + edge - s.y) / 5);
      else if (s.y > r.bottom - edge) sc.scrollTop += Math.ceil((s.y - (r.bottom - edge)) / 5);
    }
    setDrag({ to: target(s.y), y: s.y });
    s.raf = requestAnimationFrame(tick);
  };

  const onDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    g.current = { id: e.pointerId, y0: e.clientY, from: idx, on: false, y: e.clientY, raf: 0 };
  };
  const onMovePtr = (e: React.PointerEvent<HTMLButtonElement>) => {
    const s = g.current;
    if (!s || s.id !== e.pointerId) return;
    s.y = e.clientY;
    if (!s.on && Math.abs(e.clientY - s.y0) > 8) {
      s.on = true;
      setMenu(null);
      const el = blocks()[s.from];
      const w = wrap.current;
      if (el && w) {
        const r = el.getBoundingClientRect();
        setGhost({ top: r.top - w.getBoundingClientRect().top, height: r.height });
      }
      s.raf = requestAnimationFrame(tick);
    }
  };
  const end = (e: React.PointerEvent<HTMLButtonElement>, cancel: boolean) => {
    const s = g.current;
    if (!s || s.id !== e.pointerId) return;
    g.current = null;
    cancelAnimationFrame(s.raf);
    setGhost(null);
    if (s.on) {
      const to = target(e.clientY);
      setDrag(null);
      if (!cancel && moveBlock(editor, s.from, to)) {
        const moved = to > s.from ? to - 1 : to;
        setHover(null);
        setSel(moved);
      }
    } else if (!cancel) {
      setSel(s.from);
      const r = btn.current!.getBoundingClientRect();
      setMenu((m) => (m ? null : { left: r.left, top: r.bottom + 6 }));
      setTypes(false);
    }
  };

  useEffect(
    () => () => {
      if (g.current) cancelAnimationFrame(g.current.raf);
    },
    [],
  );

  if (top === null || editor.isDestroyed || !editor.state.doc.childCount) return null;
  const node = idx < editor.state.doc.childCount ? editor.state.doc.child(idx) : null;
  if (!node) return null;
  const n = editor.state.doc.childCount;
  const cur = currentType(editor, idx);

  const act = (fn: () => void) => () => {
    setMenu(null);
    setTypes(false);
    fn();
  };
  const row = "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-text hover:bg-surface2 disabled:opacity-40 disabled:hover:bg-transparent [@media(pointer:coarse)]:py-3";
  const item = (label: string, icon: ReactNode, onClick: () => void, opts?: { danger?: boolean; disabled?: boolean; checked?: boolean; chevron?: boolean; id?: string }) => (
    <button key={label} type="button" role="menuitem" data-action={opts?.id} disabled={opts?.disabled} onClick={onClick} className={row + (opts?.danger ? " !text-danger" : "")}>
      <span className="text-muted">{icon}</span>
      <span className="flex-1">{label}</span>
      {opts?.checked && <Check size={15} className="text-accent" />}
      {opts?.chevron && <ChevronRight size={15} className={"text-muted transition-transform " + (types ? "rotate-90" : "")} />}
    </button>
  );

  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-label="Block-Menü"
        aria-haspopup="menu"
        aria-expanded={!!menu}
        data-testid="block-handle"
        style={{ top }}
        onPointerDown={onDown}
        onPointerMove={onMovePtr}
        onPointerUp={(e) => end(e, false)}
        onPointerCancel={(e) => end(e, true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            const r = btn.current!.getBoundingClientRect();
            setMenu({ left: r.left, top: r.bottom + 6 });
          }
        }}
        className="absolute left-0 z-10 flex h-8 w-7 sm:w-8 touch-none select-none items-center justify-center rounded-md text-muted hover:bg-surface2 hover:text-text focus-visible:bg-surface2 sm:-left-11 [@media(pointer:coarse)]:h-12 [@media(pointer:coarse)]:w-7 [@media(pointer:coarse)]:sm:w-10 [@media(pointer:coarse)]:rounded-lg [@media(pointer:coarse)]:border [@media(pointer:coarse)]:border-line [@media(pointer:coarse)]:bg-surface [@media(pointer:coarse)]:sm:-left-[3.25rem] cursor-grab active:cursor-grabbing before:absolute before:-inset-2 before:content-['']"
      >
        <GripVertical size={19} />
      </button>
      {ghost && (
        <div
          aria-hidden="true"
          style={{ top: ghost.top - 2, height: ghost.height + 4, background: "var(--color-bg)", opacity: 0.6 }}
          className="pointer-events-none absolute -left-1 -right-1 z-[5] rounded-md"
        />
      )}
      {drag && (
        <div
          aria-hidden="true"
          data-testid="drop-line"
          style={{ top: dropY(drag.to) }}
          className="pointer-events-none absolute left-0 right-0 z-10 h-0.5 rounded bg-accent"
        />
      )}
      {menu &&
        createPortal(
          <div
            ref={list}
            role="menu"
            aria-label="Block"
            data-testid="block-menu"
            onMouseDown={(e) => e.preventDefault()}
            style={{ top: menu.top, left: menu.left, width: 240 }}
            className="pop fixed z-[80] max-h-[min(70dvh,520px)] overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-[var(--shadow)]"
          >
            {item("Block darunter einfügen", <Plus size={16} />, act(() => insertSlashBelow(editor, idx)), { id: "add" })}
            {isTextBlock(node) && item("Umwandeln in …", <GripVertical size={16} className="opacity-0" />, () => setTypes((t) => !t), { chevron: true, id: "types" })}
            {types && (
              <div className="mb-1 ml-3 border-l border-line pl-1">
                {typeItems.map((t) =>
                  item(t.title, <t.icon size={16} />, act(() => convertBlock(editor, idx, t.type!)), { checked: t.type === cur, id: "type-" + t.id }),
                )}
              </div>
            )}
            <div className="my-1 h-px bg-line" />
            {item("Nach oben", <ArrowUp size={16} />, act(() => void moveBlock(editor, idx, idx - 1)), { disabled: idx === 0, id: "up" })}
            {item("Nach unten", <ArrowDown size={16} />, act(() => void moveBlock(editor, idx, idx + 2)), { disabled: idx >= n - 1, id: "down" })}
            {item("Duplizieren", <Copy size={16} />, act(() => duplicateBlock(editor, idx)), { id: "dup" })}
            <div className="my-1 h-px bg-line" />
            {item("Löschen", <Trash2 size={16} />, act(() => deleteBlock(editor, idx)), { danger: true, id: "del" })}
          </div>,
          document.body,
        )}
    </>
  );
}
