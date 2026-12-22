import { Extension, InputRule, Mark, Node, markInputRule, mergeAttributes, type Editor } from "@tiptap/core";
import { OrderedList } from "@tiptap/extension-list";
import HorizontalRule from "@tiptap/extension-horizontal-rule";
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { ARROW_RULES } from "@/lib/arrows";
import { DUE_RE, dueLabel, resolveToken } from "@/lib/tasks";
import { todayIso } from "@/lib/report";

// ——— Einrücken mit Tab (Absätze und Überschriften) ———

const MAX_INDENT = 8;

export const Indent = Extension.create({
  name: "indent",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          indent: {
            default: 0,
            parseHTML: (el: HTMLElement) => Number(el.getAttribute("data-indent")) || 0,
            renderHTML: (a: Record<string, unknown>) => (a.indent ? { "data-indent": a.indent, style: `margin-left: ${Number(a.indent) * 2}em` } : {}),
          },
        },
      },
    ];
  },
  addKeyboardShortcuts() {
    const move = (d: 1 | -1) => () => {
      const ed = this.editor;
      const { state } = ed;
      const { $from } = state.selection;
      // Listen, Tabellen und Code regeln Tab selbst; in Listen aber nur für die Zeile mit dem Cursor
      for (let i = $from.depth; i > 0; i--) {
        const n = $from.node(i).type.name;
        if (n === "listItem" || n === "taskItem") {
          if (i === $from.depth - 1) isolateLine(ed, 2);
          return false;
        }
        if (n === "tableCell" || n === "tableHeader" || n === "codeBlock") return false;
      }
      // Absatz: nur die Zeile mit dem Cursor (Umschalt+Enter trennt Zeilen im selben Absatz)
      isolateLine(ed);
      return indentSel(ed, d);
    };
    return { Tab: move(1), "Shift-Tab": move(-1) };
  },
});

export function indentSel(ed: Editor, d: 1 | -1): boolean {
  const { state } = ed;
  const { from, to } = state.selection;
  let tr = state.tr;
  let hit = false;
  state.doc.nodesBetween(from, to, (n, pos) => {
    if (n.type.name !== "paragraph" && n.type.name !== "heading") return;
    const v = Math.max(0, Math.min(MAX_INDENT, (Number(n.attrs.indent) || 0) + d));
    if (v !== n.attrs.indent) tr = tr.setNodeMarkup(pos, undefined, { ...n.attrs, indent: v });
    hit = true;
    return false;
  });
  if (!hit) return false;
  ed.view.dispatch(tr);
  return true;
}

// ——— Enter und Umschalt+Enter ———

const lineHasText = (state: EditorState) => {
  const { $from } = state.selection;
  let has = false;
  $from.parent.forEach((c, off) => {
    if (off >= $from.parentOffset) return;
    if (c.type.name === "hardBreak") has = false;
    else if (c.isText) {
      const t = off + c.nodeSize <= $from.parentOffset ? c.text! : c.text!.slice(0, $from.parentOffset - off);
      if (t.trim()) has = true;
    } else has = true;
  });
  return has;
};

/** teilt den Textblock am Cursor; der Teil dahinter wird ein Absatz (optional ohne Abstand nach oben) */
function splitToParagraph(ed: Editor, tight: boolean): boolean {
  const { state } = ed;
  const { $from } = state.selection;
  const para = state.schema.nodes.paragraph;
  if (!para) return false;
  const attrs = tight ? { ...($from.parent.type === para ? $from.parent.attrs : {}), tight: true } : undefined;
  const tr = state.tr.split($from.pos, 1, [{ type: para, attrs }]);
  tr.setSelection(TextSelection.create(tr.doc, $from.pos + 2));
  ed.view.dispatch(tr.scrollIntoView());
  return true;
}

/**
 * Enter nach einer Überschrift wechselt zu Text. Umschalt+Enter hängt nur dann eine Zeile an, wenn in der aktuellen Zeile etwas steht;
 * sonst ist es eine eigene Zeile (kleiner Absatz ohne Abstand). Überschriften haben höchstens zwei Zeilen, danach folgt Text.
 */
