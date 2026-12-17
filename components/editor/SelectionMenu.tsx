"use client";

import { useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { TextSelection } from "@tiptap/pm/state";
import { createPortal } from "react-dom";
import { ALargeSmall, Bold, ChevronDown, ClipboardPaste, Code, Copy, Eraser, Highlighter, Info, Italic, Link as LinkIcon, List, ListChecks, ListOrdered, MousePointerClick, Quote, Scissors, Search, Sigma, Sparkles, Strikethrough, Underline, type LucideIcon } from "lucide-react";
import { useEditorStore } from "@/store/editor";
import { useUi } from "@/store/ui";
import { setSelectionLevel } from "@/components/editor/textExtras";
import { calloutTypes } from "@/components/editor/extensions";
import { prepTex } from "@/lib/texPrep";

const TEXT_COLORS = [
  { label: "Standard", value: "" },
  { label: "Violett", value: "#7c3aed" },
  { label: "Blau", value: "#2563eb" },
  { label: "Grün", value: "#16a34a" },
  { label: "Rot", value: "#dc2626" },
  { label: "Orange", value: "#d97706" },
  { label: "Grau", value: "#8a8a98" },
];
const MARK_COLORS = [
  { label: "Gelb", value: "#fde68a" },
  { label: "Grün", value: "#bbf7d0" },
  { label: "Blau", value: "#bfdbfe" },
  { label: "Rosa", value: "#fbcfe8" },
];
const MORE_KEY = "nodra-selmenu-more";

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
  const [more, setMore] = useState(false);
  useEffect(() => {
    try {
      setMore(localStorage.getItem(MORE_KEY) === "1");
    } catch {}
  }, []);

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
    let changedAt = 0;
    // Die Android-App meldet, wenn ein Griff losgelassen wurde (Auswahlmenü des Systems wird neu aufgebaut); dann ist das Warten auf Ruhe nicht nötig
    let native = false;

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
      if (moved) {
        setAnchor(null);
        changedAt = Date.now();
      }
      if (t) clearTimeout(t);
      // Ohne Meldung der App ist Stillstand das einzige Zeichen fürs Loslassen, deshalb großzügig warten
      if (!s.empty) settle(native ? 1500 : 900);
    };
    const released = () => {
      native = true;
      if (editor.state.selection.empty) return;
      settle(Date.now() - changedAt < 250 ? 300 : 90);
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
    window.addEventListener("nodraSelect", released);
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
      window.removeEventListener("nodraSelect", released);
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
    { id: "side", icon: ALargeSmall, label: "Side Note", on: editor.isActive("sideNote"), act: () => run().toggleMark("sideNote").run() },
    { id: "code", icon: Code, label: "Code", on: editor.isActive("code"), act: () => run().toggleCode().run() },
    { id: "link", icon: LinkIcon, label: "Link", on: editor.isActive("link"), act: () => setDialog("link") },
  ];
  const styles: { id: string; label: string; lv: 0 | 1 | 2 | 3 }[] = [
    { id: "p", label: "Text", lv: 0 },
    { id: "h1", label: "Überschrift 1", lv: 1 },
    { id: "h2", label: "Überschrift 2", lv: 2 },
    { id: "h3", label: "Überschrift 3", lv: 3 },
  ];
  const blocks: { id: string; icon: LucideIcon; label: string; act: () => void; on: boolean }[] = [
    { id: "ul", icon: List, label: "Aufzählung", on: editor.isActive("bulletList"), act: () => run().toggleBulletList().run() },
    { id: "ol", icon: ListOrdered, label: "Nummerierte Liste", on: editor.isActive("orderedList"), act: () => run().toggleOrderedList().run() },
    { id: "todo", icon: ListChecks, label: "Checkliste", on: editor.isActive("taskList"), act: () => run().toggleTaskList().run() },
    { id: "quote", icon: Quote, label: "Zitat", on: editor.isActive("blockquote"), act: () => run().toggleBlockquote().run() },
    {
      id: "callout",
      icon: Info,
      label: "Hinweiskasten",
      on: editor.isActive("callout"),
      act: () => (editor.isActive("callout") ? run().lift("callout").run() : run().wrapIn("callout", { type: calloutTypes[0].id }).run()),
    },
  ];
  const extras: { id: string; icon: LucideIcon; label: string; act: () => void }[] = [
    {
      id: "formula",
      icon: Sigma,
      label: "Als Formel",
      act: () => {
        const t = prepTex(text().trim());
        if (t) run().deleteSelection().insertInlineMath({ latex: t }).run();
      },
    },
    { id: "clear", icon: Eraser, label: "Format löschen", act: () => run().unsetAllMarks().run() },
    { id: "find", icon: Search, label: "In Seite suchen", act: () => window.dispatchEvent(new CustomEvent("nodra-find", { detail: { q: text().trim() } })) },
  ];
  const paste = () =>
    void navigator.clipboard
      ?.readText()
      .then((t) => t && run().insertContent(t).run())
      .catch(() => {});
  const acts: { id: string; icon: LucideIcon; label: string; act: () => void }[] = anchor.caret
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
  const toggleMore = () => {
    const v = !more;
    setMore(v);
    try {
      localStorage.setItem(MORE_KEY, v ? "1" : "0");
    } catch {}
  };

  const btn = "inline-flex h-10 min-w-0 flex-1 items-center justify-center rounded-xl transition-colors active:scale-95 [@media(pointer:coarse)]:h-11 ";
  const cap = "px-1 pb-0.5 pt-1 text-[10.5px] font-medium uppercase tracking-wide text-muted";
  return createPortal(
    <div
      ref={box}
      role="menu"
      aria-label={anchor.caret ? "Schreibmarke" : "Markierter Text"}
      data-testid="sel-menu"
      style={{ left: place?.left ?? -9999, top: place?.top ?? -9999 }}
      className="pop fixed z-[110] max-h-[calc(100vh-1rem)] w-[min(21.5rem,calc(100vw-1rem))] overflow-y-auto rounded-2xl border border-line bg-surface/92 p-1.5 shadow-[var(--shadow)] backdrop-blur-xl"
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
            {styles.map((st) => (
              <button
                key={st.id}
                type="button"
                role="menuitemradio"
                aria-checked={level === st.lv}
                title={st.label + " (nur für die Markierung)"}
                data-sel={st.id}
                onClick={keep(() => setSelectionLevel(editor, st.lv))}
                className={"h-9 flex-1 rounded-lg text-[13px] font-medium transition-colors [@media(pointer:coarse)]:h-10 " + (level === st.lv ? "bg-surface text-accent shadow-sm" : "text-muted hover:text-text")}
              >
                {st.lv === 0 ? "Text" : "H" + st.lv}
              </button>
            ))}
          </div>
          {more && (
            <div className="nodra-fade-in">
              <div className={cap}>Block</div>
              <div className="flex gap-0.5">
                {blocks.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    role="menuitem"
                    aria-label={it.label}
                    aria-pressed={it.on}
                    title={it.label}
                    data-sel={it.id}
                    onClick={keep(it.act)}
                    className={btn + (it.on ? "bg-accent-soft text-accent" : "text-text hover:bg-surface2")}
                  >
                    <it.icon size={17} />
                  </button>
                ))}
              </div>
              <div className={cap}>Schriftfarbe</div>
              <div className="flex items-center justify-between gap-1 px-1 pb-1">
                {TEXT_COLORS.map((c) => {
                  const on = ((editor.getAttributes("textStyle").color as string | undefined) ?? "") === c.value;
                  return (
                    <button
                      key={c.label}
                      type="button"
                      role="menuitem"
                      aria-label={"Schriftfarbe " + c.label}
                      aria-pressed={on}
                      title={c.label}
                      data-sel={"color-" + (c.value || "none")}
                      onClick={keep(() => (c.value ? run().setColor(c.value).run() : run().unsetColor().run()))}
                      className={"h-7 w-7 rounded-full border-2 transition-transform active:scale-90 [@media(pointer:coarse)]:h-8 [@media(pointer:coarse)]:w-8 " + (on ? "border-accent" : "border-transparent ring-1 ring-line")}
                      style={{ background: c.value || "var(--text)" }}
                    />
                  );
                })}
              </div>
              <div className={cap}>Marker</div>
              <div className="flex items-center gap-1.5 px-1 pb-1">
                {MARK_COLORS.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    role="menuitem"
                    aria-label={"Marker " + c.label}
                    title={c.label}
                    data-sel={"mark-" + c.value.slice(1)}
                    onClick={keep(() => run().setHighlight({ color: c.value }).run())}
                    className="h-7 w-9 rounded-lg ring-1 ring-line transition-transform active:scale-90 [@media(pointer:coarse)]:h-8 [@media(pointer:coarse)]:w-10"
                    style={{ background: c.value }}
                  />
                ))}
                <button
                  type="button"
                  role="menuitem"
                  aria-label="Marker entfernen"
                  title="Marker entfernen"
                  data-sel="mark-off"
                  onClick={keep(() => run().unsetHighlight().run())}
                  className="inline-flex h-7 w-9 items-center justify-center rounded-lg text-muted ring-1 ring-line hover:bg-surface2 [@media(pointer:coarse)]:h-8 [@media(pointer:coarse)]:w-10"
                >
                  <Eraser size={14} />
                </button>
              </div>
              <div className={cap}>Weiteres</div>
              <div className="flex gap-0.5">
                {extras.map((it) => (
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
            </div>
          )}
          <button
            type="button"
            data-sel="more"
            aria-expanded={more}
            onClick={toggleMore}
            className="mt-1 flex h-7 w-full items-center justify-center gap-1 rounded-lg text-[11px] font-medium text-muted transition-colors hover:bg-surface2 hover:text-text [@media(pointer:coarse)]:h-9"
          >
            {more ? "Weniger" : "Mehr"}
            <ChevronDown size={13} className={"transition-transform " + (more ? "rotate-180" : "")} />
          </button>
          <div className="mb-1 h-px bg-line/70" />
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
