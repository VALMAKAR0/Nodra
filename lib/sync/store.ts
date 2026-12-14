import Dexie, { type Table } from "dexie";

// Zustand des Syncs, getrennt von den Nutzerdaten: Anmeldung, Schlüssel, was schon synchron ist.
// Der Hauptschlüssel liegt als nicht auslesbarer CryptoKey hier und nie im Klartext.

export type SyncedRow = { key: string; stamp: number; rev: number; hash: string };
export type KV = { key: string; value: unknown };

class SyncDB extends Dexie {
  kv!: Table<KV, string>;
  synced!: Table<SyncedRow, string>;
  constructor() {
    super("nodra-sync");
    this.version(1).stores({ kv: "key", synced: "key" });
  }
}
export const sdb = new SyncDB();

export async function kvGet<T>(key: string): Promise<T | undefined> {
  return (await sdb.kv.get(key))?.value as T | undefined;
}
export const kvSet = (key: string, value: unknown) => sdb.kv.put({ key, value });
export const kvDel = (key: string) => sdb.kv.delete(key);
