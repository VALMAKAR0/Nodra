import * as Y from "yjs";
import { create } from "zustand";
import { db, type Attachment, type Doc, type Folder, type Page, type ReportDay, type ReportWeek, type Workspace } from "@/lib/db";
import { liveDoc } from "@/lib/docStore";
import { indexOf } from "@/lib/indexer";
import { withDue } from "@/lib/tasks";
import * as api from "@/lib/sync/api";
import { b64, cleanRecovery, dec, decJson, enc, encJson, hash, newMaster, newRecoveryKey, unb64, unwrapMaster, wrapMaster } from "@/lib/sync/crypto";
import { kvDel, kvGet, kvSet, sdb } from "@/lib/sync/store";

// Sync: lokal bleibt die Grundlage. Jeder Eintrag (Seite, Ordner, Dokument, Datei, Berichtsheft-Tag …) wird
// verschlüsselt als eine Zeile abgelegt. Dokumente werden als Yjs zusammengeführt, alles andere gilt „zuletzt geändert gewinnt“,
// aber nie, wenn lokal nichts Neues da ist. Konflikte beim Schreiben erkennt der Server über die Revision.

type Kind = "workspace" | "folder" | "page" | "doc" | "att" | "rday" | "rweek";
const ORDER: Kind[] = ["workspace", "folder", "doc", "att", "rday", "rweek", "page"];
const DEL = "__geloescht__";

type Local = { stamp: number; hash: string; payload: unknown; upload?: (key: CryptoKey, uid: string) => Promise<void> };
type Adapter = {
  ids: () => Promise<string[]>;
  read: (id: string) => Promise<Local | undefined>;
  /** Fremden Stand schreiben. Bei Dokumenten kommt der zusammengeführte Stand zurück. */
  write: (id: string, payload: unknown, ctx: { key: CryptoKey; uid: string }) => Promise<boolean>;
  remove: (id: string) => Promise<void>;
};

const maxStamp = (o: { updated_at?: number; deleted_at?: number | null; archived_at?: number | null }) => Math.max(o.updated_at ?? 0, o.deleted_at ?? 0, o.archived_at ?? 0);
const DERIVED = ["preview", "text", "links", "htags", "tasks"] as const;

function simple<T extends { id: string; updated_at?: number; deleted_at?: number | null }>(table: { toCollection: () => { primaryKeys: () => Promise<unknown[]> }; get: (id: string) => Promise<T | undefined>; put: (v: T) => Promise<unknown>; delete: (id: string) => Promise<void> }): Adapter {
  return {
    ids: async () => (await table.toCollection().primaryKeys()) as string[],
    read: async (id) => {
      const v = await table.get(id);
      if (!v) return undefined;
      const { updated_at: _u, ...rest } = v as T & { updated_at?: number };
      void _u;
      return { stamp: maxStamp(v), hash: await hash(JSON.stringify(rest)), payload: v };
    },
    write: async (_id, payload) => {
      await table.put(payload as T);
      return true;
    },
    remove: (id) => table.delete(id),
  };
}

const pageAdapter: Adapter = {
  ids: async () => (await db.pages.toCollection().primaryKeys()) as string[],
  read: async (id) => {
    const p = await db.pages.get(id);
    if (!p) return undefined;
    const keep = p.seedDoc ? {} : Object.fromEntries(DERIVED.map((k) => [k, undefined]));
    // abgeleitete Felder entstehen aus dem Dokument; nur bei noch nie geöffneten Beispielseiten (seedDoc) gehören sie mit
    const payload = { ...p, ...keep } as Record<string, unknown>;
    if (p.kind === "text" || p.kind === "report" || p.kind === "mindmap") delete payload.preview;
    for (const k of DERIVED) if (payload[k] === undefined) delete payload[k];
    const { updated_at: _u, ...forHash } = payload;
    void _u;
    return { stamp: maxStamp(p), hash: await hash(JSON.stringify(forHash)), payload };
  },
  write: async (id, payload) => {
    const old = await db.pages.get(id);
    const next = payload as Page;
    const derived = old ? Object.fromEntries(DERIVED.filter((k) => old[k] !== undefined).map((k) => [k, old[k]])) : {};
    await db.pages.put({ ...derived, ...next } as Page);
    return true;
  },
  remove: (id) => db.pages.delete(id),
};