export const LineBreaks = Extension.create({
  name: "lineBreaks",
  priority: 1100,
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph"],
        attributes: {
          tight: {
            default: false,
            keepOnSplit: false,
            parseHTML: (el: HTMLElement) => el.hasAttribute("data-tight"),
            renderHTML: (a: Record<string, unknown>) => (a.tight ? { "data-tight": "1" } : {}),
          },
        },
      },
    ];
  },
  // Bildschirmtastaturen schicken Enter oft am Tastaturkürzel vorbei: entsteht hinter einer Überschrift eine leere gleiche Überschrift, wird sie zu Text
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("headingEnter"),
        appendTransaction(trs, oldState, newState) {
          if (!trs.some((t) => t.docChanged) || !newState.selection.empty) return null;
          if (newState.doc.nodeSize - oldState.doc.nodeSize !== 2) return null;
          const { $from } = newState.selection;
          const par = $from.parent;
          if (par.type.name !== "heading" || par.content.size !== 0 || $from.depth < 1) return null;
          const idx = $from.index($from.depth - 1);
          if (idx === 0) return null;
          const prev = $from.node($from.depth - 1).child(idx - 1);
          if (prev.type.name !== "heading" || !prev.content.size) return null;
          const para = newState.schema.nodes.paragraph;
          return para ? newState.tr.setNodeMarkup($from.before(), para) : null;
        },
      }),
    ];
  },
  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const sel = editor.state.selection;
        const { $from } = sel;
        if (!sel.empty || $from.parent.type.name !== "heading") return false;
        if ($from.parentOffset !== $from.parent.content.size) return false;
        return splitToParagraph(editor, false);
      },
      "Shift-Enter": ({ editor }) => {
        const { state } = editor;
        const sel = state.selection;
        if (!sel.empty) return false;
        const { $from } = sel;
        const par = $from.parent;
        if (par.type.name === "heading") {
          let breaks = 0;
          par.forEach((c) => {
            if (c.type.name === "hardBreak") breaks++;
          });
          return breaks >= 1 ? splitToParagraph(editor, false) : false;
        }
        if (par.type.name !== "paragraph") return false;
        const up = $from.depth > 0 ? $from.node($from.depth - 1).type.name : "";
        if (up === "listItem" || up === "taskItem") return false;
        if (lineHasText(state)) return false;
        return splitToParagraph(editor, true);
      },
    };
  },
});

// ——— Nummerierung 1, a, A, i, I ———

export type ListStyle = "1" | "a" | "A" | "i" | "I";
const LIST_CSS: Record<ListStyle, string> = { "1": "decimal", a: "lower-alpha", A: "upper-alpha", i: "lower-roman", I: "upper-roman" };

export const StyledOrderedList = OrderedList.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      kind: {
        default: "1",
        parseHTML: (el: HTMLElement) => (el.getAttribute("type") as ListStyle | null) ?? "1",
        renderHTML: (a: Record<string, unknown>) => {
          const k = (a.kind as ListStyle) ?? "1";
          return k === "1" ? {} : { type: k, style: `list-style-type: ${LIST_CSS[k]}` };
        },
      },
    };
  },
});

// ——— Ausrichtung von Absätzen und Überschriften ———

export type TextAlign = "left" | "center" | "right";

export const BlockAlign = Extension.create({
  name: "blockAlign",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          align: {
            default: null,
            parseHTML: (el: HTMLElement) => {
              const v = el.getAttribute("data-align");
              return v === "center" || v === "right" ? v : null;
            },
            renderHTML: (a: Record<string, unknown>) => (a.align ? { "data-align": a.align, style: `text-align: ${String(a.align)}` } : {}),
          },
        },
      },
    ];
  },
});

export function alignText(ed: Editor, a: TextAlign | null) {
  const align = a === "left" ? null : a;
  ed.chain().focus().updateAttributes("paragraph", { align }).updateAttributes("heading", { align }).run();
}

// ——— Trennlinie: Stärke und Breite ———

