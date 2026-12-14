import * as Y from "yjs";
import { db, type Attachment, type Doc, type Folder, type Page, type ReportDay, type ReportWeek, type Version, type Workspace } from "@/lib/db";
import { base64ToBytes, blobToBase64 } from "@/lib/saveFile";
import { APP_VERSION } from "@/lib/version";

type AttOut = Omit<Attachment, "blob" | "original"> & { blob: string; original?: string };
type DocOut = { page_id: string; update: string; updated_at: number };
type VersionOut = Omit<Version, "update"> & { update: string };
export type BackupFile = {
  app: "nodra";
  format: 1;
  version: string;
  created: number;
  workspaces: Workspace[];
  folders: Folder[];
  pages: Page[];
  docs: DocOut[];
  attachments: AttOut[];
  /** Seitenverlauf (ab 0.13.14, älteren Sicherungen fehlt er) */
  versions?: VersionOut[];
  /** Berichtsheft (ab 0.16.0) */
  reportDays?: ReportDay[];
  reportWeeks?: ReportWeek[];
  tagColors?: Record<string, string>;
};

const bytesB64 = (u: Uint8Array) => blobToBase64(new Blob([u as BlobPart]));

async function gzip(text: string): Promise<Blob> {
  const blob = new Blob([text], { type: "application/json" });
  if (typeof CompressionStream === "undefined") return blob;
  return new Response(blob.stream().pipeThrough(new CompressionStream("gzip"))).blob();
}

async function readMaybeGzip(file: Blob): Promise<string> {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  if (head[0] === 0x1f && head[1] === 0x8b) {
    if (typeof DecompressionStream === "undefined") throw new Error("Dieses Gerät kann die Sicherung nicht entpacken.");
    return new Response(file.stream().pipeThrough(new DecompressionStream("gzip"))).text();
  }
  return file.text();
}

export async function makeBackup(): Promise<{ blob: Blob; name: string; pages: number; attachments: number; versions: number }> {
  const [workspaces, folders, pages, docs, atts, versions, reportDays, reportWeeks] = await Promise.all([
    db.workspaces.toArray(),
    db.folders.toArray(),
    db.pages.toArray(),
    db.docs.toArray(),
    db.attachments.toArray(),
    db.versions.toArray(),
    db.reportDays.toArray(),
    db.reportWeeks.toArray(),
  ]);
  const tagColors = (await db.meta.get("tagColors"))?.value;
  const out: BackupFile = {
    app: "nodra",
    format: 1,
    version: APP_VERSION,
    created: Date.now(),
    workspaces,
    folders,
    pages,
    docs: await Promise.all(docs.map(async (d) => ({ page_id: d.page_id, update: await bytesB64(d.update), updated_at: d.updated_at }))),
    attachments: await Promise.all(
      atts.map(async ({ blob, original, ...rest }) => ({ ...rest, blob: await blobToBase64(blob), ...(original ? { original: await blobToBase64(original) } : {}) })),
    ),
    versions: await Promise.all(versions.map(async (v) => ({ ...v, update: await bytesB64(v.update) }))),
    ...(reportDays.length || reportWeeks.length ? { reportDays, reportWeeks } : {}),
    ...(tagColors ? { tagColors: JSON.parse(tagColors) as Record<string, string> } : {}),
  };
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { blob: await gzip(JSON.stringify(out)), name: `nodra-sicherung-${stamp}.nodra`, pages: pages.filter((p) => !p.deleted_at).length, attachments: atts.length, versions: versions.length };
}

export async function readBackup(file: Blob): Promise<BackupFile> {
  let data: BackupFile;
  try {
    data = JSON.parse(await readMaybeGzip(file)) as BackupFile;
  } catch (e) {
    throw new Error(e instanceof Error && e.message.includes("entpacken") ? e.message : "Die Datei ist keine Nodra-Sicherung.");
  }
  if (data?.app !== "nodra" || data.format !== 1 || !Array.isArray(data.pages)) throw new Error("Die Datei ist keine Nodra-Sicherung.");
  return data;
}

const toAtt = ({ blob, original, ...rest }: AttOut): Attachment => ({
  ...rest,
  blob: new Blob([base64ToBytes(blob) as BlobPart], { type: rest.mime }),
  ...(original ? { original: new Blob([base64ToBytes(original) as BlobPart], { type: rest.mime }) } : {}),
});
const toVersion = (v: VersionOut): Version => ({ ...v, update: base64ToBytes(v.update) });
const toDoc = (d: DocOut): Doc => ({ page_id: d.page_id, update: base64ToBytes(d.update), updated_at: d.updated_at });

