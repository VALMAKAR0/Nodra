import { createFolder, deleteFolder, folderTree, placeFolder } from "@/lib/actions";
import { db, type Folder } from "@/lib/db";

// Bereiche sind Ordner auf der obersten Ebene mit `area`. So laufen Sync, Papierkorb, Verschieben und Sicherung
// unverändert weiter, und ältere Versionen zeigen Bereiche einfach als Ordner.

export const AREA_COLORS = ["#7c8799", "#4f7cff", "#139e8b", "#3f9e5a", "#c4861c", "#d5574f", "#b455c4", "#8466e8"] as const;

export const isArea = (f: Folder) => !!f.area && !f.parent_id;

export const areaColor = (f: Folder) => f.color || AREA_COLORS[0];

export async function createArea(workspaceId: string, name: string, color: string) {
  const f = await createFolder(workspaceId, null, name.trim() || "Neuer Bereich");
  await db.folders.update(f.id, { area: true, color, updated_at: Date.now() });
  return { ...f, area: true, color } as Folder;
}

export async function editArea(id: string, name: string, color: string) {
  await db.folders.update(id, { name: name.trim() || "Bereich", color, updated_at: Date.now() });
}

/** Ordner der obersten Ebene zum Bereich machen (Unterordner werden seine Ordner) */
export async function folderToArea(id: string, color: string) {
  const f = await db.folders.get(id);
  if (!f) return;
  await db.folders.update(id, { area: true, color, parent_id: null, updated_at: Date.now() });
}

/** Mehrere Ordner in einen Bereich legen (ans Ende, in der gegebenen Reihenfolge) */
export async function putInArea(folderIds: string[], areaId: string) {
  for (const id of folderIds) await placeFolder(id, areaId);
}

/**
 * Bereich auflösen. Ohne `withContent` bleiben Ordner und Seiten erhalten und rücken eine Ebene nach oben;
 * mit `withContent` wandert alles in den Papierkorb.
 */
export async function removeArea(id: string, withContent: boolean) {
  const f = await db.folders.get(id);
  if (!f) return;
  if (withContent) return deleteFolder(id);
  const all = await folderTree(f.workspace_id);
  const t = Date.now();
  await db.transaction("rw", db.folders, db.pages, async () => {
    for (const c of all.filter((x) => x.parent_id === id)) await db.folders.update(c.id, { parent_id: null, updated_at: t });
    await db.pages.where("workspace_id").equals(f.workspace_id).filter((p) => p.folder_id === id).modify({ folder_id: null, updated_at: t });
    await db.folders.update(id, { deleted_at: t, updated_at: t });
  });
}
