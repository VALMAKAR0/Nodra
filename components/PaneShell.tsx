"use client";

import { useEffect, useState } from "react";
import { useUi } from "@/store/ui";
import { db } from "@/lib/db";
import { EditorView } from "@/components/editor/EditorView";
import { FeaturePopoverHost } from "@/components/ui/FeaturePopoverHost";
import { LinkDialog } from "@/components/dialogs/LinkDialog";
import { FormulaDialog } from "@/components/dialogs/FormulaDialog";
import { ImageEditor } from "@/components/dialogs/ImageEditor";
import { DrawingOverlay } from "@/components/draw/DrawingOverlay";
import { ChoiceHost } from "@/components/editor/ChoiceHost";
import { BusyHost } from "@/components/BusyHost";
import { ExportDialog, ShareDialog } from "@/components/dialogs/ExportImportShare";
import { FolderDialog, MoveDialog, RenameDialog } from "@/components/dialogs/PageDialogs";
import { TagsDialog } from "@/components/dialogs/TagsDialog";
import { setOriginPage } from "@/lib/attachments";
import { applyLook, loadLook } from "@/lib/appearance";
import { applyTypo, loadTypo } from "@/lib/typography";
import { initErrorLog } from "@/lib/errorLog";
import { setupInsets } from "@/lib/insets";
import { usePageIndexSync } from "@/lib/pageIndex";
import { useBack } from "@/lib/back";
import { useEditorStore } from "@/store/editor";

/**
 * Die zweite Seite im geteilten Bild. Sie läuft als eigenes kleines Fenster (iframe unter /pane/) mit der ganzen Editor-Technik,
 * teilt sich mit dem Hauptfenster nur die Datenbank und ruft weder Abgleich noch Update oder Ladebildschirm auf.
 */
export function PaneShell() {
  const [ready, setReady] = useState(false);
  const theme = useUi((s) => s.theme);
  const dialog = useUi((s) => s.dialog);
  usePageIndexSync();

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id");
    try {
      const saved = localStorage.getItem("nodra-theme");
      if (saved === "light" || saved === "dark" || saved === "system") useUi.getState().setTheme(saved);
      if (localStorage.getItem("nodra-spell") === "off") useUi.getState().setSpellcheck(false);
      if (localStorage.getItem("nodra-paper") === "on") useUi.getState().setPaper(true);
    } catch {}
    void (async () => {
      const page = id ? await db.pages.get(id) : undefined;
      if (page) {
        useUi.getState().openPage(page.id, page.kind);
        setOriginPage(page.id);
      }
      setReady(true);
    })();
  }, []);
  useEffect(() => setupInsets(), []);
  useEffect(() => applyLook(loadLook()), []);
  // Darstellung wurde im Hauptfenster geändert: hier mitziehen
  useEffect(() => {
    const on = (e: StorageEvent) => {
      if (e.key === "nodra-look") applyLook(loadLook());
      if (e.key === "nodra-theme" && (e.newValue === "light" || e.newValue === "dark" || e.newValue === "system")) useUi.getState().setTheme(e.newValue);
    };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, []);
  useEffect(() => applyTypo(loadTypo()), []);
  useEffect(() => initErrorLog(), []);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => document.documentElement.classList.toggle("dark", theme === "dark" || (theme === "system" && mq.matches));
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);
  useBack(!!dialog, () => {
    if (useUi.getState().dialog === "imageEdit") useEditorStore.getState().setImageEdit(null);
    useUi.getState().setDialog(null);
    return true;
  });

  return (
    <div className="nodra-ambient flex h-dvh flex-col overflow-clip" style={{ ["--top-gap" as string]: "0px" }} data-testid="pane-shell">
      <main className="nodra-page min-h-0 flex-1">{ready && <EditorView />}</main>
      {dialog === "export" && <ExportDialog />}
      {dialog === "share" && <ShareDialog />}
      {dialog === "rename" && <RenameDialog />}
      {dialog === "link" && <LinkDialog />}
      {dialog === "formula" && <FormulaDialog />}
      {dialog === "imageEdit" && <ImageEditor />}
      {dialog === "move" && <MoveDialog />}
      {dialog === "folder" && <FolderDialog />}
      {dialog === "tags" && <TagsDialog />}
      <DrawingOverlay />
      <FeaturePopoverHost />
      <ChoiceHost />
      <BusyHost />
    </div>
  );
}
