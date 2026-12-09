import { gcAttachments } from "@/lib/attachments";
import { db, type Folder, type Page, type PageKind, type Workspace } from "@/lib/db";

const uid = () => crypto.randomUUID();
const now = () => Date.now();

export async function ensureSeed() {
  await db.transaction("rw", db.workspaces, db.pages, db.meta, async () => {
    if ((await db.workspaces.count()) > 0) return;
    const t = now();
    const ws: Workspace = { id: uid(), name: "Mein Workspace", order: 1, created_at: t, updated_at: t, deleted_at: null };
    const page: Page = {
      id: uid(),
      workspace_id: ws.id,
      title: "Beispiel: Verbindungen im Möbelbau",
      kind: "text",
      favorite: true,
      order: 1,
      seed: "welcome",
      created_at: t,
      updated_at: t,
      deleted_at: null,
    };
    await db.workspaces.add(ws);
    await db.pages.add(page);
    await db.meta.put({ key: "activeWorkspace", value: ws.id });
  });
}

export async function setActiveWorkspace(id: string) {
  await db.meta.put({ key: "activeWorkspace", value: id });
}

export async function createWorkspace(name: string) {
  const t = now();
  const last = await db.workspaces.orderBy("order").last();
  const ws: Workspace = {
    id: uid(),
    name: name.trim() || "Neuer Workspace",
    order: (last?.order ?? 0) + 1,
    created_at: t,
    updated_at: t,
    deleted_at: null,
  };
  await db.workspaces.add(ws);
  await setActiveWorkspace(ws.id);
  return ws;
}

async function nextOrder(workspaceId: string) {
  const list = await db.pages.where("workspace_id").equals(workspaceId).toArray();
  return list.reduce((m, p) => Math.max(m, p.order), 0) + 1;
}

export async function createPage(workspaceId: string, title = "Neue Seite", kind: PageKind = "text", folderId: string | null = null) {
  const t = now();
  const page: Page = {
    id: uid(),
    workspace_id: workspaceId,
    title,
    kind,
    favorite: false,
    order: await nextOrder(workspaceId),
    folder_id: folderId,
    created_at: t,
    updated_at: t,
    deleted_at: null,
  };
  await db.pages.add(page);
  return page;
}

export async function renamePage(id: string, title: string) {
  await db.pages.update(id, { title: title.trim() || "Ohne Titel", updated_at: now() });
}

export async function toggleFavorite(id: string) {
  const p = await db.pages.get(id);
  if (p) await db.pages.update(id, { favorite: !p.favorite, updated_at: now() });
}

export async function duplicatePage(id: string) {
  const p = await db.pages.get(id);
  if (!p) return;
  const t = now();
  const copy: Page = { ...p, id: uid(), title: `${p.title} (Kopie)`, favorite: false, order: p.order + 0.5, created_at: t, updated_at: t };
  await db.pages.add(copy);
  const doc = await db.docs.get(p.id);
  if (doc) await db.docs.put({ ...doc, page_id: copy.id, update: doc.update.slice(), updated_at: t });
  await renumber(p.workspace_id);
  return copy;
}

async function renumber(workspaceId: string) {
  const list = (await db.pages.where("workspace_id").equals(workspaceId).toArray())
    .filter((p) => !p.deleted_at)
    .sort((a, b) => a.order - b.order);
  await db.transaction("rw", db.pages, async () => {
    for (let i = 0; i < list.length; i++) await db.pages.update(list[i]!.id, { order: i + 1 });
  });
}

export async function movePage(id: string, workspaceId: string, folderId: string | null = null) {
  await db.pages.update(id, { workspace_id: workspaceId, folder_id: folderId, order: await nextOrder(workspaceId), updated_at: now() });
}

export async function trashPage(id: string) {
  const t = now();
  await db.pages.update(id, { deleted_at: t, updated_at: t });
}

export async function restorePage(id: string) {
  const p = await db.pages.get(id);
  const folderOk = p?.folder_id ? !!(await db.folders.get(p.folder_id)) : true;
  await db.pages.update(id, { deleted_at: null, updated_at: now(), ...(folderOk ? {} : { folder_id: null }) });
}

export async function emptyTrash(workspaceId: string) {
  const ids = (await db.pages.where("workspace_id").equals(workspaceId).toArray()).filter((p) => p.deleted_at).map((p) => p.id);
  await db.transaction("rw", db.pages, db.docs, async () => {
    await db.pages.bulkDelete(ids);
    await db.docs.bulkDelete(ids);
  });
  await gcAttachments();
}

export async function reorderPages(orderedIds: string[]) {
  await db.transaction("rw", db.pages, async () => {
    for (let i = 0; i < orderedIds.length; i++) await db.pages.update(orderedIds[i]!, { order: i + 1 });
  });
}

