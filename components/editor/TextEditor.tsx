"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type * as Y from "yjs";
import { EditorContent, useEditor } from "@tiptap/react";
import Collaboration from "@tiptap/extension-collaboration";
import Placeholder from "@tiptap/extension-placeholder";
import CharacterCount from "@tiptap/extension-character-count";
import type { Page } from "@/lib/db";
import { loadDoc, saveDoc, stashDoc } from "@/lib/docStore";
import { insertFiles } from "@/lib/insertFiles";
import { mindText, parseMind } from "@/lib/mind/types";
import { PageLinkSuggest, hashtagsOf, linksOf } from "@/components/editor/links";
import { tasksFromY } from "@/lib/tasks";
import { TableView } from "@/components/editor/tableExtras";
import { contentExtensions } from "@/components/editor/contentExtensions";
import { BlockHandle } from "@/components/editor/BlockHandle";
import { SlashMenu } from "@/components/editor/SlashMenu";
import { SlashCommand } from "@/components/editor/slash";
import { BesideClick } from "@/components/editor/beside";
import { CustomKeys, FindInPage, HeadingFold, MarkerShortcuts, TaskDue } from "@/components/editor/textExtras";
import { useFree, useFreeKeys } from "@/components/free/store";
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
    onCreate: ({ editor: ed }) => {
      // neue Notiz: gleich losschreiben
      if (!useUi.getState().focusBody) return;
      useUi.setState({ focusBody: false });
      setTimeout(() => !ed.isDestroyed && ed.commands.focus("end"), 60);
    },
    extensions: [
      ...contentExtensions(),
      SlashCommand,
      BesideClick,
      FindInPage,
      HeadingFold,
      TaskDue,
      TableView,
      MarkerShortcuts,
      CustomKeys,
      PageLinkSuggest.configure({ pageId: page.id }),
      Placeholder.configure({
        placeholder: ({ node }) => (node.type.name === "detailsSummary" ? "Titel des Toggles" : "Schreib etwas oder tippe / für Blöcke …"),
      }),
      CharacterCount,
      Collaboration.configure({ document: ydoc }),
    ],
    editorProps: {
      // beim Tippen früh nachscrollen, damit die Zeile nicht an der unteren Kante klebt oder hinter der Tastatur landet
      scrollThreshold: { top: 90, bottom: 150, left: 0, right: 0 },
      scrollMargin: { top: 90, bottom: 150, left: 0, right: 0 },
      attributes: { class: "nodra-prose", lang: "de", autocapitalize: "sentences", "aria-label": "Seiteninhalt" },
      handlePaste: (view, event) => {
        // eigenes Bild aus der Zwischenablage (mit Verweis und Ausgefülltem): normal einfügen, so bleibt alles bearbeitbar
        if ((event.clipboardData?.getData("text/html") ?? "").includes("data-att=")) return false;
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
    await saveDoc(page.id, ydoc, text, ed ? { text: full.slice(0, 50000), links: linksOf(ed.state.doc), htags: hashtagsOf(full), tasks: tasksFromY(ydoc) } : undefined);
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

  // Freihand: Text ist gesperrt, damit Stift und Finger malen statt schreiben
  const mode = useUi((s) => s.mode);
  useFreeKeys(mode === "freihand");
  // Esc beendet Freihand und geht zurück zum Schreiben
  useEffect(() => {
    if (mode !== "freihand") return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector('[role="dialog"]')) return;
      const api = useFree.getState().api;
      if (api?.hasSel) return api.clearSel();
      useUi.setState({ mode: "schreiben" });
      setTimeout(() => editor && !editor.isDestroyed && editor.commands.focus(undefined, { scrollIntoView: false }), 0);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [mode, editor]);
  // Strg+Z / Strg+Y auch, wenn der Text gerade keinen Fokus hat
  useEffect(() => {
    if (!editor || mode === "freihand") return;
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.defaultPrevented) return;
      const t = e.target as HTMLElement;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t.isContentEditable) return;
      if (document.querySelector('[role="dialog"]') || editor.isDestroyed) return;
      if (t.closest?.("[data-mind-root], .nodra-free")) return;
      const k = e.key.toLowerCase();
      if (k === "z" || k === "y") {
        e.preventDefault();
        if (k === "y" || e.shiftKey) editor.commands.redo();
        else editor.commands.undo();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [editor, mode]);
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const free = mode === "freihand";
    if (editor.isEditable === !free) return;
    if (free) (editor.view.dom as HTMLElement).blur();
    editor.setEditable(!free, false);
  }, [editor, mode]);

  // Beim Ziehen von Dateien über das Fenster zeigt eine Fläche, wo sie landen
  const [dropping, setDropping] = useState(false);
  useEffect(() => {
    let depth = 0;
    const has = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes("Files");
    const on = (e: DragEvent) => {
      if (!has(e)) return;
      depth++;
      setDropping(true);
    };
    const off = (e: DragEvent) => {
      if (!has(e)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) setDropping(false);
    };
    const end = () => {
      depth = 0;
      setDropping(false);
    };
    window.addEventListener("dragenter", on);
    window.addEventListener("dragleave", off);
    window.addEventListener("drop", end);
    window.addEventListener("dragend", end);
    return () => {
      window.removeEventListener("dragenter", on);
      window.removeEventListener("dragleave", off);
      window.removeEventListener("drop", end);
      window.removeEventListener("dragend", end);
    };
  }, []);

  return (
    <div ref={wrap} className="relative pl-7 sm:pl-0">
      {dropping && (
        <div aria-hidden="true" data-testid="drop-zone" className="pointer-events-none absolute -inset-2 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-accent bg-accent-soft/60 text-sm font-medium text-accent">
          Hier ablegen: Bilder und Dateien landen im Text
        </div>
      )}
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
