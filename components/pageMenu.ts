import { useCallback } from "react";
import { Archive, ArchiveRestore, Columns2, Copy, Download, FileText, FolderInput, History, Pencil, StickyNote, Star, StarOff, Trash2 } from "lucide-react";
import type { MenuItem } from "@/components/ui/Menu";
import type { Page, PageKind } from "@/lib/db";
import { archivePage, duplicatePage, setNote, toggleFavorite } from "@/lib/actions";
import { useWide } from "@/lib/wide";
import { trashPagesWithUndo } from "@/lib/removal";
import { useUi } from "@/store/ui";

export function usePageMenu() {
  const setDialog = useUi((s) => s.setDialog);
  const setPanel = useUi((s) => s.setPanel);
  const paper = useUi((s) => s.paper);
  const setPaper = useUi((s) => s.setPaper);
  const wide = useWide();
  const setSplit = useUi((s) => s.setSplit);

  return useCallback(
    (page: Page, variant: "list" | "editor" = "list"): MenuItem[] => [
      { label: "Umbenennen", icon: Pencil, onSelect: () => setDialog("rename", page.id) },
      { label: "Duplizieren", icon: Copy, onSelect: () => void duplicatePage(page.id) },
      {
        label: page.favorite ? "Aus Favoriten entfernen" : "Zu Favoriten",
        icon: page.favorite ? StarOff : Star,
        onSelect: () => void toggleFavorite(page.id),
      },
      { label: "Verschieben", icon: FolderInput, onSelect: () => setDialog("move", page.id) },
      ...(page.kind === "text" && !page.daily
        ? [page.note ? { label: "Zur normalen Seite machen", icon: FileText, onSelect: () => void setNote(page.id, false) } : { label: "Als Notiz markieren", icon: StickyNote, onSelect: () => void setNote(page.id, true) }]
        : []),
      ...(wide && !(useUi.getState().view === "editor" && useUi.getState().pageId === page.id)
        ? [{ label: "Daneben öffnen", icon: Columns2, onSelect: () => setSplit(page.id) } as MenuItem]
        : []),
      { label: "Exportieren", icon: Download, onSelect: () => setDialog("export", page.id) },
      ...(variant === "editor"
        ? ([
            { label: "Verlauf", icon: History, onSelect: () => setPanel("history") },
            ...(page.kind === "text" ? [{ label: paper ? "Weißes Blatt aus" : "Weißes Blatt an", icon: FileText, onSelect: () => setPaper(!paper) }] : []),
          ] satisfies MenuItem[])
        : []),
      page.archived_at
        ? { label: "Aus dem Archiv holen", icon: ArchiveRestore, onSelect: () => void archivePage(page.id, false) }
        : {
            label: "Archivieren",
            icon: Archive,
            onSelect: () => {
              void archivePage(page.id, true);
              const st = useUi.getState();
              if (st.view === "editor" && st.pageId === page.id) st.setView("archive");
            },
          },
      { divider: true },
      { label: "Löschen", icon: Trash2, onSelect: () => void trashPagesWithUndo([page.id]), danger: true },
    ],
    [setDialog, setPanel, paper, setPaper, wide, setSplit],
  );
}

export const kindLabel: Record<PageKind, string> = {
  text: "Seite",
  freehand: "Freihand",
  drawing: "Zeichnung",
  mindmap: "Mindmap",
  report: "Berichtsheft",
};

export const thumbKind = (page: Page) => (page.preview || page.seed ? page.kind : ("empty" as const));
