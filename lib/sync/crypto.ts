// Ende-zu-Ende-Verschlüsselung für den Sync.
// Ein zufälliger Hauptschlüssel (AES-256-GCM) verschlüsselt alle Inhalte. Er liegt nur verpackt auf dem Server:
// einmal mit der Passphrase, einmal mit dem Wiederherstellungsschlüssel (jeweils PBKDF2-SHA-256, 600 000 Runden).
// Der Server sieht Art, ID und Zeitstempel eines Eintrags, nie den Inhalt.

const ITER = 600_000;
const subtle = () => crypto.subtle;

export const b64 = (u: Uint8Array): string => {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
export const unb64 = (s: string): Uint8Array => {
  const bin = atob(s);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
};
const bytes = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const buf = (u: Uint8Array): ArrayBuffer => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;

async function kekFrom(secret: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await subtle().importKey("raw", new TextEncoder().encode(secret.normalize("NFKC").trim()), "PBKDF2", false, ["deriveKey"]);
  return subtle().deriveKey({ name: "PBKDF2", salt: buf(salt), iterations: ITER, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["wrapKey", "unwrapKey"]);
}

export type Wrapped = { salt: string; wrapped: string };

/** Neuer Hauptschlüssel, nur für die Einrichtung (extrahierbar, damit er verpackt werden kann) */
export const newMaster = (): Promise<CryptoKey> => subtle().generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);

export async function wrapMaster(master: CryptoKey, secret: string): Promise<Wrapped> {
  const salt = bytes(16);
  const iv = bytes(12);
  const w = new Uint8Array(await subtle().wrapKey("raw", master, await kekFrom(secret, salt), { name: "AES-GCM", iv: buf(iv) }));
  return { salt: b64(salt), wrapped: b64(new Uint8Array([...iv, ...w])) };
}

/** Wirft, wenn die Passphrase nicht stimmt. Der Schlüssel ist danach nicht mehr auslesbar. */
export async function unwrapMaster(secret: string, w: Wrapped): Promise<CryptoKey> {
  const all = unb64(w.wrapped);
  return subtle().unwrapKey("raw", buf(all.slice(12)), await kekFrom(secret, unb64(w.salt)), { name: "AES-GCM", iv: buf(all.slice(0, 12)) }, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

/** Wiederherstellungsschlüssel: 25 Zeichen in 5 Gruppen, ohne verwechselbare Zeichen */
export function newRecoveryKey(): string {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const r = bytes(25);
  const s = [...r].map((x) => A[x % A.length]).join("");
  return s.match(/.{5}/g)!.join("-");
}
export const cleanRecovery = (s: string) => s.toUpperCase().replace(/[^A-Z2-9]/g, "").replace(/(.{5})(?=.)/g, "$1-");

export async function enc(key: CryptoKey, data: Uint8Array): Promise<Uint8Array> {
  const iv = bytes(12);
  const ct = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv: buf(iv) }, key, buf(data)));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return out;
}
export async function dec(key: CryptoKey, data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await subtle().decrypt({ name: "AES-GCM", iv: buf(data.slice(0, 12)) }, key, buf(data.slice(12))));
}
export const encJson = async (key: CryptoKey, v: unknown): Promise<string> => b64(await enc(key, new TextEncoder().encode(JSON.stringify(v))));
export const decJson = async <T>(key: CryptoKey, s: string): Promise<T> => JSON.parse(new TextDecoder().decode(await dec(key, unb64(s)))) as T;

/** Kurzer Fingerabdruck, um unveränderte Einträge nicht erneut zu senden */
export async function hash(s: string): Promise<string> {
  const d = new Uint8Array(await subtle().digest("SHA-256", new TextEncoder().encode(s)));
  return b64(d.slice(0, 12));
}
