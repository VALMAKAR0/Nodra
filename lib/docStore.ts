import * as Y from "yjs";
import { db } from "@/lib/db";

export async function loadDoc(pageId: string) {
  const ydoc = new Y.Doc();
  const stored = await db.docs.get(pageId);
  if (stored) Y.applyUpdate(ydoc, stored.update);
  return { ydoc, hasStored: !!stored };
}

export async function saveDoc(pageId: string, ydoc: Y.Doc, preview: string) {
  const t = Date.now();
  await db.transaction("rw", db.docs, db.pages, async () => {
    await db.docs.put({ page_id: pageId, update: Y.encodeStateAsUpdate(ydoc), updated_at: t });
    await db.pages.where("id").equals(pageId).modify((page) => {
      page.preview = preview;
      page.updated_at = t;
      delete page.seed;
    });
  });
}
