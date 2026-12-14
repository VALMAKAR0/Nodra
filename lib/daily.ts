import { createFolder, createPage } from "@/lib/actions";
import { db, type Page } from "@/lib/db";
import { dailyContent } from "@/lib/snippets";
import { fmtFull, todayIso, weekdayLong } from "@/lib/report";
import { useUi } from "@/store/ui";

// Tagesnotizen: eine Seite pro Tag im Ordner „Tagesnotizen“, mit Aufgaben und Notizen

export const FOLDER_NAME = "Tagesnotizen";
export const dailyTitle = (iso: string) => `${weekdayLong(iso)}, ${fmtFull(iso)}`;

/** Seite des Tages suchen (nicht im Papierkorb) */
export async function findDay(workspaceId: string, iso: string): Promise<Page | undefined> {
  return (await db.pages.where("workspace_id").equals(workspaceId).toArray()).find((p) => p.daily === iso && !p.deleted_at);
}

/** Tagesseite öffnen, wenn nötig anlegen */
export async function openDay(workspaceId: string, iso = todayIso()) {
  let page = await findDay(workspaceId, iso);
  if (!page) {
    const folders = (await db.folders.where("workspace_id").equals(workspaceId).toArray()).filter((f) => !f.deleted_at && !f.parent_id);
    const folder = folders.find((f) => f.name === FOLDER_NAME) ?? (await createFolder(workspaceId, null, FOLDER_NAME));
    page = await createPage(workspaceId, dailyTitle(iso), "text", folder.id, { daily: iso, seedDoc: { type: "doc", content: dailyContent() } });
  }
  useUi.getState().openPage(page.id, "text");
  return page;
}

/** Nächste vorhandene Tagesseite vor oder nach einem Datum */
export async function neighbourDay(workspaceId: string, iso: string, dir: -1 | 1): Promise<Page | undefined> {
  const days = (await db.pages.where("workspace_id").equals(workspaceId).toArray()).filter((p) => p.daily && !p.deleted_at && !p.archived_at);
  const sorted = days.sort((a, b) => a.daily!.localeCompare(b.daily!));
  return dir < 0 ? [...sorted].reverse().find((p) => p.daily! < iso) : sorted.find((p) => p.daily! > iso);
}
