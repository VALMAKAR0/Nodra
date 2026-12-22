import { folderCmp } from "@/lib/order";
import { gcAttachments } from "@/lib/attachments";
import { db, type Folder, type Page, type PageKind, type Workspace } from "@/lib/db";

const uid = () => crypto.randomUUID();
const now = () => Date.now();

export async function ensureSeed() {
  let wsId: string | null = null;
  await db.transaction("rw", db.workspaces, db.meta, async () => {
    if ((await db.workspaces.count()) > 0) return;
    const t = now();
    const ws: Workspace = { id: uid(), name: "Mein Workspace", order: 1, created_at: t, updated_at: t, deleted_at: null };
    await db.workspaces.add(ws);
    await db.meta.put({ key: "activeWorkspace", value: ws.id });
    wsId = ws.id;
  });
  return wsId ? seedDemo(wsId) : null;
}

// Willkommen-Ordner mit Startseite, Lernzettel und Beispiel-Zeichnung
export async function seedDemo(workspaceId: string) {
  const { DEMO_TITLES, demoBook, linksIn, notesDoc, plainText, startDoc } = await import("@/lib/demo");
  const { hashtagsOf } = await import("@/components/editor/links");
  const Y = await import("yjs");
  const t = now();
  const ids = { start: uid(), notes: uid(), drawing: uid() };
  const folder: Folder = { id: uid(), workspace_id: workspaceId, parent_id: null, name: "Willkommen", created_at: t, updated_at: t, deleted_at: null };
  const order = await nextOrder(workspaceId);
  const textPage = (id: string, title: string, doc: ReturnType<typeof startDoc>, i: number, tags: string[], fav = false): Page => {
    const text = plainText(doc);
    return {
      id, workspace_id: workspaceId, title, kind: "text", favorite: fav, order: order + i, folder_id: folder.id, seedDoc: doc,
      preview: text.replace(/\s+/g, " ").slice(0, 200), text, links: linksIn(doc), htags: hashtagsOf(text), tags,
      created_at: t + i, updated_at: t + i, deleted_at: null,
    };
  };
  const book = demoBook();
  const ydoc = new Y.Doc();
  const el = new Y.XmlElement("drawing");
  el.setAttribute("id", uid());
  el.setAttribute("data", JSON.stringify(book));
  ydoc.getXmlFragment("default").insert(0, [el]);
  const update = Y.encodeStateAsUpdate(ydoc);
  ydoc.destroy();
  const drawing: Page = {
    id: ids.drawing, workspace_id: workspaceId, title: DEMO_TITLES.drawing, kind: "drawing", favorite: false, order: order + 2, folder_id: folder.id,
    preview: "Korpus Beistellschrank, M 1:5", text: "Korpus Beistellschrank Vorderansicht Schnitt A–A Stückliste", tags: ["Zeichnen"],
    created_at: t + 2, updated_at: t + 2, deleted_at: null,
  };
  await db.transaction("rw", db.folders, db.pages, db.docs, async () => {
    await db.folders.add(folder);
    await db.pages.bulkAdd([
      textPage(ids.start, DEMO_TITLES.start, startDoc(ids), 0, [], true),
      textPage(ids.notes, DEMO_TITLES.notes, notesDoc(ids), 1, ["Schule"]),
      drawing,
    ]);
    await db.docs.put({ page_id: ids.drawing, update, updated_at: t });
  });
  return { ...ids, folder: folder.id };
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

export async function createPage(workspaceId: string, title = "Neue Seite", kind: PageKind = "text", folderId: string | null = null, extra: Partial<Page> = {}) {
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
    ...extra,
  };
  await db.pages.add(page);
  return page;
}

export async function renamePage(id: string, title: string) {
  const p = await db.pages.get(id);
  // wer einem Notiz-Titel einen eigenen gibt, schaltet den Titel aus der ersten Zeile ab
  await db.pages.update(id, { title: title.trim() || "Ohne Titel", updated_at: now(), ...(p?.note && p.autoTitle !== false && title.trim() !== p.title ? { autoTitle: false } : {}) });
}

