"use client";

import { useCallback, useMemo, useRef } from "react";
import { Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import type { Editor } from "@tiptap/react";
import { Maximize2, PenLine, Trash2 } from "lucide-react";
import { FreeSurface } from "@/components/free/FreeSurface";
import { openFreeFull } from "@/components/free/full";
import { newFree, parseFree, type FreeDoc } from "@/lib/free/types";
import { eid } from "@/lib/draw/types";
import { useUi } from "@/store/ui";

// Freihand-Fläche als Block: gezeichnet wird direkt in der Seite, sobald oben der Modus „Freihand“ aktiv ist

function FreeBlockView({ node, editor, getPos }: NodeViewProps) {
  const mode = useUi((s) => s.mode);
  const editable = mode === "freihand";
  const data = node.attrs.data as string;
  const doc = useMemo(() => parseFree(data), [data]);
  const id = (node.attrs.id as string) || "free";
  const onChange = useCallback(
    (d: FreeDoc) => {
      const pos = typeof getPos === "function" ? getPos() : undefined;
      if (typeof pos !== "number" || editor.isDestroyed) return;
      const at = editor.state.doc.nodeAt(pos);
      if (!at || at.type.name !== "freehand") return;
      // nicht in den Rückgängig-Verlauf des Textes, die Fläche hat ihren eigenen
      editor.view.dispatch(editor.state.tr.setNodeAttribute(pos, "data", JSON.stringify(d)).setMeta("addToHistory", false));
    },
    [editor, getPos],
  );
  const full = () => openFreeFull(doc, onChange);
  // Doppeltipp (Finger oder Stift) und Doppelklick öffnen das Vollbild, solange nicht direkt gezeichnet wird
  const lastTap = useRef(0);
  const onUp = (e: React.PointerEvent) => {
    if (editable || e.pointerType === "mouse") return;
    const t = Date.now();
    if (t - lastTap.current < 350) {
      lastTap.current = 0;
      full();
    } else lastTap.current = t;
  };
  const remove = () => {
    const pos = typeof getPos === "function" ? getPos() : undefined;
    if (typeof pos !== "number") return;
    editor.chain().focus().deleteRange({ from: pos, to: pos + node.nodeSize }).run();
  };
  return (
    <NodeViewWrapper className="nodra-free my-3" data-free-id={id} contentEditable={false} onPointerUp={onUp} onDoubleClick={() => !editable && full()}>
      <div className={"overflow-hidden rounded-lg border " + (editable ? "border-accent/60 shadow-[0_0_0_3px_var(--color-accent-soft)]" : "border-line")}>
        <FreeSurface id={id} doc={doc} onChange={onChange} editable={editable} />
      </div>
      <div className="mt-1.5 flex gap-1.5">
        <button type="button" data-testid="free-full-open" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-xs text-muted hover:bg-surface2 hover:text-text [@media(pointer:coarse)]:h-10" onClick={full}>
          <Maximize2 size={14} /> Vollbild
        </button>
        {!editable && (
          <>
          <button type="button" data-testid="free-edit" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-xs text-muted hover:bg-surface2 hover:text-text [@media(pointer:coarse)]:h-10" onClick={() => useUi.setState({ mode: "freihand", ribbonOpen: true })}>
            <PenLine size={14} /> Zeichnen
          </button>
          <button type="button" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-xs text-muted hover:bg-surface2 hover:text-danger [@media(pointer:coarse)]:h-10" onClick={remove}>
            <Trash2 size={14} /> Entfernen
          </button>
          </>
        )}
      </div>
    </NodeViewWrapper>
  );
}

export const FreehandNode = Node.create({
  name: "freehand",
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,
  addAttributes() {
    return {
      id: { default: null, parseHTML: (el: HTMLElement) => el.getAttribute("data-id"), renderHTML: (a: Record<string, unknown>) => ({ "data-id": a.id }) },
      data: { default: "", parseHTML: (el: HTMLElement) => el.getAttribute("data-free") ?? "", renderHTML: (a: Record<string, unknown>) => ({ "data-free": a.data }) },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-free]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", HTMLAttributes];
  },
  addNodeView() {
    return ReactNodeViewRenderer(FreeBlockView, {
      stopEvent: ({ event }) => event.type.startsWith("pointer") || event.type.startsWith("mouse") || event.type.startsWith("touch") || event.type === "click",
      ignoreMutation: () => true,
    });
  },
});

export function insertFreehand(editor: Editor) {
  editor.chain().focus().insertContent({ type: "freehand", attrs: { id: eid(), data: JSON.stringify(newFree()) } }).run();
  useUi.setState({ mode: "freihand", ribbonOpen: true });
}
