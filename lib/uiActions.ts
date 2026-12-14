import { createNote, createPage, trashPage, movePage } from "@/lib/actions";
import { db, type PageKind } from "@/lib/db";
import { useUi } from "@/store/ui";

export async function newPageAndOpen(workspaceId: string, kind: PageKind = "text", title = "Neue Seite", folderId?: string | null) {
  const s = useUi.getState();
  const folder = folderId !== undefined ? folderId : s.view === "library" ? s.folderId : null;
  const page = await createPage(workspaceId, title, kind, folder);
  useUi.getState().openPage(page.id, page.kind, { focusTitle: title === "Neue Seite" });
}

/** Neue Notiz anlegen und gleich hineinschreiben */
export async function newNoteAndOpen(workspaceId: string, folderId: string | null = null) {
  const page = await createNote(workspaceId, folderId);
  useUi.getState().openPage(page.id, page.kind, { focusBody: true });
}

function leaveIfOpen(id: string) {
  const s = useUi.getState();
  if (s.view === "editor" && s.pageId === id) s.setView("library");
}

export async function trashAndLeave(id: string) {
  await trashPage(id);
  leaveIfOpen(id);
}

export async function moveAndLeave(id: string, workspaceId: string, folderId: string | null = null) {
  const before = await db.pages.get(id);
  await movePage(id, workspaceId, folderId);
  if (before && before.workspace_id !== workspaceId) leaveIfOpen(id);
}