export const SizedRule = HorizontalRule.extend({
  addAttributes() {
    return {
      thick: {
        default: 2,
        parseHTML: (el: HTMLElement) => Number(el.getAttribute("data-thick")) || 2,
        renderHTML: (a: Record<string, unknown>) => ({ "data-thick": a.thick }),
      },
      width: {
        default: 100,
        parseHTML: (el: HTMLElement) => Number(el.getAttribute("data-width")) || 100,
        renderHTML: (a: Record<string, unknown>) => ({ "data-width": a.width }),
      },
    };
  },
  renderHTML({ HTMLAttributes }) {
    const t = Number(HTMLAttributes["data-thick"]) || 2;
    const w = Number(HTMLAttributes["data-width"]) || 100;
    return ["div", { class: "nodra-hr", "data-thick": t, "data-width": w }, ["hr", mergeAttributes(HTMLAttributes, { style: `border-top-width: ${t}px; width: ${w}%` })]];
  },
  parseHTML() {
    return [{ tag: "hr" }, { tag: "div.nodra-hr", getAttrs: (el) => ({ thick: Number((el as HTMLElement).getAttribute("data-thick")) || 2, width: Number((el as HTMLElement).getAttribute("data-width")) || 100 }) }];
  },
});

// ——— Inhaltsverzeichnis als Block ———

export type HeadingItem = { level: number; text: string; pos: number };

export function headings(state: EditorState): HeadingItem[] {
  const out: HeadingItem[] = [];
  state.doc.descendants((n, pos) => {
    if (n.type.name === "heading") out.push({ level: Number(n.attrs.level) || 1, text: n.textContent.trim(), pos });
    return n.type.name !== "heading";
  });
  return out.filter((h) => h.text);
}

/** zur Stelle im Text springen und kurz hervorheben */
export function jumpTo(ed: Editor, pos: number) {
  const dom = ed.view.nodeDOM(pos) as HTMLElement | null;
  ed.chain().setTextSelection(Math.min(pos + 1, ed.state.doc.content.size)).run();
  dom?.scrollIntoView({ behavior: "smooth", block: "center" });
  dom?.classList.add("nodra-flash");
  setTimeout(() => dom?.classList.remove("nodra-flash"), 1200);
}

export const TocNode = Node.create({
  name: "toc",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  parseHTML() {
    return [{ tag: "div[data-toc]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-toc": "" })];
  },
  addNodeView() {
    return ({ editor }) => {
      const dom = document.createElement("div");
      dom.className = "nodra-toc";
      dom.contentEditable = "false";
      dom.setAttribute("data-testid", "toc");
      let last = "";
      const draw = () => {
        const hs = headings(editor.state);
        const key = JSON.stringify(hs);
        if (key === last) return;
        last = key;
        dom.replaceChildren();
        const t = document.createElement("div");
        t.className = "nodra-toc-title";
        t.textContent = "Inhalt";
        dom.appendChild(t);
        if (!hs.length) {
          const e = document.createElement("div");
          e.className = "nodra-toc-empty";
          e.textContent = "Noch keine Überschriften. Überschriften erscheinen hier automatisch.";
          dom.appendChild(e);
          return;
        }
        const min = Math.min(...hs.map((h) => h.level));
        const num = [0, 0, 0, 0, 0, 0, 0];
        for (const h of hs) {
          const lv = h.level - min;
          num[lv]!++;
          for (let i = lv + 1; i < num.length; i++) num[i] = 0;
          const a = document.createElement("button");
          a.type = "button";
          a.className = "nodra-toc-item";
          a.style.paddingLeft = `${lv * 1.2}em`;
          const nr = document.createElement("span");
          nr.className = "nodra-toc-nr";
          nr.textContent = num.slice(0, lv + 1).join(".");
          a.append(nr, document.createTextNode(h.text));
          a.addEventListener("mousedown", (e) => e.preventDefault());
          a.addEventListener("click", () => jumpTo(editor, h.pos));
          dom.appendChild(a);
        }
      };
      draw();
      const upd = () => draw();
      editor.on("update", upd);
      return {
        dom,
        ignoreMutation: () => true,
        stopEvent: (e) => e.target instanceof HTMLElement && !!e.target.closest(".nodra-toc-item"),
        destroy: () => editor.off("update", upd),
      };
    };
  },
});

// ——— Suche in der Seite ———

type FindState = { q: string; cur: number; hits: { from: number; to: number }[]; deco: DecorationSet };
export const findKey = new PluginKey<FindState>("nodraFind");