const docAdapter: Adapter = {
  ids: async () => (await db.docs.toCollection().primaryKeys()) as string[],
  read: async (id) => {
    const d = await db.docs.get(id);
    if (!d) return undefined;
    const u = b64(d.update);
    return { stamp: d.updated_at, hash: await hash(u), payload: { u } };
  },
  write: async (id, payload) => {
    const remote = unb64((payload as { u: string }).u);
    const live = liveDoc(id);
    if (live) {
      Y.applyUpdate(live, remote, "sync");
      await db.docs.put({ page_id: id, update: Y.encodeStateAsUpdate(live), updated_at: Date.now() });
      return true;
    }
    const y = new Y.Doc();
    const old = await db.docs.get(id);
    if (old) Y.applyUpdate(y, old.update);
    Y.applyUpdate(y, remote);
    await db.docs.put({ page_id: id, update: Y.encodeStateAsUpdate(y), updated_at: Date.now() });
    y.destroy();
    return true;
  },
  remove: (id) => db.docs.delete(id),
};

const blobName = (id: string, original = false) => (original ? `${id}.o` : id);

const attAdapter: Adapter = {
  ids: async () => (await db.attachments.toCollection().primaryKeys()) as string[],
  read: async (id) => {
    const a = await db.attachments.get(id);
    if (!a) return undefined;
    const { blob: _b, original, ...meta } = a;
    void _b;
    const payload = { ...meta, hasOriginal: !!original };
    return {
      stamp: maxStamp(a),
      hash: await hash(JSON.stringify(payload)),
      payload,
      upload: async (key, uid) => {
        await api.putBlob(uid, blobName(id), await enc(key, new Uint8Array(await a.blob.arrayBuffer())));
        if (original) await api.putBlob(uid, blobName(id, true), await enc(key, new Uint8Array(await original.arrayBuffer())));
      },
    };
  },
  write: async (id, payload, { key, uid }) => {
    const { hasOriginal, ...meta } = payload as Omit<Attachment, "blob" | "original"> & { hasOriginal: boolean };
    const main = await api.getBlob(uid, blobName(id));
    if (!main) return false;
    const blob = new Blob([new Uint8Array(await dec(key, main))], { type: meta.mime });
    let original: Blob | undefined;
    if (hasOriginal) {
      const o = await api.getBlob(uid, blobName(id, true));
      if (o) original = new Blob([new Uint8Array(await dec(key, o))], { type: meta.mime });
    }
    await db.attachments.put({ ...meta, blob, ...(original ? { original } : {}) } as Attachment);
    return true;
  },
  remove: (id) => db.attachments.delete(id),
};

const A: Record<Kind, Adapter> = {
  workspace: simple<Workspace>(db.workspaces),
  folder: simple<Folder>(db.folders),
  page: pageAdapter,
  doc: docAdapter,
  att: attAdapter,
  rday: simple<ReportDay>(db.reportDays),
  rweek: simple<ReportWeek>(db.reportWeeks),
};

// ——— Zustand ———

export type Phase = "off" | "login" | "locked" | "idle" | "syncing" | "offline" | "error";
/** Fortschritt während des Abgleichs: Text, erledigt, gesamt (0 = unbekannt) */
type State = { phase: Phase; email?: string; last?: number; error?: string; pending: number; ready: boolean; step?: string; done?: number; total?: number };
export const useSync = create<State>(() => ({ phase: "off", pending: 0, ready: false }));
const set = (p: Partial<State>) => useSync.setState(p);

