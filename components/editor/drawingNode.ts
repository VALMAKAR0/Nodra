import { Node } from "@tiptap/core";
import type { Editor } from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import { toSvg } from "@/lib/draw/export";
import { sheetSize } from "@/lib/draw/render";
import { eid, newBook, pages, parseBook } from "@/lib/draw/types";
import { useEditorStore } from "@/store/editor";

export const DrawingNode = Node.create({
  name: "drawing",
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,
  addAttributes() {
    return {
      id: { default: null, parseHTML: (el: HTMLElement) => el.getAttribute("data-id"), renderHTML: (a: Record<string, unknown>) => ({ "data-id": a.id }) },
      data: { default: "", parseHTML: (el: HTMLElement) => el.getAttribute("data-drawing") ?? "", renderHTML: (a: Record<string, unknown>) => ({ "data-drawing": a.data }) },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-drawing]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", HTMLAttributes];
  },
  addNodeView() {
    return ({ node, getPos, editor }) => {
      const dom = document.createElement("div");
      dom.className = "nodra-drawing";
      dom.contentEditable = "false";
      const sheet = document.createElement("button");
      sheet.type = "button";
      sheet.className = "nodra-drawing-sheet";
      sheet.setAttribute("aria-label", "Zeichnung bearbeiten");
      const bar = document.createElement("div");
      bar.className = "nodra-drawing-bar";
      const mk = (label: string, text: string, cls: string) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = cls;
        b.textContent = text;
        b.setAttribute("aria-label", label);
        bar.appendChild(b);
        return b;
      };
      const editBtn = mk("Zeichnung bearbeiten", "Bearbeiten", "nodra-drawing-btn");
      const delBtn = mk("Zeichnung entfernen", "Entfernen", "nodra-drawing-btn is-danger");
      dom.append(sheet, bar);
      let data = "";
      const paint = (json: string) => {
        data = json;
        const b = parseBook(json);
        const pgs = pages(b);
        const d = pgs[0]!;
        const [W, H] = sheetSize(d.sheet);
        sheet.style.aspectRatio = `${W} / ${H}`;
        // Hochformat nicht breiter als nötig, sonst wird es von max-height beschnitten
        sheet.style.maxWidth = H > W ? `calc(78vh * ${W} / ${H})` : "";
        const n = pgs.length;
        sheet.innerHTML =
          toSvg(d, { bg: "#fff", label: n > 1 ? `1/${n}` : undefined }).replace(/width="[^"]+mm" height="[^"]+mm"/, 'width="100%" height="100%"') +
          (n > 1 ? `<span class="nodra-drawing-count">${n} Blätter</span>` : "");
      };
      paint(node.attrs.data as string);
      let id = node.attrs.id as string | null;
      const edit = () => {
        const pos = typeof getPos === "function" ? getPos() : undefined;
        if (typeof pos === "number" && id) useEditorStore.getState().setDrawEdit({ pos, id });
      };
      sheet.addEventListener("click", edit);
      editBtn.addEventListener("click", edit);
      delBtn.addEventListener("click", () => {
        const pos = typeof getPos === "function" ? getPos() : undefined;
        if (typeof pos !== "number" || !editor || editor.isDestroyed) return;
        const n = editor.state.doc.nodeAt(pos);
        if (!n || n.type.name !== "drawing") return;
        editor.chain().focus().deleteRange({ from: pos, to: pos + n.nodeSize }).run();
        editor.commands.blur();
      });
      return {
        dom,
        update(n: PMNode) {
          if (n.type.name !== "drawing") return false;
          id = n.attrs.id as string | null;
          if (n.attrs.data !== data) paint(n.attrs.data as string);
          return true;
        },
        stopEvent: (e: Event) => e.type === "click" || e.type === "mousedown" || e.type === "pointerdown",
        ignoreMutation: () => true,
      };
    };
  },
});

export function insertDrawing(editor: Editor, title = "") {
  const id = eid();
  const doc = newBook();
  doc.sheets[0]!.sheet.fields.title = title;
  editor.chain().focus().insertContent({ type: "drawing", attrs: { id, data: JSON.stringify(doc) } }).run();
  let pos: number | null = null;
  editor.state.doc.descendants((n, p) => {
    if (pos !== null) return false;
    if (n.type.name === "drawing" && n.attrs.id === id) pos = p;
    return true;
  });
  if (pos !== null) useEditorStore.getState().setDrawEdit({ pos, id });
}

export function findDrawing(editor: Editor, pos: number, id: string): { pos: number; node: PMNode } | null {
  const at = editor.state.doc.nodeAt(pos);
  if (at && at.type.name === "drawing" && at.attrs.id === id) return { pos, node: at };
  let found: { pos: number; node: PMNode } | null = null;
  editor.state.doc.descendants((n, p) => {
    if (found) return false;
    if (n.type.name === "drawing" && n.attrs.id === id) found = { pos: p, node: n };
    return true;
  });
  return found;
}
