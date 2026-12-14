import * as Y from "yjs";
import { db, type TaskRef, type Version } from "@/lib/db";
import { withDue } from "@/lib/tasks";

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

// Offene Dokumente, damit Wiederherstellen in das laufende Dokument schreibt
const live = new Map<string, Y.Doc>();
export const liveDoc = (pageId: string) => live.get(pageId);

export async function loadDoc(pageId: string) {
  const ydoc = new Y.Doc();
  live.set(pageId, ydoc);
  ydoc.on("destroy", () => live.get(pageId) === ydoc && live.delete(pageId));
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

export type DocIndex = { text: string; links: string[]; htags: string[]; tasks?: TaskRef[] };

export async function saveDoc(pageId: string, ydoc: Y.Doc, preview: string, index?: DocIndex) {
  const t = Date.now();
  await db.transaction("rw", db.docs, db.pages, async () => {
    await db.docs.put({ page_id: pageId, update: Y.encodeStateAsUpdate(ydoc), updated_at: t });
    await db.pages.where("id").equals(pageId).modify((page) => {
      page.preview = preview;
      page.updated_at = t;
      if (index && page.note && page.autoTitle) {
        const first = index.text.split("\n").map((l) => l.trim()).find(Boolean);
        page.title = first ? first.slice(0, 60) : "Neue Notiz";
      }
      if (index) {
        page.text = index.text;
        page.links = index.links;
        page.htags = index.htags;
        if (index.tasks) page.tasks = withDue(index.tasks, page.tasks);
        delete page.seedDoc;
      }
      delete page.seed;
    });
  });
  try {
    localStorage.removeItem(stashKey(pageId));
  } catch {}
  void autoVersion(pageId, ydoc, preview, index?.text);
}

// Seitenverlauf: höchstens alle 10 Minuten automatisch ein Stand, je Seite höchstens 60
export const VERSION_EVERY = 10 * 60 * 1000;
const VERSION_MAX = 60;
const lastVer = new Map<string, { t: number; sv: string }>();

const svKey = (y: Y.Doc) => toB64(Y.encodeStateVector(y));
const countWords = (s?: string) => (s ? (s.match(/[\p{L}\p{N}]+/gu) ?? []).length : 0);

async function lastOf(pageId: string) {
  let l = lastVer.get(pageId);
  if (!l) {
    const v = (await db.versions.where("page_id").equals(pageId).sortBy("created_at")).pop();
    if (v) {
      const y = new Y.Doc();
      Y.applyUpdate(y, v.update);
      l = { t: v.created_at, sv: svKey(y) };
      y.destroy();
    } else l = { t: Date.now(), sv: "" };
    lastVer.set(pageId, l);
  }
  return l;
}

async function autoVersion(pageId: string, ydoc: Y.Doc, preview: string, text?: string) {
  try {
    const l = await lastOf(pageId);
    if (Date.now() - l.t < VERSION_EVERY) return;
    if (l.sv === svKey(ydoc)) return;
    await addVersion(pageId, ydoc, preview, text, "auto");
  } catch {}
}

export async function addVersion(pageId: string, ydoc: Y.Doc, preview: string, text: string | undefined, reason: Version["reason"]) {
  const v: Version = { id: crypto.randomUUID(), page_id: pageId, created_at: Date.now(), update: Y.encodeStateAsUpdate(ydoc), words: countWords(text ?? preview), preview: preview.slice(0, 200), text: text?.slice(0, 20000), reason };
  await db.versions.add(v);
  lastVer.set(pageId, { t: v.created_at, sv: svKey(ydoc) });
  const all = await db.versions.where("page_id").equals(pageId).sortBy("created_at");
  if (all.length > VERSION_MAX) await db.versions.bulkDelete(all.slice(0, all.length - VERSION_MAX).map((x) => x.id));
  return v;
}

/** Stand jetzt sichern (Knopf im Seitenverlauf) */
export async function saveVersionNow(pageId: string): Promise<Version | null> {
  const y = live.get(pageId) ?? (await loadDoc(pageId)).ydoc;
  const page = await db.pages.get(pageId);
  if (!page) return null;
  return addVersion(pageId, y, page.preview ?? "", page.text, "manual");
}

/** Alten Stand zurückholen: vorher den jetzigen sichern, dann den Inhalt im Dokument ersetzen (bleibt rückgängig machbar über den Verlauf) */
export async function restoreVersion(pageId: string, versionId: string): Promise<boolean> {
  const v = await db.versions.get(versionId);
  const page = await db.pages.get(pageId);
  if (!v || !page) return false;
  const y = live.get(pageId) ?? (await loadDoc(pageId)).ydoc;
  await addVersion(pageId, y, page.preview ?? "", page.text, "restore");
  const old = new Y.Doc();
  Y.applyUpdate(old, v.update);
  const src = old.getXmlFragment("default");
  const dst = y.getXmlFragment("default");
  y.transact(() => {
    dst.delete(0, dst.length);
    dst.insert(0, src.toArray().map((n) => (n as Y.XmlElement | Y.XmlText).clone()));
  }, "restore");
  old.destroy();
  await saveDoc(pageId, y, v.preview, v.text !== undefined ? { text: v.text, links: page.links ?? [], htags: page.htags ?? [] } : undefined);
  // Index (Links, Tags) wird beim nächsten Speichern aus dem Editor neu gebildet
  lastVer.delete(pageId);
  return true;
}
