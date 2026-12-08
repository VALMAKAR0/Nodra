"use client";

import { useEffect, useState } from "react";
import {
  Archive, ChevronLeft, Download, History, Menu as MenuIcon, Moon, MoreHorizontal, Pencil, Search, Share2, Sparkles, Star, Sun, Trash2,
} from "lucide-react";
import { pages } from "@/lib/sampleData";
import { useUi } from "@/store/ui";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { iconBtn } from "@/components/ui/styles";

const viewNames = { library: "Bibliothek", search: "Suche", trash: "Papierkorb", archive: "Archiv", editor: "" } as const;

export function Topbar() {
  const { view, pageId, theme, setTheme, setView, setDialog, setPanel, panel, setSidebarOpen } = useUi();
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const read = () => setDark(document.documentElement.classList.contains("dark"));
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, []);

  const page = pages.find((p) => p.id === pageId);

  const pageMenu: MenuItem[] = [
    { label: "Umbenennen", icon: Pencil, feature: "pageRename" },
    { label: "Zu Favoriten", icon: Star, feature: "pageFavorite" },
    { label: "Exportieren", icon: Download, onSelect: () => setDialog("export") },
    { label: "Verlauf", icon: History, onSelect: () => setPanel("history") },
    { label: "Archivieren", icon: Archive, feature: "pageArchive" },
    { divider: true },
    { label: "Löschen", icon: Trash2, feature: "pageDelete", danger: true },
  ];

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-2 pt-[env(safe-area-inset-top)] sm:px-4">
      <button type="button" aria-label="Seitenleiste öffnen" onClick={() => setSidebarOpen(true)} className={iconBtn + " lg:hidden"}>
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
            <span className="hidden text-muted sm:inline">/</span>
            <span className="truncate px-1 font-semibold">{view === "editor" ? page?.title : viewNames[view]}</span>
          </>
        )}
      </nav>

      <div className="flex-1" />

      <button
        type="button"
        onClick={() => setDialog("palette")}
        className="hidden h-9 w-64 items-center gap-2 rounded-md border border-line bg-bg px-3 text-sm text-muted hover:border-accent md:flex"
      >
        <Search size={15} />
        <span className="flex-1 text-left">Suchen oder Befehl</span>
        <kbd className="rounded border border-line px-1.5 text-[11px]">Strg K</kbd>
      </button>
      <button type="button" aria-label="Suchen oder Befehl" onClick={() => setDialog("palette")} className={iconBtn + " md:hidden"}>
        <Search size={19} />
      </button>

      <button
        type="button"
        aria-label="KI"
        aria-pressed={panel === "ai"}
        onClick={() => setPanel(panel === "ai" ? null : "ai")}
        className={iconBtn + (panel === "ai" ? " !bg-accent-soft !text-accent" : "")}
      >
        <Sparkles size={19} />
      </button>
      <button type="button" aria-label="Teilen" onClick={() => setDialog("share")} className={iconBtn}>
        <Share2 size={19} />
      </button>
      {view === "editor" && (
        <Menu label="Seitenmenü" className={iconBtn} trigger={<MoreHorizontal size={20} />} items={pageMenu} align="right" />
      )}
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
