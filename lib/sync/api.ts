import { kvDel, kvGet, kvSet } from "@/lib/sync/store";

// Schnittstelle zu Supabase (Anmeldung, Tabellen, Dateispeicher) mit einfachem fetch, ohne SDK.
// Der Schlüssel ist der öffentliche („publishable“) Schlüssel; wer Daten sieht, entscheidet die Zeilensicherheit der Tabellen.

export const BASE = "https://tqiymwcjchizslknctmi.supabase.co";
const KEY = "sb_publishable_EGpJWfQznXWRTFqIwn3AJw_pEIjHHjh";

export type Session = { access_token: string; refresh_token: string; expires_at: number; user: { id: string; email: string } };

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

const jsonHead = { "content-type": "application/json", apikey: KEY };

async function readErr(r: Response): Promise<string> {
  try {
    const j = (await r.json()) as { msg?: string; message?: string; error_description?: string; error?: string };
    return j.msg ?? j.message ?? j.error_description ?? j.error ?? `Fehler ${r.status}`;
  } catch {
    return `Fehler ${r.status}`;
  }
}

const toSession = (j: { access_token: string; refresh_token: string; expires_at?: number; expires_in?: number; user: { id: string; email?: string } }, email: string): Session => ({
  access_token: j.access_token,
  refresh_token: j.refresh_token,
  expires_at: j.expires_at ?? Math.floor(Date.now() / 1000) + (j.expires_in ?? 3600),
  user: { id: j.user.id, email: j.user.email ?? email },
});

/** E-Mail mit Code schicken (legt das Konto beim ersten Mal an) */
export async function sendCode(email: string) {
  const r = await fetch(`${BASE}/auth/v1/otp`, { method: "POST", headers: jsonHead, body: JSON.stringify({ email, create_user: true }) });
  if (!r.ok) throw new ApiError(r.status === 429 ? "Zu viele Anfragen. Bitte in einer Minute noch einmal versuchen." : await readErr(r), r.status);
}

export async function verifyCode(email: string, token: string): Promise<Session> {
  const r = await fetch(`${BASE}/auth/v1/verify`, { method: "POST", headers: jsonHead, body: JSON.stringify({ type: "email", email, token: token.replace(/\s/g, "") }) });
  if (!r.ok) throw new ApiError(r.status === 403 || r.status === 400 || r.status === 422 ? "Der Code stimmt nicht oder ist abgelaufen." : await readErr(r), r.status);
  const s = toSession(await r.json(), email);
  await kvSet("session", s);
  return s;
}