// Zusammenführen: Neueres gewinnt, Seiteninhalte werden über Yjs verlustfrei vereint. Ersetzen: alles Lokale weg.
export async function restoreBackup(data: BackupFile, mode: "merge" | "replace") {
  const tables = [db.workspaces, db.folders, db.pages, db.docs, db.attachments, db.meta, db.versions, db.reportDays, db.reportWeeks];
  await db.transaction("rw", tables, async () => {
    if (mode === "replace") {
      await Promise.all([db.workspaces.clear(), db.folders.clear(), db.pages.clear(), db.docs.clear(), db.attachments.clear(), db.versions.clear(), db.reportDays.clear(), db.reportWeeks.clear()]);
      await db.workspaces.bulkPut(data.workspaces);
      await db.folders.bulkPut(data.folders ?? []);
      await db.pages.bulkPut(data.pages);
      await db.docs.bulkPut(data.docs.map(toDoc));
      await db.attachments.bulkPut(data.attachments.map(toAtt));
      await db.versions.bulkPut((data.versions ?? []).map(toVersion));
      await db.reportDays.bulkPut(data.reportDays ?? []);
      await db.reportWeeks.bulkPut(data.reportWeeks ?? []);
      const first = [...data.workspaces].filter((w) => !w.deleted_at).sort((a, b) => a.order - b.order)[0];
      if (first) await db.meta.put({ key: "activeWorkspace", value: first.id });
      if (data.tagColors) await db.meta.put({ key: "tagColors", value: JSON.stringify(data.tagColors) });
      else await db.meta.delete("tagColors");
      return;
    }
    const newer = async <T extends { id: string; updated_at: number }>(table: typeof db.pages | typeof db.workspaces | typeof db.folders, rows: T[]) => {
      for (const r of rows) {
        const cur = (await (table as unknown as { get: (id: string) => Promise<T | undefined> }).get(r.id));
        if (!cur || r.updated_at > cur.updated_at) await (table as unknown as { put: (x: T) => Promise<unknown> }).put(r);
      }
    };
    await newer(db.workspaces, data.workspaces);
    await newer(db.folders, data.folders ?? []);
    await newer(db.pages, data.pages);
    for (const d of data.docs) {
      const cur = await db.docs.get(d.page_id);
      const inc = base64ToBytes(d.update);
      if (!cur) await db.docs.put({ page_id: d.page_id, update: inc, updated_at: d.updated_at });
      else await db.docs.put({ page_id: d.page_id, update: Y.mergeUpdates([cur.update, inc]), updated_at: Math.max(cur.updated_at, d.updated_at) });
    }
    for (const a of data.attachments) if (!(await db.attachments.get(a.id))) await db.attachments.put(toAtt(a));
    for (const r of data.reportDays ?? []) {
      const cur = await db.reportDays.get(r.id);
      if (!cur || r.updated_at > cur.updated_at) await db.reportDays.put(r);
    }
    for (const r of data.reportWeeks ?? []) {
      const cur = await db.reportWeeks.get(r.id);
      if (!cur || r.updated_at > cur.updated_at) await db.reportWeeks.put(r);
    }
    for (const v of data.versions ?? []) if (!(await db.versions.get(v.id))) await db.versions.put(toVersion(v));
    if (data.tagColors) {
      let cur: Record<string, string> = {};
      try {
        cur = JSON.parse((await db.meta.get("tagColors"))?.value ?? "{}") as Record<string, string>;
      } catch {}
      const next = { ...cur };
      for (const [k, v] of Object.entries(data.tagColors)) if (!Object.keys(next).some((x) => x.toLowerCase() === k.toLowerCase())) next[k] = v;
      await db.meta.put({ key: "tagColors", value: JSON.stringify(next) });
    }
  });
}

export function summary(data: BackupFile) {
  return {
    date: new Date(data.created).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" }),
    workspaces: data.workspaces.filter((w) => !w.deleted_at).length,
    pages: data.pages.filter((p) => !p.deleted_at).length,
    attachments: data.attachments.length,
    versions: data.versions?.length ?? 0,
    version: data.version,
  };
}

const LAST = "nodra-last-backup";
export const markBackup = () => {
  try {
    localStorage.setItem(LAST, String(Date.now()));
  } catch {}
};
export const lastBackup = (): number | null => {
  try {
    const v = Number(localStorage.getItem(LAST));
    return v > 0 ? v : null;
  } catch {
    return null;
  }
};
/** „heute“, „vor 3 Tagen“ */
export function ago(t: number): string {
  const d = Math.floor((Date.now() - t) / 86400000);
  return d <= 0 ? "heute" : d === 1 ? "gestern" : `vor ${d} Tagen`;
}
