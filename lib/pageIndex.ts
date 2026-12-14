"use client";

import { useEffect } from "react";
import { liveQuery } from "dexie";
import { create } from "zustand";
import { db, type PageKind } from "@/lib/db";

export type PageRef = { id: string; title: string; kind: PageKind; note?: boolean; workspace_id: string; updated_at: number };

type IndexState = { pages: Map<string, PageRef>; active: string | null };

// Titel aller Seiten für Links und die [[-Auswahl, ohne in jedem Knoten die Datenbank zu fragen
export const usePageIndex = create<IndexState>(() => ({ pages: new Map(), active: null }));

export function usePageIndexSync() {
  useEffect(() => {
    const sub = liveQuery(async () => ({
      pages: (await db.pages.toArray()).filter((p) => !p.deleted_at),
      active: (await db.meta.get("activeWorkspace"))?.value ?? null,
    })).subscribe({
      next: ({ pages, active }) =>
        usePageIndex.setState({
          active,
          pages: new Map(pages.map((p) => [p.id, { id: p.id, title: p.title, kind: p.kind, note: p.note, workspace_id: p.workspace_id, updated_at: p.updated_at }])),
        }),
    });
    return () => sub.unsubscribe();
  }, []);
}

export function findPages(query: string, exclude?: string): PageRef[] {
  const { pages, active } = usePageIndex.getState();
  const q = query.trim().toLowerCase();
  return [...pages.values()]
    .filter((p) => p.id !== exclude && (!q || p.title.toLowerCase().includes(q)))
    .sort((a, b) => {
      const wa = a.workspace_id === active ? 0 : 1;
      const wb = b.workspace_id === active ? 0 : 1;
      if (wa !== wb) return wa - wb;
      const sa = a.title.toLowerCase().startsWith(q) ? 0 : 1;
      const sb = b.title.toLowerCase().startsWith(q) ? 0 : 1;
      return sa - sb || b.updated_at - a.updated_at;
    })
    .slice(0, 8);
}
