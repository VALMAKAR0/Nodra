import type { Folder, Page } from "@/lib/db";

/** Ordner: eigene Reihenfolge zuerst, sonst nach Name */
export const folderCmp = (a: Folder, b: Folder) =>
  (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER) || a.name.localeCompare(b.name, "de", { numeric: true });

export type TreeSort = "own" | "name" | "updated" | "created" | "kind";

export const TREE_SORTS: [TreeSort, string][] = [
  ["own", "Eigene Reihenfolge"],
  ["name", "Name A–Z"],
  ["updated", "Zuletzt geändert"],
  ["created", "Neueste zuerst"],
  ["kind", "Nach Art"],
];

const KIND_ORDER = { text: 0, drawing: 1, freehand: 2, mindmap: 3, report: 4 } as const;

export function sortTreePages(list: Page[], s: TreeSort) {
  const l = [...list];
  if (s === "own") l.sort((a, b) => a.order - b.order);
  if (s === "name") l.sort((a, b) => a.title.localeCompare(b.title, "de", { numeric: true }));
  if (s === "updated") l.sort((a, b) => b.updated_at - a.updated_at);
  if (s === "created") l.sort((a, b) => b.created_at - a.created_at);
  if (s === "kind") l.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.title.localeCompare(b.title, "de", { numeric: true }));
  return l;
}

export function sortTreeFolders(list: Folder[], s: TreeSort) {
  const l = [...list];
  if (s === "own") l.sort(folderCmp);
  else if (s === "updated") l.sort((a, b) => b.updated_at - a.updated_at);
  else if (s === "created") l.sort((a, b) => b.created_at - a.created_at);
  else l.sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true }));
  return l;
}
