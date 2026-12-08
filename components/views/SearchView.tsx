"use client";

import { SearchX, Search as SearchIcon } from "lucide-react";
import { pages } from "@/lib/sampleData";
import { useUi } from "@/store/ui";
import { Planned } from "@/components/ui/Planned";
import { chip, tagPill } from "@/components/ui/styles";
import { KindIcon } from "@/components/kindIcon";
import { kindLabel } from "@/components/pageMenu";

export function SearchView() {
  const query = useUi((s) => s.query);
  const setQuery = useUi((s) => s.setQuery);
  const open = useUi((s) => s.openPage);
  const q = query.trim().toLowerCase();
  const results = q
    ? pages.filter((p) => p.title.toLowerCase().includes(q) || p.tags.some((t) => t.toLowerCase().includes(q)))
    : pages;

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
            placeholder="Titel oder Tag suchen"
            aria-label="Suchbegriff"
            className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Planned k="searchFilter" className={chip}>Tag</Planned>
          <Planned k="searchFilter" className={chip}>Datum</Planned>
          <Planned k="searchFilter" className={chip}>Inhalt</Planned>
          <Planned k="searchFilter" className={chip}>Sortieren</Planned>
          <div className="flex-1" />
          <Planned k="search" className="text-xs text-muted underline decoration-dotted underline-offset-4 hover:text-text">
            Vorschau: Volltextsuche kommt später
          </Planned>
        </div>

        {results.length === 0 ? (
          <div className="mt-10 rounded-xl border border-dashed border-line px-6 py-14 text-center">
            <SearchX size={28} className="mx-auto text-muted" />
            <p className="mt-3 font-medium">Keine Treffer für „{query}“</p>
            <p className="mt-1 text-sm text-muted">Probiere einen anderen Begriff oder einen Tag.</p>
          </div>
        ) : (
          <ul className="mt-5 overflow-hidden rounded-xl border border-line bg-surface">
            {results.map((p) => (
              <li key={p.id} className="border-b border-line last:border-0">
                <button type="button" onClick={() => open(p.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface2">
                  <KindIcon kind={p.kind} className="shrink-0 text-accent" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{p.title}</span>
                    <span className="text-xs text-muted">{kindLabel[p.kind]} · {p.updated}</span>
                  </span>
                  <span className="hidden gap-1 sm:flex">
                    {p.tags.map((t) => (
                      <span key={t} className={tagPill}>{t}</span>
                    ))}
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
