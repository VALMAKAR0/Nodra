import type { Folder } from "@/lib/db";

/** Ordner: eigene Reihenfolge zuerst, sonst nach Name */
export const folderCmp = (a: Folder, b: Folder) =>
  (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER) || a.name.localeCompare(b.name, "de", { numeric: true });
