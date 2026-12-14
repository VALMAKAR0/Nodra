"use client";

import { CalendarPlus, Home, PanelLeft, Search } from "lucide-react";
import { useUi } from "@/store/ui";
import { useWorkspaces } from "@/lib/hooks";
import { usePhoneView } from "@/lib/phoneView";
import { useKeyboard } from "@/lib/keyboard";
import { quickNote } from "@/lib/quickNote";

/** Untere Leiste am Handy: erreichbar mit dem Daumen. Verschwindet mit der Tastatur und im Fokusmodus. */
export function BottomBar() {
  const phone = usePhoneView();
  const kb = useKeyboard();
  const view = useUi((s) => s.view);
  const focus = useUi((s) => s.focus);
  const folderId = useUi((s) => s.folderId);
  const openFolder = useUi((s) => s.openFolder);
  const setView = useUi((s) => s.setView);
  const setSidebarOpen = useUi((s) => s.setSidebarOpen);
  const { active } = useWorkspaces();
  if (!phone || focus || kb.open) return null;

  const item = "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-medium transition-colors active:bg-surface2 ";
  const home = view === "library" && !folderId;
  return (
    <nav aria-label="Navigation" data-testid="bottom-bar" className="box-content flex h-14 shrink-0 items-stretch gap-1 border-t border-line bg-surface px-2 pb-[var(--sab)] pt-1">
      <button type="button" aria-label="Startseite" data-testid="bb-home" className={item + (home ? "text-accent" : "text-muted")} onClick={() => openFolder(null)}>
        <Home size={21} /> Start
      </button>
      <button type="button" aria-label="Suche" data-testid="bb-search" className={item + (view === "search" ? "text-accent" : "text-muted")} onClick={() => setView("search")}>
        <Search size={21} /> Suche
      </button>
      <button
        type="button"
        aria-label="Schnellnotiz"
        data-testid="bb-quick"
        className={item + "text-accent"}
        onClick={() => active && void quickNote(active.id)}
      >
        <span className="inline-flex h-8 w-14 items-center justify-center rounded-full bg-accent text-accent-contrast">
          <CalendarPlus size={20} />
        </span>
        <span className="sr-only">Schnellnotiz</span>
      </button>
      <button type="button" aria-label="Seiten" data-testid="bb-pages" className={item + "text-muted"} onClick={() => setSidebarOpen(true)}>
        <PanelLeft size={21} /> Seiten
      </button>
    </nav>
  );
}
