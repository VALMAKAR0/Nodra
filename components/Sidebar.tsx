"use client";

import {
  Archive, ChevronsUpDown, Home, MoreHorizontal, Plus, Search, Settings, Sparkles, Trash2, ArrowUpDown, Check, X,
} from "lucide-react";
import { pages, tagList, workspaces } from "@/lib/sampleData";
import { useUi } from "@/store/ui";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { Planned } from "@/components/ui/Planned";
import { Logo } from "@/components/ui/Logo";
import { chip, iconBtn } from "@/components/ui/styles";
import { KindIcon } from "@/components/kindIcon";
import { pageMenuItems } from "@/components/pageMenu";

const navBtn =
  "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-text transition-colors hover:bg-surface2";

function SectionTitle({ children, actions }: { children: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-1 mt-5 flex items-center justify-between px-2.5">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted">{children}</h3>
      <div className="flex gap-0.5">{actions}</div>
    </div>
  );
}

export function Sidebar() {
  const { view, pageId, sidebarOpen, setSidebarOpen, setView, openPage, setPanel, setDialog } = useUi();

  const workspaceItems: MenuItem[] = [
    { label: workspaces[0]!.name, icon: Check, onSelect: () => {}, checked: true },
    { label: workspaces[1]!.name, feature: "workspaceSwitch" },
    { divider: true },
    { label: "Neuer Workspace", icon: Plus, feature: "workspaceNew" },
  ];

  const active = (v: string) => (view === v ? "!bg-accent-soft !text-accent font-medium" : "");

  return (
    <>
      {sidebarOpen && (
        <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setSidebarOpen(false)} aria-hidden="true" />
      )}
      <aside
        aria-label="Seitenleiste"
        className={
          "fixed inset-y-0 left-0 z-40 flex w-[280px] flex-col border-r border-line bg-surface transition-transform duration-200 lg:static lg:translate-x-0 " +
          (sidebarOpen ? "translate-x-0" : "-translate-x-full")
        }
      >
        <div className="flex items-center gap-2 px-3 pb-2 pt-3">
          <Logo size={30} />
          <Menu
            label="Workspace wechseln"
            className="flex min-w-0 flex-1 items-center gap-1 rounded-md px-2 py-1.5 text-left hover:bg-surface2"
            trigger={
              <>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block text-sm font-semibold">Nodra</span>
                  <span className="block truncate text-[11px] text-muted">{workspaces[0]!.name}</span>
                </span>
                <ChevronsUpDown size={15} className="shrink-0 text-muted" />
              </>
            }
            items={workspaceItems}
            width={240}
          />
          <button type="button" aria-label="Seitenleiste schließen" onClick={() => setSidebarOpen(false)} className={iconBtn + " lg:hidden"}>
            <X size={18} />
          </button>
        </div>

        <nav className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          <button type="button" onClick={() => setView("library")} className={navBtn + " " + active("library")}>
            <Home size={17} /> Startseite
          </button>
          <button type="button" onClick={() => setView("search")} className={navBtn + " " + active("search")}>
            <Search size={17} /> Suche
          </button>

          <SectionTitle>Favoriten</SectionTitle>
          {pages.filter((p) => p.favorite).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => openPage(p.id)}
              className={navBtn + (view === "editor" && pageId === p.id ? " !bg-accent-soft !text-accent" : "")}
            >
              <KindIcon kind={p.kind} className="shrink-0 text-muted" />
              <span className="truncate">{p.title}</span>
            </button>
          ))}

          <SectionTitle
            actions={
              <>
                <Planned k="pageReorder" label="Seiten sortieren" className={iconBtn + " !h-6 !w-6"}>
                  <ArrowUpDown size={14} />
                </Planned>
                <Planned k="newPage" label="Neue Seite" className={iconBtn + " !h-6 !w-6"}>
                  <Plus size={15} />
                </Planned>
              </>
            }
          >
            Seiten
          </SectionTitle>
          {pages.map((p) => (
            <div
              key={p.id}
              className={
                "group flex items-center rounded-md hover:bg-surface2 " +
                (view === "editor" && pageId === p.id ? "bg-accent-soft text-accent" : "")
              }
            >
              <button type="button" onClick={() => openPage(p.id)} className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2 text-left text-sm">
                <KindIcon kind={p.kind} className="shrink-0 opacity-70" />
                <span className="truncate">{p.title}</span>
              </button>
              <Menu
                label="Seitenmenü"
                className={iconBtn + " !h-7 !w-7 mr-1 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100"}
                trigger={<MoreHorizontal size={15} />}
                items={pageMenuItems}
                align="right"
              />
            </div>
          ))}

          <SectionTitle>Tags</SectionTitle>
          <div className="flex flex-wrap gap-1.5 px-2.5">
            {tagList.map((t) => (
              <Planned key={t} k="tags" className={chip + " !px-2.5 !py-0.5"}>
                # {t}
              </Planned>
            ))}
          </div>

          <div className="mt-5 border-t border-line pt-3">
            <button type="button" onClick={() => setView("trash")} className={navBtn + " " + active("trash")}>
              <Trash2 size={17} /> Papierkorb
            </button>
            <button type="button" onClick={() => setView("archive")} className={navBtn + " " + active("archive")}>
              <Archive size={17} /> Archiv
            </button>
          </div>
        </nav>

        <div className="flex gap-1 border-t border-line p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <button type="button" onClick={() => setPanel("ai")} className={navBtn + " flex-1"}>
            <Sparkles size={17} className="text-accent" /> KI
          </button>
          <button type="button" onClick={() => setDialog("settings")} className={navBtn + " flex-1"}>
            <Settings size={17} /> Einstellungen
          </button>
        </div>
      </aside>
    </>
  );
}
