"use client";

import { useCallback, useEffect, useRef } from "react";
import { DrawingEditor } from "@/components/draw/DrawingEditor";
import { findDrawing } from "@/components/editor/drawingNode";
import { usePage } from "@/lib/hooks";
import { parseBook, type Book } from "@/lib/draw/types";
import { useEditorStore } from "@/store/editor";
import { useUi } from "@/store/ui";

export function DrawingOverlay() {
  const target = useEditorStore((s) => s.drawEdit);
  const editor = useEditorStore((s) => s.editor);
  const setDrawEdit = useEditorStore((s) => s.setDrawEdit);
  const pageId = useUi((s) => s.pageId);
  const page = usePage(pageId);
  const latest = useRef<Book | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const write = useCallback(() => {
    clearTimeout(timer.current);
    const d = latest.current;
    const t = useEditorStore.getState().drawEdit;
    const ed = useEditorStore.getState().editor;
    if (!d || !t || !ed || ed.isDestroyed) return;
    const hit = findDrawing(ed, t.pos, t.id);
    if (!hit) return;
    const json = JSON.stringify(d);
    if (hit.node.attrs.data === json) return;
    const tr = ed.state.tr.setNodeAttribute(hit.pos, "data", json).setMeta("addToHistory", false);
    ed.view.dispatch(tr);
  }, []);

  useEffect(() => {
    if (!target) return;
    latest.current = null;
    (document.activeElement as HTMLElement | null)?.blur?.();
    const flush = () => write();
    const vis = () => document.visibilityState === "hidden" && write();
    window.addEventListener("pagehide", flush, true);
    document.addEventListener("visibilitychange", vis, true);
    return () => {
      window.removeEventListener("pagehide", flush, true);
      document.removeEventListener("visibilitychange", vis, true);
      write();
    };
  }, [target, write]);

  useEffect(() => {
    if (target && !editor) setDrawEdit(null);
  }, [target, editor, setDrawEdit]);

  if (!target || !editor) return null;
  const hit = findDrawing(editor, target.pos, target.id);
  if (!hit) return null;
  const initial = parseBook(hit.node.attrs.data as string);

  const close = () => {
    write();
    setDrawEdit(null);
  };

  return (
    <div className="fixed inset-0 z-[60] h-dvh bg-surface pt-[var(--top-gap)]" role="dialog" aria-modal="false" aria-label="Zeichnung bearbeiten">
      <DrawingEditor
        key={target.id}
        initial={initial}
        title={page?.title ?? "Zeichnung"}
        onChange={(d) => {
          latest.current = d;
          write();
        }}
        onClose={close}
      />
    </div>
  );
}
