import { FilePlus2, FolderInput, FolderPlus, LayoutList, Pencil, Trash2 } from "lucide-react";
import type { MenuItem } from "@/components/ui/Menu";
import type { Folder } from "@/lib/db";
import { isArea } from "@/lib/areas";
import { newPageAndOpen } from "@/lib/uiActions";
import { useUi } from "@/store/ui";

/** Menü für Ordner und Bereiche (Seitenleiste, Startseite, Ordneransicht) */
export function useFolderMenu() {
  const setDialog = useUi((s) => s.setDialog);
  return (f: Folder, workspaceId: string): MenuItem[] => {
    const page: MenuItem = { label: "Neue Seite hier", icon: FilePlus2, onSelect: () => void newPageAndOpen(workspaceId, "text", "Neue Seite", f.id) };
    if (isArea(f))
      return [
        { label: "Vorhandene Ordner hinzufügen", icon: FolderInput, onSelect: () => setDialog("area", "add:" + f.id) },
        { label: "Neuer Ordner hier", icon: FolderPlus, onSelect: () => setDialog("folder", "new:" + f.id) },
        page,
        { label: "Name und Farbe", icon: Pencil, onSelect: () => setDialog("area", "edit:" + f.id) },
        { divider: true },
        { label: "Bereich löschen", icon: Trash2, danger: true, onSelect: () => setDialog("area", "remove:" + f.id) },
      ];
    return [
      page,
      { label: "Neuer Unterordner", icon: FolderPlus, onSelect: () => setDialog("folder", "new:" + f.id) },
      { label: "Umbenennen", icon: Pencil, onSelect: () => setDialog("folder", "rename:" + f.id) },
      { label: "Verschieben", icon: FolderInput, onSelect: () => setDialog("move", "folder:" + f.id) },
      ...(!f.parent_id ? [{ label: "Zum Bereich machen", icon: LayoutList, onSelect: () => setDialog("area", "from:" + f.id) } as MenuItem] : []),
      { divider: true },
      { label: "Ordner löschen", icon: Trash2, danger: true, onSelect: () => setDialog("folder", "delete:" + f.id) },
    ];
  };
}