let key: CryptoKey | null = null;
let uid = "";
const dirty = new Set<string>();
let applying = false;
let running = false;
let again = false;
let full = true;
let timer: ReturnType<typeof setTimeout> | undefined;
let interval: ReturnType<typeof setInterval> | undefined;

const keyOf = (k: Kind, id: string) => `${k}:${id}`;
const split = (s: string): [Kind, string] => {
  const i = s.indexOf(":");
  return [s.slice(0, i) as Kind, s.slice(i + 1)];
};

const mark = (k: Kind) => (id: unknown) => {
  if (applying || !key) return;
  dirty.add(keyOf(k, String(id)));
  set({ pending: dirty.size });
  kick();
};
let watching = false;
function watch() {
  if (watching) return;
  watching = true;
  const tables: [Kind, typeof db.pages | typeof db.docs | typeof db.attachments | typeof db.folders | typeof db.workspaces | typeof db.reportDays | typeof db.reportWeeks][] = [
    ["page", db.pages], ["doc", db.docs], ["att", db.attachments], ["folder", db.folders], ["workspace", db.workspaces], ["rday", db.reportDays], ["rweek", db.reportWeeks],
  ];
  for (const [k, t] of tables) {
    const m = mark(k);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const tt = t as any;
    tt.hook("creating", (pk: unknown, obj: Record<string, unknown>) => void m(pk ?? obj.id ?? obj.page_id));
    tt.hook("updating", (_mods: unknown, pk: unknown) => void m(pk));
    tt.hook("deleting", (pk: unknown) => void m(pk));
  }
}

export function kick(ms = 4000) {
  if (!key) return;
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), ms);
}

// ——— Abgleich ———

class KeyError extends Error {}

async function fullScan() {
  for (const k of ORDER) {
    const ids = await A[k].ids();
    for (const id of ids) dirty.add(keyOf(k, id));
  }
  for (const r of await sdb.synced.toArray()) if (r.hash !== DEL) dirty.add(r.key);
}

async function pushOne(k: string): Promise<"ok" | "conflict"> {
  const [kind, id] = split(k);
  const local = await A[kind].read(id);
  const synced = await sdb.synced.get(k);
  if (!local) {
    if (!synced || synced.hash === DEL) return "ok";
    const res = await api.pushRow(uid, { kind, id, payload: null, deleted: true, stamp: Date.now() }, synced.rev);
    if (!res.ok) return "conflict";
    await sdb.synced.put({ key: k, stamp: Date.now(), rev: res.rev, hash: DEL });
    if (kind === "att") void api.delBlobs(uid, [blobName(id), blobName(id, true)]);
    return "ok";
  }
  if (synced && synced.hash === local.hash) {
    if (synced.stamp !== local.stamp) await sdb.synced.put({ ...synced, stamp: local.stamp });
    return "ok";
  }
  await local.upload?.(key!, uid);
  const res = await api.pushRow(uid, { kind, id, payload: await encJson(key!, local.payload), deleted: false, stamp: local.stamp }, synced ? synced.rev : null);
  if (!res.ok) return "conflict";
  await sdb.synced.put({ key: k, stamp: local.stamp, rev: res.rev, hash: local.hash });
  return "ok";
}

async function reindex(pageId: string) {
  const p = await db.pages.get(pageId);
  const d = await db.docs.get(pageId);
  if (!p || !d || p.kind !== "text") return;
  const idx = indexOf(d.update);
  await db.pages.update(pageId, { text: idx.text, links: idx.links, htags: idx.htags, tasks: withDue(idx.tasks, p.tasks), preview: idx.text.replace(/\s+/g, " ").slice(0, 200) });
}

