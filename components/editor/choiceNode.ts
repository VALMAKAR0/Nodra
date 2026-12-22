import { Node, mergeAttributes, type Editor } from "@tiptap/core";
import { create } from "zustand";
import { inkOn } from "@/lib/color";

// Auswahlliste im Text (wie die Dropdown-Chips aus Google Docs): antippen, Wert wählen

/** t = Text, b = Grundfarbe, f = Schriftfarbe */
export type ChoiceOption = { t: string; b?: string | null; f?: string | null };

export const CHOICE_FILLS: (string | null)[] = [null, "#ffcfc9", "#ffc8aa", "#ffe5a0", "#d4edbc", "#bfe1f6", "#c6dbe1", "#e6cff2", "#11734b", "#0a53a8", "#b10202"];

const HEX = /^#[0-9a-f]{6}$/i;
export function parseOptions(v: unknown): ChoiceOption[] {
  let list = v;
  if (typeof v === "string") {
    try {
      list = JSON.parse(v);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list
    .filter((o): o is ChoiceOption => !!o && typeof o.t === "string" && !!o.t)
    .slice(0, 100)
    .map((o) => ({ t: o.t, b: o.b && HEX.test(o.b) ? o.b : null, f: o.f && HEX.test(o.f) ? o.f : null }));
}

/** Grund- und Schriftfarbe eines Werts; ohne eigene Farbe bleibt es beim Grau aus dem Stylesheet */
export function choiceColors(options: ChoiceOption[], value: string): { bg: string; ink: string } | null {
  const o = options.find((x) => x.t === value);
  return o?.b ? { bg: o.b, ink: o.f ?? inkOn(o.b) } : null;
}

/** Zwei Auswahlen gehören zur selben Liste, wenn Name und Werte gleich sind */
export const listKey = (name: string, options: ChoiceOption[]) => JSON.stringify([name, options.map((o) => o.t)]);

export const useChoice = create<{ open: { editor: Editor; pos: () => number | undefined; el: HTMLElement } | null }>(() => ({ open: null }));
export const closeChoice = () => useChoice.setState({ open: null });

export const ChoiceNode = Node.create({
  name: "choice",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  // damit Suche, Sortieren und Filtern in Tabellen den gewählten Wert sehen
  extendNodeSchema(extension) {
    return extension.name === "choice" ? { leafText: (n: { attrs: Record<string, unknown> }) => String(n.attrs.value ?? "") } : {};
  },
  addAttributes() {
    return {
      value: { default: "", parseHTML: (el: HTMLElement) => el.getAttribute("data-value") ?? el.textContent ?? "", renderHTML: (a: Record<string, unknown>) => ({ "data-value": a.value }) },
      options: { default: [] as ChoiceOption[], parseHTML: (el: HTMLElement) => parseOptions(el.getAttribute("data-options")), renderHTML: (a: Record<string, unknown>) => ({ "data-options": JSON.stringify(a.options) }) },
      name: { default: "", parseHTML: (el: HTMLElement) => el.getAttribute("data-name") ?? "", renderHTML: (a: Record<string, unknown>) => (a.name ? { "data-name": a.name } : {}) },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-choice]" }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { "data-choice": "" }), String(node.attrs.value ?? "")];
  },
  renderText({ node }) {
    return String(node.attrs.value ?? "");
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = document.createElement("span");
      dom.className = "nodra-choice";
      dom.contentEditable = "false";
      dom.setAttribute("role", "button");
      dom.setAttribute("data-testid", "choice");
      const label = document.createElement("span");
      dom.appendChild(label);
      const paint = (n: typeof node) => {
        const value = String(n.attrs.value ?? "");
        const c = choiceColors(parseOptions(n.attrs.options), value);
        label.textContent = value || "wählen";
        dom.classList.toggle("is-empty", !value);
        dom.style.background = c?.bg ?? "";
        dom.style.color = c?.ink ?? "";
        dom.setAttribute("aria-label", `${n.attrs.name || "Auswahl"}: ${value || "nichts gewählt"}`);
      };
      paint(node);
      // ohne Tastatur: beim Antippen soll nur die Liste aufgehen
      dom.addEventListener("mousedown", (e) => e.preventDefault());
      dom.addEventListener("click", (e) => {
        e.preventDefault();
        if (!editor.isEditable) return;
        const cur = useChoice.getState().open;
        useChoice.setState({ open: cur?.el === dom ? null : { editor, pos: () => (typeof getPos === "function" ? getPos() : undefined), el: dom } });
      });
      return {
        dom,
        update: (n) => {
          if (n.type.name !== "choice") return false;
          paint(n);
          return true;
        },
        stopEvent: (e) => e.type === "mousedown" || e.type === "click" || e.type === "touchstart",
        ignoreMutation: () => true,
        destroy: () => {
          if (useChoice.getState().open?.el === dom) closeChoice();
        },
      };
    };
  },
});

/** Wert der angetippten Auswahl setzen */
export function setChoiceValue(value: string) {
  const open = useChoice.getState().open;
  const pos = open?.pos();
  if (!open || pos === undefined) return;
  const n = open.editor.state.doc.nodeAt(pos);
  if (n?.type.name !== "choice") return;
  open.editor.view.dispatch(open.editor.state.tr.setNodeMarkup(pos, undefined, { ...n.attrs, value }));
}

/** Werte der Liste ändern, gilt für alle Auswahlen derselben Liste auf der Seite. renamed: alter → neuer Text */
export function setChoiceOptions(next: ChoiceOption[], renamed?: [string, string]) {
  const open = useChoice.getState().open;
  const pos = open?.pos();
  if (!open || pos === undefined) return;
  const { state, view } = open.editor;
  const n = state.doc.nodeAt(pos);
  if (n?.type.name !== "choice") return;
  const key = listKey(String(n.attrs.name ?? ""), parseOptions(n.attrs.options));
  const tr = state.tr;
  state.doc.descendants((x, at) => {
    if (x.type.name !== "choice" || listKey(String(x.attrs.name ?? ""), parseOptions(x.attrs.options)) !== key) return;
    let value = String(x.attrs.value ?? "");
    if (renamed && value === renamed[0]) value = renamed[1];
    else if (!next.some((o) => o.t === value)) value = "";
    tr.setNodeMarkup(at, undefined, { ...x.attrs, options: next, value });
  });
  view.dispatch(tr);
}

export function insertChoice(editor: Editor) {
  const options: ChoiceOption[] = [
    { t: "Offen", b: "#ffcfc9" },
    { t: "In Arbeit", b: "#ffe5a0" },
    { t: "Fertig", b: "#d4edbc" },
  ];
  editor.chain().focus().insertContent({ type: "choice", attrs: { value: "Offen", options, name: "Status" } }).run();
}
