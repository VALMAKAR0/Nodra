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

export function Shell() {
  const { view, dialog, theme, setTheme, setDialog } = useUi();

  useEffect(() => {
    try {
      const saved = localStorage.getItem("nodra-theme");
      if (saved === "light" || saved === "dark" || saved === "system") setTheme(saved);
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
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setDialog]);

  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <div className="flex min-h-0 flex-1">
          <main className="min-w-0 flex-1">
            {view === "library" && <Library />}
            {view === "editor" && <EditorView />}
            {view === "search" && <SearchView />}
            {view === "trash" && <TrashView />}
            {view === "archive" && <ArchiveView />}
          </main>
          <SidePanel />
        </div>
      </div>

      {dialog === "palette" && <CommandPalette />}
      {dialog === "settings" && <SettingsDialog />}
      {dialog === "export" && <ExportDialog />}
      {dialog === "import" && <ImportDialog />}
      {dialog === "share" && <ShareDialog />}
      <FeaturePopoverHost />
    </div>
  );
}
