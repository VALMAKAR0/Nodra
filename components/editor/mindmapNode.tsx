"use client";

import { useCallback, useMemo } from "react";
import { Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import type { Editor } from "@tiptap/react";
import { Trash2 } from "lucide-react";
import { MindMap } from "@/components/mind/MindMap";
import { newMind, parseMind, type MindDoc } from "@/lib/mind/types";
import { eid } from "@/lib/draw/types";

// Mindmap als Block in der Seite

function MindBlockView({ node, editor, getPos }: NodeViewProps) {
  const data = node.attrs.data as string;
  const doc = useMemo(() => parseMind(data), [data]);
  const id = (node.attrs.id as string) || "mind";
  const onChange = useCallback(
    (d: MindDoc) => {
      const pos = typeof getPos === "function" ? getPos() : undefined;
      if (typeof pos !== "number" || editor.isDestroyed) return;
      const at = editor.state.doc.nodeAt(pos);
      if (!at || at.type.name !== "mindmap") return;
      editor.view.dispatch(editor.state.tr.setNodeAttribute(pos, "data", JSON.stringify(d)).setMeta("addToHistory", false));
    },
    [editor, getPos],
  );
  const remove = () => {
    const pos = typeof getPos === "function" ? getPos() : undefined;
    if (typeof pos !== "number") return;
    editor.chain().focus().deleteRange({ from: pos, to: pos + node.nodeSize }).run();
  };
  return (
    <NodeViewWrapper className="nodra-mind my-3" contentEditable={false}>
      <MindMap id={id} doc={doc} onChange={onChange} />
      <div className="mt-1.5 flex gap-1.5">
        <button type="button" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-xs text-muted hover:bg-surface2 hover:text-danger [@media(pointer:coarse)]:h-10" onClick={remove}>
          <Trash2 size={14} /> Mindmap entfernen
        </button>
      </div>
    </NodeViewWrapper>
  );
}

export const MindmapNode = Node.create({
  name: "mindmap",
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,
  addAttributes() {
    return {
      id: { default: null, parseHTML: (el: HTMLElement) => el.getAttribute("data-id"), renderHTML: (a: Record<string, unknown>) => ({ "data-id": a.id }) },
      data: { default: "", parseHTML: (el: HTMLElement) => el.getAttribute("data-mind") ?? "", renderHTML: (a: Record<string, unknown>) => ({ "data-mind": a.data }) },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-mind]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", HTMLAttributes];
  },
  addNodeView() {
    return ReactNodeViewRenderer(MindBlockView, {
      stopEvent: ({ event }) => event.type.startsWith("pointer") || event.type.startsWith("mouse") || event.type.startsWith("touch") || event.type.startsWith("key") || event.type === "click" || event.type === "wheel" || event.type.startsWith("focus") || event.type === "input" || event.type.startsWith("composition"),
      ignoreMutation: () => true,
    });
  },
});

export function insertMindmap(editor: Editor, title = "Thema") {
  editor.chain().focus().insertContent({ type: "mindmap", attrs: { id: eid(), data: JSON.stringify(newMind(title)) } }).run();
}
