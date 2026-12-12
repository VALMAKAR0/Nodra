import * as Y from "yjs";
import { db, type Attachment } from "@/lib/db";

export const MAX_FILE = 25 * 1024 * 1024;
const MAX_SIDE = 1920;

export const formatBytes = (n: number) =>
  n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;

async function shrinkImage(file: File): Promise<{ blob: Blob; mime: string }> {
  const keep = { blob: file as Blob, mime: file.type || "image/png" };
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return keep;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 1.5 * 1024 * 1024) {
      bmp.close();
      return keep;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const mime = file.type === "image/png" ? "image/png" : "image/jpeg";
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, mime, 0.85));
    return blob && blob.size < file.size ? { blob, mime } : keep;
  } catch {
    return keep;
  }
}

let originPage: string | null = null;
/** Seite, in die gerade eingefügt wird (für die Herkunft beim Aufräumen) */
export function setOriginPage(id: string | null) {
  originPage = id;
}

export async function addAttachment(file: File, kind: "image" | "file"): Promise<Attachment> {
  if (file.size > MAX_FILE) throw new Error(`„${file.name}“ ist größer als ${formatBytes(MAX_FILE)}.`);
  const { blob, mime } = kind === "image" ? await shrinkImage(file) : { blob: file as Blob, mime: file.type || "application/octet-stream" };
  const t = Date.now();
  const att: Attachment = {
    id: crypto.randomUUID(),
    name: file.name || (kind === "image" ? "Bild" : "Datei"),
    mime,
    size: blob.size,
    blob,
    created_at: t,
    updated_at: t,
    deleted_at: null,
    ...(originPage ? { page: originPage } : {}),
  };
  try {
    await db.attachments.add(att);
  } catch {
    throw new Error("Nicht genug Speicher auf diesem Gerät.");
  }
  return att;
}

const urls = new Map<string, { url: Promise<string | null>; refs: number }>();

export function watchAttachmentUrl(id: string, cb: (url: string | null) => void) {
  let entry = urls.get(id);
  if (!entry) {
    entry = { url: db.attachments.get(id).then((a) => (a ? URL.createObjectURL(a.blob) : null)), refs: 0 };
    urls.set(id, entry);
  }
  entry.refs++;
  let dead = false;
  void entry.url.then((u) => !dead && cb(u));
  return () => {
    dead = true;
    const e = urls.get(id);
    if (!e) return;
    e.refs--;
    if (e.refs <= 0) {
      urls.delete(id);
      void e.url.then((u) => u && URL.revokeObjectURL(u));
    }
  };
}

export async function openAttachment(id: string) {
  const a = await db.attachments.get(id);
  if (!a) return;
  const { canShare, shareFile } = await import("@/lib/saveFile");
  if (canShare()) {
    await shareFile(a.blob, a.name);
    return;
  }
  const url = URL.createObjectURL(a.blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = a.name;
  if (a.mime === "application/pdf") link.target = "_blank";
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function collect(node: Y.XmlFragment | Y.XmlElement, out: Set<string>) {
  for (const child of node.toArray()) {
    if (child instanceof Y.XmlElement) {
      const att = child.getAttribute("att");
      if (typeof att === "string") out.add(att);
      if (child.nodeName === "drawing") {
        try {
          const d = JSON.parse(String(child.getAttribute("data") ?? "")) as { task?: { images?: unknown[] } };
          for (const id of d.task?.images ?? []) if (typeof id === "string") out.add(id);
        } catch {}
      }
      collect(child, out);
    }
  }
}

async function usedIds() {
  const used = new Set<string>();
  // auch Anhänge alter Stände im Seitenverlauf behalten
  for (const d of [...(await db.docs.toArray()), ...(await db.versions.toArray())]) {
    const y = new Y.Doc();
    Y.applyUpdate(y, d.update);
    collect(y.getXmlFragment("default"), used);
    y.destroy();
  }
  return used;
}

export type Unused = { id: string; name: string; mime: string; size: number; created_at: number; origin: string };

/** Ungenutzte Anhänge mit Herkunft, zum Ansehen vor dem Löschen */
export async function unusedAttachments(): Promise<Unused[]> {
  const used = await usedIds();
  const cutoff = Date.now() - 10 * 60 * 1000;
  const list = (await db.attachments.toArray()).filter((a) => !used.has(a.id) && a.created_at < cutoff);
  const out: Unused[] = [];
  for (const a of list) {
    let origin = "Herkunft unbekannt (vor 0.13 eingefügt)";
    if (a.page) {
      const p = await db.pages.get(a.page);
      origin = p ? `Aus „${p.title}“${p.deleted_at ? " (im Papierkorb)" : ""}, dort nicht mehr drin` : "Aus einer gelöschten Seite";
    }
    out.push({ id: a.id, name: a.name, mime: a.mime, size: a.size + (a.original?.size ?? 0), created_at: a.created_at, origin });
  }
  return out.sort((a, b) => b.size - a.size);
}

export async function deleteAttachments(ids: string[]) {
  await db.attachments.bulkDelete(ids);
  return ids.length;
}

export async function gcAttachments(): Promise<number> {
  const used = await usedIds();
  const cutoff = Date.now() - 10 * 60 * 1000;
  const stale = (await db.attachments.toArray()).filter((a) => !used.has(a.id) && a.created_at < cutoff).map((a) => a.id);
  await db.attachments.bulkDelete(stale);
  return stale.length;
}
