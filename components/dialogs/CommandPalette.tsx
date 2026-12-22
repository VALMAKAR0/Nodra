"use client";

import { useEffect, useRef, useState } from "react";
import { Archive, Calculator, CalendarDays, Download, FilePlus2, FileUp, FolderPlus, Hash, HelpCircle, Home, Keyboard, ListTree, Maximize2, Network, PenLine, Ruler, Search, Settings, Sparkles, StickyNote, Trash2, UserRound, Waypoints, type LucideIcon } from "lucide-react";
import type { FeatureKey } from "@/lib/plannedFeatures";
import { useAllTags, usePages, useWorkspaces } from "@/lib/hooks";
import { searchPages } from "@/components/views/SearchView";
import { openDay } from "@/lib/daily";
import { quickNote } from "@/lib/quickNote";
import { newNoteAndOpen, newPageAndOpen } from "@/lib/uiActions";
import { useUi } from "@/store/ui";
import { isPhoneNow } from "@/lib/phoneView";
import { Planned } from "@/components/ui/Planned";
import { KindIcon } from "@/components/kindIcon";

type Command = { label: string; icon: LucideIcon; feature?: FeatureKey; run?: () => void };

export function CommandPalette() {
  const { setDialog, openPage, setView, setPanel, setTag } = useUi();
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
  const found = term ? searchPages(pages, term).slice(0, 12).map((h) => h.page) : pages.slice(0, 8);
  const tags = useAllTags();
  const tagHits = term.startsWith("#") ? tags.filter((t) => t.tag.toLowerCase().includes(term.slice(1))) : [];
  const create = (title?: string) => {
    if (!active) return;
    void newPageAndOpen(active.id, "text", title);
  };
  const all: Command[] = [
    { label: "Notizen (Kurznotizen, Seiten, Berichtsheft)", icon: CalendarDays, run: () => { setDialog(null); setView("notes"); } },
    { label: "Schnellnotiz (an die Tagesnotiz anhängen)", icon: CalendarDays, run: () => { if (active) { setDialog(null); void quickNote(active.id); } } },
    { label: "Heute (Tagesnotiz mit Aufgaben)", icon: CalendarDays, run: () => { if (active) { setDialog(null); void openDay(active.id); } } },
    ...(useUi.getState().splitId || useUi.getState().beside ? [{ label: "Geteilte Ansicht schließen", icon: FilePlus2, run: () => { setDialog(null); useUi.getState().setSplit(null); } } as Command] : []),
    { label: "Neue Notiz (Titel aus der ersten Zeile)", icon: StickyNote, run: () => { if (active) { setDialog(null); void newNoteAndOpen(active.id, null); } } },
    { label: "Neue Seite", icon: FilePlus2, run: () => create() },
    { label: "Neuer Ordner", icon: FolderPlus, run: () => setDialog("folder", "new:root") },
    { label: "Tags verwalten", icon: Hash, run: () => setDialog("tags") },
    { label: "Importieren (Text, Markdown, HTML, Word, ZIP)", icon: FileUp, run: () => setDialog("import") },
    ...(useUi.getState().view === "editor" && useUi.getState().pageId ? [{ label: "Seite exportieren", icon: Download, run: () => setDialog("export", useUi.getState().pageId) }] : []),
    ...(useUi.getState().view === "editor" && useUi.getState().pageId
      ? [
          { label: "Fokusmodus (nur der Text)", icon: Maximize2, run: () => { setDialog(null); useUi.getState().setFocus(true); } },
          { label: "Gliederung der Seite", icon: ListTree, run: () => { setDialog(null); setPanel("outline"); } },
        ]
      : []),
    { label: "Volltextsuche", icon: Search, run: () => { setDialog(null); setView("search"); } },
    { label: "Karte der Seiten (Verweise und Tags)", icon: Waypoints, run: () => { setDialog(null); setView("graph"); } },
    { label: "Rechner (Platte, Teilen, Winkel, Treppe, Zuschnitt, Umrechnen, Noten)", icon: Calculator, run: () => { setDialog(null); setView("tools"); } },
    { label: "KI fragen (Zusammenfassen, Lernkarten, Quiz …)", icon: Sparkles, run: () => { setDialog(null); setPanel("ai"); } },
    { label: "Startseite", icon: Home, run: () => { setDialog(null); useUi.getState().openFolder(null); } },
    { label: "Neue Zeichnung", icon: Ruler, run: () => { if (active && !isPhoneNow()) { setDialog(null); void newPageAndOpen(active.id, "drawing", "Neue Zeichnung"); } } },
    { label: "Neue Freihand-Seite", icon: PenLine, run: () => { if (active) { setDialog(null); void newPageAndOpen(active.id, "freehand", "Neue Freihand-Seite"); } } },
    { label: "Neue Mindmap", icon: Network, run: () => { if (active) { setDialog(null); void newPageAndOpen(active.id, "mindmap", "Neue Mindmap"); } } },
    { label: "Tastenkürzel", icon: Keyboard, run: () => { useUi.getState().setSettingsTab("tasten"); setDialog("settings"); } },
    { label: "Einstellungen", icon: Settings, run: () => setDialog("settings") },
    { label: "Profil und Anmeldung", icon: UserRound, run: () => setDialog("profile") },
    { label: "Einführung ansehen", icon: HelpCircle, run: () => (setDialog(null), window.dispatchEvent(new Event("nodra-intro"))) },
    { label: "Papierkorb", icon: Trash2, run: () => { setDialog(null); setView("trash"); } },
    { label: "Archiv", icon: Archive, run: () => { setDialog(null); setView("archive"); } },
  ];
  const rawTerm = q.trim();
  const exact = pages.some((p) => p.title.toLowerCase() === term);
  const commands = [
    ...(rawTerm && !exact ? [{ label: `Seite „${rawTerm}“ anlegen`, icon: FilePlus2, run: () => create(rawTerm) }] : []),
    ...tagHits.map((t) => ({ label: `Tag #${t.tag} (${t.n})`, icon: Hash, run: () => { setDialog(null); setTag(t.tag); } })),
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
            placeholder="Seite suchen, #tag oder Befehl"
            aria-label="Suchen oder Befehl"
            className="h-14 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
          />
          <kbd className="hidden rounded border border-line px-1.5 text-[11px] text-muted sm:inline">Esc</kbd>
        </div>
        <div className="scroll-thin max-h-[50vh] overflow-y-auto p-2">
          {found.length > 0 && (
            <>
              <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Seiten</p>
              {found.map((p) => (
                <button key={p.id} type="button" className={row} onClick={() => openPage(p.id, p.kind)}>
                  <KindIcon kind={p.kind} note={p.note} className="text-accent" /> {p.title}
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
