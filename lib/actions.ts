import { gcAttachments } from "@/lib/attachments";
import { db, type Page, type PageKind, type Workspace } from "@/lib/db";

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

export async function createPage(workspaceId: string, title = "Neue Seite", kind: PageKind = "text") {
  const t = now();
  const page: Page = {
    id: uid(),
    workspace_id: workspaceId,
    title,
    kind,
    favorite: false,
    order: await nextOrder(workspaceId),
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

export async function movePage(id: string, workspaceId: string) {
  await db.pages.update(id, { workspace_id: workspaceId, order: await nextOrder(workspaceId), updated_at: now() });
}

export async function trashPage(id: string) {
  const t = now();
  await db.pages.update(id, { deleted_at: t, updated_at: t });
}

export async function restorePage(id: string) {
  await db.pages.update(id, { deleted_at: null, updated_at: now() });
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
