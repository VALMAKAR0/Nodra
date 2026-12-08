import { Archive, Copy, FolderInput, Pencil, Star, Trash2 } from "lucide-react";
import type { MenuItem } from "@/components/ui/Menu";

export const pageMenuItems: MenuItem[] = [
  { label: "Umbenennen", icon: Pencil, feature: "pageRename" },
  { label: "Duplizieren", icon: Copy, feature: "pageDuplicate" },
  { label: "Zu Favoriten", icon: Star, feature: "pageFavorite" },
  { label: "Verschieben", icon: FolderInput, feature: "pageMove" },
  { label: "Archivieren", icon: Archive, feature: "pageArchive" },
  { divider: true },
  { label: "Löschen", icon: Trash2, feature: "pageDelete", danger: true },
];

export const kindLabel = {
  text: "Seite",
  freehand: "Freihand",
  drawing: "Zeichnung",
  mindmap: "Mindmap",
  empty: "Seite",
} as const;