async function applyRow(row: api.Row, touched: Set<string>): Promise<void> {
  const kind = row.kind as Kind;
  const a = A[kind];
  if (!a) return;
  const k = keyOf(kind, row.id);
  const synced = await sdb.synced.get(k);
  if (synced && synced.rev === row.rev) return;
  const local = await a.read(row.id);

  if (row.deleted) {
    if (!local) {
      await sdb.synced.put({ key: k, stamp: row.stamp, rev: row.rev, hash: DEL });
      return;
    }
    const changed = !synced || synced.hash !== local.hash;
    if (!changed || row.stamp >= local.stamp) {
      await a.remove(row.id);
      await sdb.synced.put({ key: k, stamp: row.stamp, rev: row.rev, hash: DEL });
      if (kind === "doc") touched.delete(row.id);
    } else {
      await sdb.synced.put({ key: k, stamp: synced?.stamp ?? 0, rev: row.rev, hash: DEL });
      dirty.add(k);
    }
    return;
  }

  let payload: unknown;
  try {
    payload = await decJson(key!, row.payload ?? "");
  } catch {
    throw new KeyError("Einträge aus der Cloud lassen sich mit diesem Schlüssel nicht entschlüsseln.");
  }
  const rawStamp = row.stamp;
  const unchanged = !!local && !!synced && synced.hash === local.hash;
  const remoteWins = kind === "doc" || !local || unchanged || rawStamp > local.stamp;
  if (!remoteWins) {
    // lokal ist Neueres: behalten, mit der neuen Revision später überschreiben
    await sdb.synced.put({ key: k, stamp: synced?.stamp ?? 0, rev: row.rev, hash: synced?.hash ?? "" });
    dirty.add(k);
    return;
  }
  const ok = await a.write(row.id, payload, { key: key!, uid });
  if (!ok) return; // Datei noch nicht da: beim nächsten Mal
  const after = await a.read(row.id);
  if (kind === "doc") {
    // war der zusammengeführte Stand mehr als der fremde, muss er zurück
    const theirs = new Y.Doc();
    Y.applyUpdate(theirs, unb64((payload as { u: string }).u));
    const mine = new Y.Doc();
    const d = await db.docs.get(row.id);
    if (d) Y.applyUpdate(mine, d.update);
    const same = b64(Y.encodeStateVector(mine)) === b64(Y.encodeStateVector(theirs));
    theirs.destroy();
    mine.destroy();
    await sdb.synced.put({ key: k, stamp: after?.stamp ?? rawStamp, rev: row.rev, hash: same ? (after?.hash ?? "") : (synced?.hash ?? "") });
    if (!same) dirty.add(k);
    touched.add(row.id);
    return;
  }
  await sdb.synced.put({ key: k, stamp: after?.stamp ?? rawStamp, rev: row.rev, hash: after?.hash ?? "" });
  if (kind === "page") touched.add(row.id);
}

let pulled = 0;

async function pull() {
  const touched = new Set<string>();
  const last = (await kvGet<number>("lastRev")) ?? 0;
  let cursor = Math.max(0, last - 50);
  let top = last;
  for (;;) {
    const rows = await api.pullRows(uid, cursor, 100);
    if (!rows.length) break;
    set({ step: "Holt Änderungen vom Server", done: pulled, total: 0 });
    const sorted = [...rows].sort((x, y) => ORDER.indexOf(x.kind as Kind) - ORDER.indexOf(y.kind as Kind));
    applying = true;
    try {
      for (const r of sorted) await applyRow(r, touched);
    } finally {
      applying = false;
    }
    pulled += rows.length;
    set({ step: "Holt Änderungen vom Server", done: pulled, total: 0 });
    cursor = rows[rows.length - 1]!.rev;
    top = Math.max(top, cursor);
    if (rows.length < 100) break;
  }
  applying = true;
  try {
    for (const id of touched) await reindex(id);
  } finally {
    applying = false;
  }
  await kvSet("lastRev", top);
}

/** Änderungen aus dem zweiten Fenster (geteiltes Bild) gehen an den Datenbank-Haken vorbei: nach einer Pause alles neu prüfen */
let rescanTimer: ReturnType<typeof setTimeout> | undefined;
export function requestRescan(ms = 5000) {
  if (!key) return;
  clearTimeout(rescanTimer);
  rescanTimer = setTimeout(() => void syncNow({ rescan: true }), ms);
}