function findHits(state: EditorState, q: string): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  if (!q) return out;
  const needle = q.toLocaleLowerCase("de");
  state.doc.descendants((n, pos) => {
    if (!n.isTextblock) return true;
    // Text des Absatzes mit Positionen sammeln
    let text = "";
    const map: number[] = [];
    n.forEach((c, off) => {
      if (c.isText) {
        for (let i = 0; i < c.text!.length; i++) map.push(pos + 1 + off + i);
        text += c.text;
      } else {
        map.push(-1);
        text += "￼";
      }
    });
    const hay = text.toLocaleLowerCase("de");
    let i = hay.indexOf(needle);
    while (i >= 0) {
      const a = map[i]!;
      const b = map[i + needle.length - 1]!;
      if (a >= 0 && b >= 0) out.push({ from: a, to: b + 1 });
      i = hay.indexOf(needle, i + Math.max(1, needle.length));
    }
    return false;
  });
  return out;
}

const decoFor = (state: EditorState, hits: { from: number; to: number }[], cur: number) =>
  DecorationSet.create(state.doc, hits.map((h, i) => Decoration.inline(h.from, h.to, { class: i === cur ? "nodra-find nodra-find-cur" : "nodra-find" })));

export const FindInPage = Extension.create({
  name: "findInPage",
  addProseMirrorPlugins() {
    return [
      new Plugin<FindState>({
        key: findKey,
        state: {
          init: (): FindState => ({ q: "", cur: 0, hits: [], deco: DecorationSet.empty }),
          apply(tr: Transaction, v: FindState, _old, state): FindState {
            const m = tr.getMeta(findKey) as { q?: string; cur?: number } | undefined;
            if (m) {
              const q = m.q ?? v.q;
              const hits = findHits(state, q);
              const cur = Math.max(0, Math.min(hits.length - 1, m.cur ?? (q === v.q ? v.cur : 0)));
              return { q, cur, hits, deco: decoFor(state, hits, cur) };
            }
            if (tr.docChanged && v.q) {
              const hits = findHits(state, v.q);
              const cur = Math.min(v.cur, Math.max(0, hits.length - 1));
              return { q: v.q, cur, hits, deco: decoFor(state, hits, cur) };
            }
            return v;
          },
        },
        props: { decorations: (state) => findKey.getState(state)?.deco ?? DecorationSet.empty },
      }),
    ];
  },
});