/** Neue Notiz: Seite mit Notiz-Icon, Titel aus der ersten Zeile */
export async function createNote(workspaceId: string, folderId: string | null = null) {
  return createPage(workspaceId, "Neue Notiz", "text", folderId, { note: true, autoTitle: true });
}

/** Seite zur Notiz machen oder zur normalen Seite zurück */
export async function setNote(id: string, note: boolean) {
  await db.pages.update(id, { note: note ? true : undefined, autoTitle: note ? false : undefined, updated_at: now() });
}

/** Titel einer Notiz aus der ersten Zeile oder selbst festlegen */
export async function setAutoTitle(id: string, on: boolean) {
  const p = await db.pages.get(id);
  if (!p) return;
  const first = (p.text ?? "").split("\n").map((l) => l.trim()).find(Boolean);
  await db.pages.update(id, { autoTitle: on, ...(on ? { title: first ? first.slice(0, 60) : "Neue Notiz" } : {}), updated_at: now() });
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
  // gelöschte Ordner auf dem Weg dorthin kommen mit zurück
  let folderOk = true;
  if (p?.folder_id) {
    const t = now();
    let f: Folder | undefined = await db.folders.get(p.folder_id);
    folderOk = !!f;
    for (let i = 0; f && i < 30; i++) {
      if (f.deleted_at) await db.folders.update(f.id, { deleted_at: null, updated_at: t });
      f = f.parent_id ? await db.folders.get(f.parent_id) : undefined;
    }
  }
  await db.pages.update(id, { deleted_at: null, updated_at: now(), ...(folderOk ? {} : { folder_id: null }) });
}

/** Papierkorb: Seiten, die länger als `days` Tage darin liegen, endgültig löschen (0 = nie) */
export async function purgeTrash(days: number) {
  if (!days || days <= 0) return 0;
  const limit = now() - days * 86400000;
  const old = (await db.pages.toArray()).filter((p) => p.deleted_at && p.deleted_at < limit).map((p) => p.id);
  if (old.length)
    await db.transaction("rw", db.pages, db.docs, db.versions, async () => {
      await db.pages.bulkDelete(old);
      await db.docs.bulkDelete(old);
      await db.versions.where("page_id").anyOf(old).delete();
    });
  // gelöschte Ordner ohne Seiten im Papierkorb verschwinden
  const pages = await db.pages.toArray();
  const used = new Set(pages.map((p) => p.folder_id).filter(Boolean) as string[]);
  const folders = await db.folders.toArray();
  const keep = new Set<string>();
  const byId = new Map(folders.map((f) => [f.id, f]));
  for (const id of used) for (let f = byId.get(id); f && !keep.has(f.id); f = f.parent_id ? byId.get(f.parent_id) : undefined) keep.add(f.id);
  // gelöschte Ordner, an denen keine Seite im Papierkorb mehr hängt, braucht niemand mehr
  const dead = folders.filter((f) => f.deleted_at && !keep.has(f.id)).map((f) => f.id);
  if (dead.length) await db.folders.bulkDelete(dead);
  if (old.length) await gcAttachments();
  return old.length;
}

export const TRASH_KEY = "nodra-trash-days";
export function trashDays(): number {
  try {
    const v = localStorage.getItem(TRASH_KEY);
    return v === null ? 30 : Number(v) || 0;
  } catch {
    return 30;
  }
}

