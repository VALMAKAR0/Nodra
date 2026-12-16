"use client";

import { useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { TextSelection } from "@tiptap/pm/state";
import { createPortal } from "react-dom";
import { Bold, ClipboardPaste, Copy, Highlighter, Italic, Link as LinkIcon, MousePointerClick, Scissors, Sparkles, Strikethrough, Underline, type LucideIcon } from "lucide-react";
import { useEditorStore } from "@/store/editor";
import { useUi } from "@/store/ui";
import { setHeadingLine } from "@/components/editor/textExtras";

type Anchor = { x: number; top: number; bottom: number; caret: boolean };

/** Menü zum markierten Text (Antippen und Halten, Markierung mit den Griffen) und zur Schreibmarke (Halten auf leerer Stelle) */
export function SelectionMenu() {
  const editor = useEditorStore((s) => s.editor);
  const setDialog = useUi((s) => s.setDialog);
  const setPanel = useUi((s) => s.setPanel);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const [, redraw] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    if (!editor) return;
    const coarse = !!window.matchMedia?.("(pointer: coarse)").matches;
    const dom = editor.view.dom as HTMLElement;
    let t: ReturnType<typeof setTimeout> | null = null;
    let hold: ReturnType<typeof setTimeout> | null = null;
    let holdAt: { x: number; y: number } | null = null;
    // Nach langem Drücken darf auch an einer leeren Stelle ein Menü (Einfügen, Alles auswählen) erscheinen
    let longUntil = 0;
    let prev = { from: editor.state.selection.from, to: editor.state.selection.to };

    const show = () => {
      if (!editor.isFocused || useUi.getState().mode !== "schreiben") return setAnchor(null);
      const s = editor.state.selection;
      if (s instanceof TextSelection && !s.empty && editor.state.doc.textBetween(s.from, s.to, " ").trim()) {
        const a = editor.view.coordsAtPos(s.from);
        const b = editor.view.coordsAtPos(s.to);
        setAnchor({ x: (Math.min(a.left, b.left) + Math.max(a.right, b.right)) / 2, top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom), caret: false });
      } else if (s.empty && coarse && Date.now() < longUntil) {
        const c = editor.view.coordsAtPos(s.from);
        setAnchor({ x: c.left, top: c.top, bottom: c.bottom, caret: true });
      } else setAnchor(null);
    };
    const settle = (ms: number) => {
      if (t) clearTimeout(t);
      t = setTimeout(show, ms);
    };

    // Die Markierung ändert sich (Wort halten, Griff ziehen, Tastatur): Menü weg, erst wenn Ruhe ist wieder zeigen
    const onSel = () => {
      const s = editor.state.selection;
      const moved = s.from !== prev.from || s.to !== prev.to;
      prev = { from: s.from, to: s.to };
      if (!coarse) return;
      if (moved) setAnchor(null);
      if (t) clearTimeout(t);
      if (!s.empty) settle(450);
    };

    // Halten mit Finger oder Stift. Android bricht die Berührung beim Markieren oft mit pointercancel ab, deshalb nichts von pointerup abhängig machen.
    const pd = (e: PointerEvent) => {
      setAnchor(null);
      if (e.pointerType === "mouse") return;
      holdAt = { x: e.clientX, y: e.clientY };
      if (hold) clearTimeout(hold);
      hold = setTimeout(() => {
        longUntil = Date.now() + 1500;
        settle(700);
      }, 450);
    };
    const pm = (e: PointerEvent) => {
      if (holdAt && Math.hypot(e.clientX - holdAt.x, e.clientY - holdAt.y) > 10 && hold) {
        clearTimeout(hold);
        hold = null;
      }
    };
    const pend = () => {
      if (hold) clearTimeout(hold);
      hold = null;
    };
    const ctx = (e: MouseEvent) => {
      const sel = editor.state.selection;
      if (coarse) {
        // langes Drücken meldet auf Android auch contextmenu
        longUntil = Date.now() + 1500;
        settle(600);
        return;
      }
      if (sel.empty || !(sel instanceof TextSelection)) return;
      e.preventDefault();
      setAnchor({ x: e.clientX, top: e.clientY, bottom: e.clientY, caret: false });
    };
    const key = () => setAnchor(null);
    const onBlur = () => setTimeout(() => !box.current?.contains(document.activeElement) && !box.current?.matches(":hover") && setAnchor(null), 200);

    editor.on("selectionUpdate", onSel);
    editor.on("blur", onBlur);
    dom.addEventListener("pointerdown", pd);
    dom.addEventListener("pointermove", pm);
    window.addEventListener("pointerup", pend);
    window.addEventListener("pointercancel", pend);
    dom.addEventListener("contextmenu", ctx);
    dom.addEventListener("keydown", key);
    return () => {
      if (t) clearTimeout(t);
      if (hold) clearTimeout(hold);
      editor.off("selectionUpdate", onSel);
      editor.off("blur", onBlur);
      dom.removeEventListener("pointerdown", pd);
      dom.removeEventListener("pointermove", pm);
      window.removeEventListener("pointerup", pend);
      window.removeEventListener("pointercancel", pend);
      dom.removeEventListener("contextmenu", ctx);
      dom.removeEventListener("keydown", key);
    };
  }, [editor]);

  // Platz: bevorzugt über der Markierung, damit die Griffe darunter frei bleiben
  useLayoutEffect(() => {
    if (!anchor || !box.current) return setPlace(null);
    const r = box.current.getBoundingClientRect();
    const left = Math.max(8, Math.min(window.innerWidth - r.width - 8, anchor.x - r.width / 2));
    const above = anchor.top - r.height - 12;
    const top = above >= 8 ? above : Math.min(window.innerHeight - r.height - 8, anchor.bottom + 34);
    setPlace({ left, top: Math.max(8, top) });
  }, [anchor]);

  // Fett, Überschrift usw. zeigen ihren Zustand, solange das Menü offen bleibt
  useEffect(() => {
    if (!anchor || !editor) return;
    editor.on("transaction", redraw);
    return () => void editor.off("transaction", redraw);
  }, [anchor, editor]);

  useEffect(() => {
    if (!anchor) return;
    const away = (e: PointerEvent) => {
      if (box.current?.contains(e.target as Node)) return;
      setAnchor(null);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAnchor(null);
    const gone = () => setAnchor(null);
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", esc);
    window.addEventListener("scroll", gone, { capture: true, once: true });
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", gone, true);
    };
  }, [anchor]);

  if (!anchor || !editor) return null;
  const run = () => editor.chain().focus(null, { scrollIntoView: false });
  const text = () => {
    const { from, to } = editor.state.selection;
    return editor.state.doc.textBetween(from, to, "\n");
  };
  const done = (f: () => void) => () => {
    f();
    setAnchor(null);
  };
  const keep = (f: () => void) => () => f();
  const level = editor.isActive("heading", { level: 1 }) ? 1 : editor.isActive("heading", { level: 2 }) ? 2 : editor.isActive("heading", { level: 3 }) ? 3 : 0;

  const fmt: { id: string; icon: LucideIcon; label: string; act: () => void; on: boolean }[] = [
    { id: "bold", icon: Bold, label: "Fett", on: editor.isActive("bold"), act: () => run().toggleBold().run() },
    { id: "italic", icon: Italic, label: "Kursiv", on: editor.isActive("italic"), act: () => run().toggleItalic().run() },
    { id: "underline", icon: Underline, label: "Unterstrichen", on: editor.isActive("underline"), act: () => run().toggleUnderline().run() },
    { id: "strike", icon: Strikethrough, label: "Durchgestrichen", on: editor.isActive("strike"), act: () => run().toggleStrike().run() },
    { id: "mark", icon: Highlighter, label: "Markieren", on: editor.isActive("highlight"), act: () => run().toggleHighlight({ color: "#fde68a" }).run() },
    { id: "link", icon: LinkIcon, label: "Link", on: editor.isActive("link"), act: () => setDialog("link") },
  ];
  const styles: { id: string; label: string; lv: 0 | 1 | 2 | 3 }[] = [
    { id: "p", label: "Text", lv: 0 },
    { id: "h1", label: "Überschrift 1", lv: 1 },
    { id: "h2", label: "Überschrift 2", lv: 2 },
    { id: "h3", label: "Überschrift 3", lv: 3 },
  ];
  const paste = () =>
    void navigator.clipboard
      ?.readText()
      .then((t) => t && run().insertContent(t).run())
      .catch(() => {});
  const acts: { id: string; icon: LucideIcon; label: string; act: () => void; keepOpen?: boolean }[] = anchor.caret
    ? [
        { id: "paste", icon: ClipboardPaste, label: "Einfügen", act: paste },
        { id: "all", icon: MousePointerClick, label: "Alles auswählen", act: () => run().selectAll().run() },
      ]
    : [
        { id: "copy", icon: Copy, label: "Kopieren", act: () => void navigator.clipboard?.writeText(text()) },
        {
          id: "cut",
          icon: Scissors,
          label: "Schneiden",
          act: () => {
            void navigator.clipboard?.writeText(text());
            run().deleteSelection().run();
          },
        },
        { id: "paste", icon: ClipboardPaste, label: "Einfügen", act: paste },
        { id: "all", icon: MousePointerClick, label: "Alles", act: () => run().selectAll().run() },
        { id: "ai", icon: Sparkles, label: "KI fragen", act: () => setPanel("ai") },
      ];

  const btn = "inline-flex h-10 min-w-10 flex-1 items-center justify-center rounded-xl transition-colors active:scale-95 [@media(pointer:coarse)]:h-11 ";
  return createPortal(
    <div
      ref={box}
      role="menu"
      aria-label={anchor.caret ? "Schreibmarke" : "Markierter Text"}
      data-testid="sel-menu"
      style={{ left: place?.left ?? -9999, top: place?.top ?? -9999 }}
      className="pop fixed z-[110] w-[min(20.5rem,calc(100vw-1rem))] rounded-2xl border border-line bg-surface/92 p-1.5 shadow-[var(--shadow)] backdrop-blur-xl"
      onMouseDown={(e) => e.preventDefault()}
    >
      {!anchor.caret && (
        <>
          <div className="flex gap-0.5">
            {fmt.map((it) => (
              <button
                key={it.id}
                type="button"
                role="menuitem"
                aria-label={it.label}
                aria-pressed={it.on}
                title={it.label}
                data-sel={it.id}
                onClick={it.id === "link" ? done(it.act) : keep(it.act)}
                className={btn + (it.on ? "bg-accent-soft text-accent" : "text-text hover:bg-surface2")}
              >
                <it.icon size={17} />
              </button>
            ))}
          </div>
          <div className="mt-1 flex gap-0.5 rounded-xl bg-surface2/70 p-0.5" role="group" aria-label="Absatzformat">
            {styles.map((s) => (
              <button
                key={s.id}
                type="button"
                role="menuitemradio"
                aria-checked={level === s.lv}
                title={s.label}
                data-sel={s.id}
                onClick={keep(() => setHeadingLine(editor, s.lv))}
                className={"h-9 flex-1 rounded-lg text-[13px] font-medium transition-colors [@media(pointer:coarse)]:h-10 " + (level === s.lv ? "bg-surface text-accent shadow-sm" : "text-muted hover:text-text")}
              >
                {s.lv === 0 ? "Text" : "H" + s.lv}
              </button>
            ))}
          </div>
          <div className="my-1 h-px bg-line/70" />
        </>
      )}
      <div className="flex gap-0.5">
        {acts.map((it) => (
          <button
            key={it.id}
            type="button"
            role="menuitem"
            data-sel={it.id}
            onClick={done(it.act)}
            className="flex h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-text transition-colors hover:bg-surface2 active:scale-95 [@media(pointer:coarse)]:h-14"
          >
            <it.icon size={16} className="text-muted" />
            <span className="max-w-full truncate text-[10.5px] leading-none text-muted">{it.label}</span>
          </button>
        ))}
      </div>
    </div>,
    document.body,
  );
}
