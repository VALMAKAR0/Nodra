import { createPage, trashPage, movePage } from "@/lib/actions";
import type { PageKind } from "@/lib/db";
import { useUi } from "@/store/ui";

export async function newPageAndOpen(workspaceId: string, kind: PageKind = "text", title = "Neue Seite") {
  const page = await createPage(workspaceId, title, kind);
  useUi.getState().openPage(page.id, page.kind, { focusTitle: title === "Neue Seite" });
}

function leaveIfOpen(id: string) {
  const s = useUi.getState();
  if (s.view === "editor" && s.pageId === id) s.setView("library");
}

export async function trashAndLeave(id: string) {
  await trashPage(id);
  leaveIfOpen(id);
}

export async function moveAndLeave(id: string, workspaceId: string) {
  await movePage(id, workspaceId);
  leaveIfOpen(id);
}
