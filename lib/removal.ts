import { trashMany } from "@/lib/actions";
import { db } from "@/lib/db";
import { vanish } from "@/lib/motion";
import { toast } from "@/lib/toast";
import { useUi } from "@/store/ui";

/** Seiten in den Papierkorb: sichtbar ausblenden und „Rückgängig“ anbieten */
export async function trashPagesWithUndo(ids: string[]) {
  if (!ids.length) return;
  const s = useUi.getState();
  if (s.view === "editor" && s.pageId && ids.includes(s.pageId)) s.setView("library");
  else await vanish(ids);
  await trashMany(ids, []);
  toast(ids.length === 1 ? "Seite in den Papierkorb gelegt" : `${ids.length} Seiten in den Papierkorb gelegt`, {
    label: "Rückgängig",
    run: () => void db.pages.where("id").anyOf(ids).modify({ deleted_at: null, updated_at: Date.now() }),
  });
}
