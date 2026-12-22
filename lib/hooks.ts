"use client";

import { luminance } from "@/lib/color";
import { folderCmp } from "@/lib/order";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Folder, type Page, type Workspace } from "@/lib/db";

export function useWorkspaces(): { workspaces: Workspace[] | undefined; active: Workspace | undefined } {
  const workspaces = useLiveQuery(async () => (await db.workspaces.orderBy("order").toArray()).filter((w) => !w.deleted_at), []);
  const activeId = useLiveQuery(async () => (await db.meta.get("activeWorkspace"))?.value, []);
  const active = workspaces?.find((w) => w.id === activeId) ?? workspaces?.[0];
  return { workspaces, active };
}

export function usePages(): Page[] | undefined {
  const { active } = useWorkspaces();
  return useLiveQuery(
    async () => {
      if (!active) return [];
      const list = await db.pages.where("workspace_id").equals(active.id).toArray();
      return list.filter((p) => !p.deleted_at && !p.archived_at).sort((a, b) => a.order - b.order);
    },
    [active?.id],
  );
}

export function useTrashed(): Page[] | undefined {
  const { active } = useWorkspaces();
  return useLiveQuery(
    async () => {
      if (!active) return [];
      const list = await db.pages.where("workspace_id").equals(active.id).toArray();
      return list.filter((p) => p.deleted_at).sort((a, b) => (b.deleted_at ?? 0) - (a.deleted_at ?? 0));
    },
    [active?.id],
  );
}

export function usePage(id: string | null): Page | undefined {
  return useLiveQuery(async () => (id ? db.pages.get(id) : undefined), [id]);
}

export function useFolders(): Folder[] | undefined {
  const { active } = useWorkspaces();
  return useLiveQuery(
    async () => {
      if (!active) return [];
      const list = await db.folders.where("workspace_id").equals(active.id).toArray();
      return list.filter((f) => !f.deleted_at).sort(folderCmp);
    },
    [active?.id],
  );
}

export function useArchived(): Page[] | undefined {
  const { active } = useWorkspaces();
  return useLiveQuery(
    async () => {
      if (!active) return [];
      const list = await db.pages.where("workspace_id").equals(active.id).toArray();
      return list.filter((p) => !p.deleted_at && p.archived_at).sort((a, b) => (b.archived_at ?? 0) - (a.archived_at ?? 0));
    },
    [active?.id],
  );
}

export function useBacklinks(id: string | null): Page[] | undefined {
  return useLiveQuery(
    async () => {
      if (!id) return [];
      const list = await db.pages.where("links").equals(id).toArray();
      return list.filter((p) => !p.deleted_at && p.id !== id).sort((a, b) => b.updated_at - a.updated_at);
    },
    [id],
  );
}

export const pageTags = (p: Page) => {
  const out: string[] = [];
  for (const t of [...(p.tags ?? []), ...(p.htags ?? [])]) if (!out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
  return out;
};

export function useAllTags(): { tag: string; n: number }[] {
  const pages = usePages();
  const extra =
    useLiveQuery(async () => {
      try {
        return JSON.parse((await db.meta.get("tagList"))?.value ?? "[]") as string[];
      } catch {
        return [];
      }
    }, []) ?? [];
  const m = new Map<string, { tag: string; n: number }>();
  for (const t of extra) m.set(t.toLowerCase(), { tag: t, n: 0 });
  for (const p of pages ?? []) for (const t of pageTags(p)) {
    const k = t.toLowerCase();
    const e = m.get(k);
    if (e) {
      if (!e.n) e.tag = t;
      e.n++;
    }
    else m.set(k, { tag: t, n: 1 });
  }
  return [...m.values()].sort((a, b) => b.n - a.n || a.tag.localeCompare(b.tag, "de"));
}

/** Farben der Tags (Schlüssel wie vergeben, Vergleich ohne Groß/klein) */
export function useTagColors(): Record<string, string> {
  return (
    useLiveQuery(async () => {
      try {
        return JSON.parse((await db.meta.get("tagColors"))?.value ?? "{}") as Record<string, string>;
      } catch {
        return {};
      }
    }, []) ?? {}
  );
}

export const tagStyle = (c?: string): React.CSSProperties | undefined => {
  if (!c) return undefined;
  // sehr helle und sehr dunkle eigene Farben: Schrift zur Textfarbe hin mischen, damit sie lesbar bleibt
  const l = luminance(c);
  const color = l > 0.35 || l < 0.05 ? `color-mix(in srgb, ${c} 45%, var(--text))` : c;
  return { color, backgroundColor: `color-mix(in srgb, ${c} 15%, transparent)`, borderColor: `color-mix(in srgb, ${c} 45%, transparent)` };
};

/** Notizen und Berichtshefte haben ihren eigenen Bereich („Notizen“), nicht auf der Startseite und in Ordnern */
export const isOwnArea = (p: { kind: string; note?: boolean }) => p.kind === "report" || (p.kind === "text" && !!p.note);