export async function requestPersistentStorage() {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

// Workspaces

export async function renameWorkspace(id: string, name: string) {
  await db.workspaces.update(id, { name: name.trim() || "Workspace", updated_at: now() });
}

export async function reorderWorkspaces(ids: string[]) {
  await db.transaction("rw", db.workspaces, async () => {
    for (let i = 0; i < ids.length; i++) await db.workspaces.update(ids[i]!, { order: i + 1 });
  });
}

export async function deleteWorkspace(id: string) {
  const rest = (await db.workspaces.toArray()).filter((w) => w.id !== id && !w.deleted_at);
  if (!rest.length) return false;
  const pageIds = (await db.pages.where("workspace_id").equals(id).toArray()).map((p) => p.id);
  await db.transaction("rw", [db.workspaces, db.pages, db.docs, db.folders, db.meta], async () => {
    await db.pages.bulkDelete(pageIds);
    await db.docs.bulkDelete(pageIds);
    await db.folders.where("workspace_id").equals(id).delete();
    await db.workspaces.delete(id);
    const act = await db.meta.get("activeWorkspace");
    if (act?.value === id) await db.meta.put({ key: "activeWorkspace", value: rest.sort((a, b) => a.order - b.order)[0]!.id });
  });
  await gcAttachments();
  return true;
}

// Ordner

export async function createFolder(workspaceId: string, parentId: string | null, name: string) {
  const t = now();
  const f: Folder = { id: uid(), workspace_id: workspaceId, parent_id: parentId, name: name.trim() || "Neuer Ordner", created_at: t, updated_at: t, deleted_at: null };
  await db.folders.add(f);
  return f;
}

export async function renameFolder(id: string, name: string) {
  await db.folders.update(id, { name: name.trim() || "Ordner", updated_at: now() });
}

export async function folderTree(workspaceId: string) {
  return (await db.folders.where("workspace_id").equals(workspaceId).toArray()).filter((f) => !f.deleted_at);
}

export function descendants(all: Folder[], id: string): string[] {
  const out: string[] = [];
  const walk = (pid: string) => {
    for (const f of all) if (f.parent_id === pid) {
      out.push(f.id);
      walk(f.id);
    }
  };
  walk(id);
  return out;
}

export async function moveFolder(id: string, parentId: string | null, workspaceId?: string) {
  const f = await db.folders.get(id);
  if (!f) return;
  const all = await folderTree(f.workspace_id);
  if (parentId === id || (parentId && descendants(all, id).includes(parentId))) return;
  const t = now();
  if (workspaceId && workspaceId !== f.workspace_id) {
    const ids = [id, ...descendants(all, id)];
    await db.transaction("rw", db.folders, db.pages, async () => {
      for (const fid of ids) await db.folders.update(fid, { workspace_id: workspaceId, updated_at: t });
      await db.folders.update(id, { parent_id: parentId });
      await db.pages.where("workspace_id").equals(f.workspace_id).filter((p) => !!p.folder_id && ids.includes(p.folder_id)).modify({ workspace_id: workspaceId });
    });
    return;
  }
  await db.folders.update(id, { parent_id: parentId, updated_at: t });
}

// Ordner samt Inhalt: Seiten wandern in den Papierkorb, Ordner verschwinden
export async function deleteFolder(id: string) {
  const f = await db.folders.get(id);
  if (!f) return;
  const ids = [id, ...descendants(await folderTree(f.workspace_id), id)];
  const t = now();
  await db.transaction("rw", db.folders, db.pages, async () => {
    await db.pages.where("workspace_id").equals(f.workspace_id).filter((p) => !!p.folder_id && ids.includes(p.folder_id) && !p.deleted_at).modify({ deleted_at: t, updated_at: t, folder_id: null });
    await db.folders.bulkDelete(ids);
  });
}

export async function movePageToFolder(id: string, folderId: string | null, beforeId?: string) {
  const p = await db.pages.get(id);
  if (!p) return;
  const sibs = (await db.pages.where("workspace_id").equals(p.workspace_id).toArray())
    .filter((x) => !x.deleted_at && x.id !== id && (x.folder_id ?? null) === folderId)
    .sort((a, b) => a.order - b.order);
  const i = beforeId ? sibs.findIndex((x) => x.id === beforeId) : -1;
  const order = i < 0 ? (sibs[sibs.length - 1]?.order ?? 0) + 1 : i === 0 ? sibs[0]!.order - 1 : (sibs[i - 1]!.order + sibs[i]!.order) / 2;
  await db.pages.update(id, { folder_id: folderId, order, updated_at: now() });
}

// Tags und Archiv

export const normTag = (t: string) => t.trim().replace(/^#+/, "").replace(/\s+/g, "-").slice(0, 40);

export async function addTag(id: string, tag: string) {
  const t = normTag(tag);
  const p = await db.pages.get(id);
  if (!t || !p) return;
  const tags = p.tags ?? [];
  if (tags.some((x) => x.toLowerCase() === t.toLowerCase())) return;
  await db.pages.update(id, { tags: [...tags, t] });
}

export async function removeTag(id: string, tag: string) {
  const p = await db.pages.get(id);
  if (p) await db.pages.update(id, { tags: (p.tags ?? []).filter((x) => x !== tag) });
}

export async function archivePage(id: string, on: boolean) {
  await db.pages.update(id, { archived_at: on ? now() : null, updated_at: now() });
}
