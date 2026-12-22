"use client";

import { CalendarPlus, Home, NotebookPen, PanelLeft } from "lucide-react";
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

  const item = "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 text-[11px] font-medium transition-colors active:bg-surface2 ";
  const home = view === "library" && !folderId;
  return (
    <nav aria-label="Navigation" data-testid="bottom-bar" className="nd-bottombar mx-2 mb-[calc(0.5rem+var(--sab))] flex h-16 shrink-0 items-stretch gap-1 rounded-[26px] bg-chrome px-2 py-1 shadow-[var(--shadow-soft)]">
      <button type="button" aria-label="Startseite" data-testid="bb-home" className={item + (home ? "text-accent" : "text-muted")} onClick={() => openFolder(null)}>
        <Home size={21} /> Start
      </button>
      <button type="button" aria-label="Notizen" data-testid="bb-notes" className={item + (view === "notes" ? "text-accent" : "text-muted")} onClick={() => setView("notes")}>
        <NotebookPen size={21} /> Notizen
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
      <button type="button" aria-label="Bereiche" data-testid="bb-pages" className={item + "text-muted"} onClick={() => setSidebarOpen(true)}>
        <PanelLeft size={21} /> Bereiche
      </button>
    </nav>
  );
}
