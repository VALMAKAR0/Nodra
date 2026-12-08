"use client";

import { useEffect, useRef, useState } from "react";
import { Archive, FilePlus2, Search, Settings, Sparkles, Tag, Trash2, type LucideIcon } from "lucide-react";
import type { FeatureKey } from "@/lib/plannedFeatures";
import { usePages, useWorkspaces } from "@/lib/hooks";
import { newPageAndOpen } from "@/lib/uiActions";
import { useUi } from "@/store/ui";
import { Planned } from "@/components/ui/Planned";
import { KindIcon } from "@/components/kindIcon";

type Command = { label: string; icon: LucideIcon; feature?: FeatureKey; run?: () => void };

export function CommandPalette() {
  const { setDialog, openPage, setView, setPanel } = useUi();
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDialog(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setDialog]);

  const term = q.trim().toLowerCase();
  const { active } = useWorkspaces();
  const pages = usePages() ?? [];
  const found = pages.filter((p) => p.title.toLowerCase().includes(term));
  const create = (title?: string) => {
    if (!active) return;
    void newPageAndOpen(active.id, "text", title);
  };
  const all: Command[] = [
    { label: "Neue Seite", icon: FilePlus2, run: () => create() },
    { label: "Tag suchen", icon: Tag, feature: "tags" },
    { label: "Claude fragen", icon: Sparkles, run: () => { setDialog(null); setPanel("ai"); } },
    { label: "Einstellungen", icon: Settings, run: () => setDialog("settings") },
    { label: "Papierkorb", icon: Trash2, run: () => { setDialog(null); setView("trash"); } },
    { label: "Archiv", icon: Archive, run: () => { setDialog(null); setView("archive"); } },
  ];
  const rawTerm = q.trim();
  const exact = pages.some((p) => p.title.toLowerCase() === term);
  const commands = [
    ...(rawTerm && !exact ? [{ label: `Seite „${rawTerm}“ anlegen`, icon: FilePlus2, run: () => create(rawTerm) }] : []),
    ...all.filter((c) => c.label.toLowerCase().includes(term)),
  ];

  const row = "flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm hover:bg-surface2";

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-3 pt-[12vh] sm:p-6 sm:pt-[14vh]">
      <div className="absolute inset-0 bg-black/40" onClick={() => setDialog(null)} aria-hidden="true" />
      <div role="dialog" aria-modal="true" aria-label="Suchen oder Befehl" className="pop relative w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow)]">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={18} className="text-muted" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && found[0]) openPage(found[0].id, found[0].kind);
            }}
            placeholder="Seite suchen oder Befehl eingeben"
            aria-label="Suchen oder Befehl"
            className="h-14 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
          />
          <Planned k="commandPalette" className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent">
            Vorschau
          </Planned>
        </div>
        <div className="scroll-thin max-h-[50vh] overflow-y-auto p-2">
          {found.length > 0 && (
            <>
              <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Seiten</p>
              {found.map((p) => (
                <button key={p.id} type="button" className={row} onClick={() => openPage(p.id, p.kind)}>
                  <KindIcon kind={p.kind} className="text-accent" /> {p.title}
                </button>
              ))}
            </>
          )}
          {commands.length > 0 && (
            <>
              <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted">Befehle</p>
              {commands.map((c) =>
                c.feature ? (
                  <Planned key={c.label} k={c.feature} className={row}>
                    <c.icon size={16} className="text-muted" /> {c.label}
                  </Planned>
                ) : (
                  <button key={c.label} type="button" className={row} onClick={c.run}>
                    <c.icon size={16} className="text-muted" /> {c.label}
                  </button>
                ),
              )}
            </>
          )}
          {found.length === 0 && commands.length === 0 && (
            <p className="px-3 py-8 text-center text-sm text-muted">Nichts gefunden.</p>
          )}
        </div>
      </div>
    </div>
  );
}