export function setFind(ed: Editor, q: string, cur?: number) {
  ed.view.dispatch(ed.state.tr.setMeta(findKey, { q, cur }).setMeta("addToHistory", false));
  const st = findKey.getState(ed.state);
  const h = st?.hits[st.cur];
  if (h && q) {
    const dom = ed.view.domAtPos(h.from).node as HTMLElement;
    (dom.nodeType === 1 ? dom : dom.parentElement)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  return st;
}

// ——— Pfeile: -> wird →, <- ←, <-> ↔, => ⇒, L> ↳ (Rücktaste macht es wieder rückgängig); sie werden im Text als schlanke Linienpfeile wie die Symbole der App gezeichnet ———

const ARROW_CLASS: Record<string, string> = { "→": "r", "←": "l", "↔": "lr", "⇒": "dr", "↳": "cr" };

function arrowDecos(doc: import("@tiptap/pm/model").Node): DecorationSet {
  const out: Decoration[] = [];
  doc.descendants((node, pos, parent) => {
    if (!node.isText || parent?.type.spec.code || node.marks.some((m) => m.type.spec.code)) return;
    const t = node.text ?? "";
    for (let i = 0; i < t.length; i++) {
      const k = ARROW_CLASS[t[i]!];
      if (k) out.push(Decoration.inline(pos + i, pos + i + 1, { class: `nodra-arrow nodra-arrow-${k}` }));
    }
  });
  return DecorationSet.create(doc, out);
}

export const Arrows = Extension.create({
  name: "arrows",
  addInputRules() {
    return ARROW_RULES.map(
      ({ re, ch }) =>
        new InputRule({
          find: re,
          handler: ({ state, range, match }) => {
            // bei „L>“ bleibt das Leerzeichen davor stehen
            const keep = /^\s/.test(match[0]!) ? 1 : 0;
            state.tr.insertText(ch, range.from + keep, range.to);
          },
        }),
    );
  },
  addProseMirrorPlugins() {
    const key = new PluginKey<DecorationSet>("arrows");
    return [
      new Plugin({
        key,
        state: {
          init: (_, st) => arrowDecos(st.doc),
          apply: (tr, old) => (tr.docChanged ? arrowDecos(tr.doc) : old),
        },
        props: { decorations: (st) => key.getState(st) },
      }),
    ];
  },
});

// ——— Side Note: grau, kursiv, kleiner (auch in Überschriften), nur eine Formatierung ———

export const SideNote = Mark.create({
  name: "sideNote",
  parseHTML() {
    return [{ tag: "span[data-side]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { "data-side": "" }), 0];
  },
  addInputRules() {
    // ((Stand 2026)) wird zur Side Note, die Klammern verschwinden
    return [markInputRule({ find: /(?:^|\s)\(\(([^()]+)\)\)$/, type: this.type })];
  },
});

/** „Stand 2026“ als Side Note an der Schreibmarke, bei Markierung wird diese zur Side Note */
export function insertSideNote(ed: Editor): boolean {
  if (!ed.state.selection.empty) return ed.chain().focus().toggleMark("sideNote").run();
  const year = new Date().getFullYear();
  return ed.chain().focus().setMark("sideNote").insertContent(`Stand ${year}`).unsetMark("sideNote").run();
}

// ——— Kürzel im Text: /b Fett /b, /i, /u, /s, /m (markiert), /c (Code), /n (Side Note) ———

const MARK_OF: Record<string, string> = { b: "bold", i: "italic", u: "underline", s: "strike", m: "highlight", c: "code", n: "sideNote" };

export const MarkerShortcuts = Extension.create({
  name: "markerShortcuts",
  addInputRules() {
    return [
      new InputRule({
        find: /(?:^|\s)(\/([biusmcn]) (.+?) ?\/\2) $/,
        handler: ({ state, range, match }) => {
          const full = match[1]!;
          const k = match[2]!;
          const inner = match[3]!;
          const type = state.schema.marks[MARK_OF[k]!];
          if (!type) return null;
          const start = range.from + match[0]!.indexOf(full);
          const tr = state.tr;
          const keep = state.doc.resolve(start).marks().filter((m) => m.type !== type);
          tr.delete(start, range.to);
          tr.insert(start, state.schema.text(inner, [...keep, type.create()]));
          tr.insert(start + inner.length, state.schema.text(" ", keep));
          tr.setSelection(TextSelection.create(tr.doc, start + inner.length + 1));
          tr.setStoredMarks(keep);
        },
      }),
    ];
  },
});

// ——— Überschrift nur für die Zeile mit dem Cursor ———

/** teilt den Absatz an den Zeilenumbrüchen (Umschalt+Enter) um die Cursorzeile, damit nur sie zum Block wird */
export function isolateLine(ed: Editor, depth = 1): boolean {
  const { state } = ed;
  const { $from, $to } = state.selection;
  if ($from.parent !== $to.parent || !$from.parent.isTextblock) return false;
  const par = $from.parent;
  const start = $from.start();
  const breaks: number[] = [];
  par.forEach((c, off) => {
    if (c.type.name === "hardBreak") breaks.push(start + off);
  });
  if (!breaks.length) return false;
  const before = breaks.filter((b) => b < $from.pos).pop();
  const after = breaks.find((b) => b >= $to.pos);
  if (before === undefined && after === undefined) return false;
  let tr = state.tr;
  if (after !== undefined) tr = tr.delete(after, after + 1).split(after, depth);
  if (before !== undefined) tr = tr.delete(before, before + 1).split(before, depth);
  const map = tr.mapping;
  tr.setSelection(TextSelection.create(tr.doc, map.map($from.pos), map.map($to.pos)));
  ed.view.dispatch(tr);
  return true;
}

/**
 * Markierten Text zu Text oder Überschrift machen. Ist nur ein Teil einer Zeile markiert, wird nur dieser Teil
 * ein eigener Block; der Rest davor und dahinter behält seine Art (z. B. Überschrift).
 */
export function setSelectionLevel(ed: Editor, level: 0 | 1 | 2 | 3): void {
  let { state } = ed;
  if (state.selection.empty || state.selection.$from.parent !== state.selection.$to.parent || !state.selection.$from.parent.isTextblock) return setHeadingLine(ed, level);
  isolateLine(ed);
  state = ed.state;
  const { from, to, $from } = state.selection;
  const par = $from.parent;
  const want = level === 0 ? state.schema.nodes.paragraph : state.schema.nodes.heading;
  const attrs = level === 0 ? null : { level };
  if (!want) return;
  const already = par.type === want && (level === 0 || par.attrs.level === level);
  if (already) return;
  // Leerzeichen am Rand der Markierung gehören nicht zum neuen Block
  const text = state.doc.textBetween(from, to, "\n");
  const lead = text.length - text.trimStart().length;
  const trail = text.length - text.trimEnd().length;
  const a = from + lead;
  const b = to - trail;
  if (b <= a) return setHeadingLine(ed, level);
  const tr = state.tr;
  if (b < $from.end()) tr.split(b);
  if (a > $from.start()) tr.split(a);
  const na = tr.mapping.map(a, 1);
  const nb = tr.mapping.map(b, -1);
  tr.setBlockType(na, nb, want, attrs);
  tr.setSelection(TextSelection.create(tr.doc, na, nb));
  ed.view.dispatch(tr);
  ed.commands.focus(null, { scrollIntoView: false });
}

export function setHeadingLine(ed: Editor, level: 0 | 1 | 2 | 3) {
  isolateLine(ed);
  const c = ed.chain().focus(null, { scrollIntoView: false });
  if (level === 0) c.setParagraph().run();
  else c.setHeading({ level }).run();
}

// ——— Eigene Tastenkürzel ———

export type KeyAction = { id: string; label: string; def: string; run: (ed: Editor) => boolean };

export const KEY_ACTIONS: KeyAction[] = [
  { id: "h1", label: "Überschrift 1", def: "F6", run: (ed) => (setHeadingLine(ed, 1), true) },
  { id: "h2", label: "Überschrift 2", def: "F7", run: (ed) => (setHeadingLine(ed, 2), true) },
  { id: "h3", label: "Überschrift 3", def: "F8", run: (ed) => (setHeadingLine(ed, 3), true) },
  { id: "p", label: "Absatz", def: "Mod-Alt-0", run: (ed) => (setHeadingLine(ed, 0), true) },
  { id: "bold", label: "Fett", def: "Mod-b", run: (ed) => ed.chain().focus().toggleBold().run() },
  { id: "italic", label: "Kursiv", def: "Mod-i", run: (ed) => ed.chain().focus().toggleItalic().run() },
  { id: "underline", label: "Unterstrichen", def: "Mod-u", run: (ed) => ed.chain().focus().toggleUnderline().run() },
  { id: "strike", label: "Durchgestrichen", def: "Mod-Shift-s", run: (ed) => ed.chain().focus().toggleStrike().run() },
  { id: "mark", label: "Markieren (gelb)", def: "F2", run: (ed) => ed.chain().focus().toggleHighlight({ color: "#fde68a" }).run() },
  { id: "side", label: "Side Note (grau, klein, kursiv)", def: "Mod-Shift-y", run: (ed) => ed.chain().focus().toggleMark("sideNote").run() },
  { id: "code", label: "Code im Text", def: "Mod-e", run: (ed) => ed.chain().focus().toggleCode().run() },
  { id: "bullet", label: "Aufzählung", def: "F9", run: (ed) => ed.chain().focus().toggleBulletList().run() },
  { id: "ordered", label: "Nummerierte Liste", def: "Mod-Shift-7", run: (ed) => ed.chain().focus().toggleOrderedList().run() },
  { id: "task", label: "Checkliste", def: "Mod-Shift-9", run: (ed) => ed.chain().focus().toggleTaskList().run() },
  { id: "quote", label: "Zitat", def: "Mod-Shift-b", run: (ed) => ed.chain().focus().toggleBlockquote().run() },
  { id: "indent", label: "Einrücken", def: "Tab", run: (ed) => indentSel(ed, 1) },
  { id: "outdent", label: "Ausrücken", def: "Shift-Tab", run: (ed) => indentSel(ed, -1) },
  { id: "find", label: "Suchen in der Seite", def: "Mod-f", run: () => (window.dispatchEvent(new Event("nodra-find")), true) },
  { id: "toc", label: "Inhaltsverzeichnis einfügen", def: "F4", run: (ed) => ed.chain().focus().insertContent({ type: "toc" }).run() },
  { id: "hr", label: "Trennlinie", def: "Mod-Shift-h", run: (ed) => ed.chain().focus().setHorizontalRule().run() },
];

const KEYS_STORE = "nodra-keys";

export function loadKeys(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KEYS_STORE) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}
export function saveKeys(k: Record<string, string>) {
  try {
    localStorage.setItem(KEYS_STORE, JSON.stringify(k));
  } catch {}
  window.dispatchEvent(new Event("nodra-keys"));
}
export const keyOf = (id: string, map = loadKeys()) => map[id] ?? KEY_ACTIONS.find((a) => a.id === id)?.def ?? "";

/** Tastendruck als Text, z. B. „Mod-Shift-s“ oder „F6“ */
export function comboOf(e: KeyboardEvent): string | null {
  const k = e.key;
  if (k === "Shift" || k === "Control" || k === "Alt" || k === "Meta" || k === "Dead" || k === "Unidentified") return null;
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push("Mod");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");
  let key = k.length === 1 ? k.toLowerCase() : k;
  if (/^Digit\d$/.test(e.code)) key = e.code.slice(5);
  if (key === " ") key = "Space";
  parts.push(key);
  return parts.join("-");
}

export const comboLabel = (c: string) =>
  c
    .split("-")
    .map((p) => (p === "Mod" ? "Strg" : p === "Shift" ? "Umschalt" : p === "Alt" ? "Alt" : p.length === 1 ? p.toUpperCase() : p))
    .join(" + ");

export const CustomKeys = Extension.create({
  name: "customKeys",
  priority: 1000,
  addProseMirrorPlugins() {
    const ed = this.editor;
    let map = loadKeys();
    const refresh = () => (map = loadKeys());
    if (typeof window !== "undefined") window.addEventListener("nodra-keys", refresh);
    return [
      new Plugin({
        props: {
          handleKeyDown(_view, e) {
            const c = comboOf(e);
            if (!c) return false;
            for (const a of KEY_ACTIONS) {
              if (keyOf(a.id, map) === c) {
                // Standardkürzel der Formatierungen erledigt der Editor schon selbst
                if (!map[a.id] && ["bold", "italic", "underline", "strike", "code", "indent", "outdent", "ordered", "task", "quote", "hr"].includes(a.id)) return false;
                if (a.run(ed)) {
                  e.preventDefault();
                  return true;
                }
              }
            }
            return false;
          },
        },
      }),
    ];
  },
});

// ——— Überschriften einklappen (nur Ansicht, am Dokument ändert sich nichts) ———

const foldKey = new PluginKey<number[]>("headingFold");

type FoldRange = { head: number; from: number; to: number; count: number };

/** Zu jeder eingeklappten Überschrift: welche Blöcke darunter verborgen sind (bis zur nächsten gleich großen oder größeren Überschrift) */
function foldRanges(doc: import("@tiptap/pm/model").Node, folded: number[]): FoldRange[] {
  const set = new Set(folded);
  const out: FoldRange[] = [];
  let cur: (FoldRange & { level: number }) | null = null;
  doc.forEach((node, offset) => {
    if (node.type.name === "heading") {
      const level = Number(node.attrs.level) || 1;
      if (cur && level <= cur.level) {
        out.push(cur);
        cur = null;
      }
      if (!cur && set.has(offset)) cur = { head: offset, from: offset + node.nodeSize, to: offset + node.nodeSize, count: 0, level };
      return;
    }
    if (cur) {
      cur.to = offset + node.nodeSize;
      cur.count++;
    }
  });
  if (cur) out.push(cur);
  return out;
}

const CHEVRON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

export const HeadingFold = Extension.create({
  name: "headingFold",
  addProseMirrorPlugins() {
    return [
      new Plugin<number[]>({
        key: foldKey,
        state: {
          init: () => [],
          apply(tr, folded, _old, state) {
            let f = folded;
            if (tr.docChanged) f = f.map((p) => tr.mapping.mapResult(p)).filter((r) => !r.deleted).map((r) => r.pos);
            const meta = tr.getMeta(foldKey) as { toggle: number } | undefined;
            if (meta) f = f.includes(meta.toggle) ? f.filter((p) => p !== meta.toggle) : [...f, meta.toggle];
            // Wer in verborgenen Text springt (Suchen, Pfeiltasten, Tippen), klappt die Überschrift wieder auf
            if (f.length && (tr.selectionSet || tr.docChanged) && !meta) {
              const at = state.selection.from;
              const open = new Set(foldRanges(state.doc, f).filter((r) => at >= r.from && at < r.to).map((r) => r.head));
              if (open.size) f = f.filter((p) => !open.has(p));
            }
            return f;
          },
        },
        props: {
          decorations(state) {
            const folded = foldKey.getState(state) ?? [];
            const ranges = foldRanges(state.doc, folded);
            const byHead = new Map(ranges.map((r) => [r.head, r]));
            const decos: Decoration[] = [];
            state.doc.forEach((node, offset) => {
              if (node.type.name !== "heading") return;
              const r = byHead.get(offset);
              if (r) decos.push(Decoration.node(offset, offset + node.nodeSize, { class: "is-folded" }));
              decos.push(
                Decoration.widget(
                  offset + node.nodeSize - 1,
                  (view) => {
                    const b = document.createElement("button");
                    b.type = "button";
                    b.className = "nodra-fold-btn";
                    b.contentEditable = "false";
                    b.setAttribute("data-testid", "fold-btn");
                    b.setAttribute("aria-expanded", r ? "false" : "true");
                    b.setAttribute("aria-label", r ? "Abschnitt aufklappen" : "Abschnitt einklappen");
                    b.innerHTML = CHEVRON + (r ? `<span class="nodra-fold-count">${r.count === 1 ? "1 Block" : r.count + " Blöcke"}</span>` : "");
                    b.addEventListener("mousedown", (e) => e.preventDefault());
                    b.addEventListener("click", (e) => {
                      e.preventDefault();
                      view.dispatch(view.state.tr.setMeta(foldKey, { toggle: offset }));
                    });
                    return b;
                  },
                  { side: 1, key: `fold-${offset}-${r ? r.count : "open"}`, ignoreSelection: true },
                ),
              );
            });
            for (const r of ranges) {
              let pos = r.from;
              while (pos < r.to) {
                const n = state.doc.nodeAt(pos);
                if (!n) break;
                decos.push(Decoration.node(pos, pos + n.nodeSize, { class: "nodra-fold-hide" }));
                pos += n.nodeSize;
              }
            }
            return DecorationSet.create(state.doc, decos);
          },
        },
      }),
    ];
  },
});

// ——— Fälligkeit in Aufgaben („@morgen“, „@fr“, „@15.12.“) als Marke hervorheben ———

export const TaskDue = Extension.create({
  name: "taskDue",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("taskDue"),
        props: {
          decorations(state) {
            const today = todayIso();
            const decos: Decoration[] = [];
            state.doc.descendants((node, pos) => {
              if (node.type.name !== "taskItem") return true;
              const done = !!node.attrs.checked;
              node.forEach((child, off) => {
                if (child.type.name !== "paragraph") return;
                child.descendants((t, tp) => {
                  if (!t.isText || !t.text) return;
                  const m = DUE_RE.exec(t.text);
                  if (!m) return;
                  const due = resolveToken(m[2]!, today);
                  if (!due) return;
                  const start = pos + 1 + off + 1 + tp + m.index + m[1]!.length;
                  decos.push(Decoration.inline(start, start + m[2]!.length, { class: "nodra-due" + (!done && due < today ? " is-over" : !done && due === today ? " is-today" : "") + (done ? " is-done" : ""), title: dueLabel(due, today) }));
                });
              });
              return true;
            });
            return DecorationSet.create(state.doc, decos);
          },
        },
      }),
    ];
  },
});
