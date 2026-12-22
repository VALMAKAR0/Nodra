"use client";

import { useMemo, useState } from "react";
import { Hash, SearchX, Search as SearchIcon, X } from "lucide-react";
import type { Page } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import { pageTags, useAllTags, usePages } from "@/lib/hooks";
import { useUi } from "@/store/ui";
import { chip } from "@/components/ui/styles";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { KindIcon } from "@/components/kindIcon";
import { kindLabel } from "@/components/pageMenu";

export type Hit = { page: Page; score: number; snippet: string | null };

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");

// Alle Wörter müssen vorkommen; Titel zählt mehr als Tags, Tags mehr als Text
export function searchPages(pages: Page[], query: string): Hit[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return pages.map((page) => ({ page, score: 0, snippet: null }));
  const out: Hit[] = [];
  for (const page of pages) {
    const title = norm(page.title);
    const tags = norm(pageTags(page).join(" "));
    const raw = page.text ?? page.preview ?? "";
    const text = norm(raw);
    let score = 0;
    let ok = true;
    for (const w of words) {
      const s = (title.includes(w) ? 10 : 0) + (title.startsWith(w) ? 5 : 0) + (tags.includes(w) ? 6 : 0) + (text.includes(w) ? 2 : 0);
      if (!s) {
        ok = false;
        break;
      }
      score += s;
    }
    if (!ok) continue;
    let snippet: string | null = null;
    const at = text.indexOf(words[0]!);
    if (at >= 0) {
      const a = Math.max(0, at - 50);
      snippet = (a > 0 ? "… " : "") + raw.slice(a, at + 110).replace(/\s+/g, " ").trim() + (at + 110 < raw.length ? " …" : "");
    }
    out.push({ page, score, snippet });
  }
  return out.sort((a, b) => b.score - a.score || b.page.updated_at - a.page.updated_at);
}

function Marked({ text, query }: { text: string; query: string }) {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return <>{text}</>;
  const n = norm(text);
  const parts: React.ReactNode[] = [];
  let i = 0;
  while (i < text.length) {
    let best = -1;
    let len = 0;
    for (const w of words) {
      const j = n.indexOf(w, i);
      if (j >= 0 && (best < 0 || j < best)) {
        best = j;
        len = w.length;
      }
    }
    if (best < 0) {
      parts.push(text.slice(i));
      break;
    }
    if (best > i) parts.push(text.slice(i, best));
    parts.push(<mark key={best} className="rounded bg-accent-soft px-0.5 text-accent">{text.slice(best, best + len)}</mark>);
    i = best + len;
  }
  return <>{parts}</>;
}

type Sort = "relevance" | "updated" | "name";

export function SearchView() {
  const query = useUi((s) => s.query);
  const setQuery = useUi((s) => s.setQuery);
  const open = useUi((s) => s.openPage);
  const pages = usePages() ?? [];
  const tags = useAllTags();
  const [tag, setTag] = useState<string | null>(null);
  const [kind, setKind] = useState<"all" | "text" | "drawing">("all");
  const [sort, setSort] = useState<Sort>("relevance");

  const results = useMemo(() => {
    let hits = searchPages(pages, query);
    if (tag) hits = hits.filter((h) => pageTags(h.page).some((t) => t.toLowerCase() === tag.toLowerCase()));
    if (kind !== "all") hits = hits.filter((h) => h.page.kind === kind);
    if (sort === "updated" || (sort === "relevance" && !query.trim())) hits = [...hits].sort((a, b) => b.page.updated_at - a.page.updated_at);
    if (sort === "name") hits = [...hits].sort((a, b) => a.page.title.localeCompare(b.page.title, "de", { numeric: true }));
    return hits;
  }, [pages, query, tag, kind, sort]);

  const tagItems: MenuItem[] = [
    { label: "Alle Tags", checked: !tag, onSelect: () => setTag(null) },
    ...tags.map((t) => ({ label: `#${t.tag}`, checked: tag === t.tag, onSelect: () => setTag(t.tag) })),
    { divider: true },
    { label: "Tags verwalten", icon: Hash, onSelect: () => useUi.getState().setDialog("tags") },
  ];
  const kindItems: MenuItem[] = (
    [
      ["all", "Alle Arten"],
      ["text", "Seiten"],
      ["drawing", "Zeichnungen"],
    ] as const
  ).map(([k, l]) => ({ label: l, checked: kind === k, onSelect: () => setKind(k) }));
  const sortItems: MenuItem[] = (
    [
      ["relevance", "Beste Treffer"],
      ["updated", "Zuletzt geändert"],
      ["name", "Name"],
    ] as const
  ).map(([k, l]) => ({ label: l, checked: sort === k, onSelect: () => setSort(k) }));
  const on = " !border-accent !bg-accent-soft !text-accent";

  return (
    <div className="scroll-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-8">
        <h1 className="text-2xl font-semibold tracking-tight">Suche</h1>
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-line bg-surface px-3.5 focus-within:border-accent">
          <SearchIcon size={18} className="text-muted" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Titel, Text oder Tags durchsuchen"
            aria-label="Suchbegriff"
            className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
          />
          {query && (
            <button type="button" aria-label="Suche leeren" onClick={() => setQuery("")} className="text-muted hover:text-text">
              <X size={16} />
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Menu label="Tag" className={chip + (tag ? on : "")} trigger={tag ? `#${tag}` : "Tag"} items={tagItems} width={220} />
          <Menu label="Art" className={chip + (kind !== "all" ? on : "")} trigger={kind === "all" ? "Art" : kind === "text" ? "Seiten" : "Zeichnungen"} items={kindItems} />
          <Menu label="Sortieren" className={chip} trigger={sort === "relevance" ? "Beste Treffer" : sort === "updated" ? "Zuletzt geändert" : "Name"} items={sortItems} />
          <div className="flex-1" />
          <span className="text-xs text-muted">{results.length === 1 ? "1 Treffer" : `${results.length} Treffer`}</span>
        </div>

        {results.length === 0 ? (
          <div className="mt-10 rounded-xl border border-dashed border-line px-6 py-14 text-center">
            <SearchX size={28} className="mx-auto text-muted" />
            <p className="mt-3 font-medium">Keine Treffer{query ? ` für „${query}“` : ""}</p>
            <p className="mt-1 text-sm text-muted">Probiere einen anderen Begriff oder nimm einen Filter raus.</p>
          </div>
        ) : (
          <ul className="mt-5 overflow-hidden rounded-xl border border-line bg-surface" data-testid="search-results">
            {results.map(({ page: p, snippet }) => (
              <li key={p.id} className="border-b border-line last:border-0">
                <button type="button" onClick={() => open(p.id, p.kind)} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-surface2">
                  <KindIcon kind={p.kind} note={p.note} className="mt-0.5 shrink-0 text-accent" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium"><Marked text={p.title || "Ohne Titel"} query={query} /></span>
                    {snippet && query.trim() && <span className="mt-0.5 line-clamp-2 block text-xs text-muted"><Marked text={snippet} query={query} /></span>}
                    <span className="mt-0.5 block text-xs text-muted">
                      {kindLabel[p.kind]} · {formatWhen(p.updated_at)}
                      {pageTags(p).length > 0 && " · " + pageTags(p).map((t) => "#" + t).join(" ")}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