export async function syncNow(opts: { rescan?: boolean } = {}) {
  if (!key || !uid) return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  clearTimeout(timer);
  pulled = 0;
  set({ phase: "syncing", error: undefined, step: "Prüft deine Inhalte", done: 0, total: 0 });
  try {
    if (full || opts.rescan) {
      await fullScan();
      full = false;
    }
    for (let round = 0; round < 4; round++) {
      let conflict = false;
      const queue = [...dirty].sort((x, y) => ORDER.indexOf(split(x)[0]) - ORDER.indexOf(split(y)[0]));
      let n = 0;
      for (const k of queue) {
        set({ step: "Sendet verschlüsselt an den Server", done: n, total: queue.length });
        const r = await pushOne(k);
        if (r === "ok") dirty.delete(k);
        else conflict = true;
        n++;
        set({ pending: dirty.size });
      }
      await pull();
      if (!conflict && !dirty.size) break;
    }
    await kvSet("last", Date.now());
    set({ phase: "idle", last: Date.now(), pending: dirty.size, step: undefined, done: 0, total: 0 });
  } catch (e) {
    if (e instanceof KeyError) set({ phase: "error", error: e.message });
    else if (e instanceof TypeError) set({ phase: "offline", error: "Keine Verbindung. Nodra gleicht ab, sobald es wieder geht." });
    else if (e instanceof api.ApiError && e.status === 401) {
      await stopLocal(false);
      set({ phase: "login", error: e.message });
    } else set({ phase: "error", error: e instanceof Error ? e.message : "Der Abgleich ist fehlgeschlagen." });
  } finally {
    running = false;
    if (again) {
      again = false;
      kick(1500);
    }
  }
}

// ——— Ein- und Ausschalten ———

function start() {
  watch();
  clearInterval(interval);
  interval = setInterval(() => document.visibilityState === "visible" && navigator.onLine && void syncNow(), 45_000);
  if (typeof window !== "undefined") {
    window.addEventListener("online", onlineHandler);
    document.addEventListener("visibilitychange", visHandler);
  }
}
const onlineHandler = () => void syncNow();
const visHandler = () => document.visibilityState === "visible" && void syncNow();

async function stopLocal(removeKey: boolean) {
  clearInterval(interval);
  clearTimeout(timer);
  window.removeEventListener("online", onlineHandler);
  document.removeEventListener("visibilitychange", visHandler);
  dirty.clear();
  if (removeKey) {
    key = null;
    await kvDel("key");
  }
}

/** Beim Start der App: gespeicherte Anmeldung und Schlüssel laden und loslegen */
export async function initSync() {
  try {
    const s = await kvGet<api.Session>("session");
    const k = await kvGet<CryptoKey>("key");
    if (!s) return void set({ phase: "off", ready: true });
    uid = s.user.id;
    set({ email: s.user.email, last: await kvGet<number>("last"), ready: true });
    if (!k) return void set({ phase: "locked" });
    key = k;
    set({ phase: "idle" });
    start();
    void syncNow();
  } catch {
    set({ phase: "off", ready: true });
  }
}

// ——— Einrichtung (von der Oberfläche aufgerufen) ———

export async function requestCode(email: string) {
  await api.sendCode(email.trim().toLowerCase());
}

/** Code prüfen; sagt, ob es schon einen Schlüssel in der Cloud gibt */
export async function login(email: string, code: string): Promise<{ hasProfile: boolean }> {
  const s = await api.verifyCode(email.trim().toLowerCase(), code);
  uid = s.user.id;
  set({ email: s.user.email, phase: "locked", error: undefined });
  return { hasProfile: !!(await api.getProfile(uid)) };
}

