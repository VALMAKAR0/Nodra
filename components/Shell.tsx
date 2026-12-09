"use client";

import { useEffect } from "react";
import { useUi } from "@/store/ui";
import { Sidebar } from "@/components/Sidebar";
import { Topbar } from "@/components/Topbar";
import { Library } from "@/components/Library";
import { EditorView } from "@/components/editor/EditorView";
import { SearchView } from "@/components/views/SearchView";
import { TrashView, ArchiveView } from "@/components/views/TrashArchive";
import { SidePanel } from "@/components/panels/SidePanel";
import { CommandPalette } from "@/components/dialogs/CommandPalette";
import { SettingsDialog } from "@/components/dialogs/SettingsDialog";
import { ExportDialog, ImportDialog, ShareDialog } from "@/components/dialogs/ExportImportShare";
import { FeaturePopoverHost } from "@/components/ui/FeaturePopoverHost";
import { LinkDialog } from "@/components/dialogs/LinkDialog";
import { FormulaDialog } from "@/components/dialogs/FormulaDialog";
import { ImageEditor } from "@/components/dialogs/ImageEditor";
import { DrawingOverlay } from "@/components/draw/DrawingOverlay";
import { EmptyTrashDialog, FolderDialog, MoveDialog, NewWorkspaceDialog, RenameDialog, WorkspaceDialog } from "@/components/dialogs/PageDialogs";
import { ensureSeed, requestPersistentStorage } from "@/lib/actions";
import { useWorkspaces } from "@/lib/hooks";
import { usePwaSetup } from "@/lib/pwa";
import { setupInsets } from "@/lib/insets";
import { useUpdate } from "@/lib/update";
import { usePageIndexSync } from "@/lib/pageIndex";
import { backfillIndex } from "@/lib/indexer";
import { UpdateBanner, UpdateDialog } from "@/components/UpdateUi";

export function Shell() {
  const { view, dialog, theme, setTheme, setDialog, setSidebarCollapsed, setSpellcheck } = useUi();
  const { active } = useWorkspaces();
  usePwaSetup();
  usePageIndexSync();

  useEffect(() => {
    const done = () => {
      const el = document.getElementById("nodra-splash");
      if (!el) return;
      const wait = Math.max(0, 1050 - performance.now());
      setTimeout(() => el.classList.add("is-done"), wait);
    };
    void ensureSeed()
      .then((seeded) => {
        if (seeded) useUi.getState().openPage(seeded.start, "text");
      })
      .catch(() => {})
      .then(done)
      .then(requestPersistentStorage)
      .then(() => backfillIndex())
      .catch(() => {});
    const safety = setTimeout(done, 4000);
    return () => clearTimeout(safety);
  }, []);

  useEffect(() => setupInsets(), []);

  useEffect(() => {
    const t = setTimeout(() => void useUpdate.getState().check(), 1500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("nodra-theme");
      if (saved === "light" || saved === "dark" || saved === "system") setTheme(saved);
      if (localStorage.getItem("nodra-sidebar") === "collapsed") setSidebarCollapsed(true);
      if (localStorage.getItem("nodra-spell") === "off") setSpellcheck(false);
      if (localStorage.getItem("nodra-paper") === "on") useUi.getState().setPaper(true);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () =>
      document.documentElement.classList.toggle("dark", theme === "dark" || (theme === "system" && mq.matches));
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setDialog(useUi.getState().dialog === "palette" ? null : "palette");
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        const st = useUi.getState();
        st.setSidebarCollapsed(!st.sidebarCollapsed);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setDialog]);

  return (
    <div className="flex h-dvh overflow-hidden bg-surface pt-[var(--top-gap)]">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <UpdateBanner />
        <Topbar />
        <div className="flex min-h-0 flex-1">
          <main className="min-w-0 flex-1">
            {!active && <div className="h-full" aria-busy="true" />}
            {active && view === "library" && <Library />}
            {active && view === "editor" && <EditorView />}
            {active && view === "search" && <SearchView />}
            {active && view === "trash" && <TrashView />}
            {active && view === "archive" && <ArchiveView />}
          </main>
          <SidePanel />
        </div>
      </div>

      {dialog === "palette" && <CommandPalette />}
      {dialog === "settings" && <SettingsDialog />}
      {dialog === "update" && <UpdateDialog />}
      {dialog === "export" && <ExportDialog />}
      {dialog === "import" && <ImportDialog />}
      {dialog === "share" && <ShareDialog />}
      {dialog === "rename" && <RenameDialog />}
      {dialog === "link" && <LinkDialog />}
      {dialog === "formula" && <FormulaDialog />}
      {dialog === "imageEdit" && <ImageEditor />}
      <DrawingOverlay />
      {dialog === "move" && <MoveDialog />}
      {dialog === "newWorkspace" && <NewWorkspaceDialog />}
      {dialog === "workspace" && <WorkspaceDialog />}
      {dialog === "folder" && <FolderDialog />}
      {dialog === "emptyTrash" && <EmptyTrashDialog />}
      <FeaturePopoverHost />
    </div>
  );
}
