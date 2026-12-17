"use client";

import { SyncChip } from "@/components/sync/SyncChip";
import { useEffect, useState } from "react";
import { ChevronLeft, Maximize2, Menu as MenuIcon, Moon, MoreHorizontal, Search, Share2, Sparkles, Sun, SunMedium } from "lucide-react";
import { loadLook, saveLook, type Lift } from "@/lib/appearance";
import { useFolders, usePage } from "@/lib/hooks";
import type { Folder } from "@/lib/db";
import { useUi } from "@/store/ui";
import { Menu } from "@/components/ui/Menu";
import { usePageMenu } from "@/components/pageMenu";
import { SplitButton } from "@/components/SplitView";
import { iconBtn } from "@/components/ui/styles";

const viewNames = { library: "Bibliothek", notes: "Notizen", search: "Suche", trash: "Papierkorb", archive: "Archiv", editor: "" } as const;

export function Topbar() {
  const { view, pageId, theme, setTheme, setView, setDialog, setPanel, panel, setSidebarOpen, sidebarCollapsed, setSidebarCollapsed } = useUi();
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const read = () => setDark(document.documentElement.classList.contains("dark"));
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, []);

  const livePage = usePage(view === "editor" ? pageId : null);
  const page = livePage?.id === pageId ? livePage : undefined;
  const menuFor = usePageMenu();
  const folders = useFolders();
  const openFolder = useUi((s) => s.openFolder);
  // Ordnerpfad der geöffneten Seite, egal ob sie über Bibliothek, Startseite oder Suche geöffnet wurde
  const path: Folder[] = [];
  if (view === "editor" && page?.folder_id && folders) {
    let cur = folders.find((f) => f.id === page.folder_id);
    while (cur && path.length < 20) {
      path.unshift(cur);
      cur = cur.parent_id ? folders.find((f) => f.id === cur!.parent_id) : undefined;
    }
  }

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line glass px-2 sm:px-4">
      <button
        type="button"
        aria-label="Seitenleiste öffnen"
        title="Seitenleiste öffnen"
        onClick={() => (window.matchMedia("(min-width: 1024px)").matches ? setSidebarCollapsed(false) : setSidebarOpen(true))}
        className={iconBtn + (sidebarCollapsed ? "" : " lg:hidden")}
      >
        <MenuIcon size={20} />
      </button>

      <nav aria-label="Pfad" className="flex min-w-0 items-center gap-1.5 text-sm">
        {view !== "library" && (
          <button type="button" aria-label="Zur Bibliothek" onClick={() => setView("library")} className={iconBtn + " sm:hidden"}>
            <ChevronLeft size={20} />
          </button>
        )}
        <button
          type="button"
          onClick={() => setView("library")}
          className={
            "rounded-md px-2 py-1 hover:bg-surface2 " +
            (view === "library" ? "font-semibold" : "hidden text-muted sm:inline")
          }
        >
          Bibliothek
        </button>
        {view !== "library" && (
          <>
            {path.map((f, i) => (
              <span key={f.id} className={"flex min-w-0 items-center gap-1.5 " + (i < path.length - 1 ? "hidden sm:flex" : "")} data-testid="topbar-folder">
                <span className="hidden text-muted sm:inline">/</span>
                <button type="button" title={`Ordner ${f.name} öffnen`} onClick={() => openFolder(f.id)} className="max-w-[10rem] truncate rounded-md px-2 py-1 text-muted hover:bg-surface2 hover:text-text">
                  {f.name}
                </button>
              </span>
            ))}
            <span className={"text-muted " + (path.length ? "" : "hidden sm:inline")}>/</span>
            <span className="truncate px-1 font-semibold">{view === "editor" ? page?.title || "Ohne Titel" : viewNames[view]}</span>
          </>
        )}
      </nav>

      <div className="flex-1" />

      <button
        type="button"
        onClick={() => setDialog("palette")}
        className="hidden h-9 w-64 min-w-0 shrink items-center gap-2 rounded-md border border-line bg-bg px-3 text-sm text-muted hover:border-accent md:flex"
      >
        <Search size={15} />
        <span className="min-w-0 flex-1 truncate whitespace-nowrap text-left">Suchen oder Befehl</span>
        <kbd className="hidden rounded border border-line px-1.5 text-[11px] xl:inline">Strg K</kbd>
      </button>
      <button type="button" aria-label="Suchen oder Befehl" onClick={() => setDialog("palette")} className={iconBtn + " md:hidden"}>
        <Search size={19} />
      </button>

      <SyncChip />
      <button
        type="button"
        aria-label="KI"
        aria-pressed={panel === "ai"}
        onClick={() => setPanel(panel === "ai" ? null : "ai")}
        className={iconBtn + (panel === "ai" ? " !bg-accent-soft !text-accent" : "")}
      >
        <Sparkles size={19} />
      </button>
      {view === "editor" && page && <SplitButton />}
      {view === "editor" && page?.kind === "text" && (
        <button type="button" aria-label="Fokusmodus" title="Fokusmodus (Strg Umschalt F)" data-testid="focus-on" onClick={() => useUi.getState().setFocus(true)} className={iconBtn + " hidden sm:inline-flex"}>
          <Maximize2 size={18} />
        </button>
      )}
      <button type="button" aria-label="Teilen" onClick={() => setDialog("share")} className={iconBtn}>
        <Share2 size={19} />
      </button>
      {view === "editor" && page && (
        <Menu label="Seitenmenü" className={iconBtn} trigger={<MoreHorizontal size={20} />} items={menuFor(page, "editor")} align="right" />
      )}
      {dark && <LiftButton />}
      <button
        type="button"
        aria-label={dark ? "Helles Design" : "Dunkles Design"}
        onClick={() => setTheme(dark ? "light" : "dark")}
        className={iconBtn + " hidden sm:inline-flex"}
        data-theme-pref={theme}
      >
        {dark ? <Sun size={19} /> : <Moon size={19} />}
      </button>
    </header>
  );
}

/** Schnellschalter für draußen: Dunkelmodus im Sonnenlicht-Look und zurück */
function LiftButton() {
  const [lift, setLift] = useState<Lift>("normal");
  useEffect(() => {
    const r = () => setLift(loadLook().lift);
    r();
    window.addEventListener("nodra-look", r);
    return () => window.removeEventListener("nodra-look", r);
  }, []);
  const on = lift !== "normal";
  return (
    <button
      type="button"
      aria-label="Sonnenlicht-Ansicht"
      aria-pressed={on}
      title={on ? "Sonnenlicht-Ansicht aus" : "Sonnenlicht-Ansicht: hellere Flächen und Linien für draußen"}
      data-testid="lift-toggle"
      onClick={() => saveLook({ ...loadLook(), lift: on ? "normal" : "sonne" })}
      className={iconBtn + " hidden sm:inline-flex" + (on ? " !bg-accent-soft !text-accent" : "")}
    >
      <SunMedium size={19} />
    </button>
  );
}
