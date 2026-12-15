"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { TextSelection } from "@tiptap/pm/state";
import { createPortal } from "react-dom";
import { Bold, ClipboardPaste, Copy, Heading2, Highlighter, Italic, Link as LinkIcon, Scissors, Sparkles, Strikethrough, Underline, type LucideIcon } from "lucide-react";
import { useEditorStore } from "@/store/editor";
import { useUi } from "@/store/ui";
import { setHeadingLine } from "@/components/editor/textExtras";

const LOUPE_W = 236;
const LOUPE_H = 62;

type Item = { id: string; icon: LucideIcon; label: string; act: () => void; on?: boolean };

/** Senkrechtes Menü zum markierten Text: am Tablet nach dem Markieren, mit Maus per Rechtsklick */
export function SelectionMenu() {
  const editor = useEditorStore((s) => s.editor);
  const setDialog = useUi((s) => s.setDialog);
  const setPanel = useUi((s) => s.setPanel);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  // Lupe beim Ziehen der Markierungsgriffe: zeigt die Zeile vergrößert über dem Finger
  const [loupe, setLoupe] = useState<{ x: number; y: number; n: number } | null>(null);
  const loupeIn = useRef<HTMLDivElement>(null);
  const loupeSrc = useRef<{ clone: HTMLElement; tx: number; ty: number } | null>(null);

  useEffect(() => {
    if (!editor) return;
    const coarse = window.matchMedia?.("(pointer: coarse)").matches;
    let t: ReturnType<typeof setTimeout> | null = null;
    let down = false;
    const dom = editor.view.dom as HTMLElement;
    let lastTouch = 0;
    let prev = { from: editor.state.selection.from, to: editor.state.selection.to, empty: editor.state.selection.empty };
    let ticks = 0;
    /** Zeile um die gezogene Stelle als vergrößerten Ausschnitt vorbereiten */
    const aim = (at: number) => {
      const c = editor.view.coordsAtPos(at);
      let node: Node | null = null;
      try {
        node = editor.view.domAtPos(at).node;
      } catch {
        node = null;
      }
      const el = node ? (node.nodeType === 3 ? node.parentElement : (node as HTMLElement)) : null;
      const blk = el?.closest("p,h1,h2,h3,li,td,th,blockquote,pre") as HTMLElement | null;
      if (!blk) return setLoupe(null);
      const r = blk.getBoundingClientRect();
      const cs = getComputedStyle(blk);
      const clone = blk.cloneNode(true) as HTMLElement;
      clone.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
      clone.querySelectorAll(".nodra-fold-btn,.ProseMirror-trailingBreak").forEach((n) => n.remove());
      Object.assign(clone.style, {
        position: "absolute", left: "0", top: "0", margin: "0", padding: "0", display: "block", border: "0", background: "none", boxShadow: "none",
        width: r.width + "px", fontFamily: cs.fontFamily, fontSize: cs.fontSize, fontWeight: cs.fontWeight, lineHeight: cs.lineHeight,
        letterSpacing: cs.letterSpacing, color: cs.color, textAlign: cs.textAlign, whiteSpace: cs.whiteSpace, wordBreak: cs.wordBreak, overflowWrap: cs.overflowWrap,
      });
      const S = 1.55;
      loupeSrc.current = { clone, tx: LOUPE_W / 2 - (c.left - r.left) * S, ty: LOUPE_H / 2 - ((c.top + c.bottom) / 2 - r.top) * S };
      setLoupe((o) => ({ x: c.left, y: c.top, n: (o?.n ?? 0) + 1 }));
    };
    const show = () => {
      setLoupe(null);
      const s = editor.state.selection;
      // nur echte Textauswahl nach eigener Berührung, keine Blöcke und nichts, was Nodra selbst markiert
      if (s.empty || !(s instanceof TextSelection) || !editor.state.doc.textBetween(s.from, s.to, " ").trim()) return setPos(null);
      if (!editor.isFocused || Date.now() - lastTouch > 2500 || useUi.getState().mode !== "schreiben") return setPos(null);
      const end = editor.view.coordsAtPos(s.to);
      setPos({ x: end.right, y: end.bottom });
    };
    const onSel = () => {
      if (!coarse) return;
      if (t) clearTimeout(t);
      const sel = editor.state.selection;
      const was = prev;
      prev = { from: sel.from, to: sel.to, empty: sel.empty };
      if (sel.empty) {
        ticks = 0;
        setLoupe(null);
        return setPos(null);
      }
      // Markierung wird mit einem der beiden Griffe verändert: Menü weg, Lupe an der bewegten Seite zeigen
      if (!was.empty && sel instanceof TextSelection && (was.from !== sel.from || was.to !== sel.to)) {
        ticks++;
        lastTouch = Date.now();
        setPos(null);
        aim(was.from !== sel.from ? sel.from : sel.to);
      } else ticks = 0;
      if (!down) t = setTimeout(show, ticks ? 450 : 350);
    };
    const pd = () => {
      down = true;
      lastTouch = Date.now();
      setPos(null);
    };
    const pu = () => {
      if (!down) return;
      down = false;
      lastTouch = Date.now();
      if (coarse) onSel();
    };
    const ctx = (e: MouseEvent) => {
      const sel = editor.state.selection;
      if (coarse || sel.empty || !(sel instanceof TextSelection)) return;
      e.preventDefault();
      setPos({ x: e.clientX, y: e.clientY });
    };
    const key = () => setPos(null);
    editor.on("selectionUpdate", onSel);
    editor.on("blur", () => setTimeout(() => !box.current?.matches(":hover") && !box.current?.contains(document.activeElement) && setPos(null), 150));
    dom.addEventListener("pointerdown", pd);
    window.addEventListener("pointerup", pu);
    dom.addEventListener("contextmenu", ctx);
    dom.addEventListener("keydown", key);
    return () => {
      if (t) clearTimeout(t);
      setLoupe(null);
      editor.off("selectionUpdate", onSel);
      dom.removeEventListener("pointerdown", pd);
      window.removeEventListener("pointerup", pu);
      dom.removeEventListener("contextmenu", ctx);
      dom.removeEventListener("keydown", key);
    };
  }, [editor]);

  useLayoutEffect(() => {
    const src = loupeSrc.current;
    const host = loupeIn.current;
    if (!loupe || !src || !host) return;
    host.replaceChildren(src.clone);
    host.style.transform = `translate(${src.tx}px, ${src.ty}px) scale(1.55)`;
  }, [loupe]);

  useLayoutEffect(() => {
    if (!pos || !box.current) return setPlace(null);
    const r = box.current.getBoundingClientRect();
    const left = Math.min(window.innerWidth - r.width - 8, pos.x + 8);
    const top = Math.max(8, Math.min(window.innerHeight - r.height - 8, pos.y + 6));
    setPlace({ left, top });
  }, [pos]);

  useEffect(() => {
    if (!pos) return;
    const away = (e: PointerEvent) => {
      if (box.current?.contains(e.target as Node)) return;
      setPos(null);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setPos(null);
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", esc);
    window.addEventListener("scroll", () => setPos(null), { capture: true, once: true });
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", esc);
    };
  }, [pos]);

  const loupeEl =
    loupe && typeof document !== "undefined"
      ? createPortal(
          <div
            aria-hidden
            data-testid="sel-loupe"
            className="nodra-loupe pointer-events-none fixed z-[90] overflow-hidden rounded-2xl border border-white/20 shadow-[0_10px_34px_rgba(0,0,0,0.45)] backdrop-blur-xl"
            style={{
              width: LOUPE_W,
              height: LOUPE_H,
              left: Math.max(8, Math.min(window.innerWidth - LOUPE_W - 8, loupe.x - LOUPE_W / 2)),
              top: Math.max(8, loupe.y - LOUPE_H - 26),
              background: "color-mix(in srgb, var(--surface) 78%, transparent)",
            }}
          >
            <div ref={loupeIn} className="absolute left-0 top-0 origin-top-left" />
            <div className="absolute inset-y-2 left-1/2 w-[2px] -translate-x-1/2 rounded-full bg-accent" />
            <div className="absolute inset-0 rounded-2xl" style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.16), rgba(255,255,255,0) 45%)" }} />
          </div>,
          document.body,
        )
      : null;

  if (!pos || !editor) return loupeEl;
  const run = () => editor.chain().focus(null, { scrollIntoView: false });
  const text = () => {
    const { from, to } = editor.state.selection;
    return editor.state.doc.textBetween(from, to, "\n");
  };
  const done = (f: () => void) => () => {
    f();
    setPos(null);
  };
  const items: Item[] = [
    { id: "bold", icon: Bold, label: "Fett", on: editor.isActive("bold"), act: () => run().toggleBold().run() },
    { id: "italic", icon: Italic, label: "Kursiv", on: editor.isActive("italic"), act: () => run().toggleItalic().run() },
    { id: "underline", icon: Underline, label: "Unterstrichen", on: editor.isActive("underline"), act: () => run().toggleUnderline().run() },
    { id: "strike", icon: Strikethrough, label: "Durchgestrichen", on: editor.isActive("strike"), act: () => run().toggleStrike().run() },
    { id: "mark", icon: Highlighter, label: "Markieren", on: editor.isActive("highlight"), act: () => run().toggleHighlight({ color: "#fde68a" }).run() },
    { id: "h", icon: Heading2, label: "Als Überschrift", act: () => setHeadingLine(editor, 2) },
    { id: "link", icon: LinkIcon, label: "Link", act: () => setDialog("link") },
    { id: "copy", icon: Copy, label: "Kopieren", act: () => void navigator.clipboard?.writeText(text()) },
    {
      id: "cut",
      icon: Scissors,
      label: "Ausschneiden",
      act: () => {
        void navigator.clipboard?.writeText(text());
        run().deleteSelection().run();
      },
    },
    {
      id: "paste",
      icon: ClipboardPaste,
      label: "Einfügen",
      act: () =>
        void navigator.clipboard
          ?.readText()
          .then((t) => t && run().insertContent(t).run())
          .catch(() => {}),
    },
    { id: "ai", icon: Sparkles, label: "KI fragen", act: () => setPanel("ai") },
  ];
  return (
    <>
      {loupeEl}
      {createPortal(
    <div
      ref={box}
      role="menu"
      aria-label="Markierter Text"
      data-testid="sel-menu"
      style={{ left: place?.left ?? -9999, top: place?.top ?? -9999 }}
      className="pop fixed z-[110] flex w-48 flex-col rounded-xl border border-line bg-surface p-1 shadow-[var(--shadow)]"
      onMouseDown={(e) => e.preventDefault()}
    >
      {items.map((it, i) => (
        <button
          key={it.id}
          type="button"
          role="menuitem"
          data-sel={it.id}
          onClick={done(it.act)}
          className={"flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm [@media(pointer:coarse)]:py-2.5 " + (it.on ? "text-accent" : "text-text") + " hover:bg-surface2 " + (i === 5 || i === 7 || i === 10 ? "mt-0.5 border-t border-line pt-2" : "")}
        >
          <it.icon size={15} className={it.on ? "text-accent" : "text-muted"} />
          {it.label}
        </button>
      ))}
    </div>,
    document.body,
  )}
    </>
  );
}
