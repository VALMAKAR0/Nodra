import * as Y from "yjs";
import { db } from "@/lib/db";

const stashKey = (id: string) => `nodra-stash:${id}`;

function toB64(u: Uint8Array) {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromB64(s: string) {
  const bin = atob(s);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}

// Notfall-Kopie beim Schließen der App: synchron in localStorage, weil IndexedDB-Schreibvorgänge dabei abbrechen können
export function stashDoc(pageId: string, ydoc: Y.Doc) {
  try {
    localStorage.setItem(stashKey(pageId), toB64(Y.encodeStateAsUpdate(ydoc)));
  } catch {}
}

export async function loadDoc(pageId: string) {
  const ydoc = new Y.Doc();
  const stored = await db.docs.get(pageId);
  if (stored) Y.applyUpdate(ydoc, stored.update);
  let stash: string | null = null;
  try {
    stash = localStorage.getItem(stashKey(pageId));
  } catch {}
  if (stash) {
    try {
      Y.applyUpdate(ydoc, fromB64(stash), "load");
      await db.docs.put({ page_id: pageId, update: Y.encodeStateAsUpdate(ydoc), updated_at: Date.now() });
    } catch {}
    try {
      localStorage.removeItem(stashKey(pageId));
    } catch {}
  }
  return { ydoc, hasStored: !!stored || !!stash };
}

export type DocIndex = { text: string; links: string[]; htags: string[] };

export async function saveDoc(pageId: string, ydoc: Y.Doc, preview: string, index?: DocIndex) {
  const t = Date.now();
  await db.transaction("rw", db.docs, db.pages, async () => {
    await db.docs.put({ page_id: pageId, update: Y.encodeStateAsUpdate(ydoc), updated_at: t });
    await db.pages.where("id").equals(pageId).modify((page) => {
      page.preview = preview;
      page.updated_at = t;
      if (index) {
        page.text = index.text;
        page.links = index.links;
        page.htags = index.htags;
        delete page.seedDoc;
      }
      delete page.seed;
    });
  });
  try {
    localStorage.removeItem(stashKey(pageId));
  } catch {}
}
