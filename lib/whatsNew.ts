import notes from "@/release/notes.json";
import { APP_VERSION } from "@/lib/version";

export type VersionNote = { version: string; date: string; notes: string[] };
const KEY = "nodra-seen-version";

const num = (v: string) => v.split(".").map((x) => parseInt(x, 10) || 0);
export function isNewer(a: string, b: string) {
  const [x, y] = [num(a), num(b)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}

export const allNotes = notes as VersionNote[];

/** Zuletzt gesehene Version, null bei Erstinstallation */
export const seenVersion = (): string | null => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
export const markSeen = () => {
  try {
    localStorage.setItem(KEY, APP_VERSION);
  } catch {}
};

/** Neuerungen seit der zuletzt gesehenen Version (höchstens 6), sonst die letzten drei */
export function notesFor(seen: string | null, max = 6): VersionNote[] {
  const list = seen ? allNotes.filter((n) => isNewer(n.version, seen)) : [];
  return (list.length ? list : allNotes.slice(0, 3)).slice(0, max);
}
