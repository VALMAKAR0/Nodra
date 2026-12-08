"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { db, type Page, type Workspace } from "@/lib/db";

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
      return list.filter((p) => !p.deleted_at).sort((a, b) => a.order - b.order);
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