let refreshing: Promise<Session> | null = null;
async function refresh(s: Session): Promise<Session> {
  refreshing ??= (async () => {
    const r = await fetch(`${BASE}/auth/v1/token?grant_type=refresh_token`, { method: "POST", headers: jsonHead, body: JSON.stringify({ refresh_token: s.refresh_token }) });
    if (!r.ok) {
      if (r.status === 400 || r.status === 401 || r.status === 403) await kvDel("session");
      throw new ApiError("Die Anmeldung ist abgelaufen. Bitte neu anmelden.", r.status);
    }
    const n = toSession(await r.json(), s.user.email);
    await kvSet("session", n);
    return n;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export async function session(): Promise<Session | null> {
  const s = await kvGet<Session>("session");
  if (!s) return null;
  if (s.expires_at - 60 < Date.now() / 1000) return refresh(s);
  return s;
}

export async function logout() {
  const s = await kvGet<Session>("session");
  await kvDel("session");
  if (s) void fetch(`${BASE}/auth/v1/logout`, { method: "POST", headers: { ...jsonHead, authorization: `Bearer ${s.access_token}` } }).catch(() => {});
}

/** Anfrage mit Anmeldung; bei „abgelaufen“ einmal erneuern */
export async function authed(path: string, init: RequestInit = {}): Promise<Response> {
  let s = await session();
  if (!s) throw new ApiError("Nicht angemeldet.", 401);
  const go = (tok: string) => fetch(BASE + path, { ...init, headers: { apikey: KEY, authorization: `Bearer ${tok}`, ...(init.headers ?? {}) } });
  let r = await go(s.access_token);
  if (r.status === 401) {
    s = await refresh(s);
    r = await go(s.access_token);
  }
  return r;
}

const J = { "content-type": "application/json" };

// ——— Profil (verpackter Hauptschlüssel) ———
export type Profile = { salt_p: string; wrapped_p: string; salt_r: string; wrapped_r: string };

export async function getProfile(uid: string): Promise<Profile | null> {
  const r = await authed(`/rest/v1/sync_profile?user_id=eq.${uid}&select=salt_p,wrapped_p,salt_r,wrapped_r`);
  if (!r.ok) throw new ApiError(await readErr(r), r.status);
  const rows = (await r.json()) as Profile[];
  return rows[0] ?? null;
}
export async function putProfile(uid: string, p: Profile) {
  const r = await authed(`/rest/v1/sync_profile`, { method: "POST", headers: { ...J, Prefer: "return=minimal" }, body: JSON.stringify({ user_id: uid, ...p }) });
  if (!r.ok) throw new ApiError(await readErr(r), r.status);
}

// ——— Einträge ———
export type Row = { kind: string; id: string; payload: string | null; deleted: boolean; stamp: number; rev: number };

export async function pullRows(uid: string, after: number, limit = 100): Promise<Row[]> {
  const r = await authed(`/rest/v1/sync_items?user_id=eq.${uid}&rev=gt.${after}&order=rev.asc&limit=${limit}&select=kind,id,payload,deleted,stamp,rev`);
  if (!r.ok) throw new ApiError(await readErr(r), r.status);
  return (await r.json()) as Row[];
}

export type PushResult = { ok: true; rev: number } | { ok: false; conflict: true };

/** Eintrag schreiben. Mit bekannter Revision nur, wenn sie noch gilt; sonst als neuer Eintrag. Konflikt = jemand war schneller. */
export async function pushRow(uid: string, row: { kind: string; id: string; payload: string | null; deleted: boolean; stamp: number }, knownRev: number | null): Promise<PushResult> {
  const body = { payload: row.payload, deleted: row.deleted, stamp: row.stamp };
  const r =
    knownRev === null
      ? await authed(`/rest/v1/sync_items`, { method: "POST", headers: { ...J, Prefer: "return=representation" }, body: JSON.stringify({ user_id: uid, kind: row.kind, id: row.id, ...body }) })
      : await authed(`/rest/v1/sync_items?user_id=eq.${uid}&kind=eq.${encodeURIComponent(row.kind)}&id=eq.${encodeURIComponent(row.id)}&rev=eq.${knownRev}`, { method: "PATCH", headers: { ...J, Prefer: "return=representation" }, body: JSON.stringify(body) });
  if (r.status === 409) return { ok: false, conflict: true };
  if (!r.ok) throw new ApiError(await readErr(r), r.status);
  const rows = (await r.json()) as { rev: number }[];
  if (!rows.length) return { ok: false, conflict: true };
  return { ok: true, rev: rows[0]!.rev };
}

// ——— Dateien ———
export async function putBlob(uid: string, name: string, data: Uint8Array) {
  const r = await authed(`/storage/v1/object/sync-blobs/${uid}/${encodeURIComponent(name)}`, { method: "POST", headers: { "content-type": "application/octet-stream", "x-upsert": "true" }, body: data as unknown as BodyInit });
  if (!r.ok) throw new ApiError(await readErr(r), r.status);
}
export async function getBlob(uid: string, name: string): Promise<Uint8Array | null> {
  const r = await authed(`/storage/v1/object/authenticated/sync-blobs/${uid}/${encodeURIComponent(name)}`);
  if (r.status === 404 || r.status === 400) return null;
  if (!r.ok) throw new ApiError(await readErr(r), r.status);
  return new Uint8Array(await r.arrayBuffer());
}
export async function delBlobs(uid: string, names: string[]) {
  if (!names.length) return;
  await authed(`/storage/v1/object/sync-blobs`, { method: "DELETE", headers: J, body: JSON.stringify({ prefixes: names.map((n) => `${uid}/${n}`) }) }).catch(() => {});
}

/** Alles in der Cloud löschen: Einträge, Profil, Dateien */
export async function wipeRemote(uid: string) {
  const list = await authed(`/storage/v1/object/list/sync-blobs`, { method: "POST", headers: J, body: JSON.stringify({ prefix: uid, limit: 10000 }) });
  if (list.ok) {
    const names = ((await list.json()) as { name: string }[]).map((o) => o.name);
    for (let i = 0; i < names.length; i += 100) await delBlobs(uid, names.slice(i, i + 100));
  }
  const a = await authed(`/rest/v1/sync_items?user_id=eq.${uid}`, { method: "DELETE" });
  if (!a.ok) throw new ApiError(await readErr(a), a.status);
  const b = await authed(`/rest/v1/sync_profile?user_id=eq.${uid}`, { method: "DELETE" });
  if (!b.ok) throw new ApiError(await readErr(b), b.status);
}
