import { NodeSelection, Selection, TextSelection } from "@tiptap/pm/state";
import { isolateLine } from "@/components/editor/textExtras";
import type { Node as PMNode } from "@tiptap/pm/model";
import type { Editor } from "@tiptap/react";

export type TypeId = "p" | "h1" | "h2" | "h3" | "ul" | "ol" | "todo" | "quote" | "code";

const textTypes = new Set(["paragraph", "heading", "bulletList", "orderedList", "taskList", "blockquote", "codeBlock"]);

export const isTextBlock = (n: PMNode) => textTypes.has(n.type.name);

export function blockStart(doc: PMNode, index: number) {
  let p = 0;
  for (let i = 0; i < index; i++) p += doc.child(i).nodeSize;
  return p;
}

export function selectedIndex(editor: Editor) {
  const { $from } = editor.state.selection;
  const i = $from.index(0);
  return Math.min(i, editor.state.doc.childCount - 1);
}

function selectIn(tr: import("@tiptap/pm/state").Transaction, from: number, size: number) {
  const node = tr.doc.nodeAt(from);
  if (node && node.isAtom && !node.isTextblock) tr.setSelection(NodeSelection.create(tr.doc, from));
  else tr.setSelection(Selection.near(tr.doc.resolve(Math.min(from + 1, from + size - 1))));
}

export function moveBlock(editor: Editor, from: number, to: number) {
  const { doc } = editor.state;
  const n = doc.childCount;
  if (from < 0 || from >= n || to < 0 || to > n || to === from || to === from + 1) return false;
  const node = doc.child(from);
  const start = blockStart(doc, from);
  const end = start + node.nodeSize;
  const target = blockStart(doc, to);
  const at = to > from ? target - node.nodeSize : target;
  const tr = editor.state.tr.delete(start, end).insert(at, node);
  selectIn(tr, at, node.nodeSize);
  editor.view.dispatch(tr.scrollIntoView());
  return true;
}

export function duplicateBlock(editor: Editor, index: number) {
  const { doc } = editor.state;
  const node = doc.child(index);
  const end = blockStart(doc, index) + node.nodeSize;
  const tr = editor.state.tr.insert(end, node);
  selectIn(tr, end, node.nodeSize);
  editor.view.dispatch(tr.scrollIntoView());
}

export function deleteBlock(editor: Editor, index: number) {
  const { doc } = editor.state;
  const node = doc.child(index);
  const start = blockStart(doc, index);
  const tr = editor.state.tr.delete(start, start + node.nodeSize);
  const at = Math.min(start, tr.doc.content.size);
  tr.setSelection(Selection.near(tr.doc.resolve(at), -1));
  editor.view.dispatch(tr.scrollIntoView());
  editor.view.focus();
}

export function selectBlockText(editor: Editor, index: number) {
  const { doc } = editor.state;
  const start = blockStart(doc, index);
  const end = start + doc.child(index).nodeSize;
  const a = Selection.near(doc.resolve(start + 1), 1);
  const b = Selection.near(doc.resolve(end - 1), -1);
  const tr = editor.state.tr;
  if (a instanceof TextSelection && b instanceof TextSelection && a.from <= b.to) tr.setSelection(TextSelection.create(tr.doc, a.from, b.to));
  else tr.setSelection(a);
  editor.view.dispatch(tr);
}

export function applyType(editor: Editor, id: TypeId, clear: boolean) {
  // Überschrift oder Text gilt nur für die Zeile mit dem Cursor (Umschalt+Enter trennt Zeilen im selben Absatz)
  if (!clear && (id === "p" || id === "h1" || id === "h2" || id === "h3")) isolateLine(editor);
  const c = editor.chain().focus();
  if (clear) c.clearNodes();
  switch (id) {
    case "p":
      c.setParagraph();
      break;
    case "h1":
      c.setHeading({ level: 1 });
      break;
    case "h2":
      c.setHeading({ level: 2 });
      break;
    case "h3":
      c.setHeading({ level: 3 });
      break;
    case "ul":
      c.toggleBulletList();
      break;
    case "ol":
      c.toggleOrderedList();
      break;
    case "todo":
      c.toggleTaskList();
      break;
    case "quote":
      c.setBlockquote();
      break;
    case "code":
      c.setCodeBlock();
      break;
  }
  c.run();
}

export function convertBlock(editor: Editor, index: number, id: TypeId) {
  selectBlockText(editor, index);
  applyType(editor, id, true);
}

export function insertSlashBelow(editor: Editor, index: number) {
  const { doc } = editor.state;
  const node = doc.child(index);
  const isEmptyP = node.type.name === "paragraph" && node.content.size === 0;
  const start = blockStart(doc, index);
  if (isEmptyP) {
    editor.chain().focus().setTextSelection(start + 1).insertContent("/").run();
    return;
  }
  editor
    .chain()
    .focus()
    .insertContentAt(start + node.nodeSize, { type: "paragraph", content: [{ type: "text", text: "/" }] })
    .run();
}