export async function emptyTrash(workspaceId: string) {
  const ids = (await db.pages.where("workspace_id").equals(workspaceId).toArray()).filter((p) => p.deleted_at).map((p) => p.id);
  await db.transaction("rw", db.pages, db.docs, db.versions, async () => {
    await db.pages.bulkDelete(ids);
    await db.docs.bulkDelete(ids);
    await db.versions.where("page_id").anyOf(ids).delete();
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

/** Aktiver Workspace direkt aus der Datenbank, für Fenster, die schneller abgeschickt werden als sie geladen sind */
export async function activeWorkspaceId() {
  const list = (await db.workspaces.orderBy("order").toArray()).filter((w) => !w.deleted_at);
  const id = (await db.meta.get("activeWorkspace"))?.value;
  return (list.find((w) => w.id === id) ?? list[0])?.id;
}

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
  await db.transaction("rw", [db.workspaces, db.pages, db.docs, db.folders, db.meta, db.versions], async () => {
    await db.pages.bulkDelete(pageIds);
    await db.docs.bulkDelete(pageIds);
    await db.versions.where("page_id").anyOf(pageIds).delete();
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
  // Bereiche stehen immer ganz oben
  if (f.area && parentId) return;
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

// Ordner samt Inhalt: Seiten wandern in den Papierkorb und behalten ihren Ordner, Ordner werden als gelöscht markiert
export async function deleteFolder(id: string) {
  const f = await db.folders.get(id);
  if (!f) return;
  const ids = [id, ...descendants(await folderTree(f.workspace_id), id)];
  const t = now();
  await db.transaction("rw", db.folders, db.pages, async () => {
    await db.pages.where("workspace_id").equals(f.workspace_id).filter((p) => !!p.folder_id && ids.includes(p.folder_id) && !p.deleted_at).modify({ deleted_at: t, updated_at: t });
    for (const fid of ids) await db.folders.update(fid, { deleted_at: t, updated_at: t });
  });
}

/** Was beim Löschen eines Ordners mitgeht: Unterordner und Seiten (für die Warnung) */
export async function folderContents(id: string) {
  const f = await db.folders.get(id);
  if (!f) return { folders: [] as Folder[], pages: [] as Page[] };
  const all = await folderTree(f.workspace_id);
  const ids = descendants(all, id);
  const set = new Set([id, ...ids]);
  const pages = (await db.pages.where("workspace_id").equals(f.workspace_id).toArray()).filter((p) => !p.deleted_at && p.folder_id && set.has(p.folder_id));
  return { folders: all.filter((x) => ids.includes(x.id)), pages };
}

/** Ordner an neue Stelle: in einen Ordner (ans Ende) oder vor einen anderen Ordner */
export async function placeFolder(id: string, parentId: string | null, beforeId?: string) {
  const f = await db.folders.get(id);
  if (!f) return;
  const all = await folderTree(f.workspace_id);
  if (parentId === id || (parentId && descendants(all, id).includes(parentId))) return;
  if (f.area && parentId) return;
  const sibs = all.filter((x) => x.id !== id && (x.parent_id ?? null) === parentId).sort(folderCmp);
  // Reihenfolge der Geschwister fest vergeben, damit „davor“ eindeutig ist
  const list = sibs.map((x) => x.id);
  const i = beforeId ? list.indexOf(beforeId) : -1;
  if (i < 0) list.push(id);
  else list.splice(i, 0, id);
  const t = now();
  await db.transaction("rw", db.folders, async () => {
    for (let k = 0; k < list.length; k++) await db.folders.update(list[k]!, { order: k + 1, ...(list[k] === id ? { parent_id: parentId, updated_at: t } : {}) });
  });
}

/** Mehrere Seiten und Ordner auf einmal verschieben */
export async function moveMany(pageIds: string[], folderIds: string[], target: string | null) {
  for (const id of folderIds) await placeFolder(id, target);
  for (const id of pageIds) await movePageToFolder(id, target);
}

/** Mehrere Seiten und Ordner in den Papierkorb */
export async function trashMany(pageIds: string[], folderIds: string[]) {
  for (const id of folderIds) await deleteFolder(id);
  const t = now();
  await db.pages.where("id").anyOf(pageIds).modify({ deleted_at: t, updated_at: t });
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
