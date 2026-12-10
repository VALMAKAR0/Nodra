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
import { Details, DetailsContent, DetailsSummary } from "@tiptap/extension-details";
import Placeholder from "@tiptap/extension-placeholder";
import CharacterCount from "@tiptap/extension-character-count";
import type { Page } from "@/lib/db";
import { loadDoc, saveDoc, stashDoc } from "@/lib/docStore";
import { insertFiles } from "@/lib/insertFiles";
import { AttachedImage, Callout, FileAttachment, mathExtensions } from "@/components/editor/extensions";
import { DrawingNode } from "@/components/editor/drawingNode";
import { FreehandNode } from "@/components/editor/freehandNode";
import { MindmapNode } from "@/components/editor/mindmapNode";
import { mindText, parseMind } from "@/lib/mind/types";
import { Hashtags, PageLink, PageLinkSuggest, hashtagsOf, linksOf } from "@/components/editor/links";
import { BlockHandle } from "@/components/editor/BlockHandle";
import { SlashMenu } from "@/components/editor/SlashMenu";
import { SlashCommand } from "@/components/editor/slash";
import { welcomeDoc } from "@/lib/welcome";
import type { JSONContent } from "@tiptap/react";
import { useEditorStore } from "@/store/editor";
import { useUi } from "@/store/ui";

function Inner({ page, ydoc, hasStored }: { page: Page; ydoc: Y.Doc; hasStored: boolean }) {
  const seedDoc = useRef(page.seedDoc);
  const spellcheck = useUi((s) => s.spellcheck);
  const setEditor = useEditorStore((s) => s.setEditor);
  const setWords = useEditorStore((s) => s.setWords);
  const setSaving = useEditorStore((s) => s.setSaving);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const since = useRef(0);
  const editorRef = useRef<ReturnType<typeof useEditor>>(null);
  const wrap = useRef<HTMLDivElement>(null);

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
      AttachedImage,
      FileAttachment,
      Callout,
      Details.configure({ persist: true }),
      DetailsSummary,
      DetailsContent,
      ...mathExtensions,
      SlashCommand,
      DrawingNode,
      FreehandNode,
      MindmapNode,
      PageLink,
      PageLinkSuggest.configure({ pageId: page.id }),
      Hashtags,
      Placeholder.configure({
        placeholder: ({ node }) => (node.type.name === "detailsSummary" ? "Titel des Toggles" : "Schreib etwas …"),
      }),
      CharacterCount,
      Collaboration.configure({ document: ydoc }),
    ],
    editorProps: {
      attributes: { class: "nodra-prose", lang: "de", autocapitalize: "sentences", "aria-label": "Seiteninhalt" },
      handlePaste: (view, event) => {
        const files = [...(event.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
        if (!files.length || !editorRef.current) return false;
        void insertFiles(editorRef.current, files, "image");
        return true;
      },
      handleDrop: (view, event) => {
        const files = [...(event.dataTransfer?.files ?? [])];
        if (!files.length || !editorRef.current) return false;
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        const images = files.filter((f) => f.type.startsWith("image/"));
        const others = files.filter((f) => !f.type.startsWith("image/"));
        if (images.length) void insertFiles(editorRef.current, images, "image", pos);
        if (others.length) void insertFiles(editorRef.current, others, "file", images.length ? undefined : pos);
        return true;
      },
    },
  });
  editorRef.current = editor;

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    const ed = editorRef.current;
    let full = (ed?.getText({ blockSeparator: "\n" }) ?? "").replace(/[ \t]+/g, " ").trim();
    // Mindmap-Knoten sind durchsuchbar
    ed?.state.doc.descendants((n) => {
      if (n.type.name === "mindmap") full += "\n" + mindText(parseMind(n.attrs.data as string));
      return true;
    });
    let text = full.replace(/\s+/g, " ").slice(0, 200);
    if (!text && ed) {
      let found = "";
      ed.state.doc.descendants((n) => {
        if (found) return false;
        if (n.type.name === "image") found = "Bild";
        else if (n.type.name === "fileAttachment") found = String(n.attrs.name);
        else if (n.type.name === "drawing") found = "Zeichnung";
        else if (n.type.name === "freehand") found = "Freihand";
        else if (n.type.name === "blockMath" || n.type.name === "inlineMath") found = String(n.attrs.latex);
        return true;
      });
      text = found;
    }
    await saveDoc(page.id, ydoc, text, ed ? { text: full.slice(0, 50000), links: linksOf(ed.state.doc), htags: hashtagsOf(full) } : undefined);
    if (!dirty.current) setSaving(false);
  }, [page.id, ydoc, setSaving]);

  useEffect(() => {
    if (!editor) return;
    setEditor(editor);
    setWords(editor.storage.characterCount.words());
    if (!hasStored && editor.isEmpty) {
      if (seedDoc.current) editor.commands.setContent(seedDoc.current as JSONContent);
      else if (page.seed === "welcome") editor.commands.setContent(welcomeDoc);
    }

    const onYUpdate = (_u: Uint8Array, origin: unknown) => {
      if (origin === "load") return;
      const now = Date.now();
      if (!dirty.current) since.current = now;
      dirty.current = true;
      setSaving(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), Math.max(0, Math.min(500, since.current + 3000 - now)));
    };
    const onEditorUpdate = () => setWords(editor.storage.characterCount.words());
    const initial = setTimeout(onEditorUpdate, 50);
    ydoc.on("update", onYUpdate);
    editor.on("update", onEditorUpdate);
    const onHide = () => {
      if (dirty.current) stashDoc(page.id, ydoc);
      void flush();
    };
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onHide);

    return () => {
      clearTimeout(initial);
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

  return (
    <div ref={wrap} className="relative pl-9 sm:pl-0">
      <EditorContent editor={editor} />
      {editor && <BlockHandle editor={editor} wrap={wrap} />}
      <SlashMenu />
    </div>
  );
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