/** Neuer Hauptschlüssel für dieses Konto. Gibt den Wiederherstellungsschlüssel zurück, er wird nur einmal gezeigt. */
export async function createKey(passphrase: string): Promise<string> {
  if (passphrase.length < 8) throw new Error("Die Passphrase braucht mindestens 8 Zeichen.");
  const master = await newMaster();
  const recovery = newRecoveryKey();
  const p = await wrapMaster(master, passphrase);
  const r = await wrapMaster(master, recovery);
  await api.putProfile(uid, { salt_p: p.salt, wrapped_p: p.wrapped, salt_r: r.salt, wrapped_r: r.wrapped });
  key = await unwrapMaster(passphrase, p);
  await kvSet("key", key);
  return recovery;
}

/** Vorhandenen Schlüssel mit Passphrase oder Wiederherstellungsschlüssel öffnen */
export async function unlock(secret: string, recovery = false) {
  const prof = await api.getProfile(uid);
  if (!prof) throw new Error("In der Cloud gibt es noch keinen Schlüssel.");
  try {
    key = recovery ? await unwrapMaster(cleanRecovery(secret), { salt: prof.salt_r, wrapped: prof.wrapped_r }) : await unwrapMaster(secret, { salt: prof.salt_p, wrapped: prof.wrapped_p });
  } catch {
    throw new Error(recovery ? "Der Wiederherstellungsschlüssel stimmt nicht." : "Die Passphrase stimmt nicht.");
  }
  await kvSet("key", key);
}

/** Dieses Gerät hat nur die Beispielseiten: dann ersetzt der Inhalt aus der Cloud sie, statt doppelt zu stehen */
async function pristine(): Promise<boolean> {
  const { DEMO_TITLES } = await import("@/lib/demo");
  const titles = new Set(Object.values(DEMO_TITLES));
  const pages = await db.pages.toArray();
  const folders = await db.folders.toArray();
  const wipe = (await db.reportDays.count()) === 0 && (await db.attachments.count()) === 0 && (await db.workspaces.count()) <= 1;
  return wipe && pages.length <= 3 && pages.every((p) => titles.has(p.title)) && folders.length <= 1 && folders.every((f) => f.name === "Willkommen");
}

/** Sync einschalten: beim Beitritt zu vorhandenen Daten die leere Beispielwelt ersetzen, dann ersten Abgleich starten */
export async function enable(joined: boolean) {
  if (!key) throw new Error("Kein Schlüssel.");
  await sdb.synced.clear();
  await kvSet("lastRev", 0);
  if (joined && (await pristine())) {
    applying = true;
    try {
      await db.transaction("rw", [db.pages, db.folders, db.docs, db.workspaces], async () => {
        await db.pages.clear();
        await db.folders.clear();
        await db.docs.clear();
        await db.workspaces.clear();
      });
      await db.meta.delete("activeWorkspace");
    } finally {
      applying = false;
    }
  }
  full = true;
  set({ phase: "idle", error: undefined });
  start();
  await syncNow();
  // Hat das Gerät nach dem Beitritt keinen Arbeitsbereich mehr gewählt, den ersten nehmen
  const ws = await db.workspaces.toArray();
  const act = await db.meta.get("activeWorkspace");
  if (ws.length && !ws.some((w) => w.id === act?.value)) await db.meta.put({ key: "activeWorkspace", value: ws.sort((x, y) => x.order - y.order)[0]!.id });
}

/** Dieses Gerät abmelden: lokale Inhalte bleiben, die Cloud wird nicht angefasst */
export async function disable() {
  await stopLocal(true);
  await api.logout();
  await sdb.synced.clear();
  await kvDel("lastRev");
  await kvDel("last");
  uid = "";
  set({ phase: "off", email: undefined, last: undefined, error: undefined, pending: 0 });
}

/** Alles in der Cloud löschen (Einträge, Dateien, Schlüssel) und dieses Gerät abmelden */
export async function wipeCloud() {
  if (!uid) throw new Error("Nicht angemeldet.");
  await api.wipeRemote(uid);
  await disable();
}

export const syncUser = () => uid;

// Für Tests und Fehlersuche
if (typeof window !== "undefined") (window as unknown as { __nodraSync?: unknown }).__nodraSync = { syncNow, useSync };
