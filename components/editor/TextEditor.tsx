"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type * as Y from "yjs";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Collaboration from "@tiptap/extension-collaboration";
import Highlight from "@tiptap/extension-highlight";
import { Color, TextStyle } from "@tiptap/extension-text-style";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import Placeholder from "@tiptap/extension-placeholder";
import CharacterCount from "@tiptap/extension-character-count";
import type { Page } from "@/lib/db";
import { loadDoc, saveDoc } from "@/lib/docStore";
import { welcomeDoc } from "@/lib/welcome";
import { useEditorStore } from "@/store/editor";
import { useUi } from "@/store/ui";

function Inner({ page, ydoc, hasStored }: { page: Page; ydoc: Y.Doc; hasStored: boolean }) {
  const spellcheck = useUi((s) => s.spellcheck);
  const setEditor = useEditorStore((s) => s.setEditor);
  const setWords = useEditorStore((s) => s.setWords);
  const setSaving = useEditorStore((s) => s.setSaving);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const editorRef = useRef<ReturnType<typeof useEditor>>(null);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        undoRedo: false,
        link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" } },
      }),
      Highlight.configure({ multicolor: true }),
      TextStyle,
      Color,
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({ placeholder: "Schreib etwas …" }),
      CharacterCount,
      Collaboration.configure({ document: ydoc }),
    ],
    editorProps: {
      attributes: { class: "nodra-prose", lang: "de", autocapitalize: "sentences", "aria-label": "Seiteninhalt" },
    },
  });
  editorRef.current = editor;

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    const text = (editorRef.current?.getText() ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
    await saveDoc(page.id, ydoc, text);
    if (!dirty.current) setSaving(false);
  }, [page.id, ydoc, setSaving]);

  useEffect(() => {
    if (!editor) return;
    setEditor(editor);
    setWords(editor.storage.characterCount.words());
    if (page.seed === "welcome" && !hasStored && editor.isEmpty) editor.commands.setContent(welcomeDoc);

    const onYUpdate = (_u: Uint8Array, origin: unknown) => {
      if (origin === "load") return;
      dirty.current = true;
      setSaving(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 500);
    };
    const onEditorUpdate = () => setWords(editor.storage.characterCount.words());
    ydoc.on("update", onYUpdate);
    editor.on("update", onEditorUpdate);
    const onHide = () => void flush();
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onHide);

    return () => {
      ydoc.off("update", onYUpdate);
      editor.off("update", onEditorUpdate);
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onHide);
      void flush();
      setEditor(null);
    };
  }, [editor, ydoc, page.seed, hasStored, flush, setEditor, setWords, setSaving]);

  useEffect(() => {
    editor?.view.dom.setAttribute("spellcheck", String(spellcheck));
  }, [editor, spellcheck]);

  return <EditorContent editor={editor} />;
}

export function TextEditor({ page }: { page: Page }) {
  const [doc, setDoc] = useState<{ ydoc: Y.Doc; hasStored: boolean } | null>(null);

  useEffect(() => {
    let alive = true;
    void loadDoc(page.id).then((d) => alive && setDoc(d));
    return () => {
      alive = false;
    };
  }, [page.id]);

  if (!doc) return <div className="min-h-64" aria-busy="true" />;
  return <Inner page={page} ydoc={doc.ydoc} hasStored={doc.hasStored} />;
}
