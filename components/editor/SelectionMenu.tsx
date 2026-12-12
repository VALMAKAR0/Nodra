"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { TextSelection } from "@tiptap/pm/state";
import { createPortal } from "react-dom";
import { Bold, ClipboardPaste, Copy, Heading2, Highlighter, Italic, Link as LinkIcon, Scissors, Sparkles, Strikethrough, Underline, type LucideIcon } from "lucide-react";
import { useEditorStore } from "@/store/editor";
import { useUi } from "@/store/ui";
import { setHeadingLine } from "@/components/editor/textExtras";

type Item = { id: string; icon: LucideIcon; label: string; act: () => void; on?: boolean };

/** Senkrechtes Menü zum markierten Text: am Tablet nach dem Markieren, mit Maus per Rechtsklick */
export function SelectionMenu() {
  const editor = useEditorStore((s) => s.editor);
  const setDialog = useUi((s) => s.setDialog);
  const setPanel = useUi((s) => s.setPanel);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => {
    if (!editor) return;
    const coarse = window.matchMedia?.("(pointer: coarse)").matches;
    let t: ReturnType<typeof setTimeout> | null = null;
    let down = false;
    const dom = editor.view.dom as HTMLElement;
    let lastTouch = 0;
    const show = () => {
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
      if (editor.state.selection.empty) return setPos(null);
      if (!down) t = setTimeout(show, 350);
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
      editor.off("selectionUpdate", onSel);
      dom.removeEventListener("pointerdown", pd);
      window.removeEventListener("pointerup", pu);
      dom.removeEventListener("contextmenu", ctx);
      dom.removeEventListener("keydown", key);
    };
  }, [editor]);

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

  if (!pos || !editor) return null;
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
  return createPortal(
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
  );
}
