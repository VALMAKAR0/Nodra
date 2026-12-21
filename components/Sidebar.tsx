"use client";

import {
  Archive, ArrowUpDown, Calculator, Waypoints, CalendarDays, ChevronsUpDown, FolderPlus, Home, NotebookPen, PanelLeftClose, Plus, Search, Settings, Settings2, Sparkles, Trash2, X,
} from "lucide-react";
import { setActiveWorkspace } from "@/lib/actions";
import { newPageAndOpen } from "@/lib/uiActions";
import { isOwnArea, tagStyle, useAllTags, useFolders, usePages, useTagColors, useWorkspaces } from "@/lib/hooks";
import { colorOf } from "@/lib/tags";
import { APP_VERSION } from "@/lib/version";
import { useUi } from "@/store/ui";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { Logo } from "@/components/ui/Logo";
import { chip, iconBtn } from "@/components/ui/styles";
import { KindIcon } from "@/components/kindIcon";
import { openDay } from "@/lib/daily";
import { todayIso } from "@/lib/report";
import { PageTree } from "@/components/PageTree";
import { TREE_SORTS, type TreeSort } from "@/lib/order";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { useProfile } from "@/lib/profile";
import { useSync } from "@/lib/sync/engine";

function useTreeSort(): [TreeSort, (s: TreeSort) => void] {
  const [v, setV] = useState<TreeSort>("own");
  useEffect(() => {
    try {
      const s = localStorage.getItem("nodra-tree-sort") as TreeSort | null;
      if (s && TREE_SORTS.some(([k]) => k === s)) setV(s);
    } catch {}
  }, []);
  return [
    v,
    (n) => {
      setV(n);
      try {
        localStorage.setItem("nodra-tree-sort", n);
      } catch {}
    },
  ];
}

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
  const { view, pageId, sidebarOpen, sidebarCollapsed, setSidebarOpen, setSidebarCollapsed, setView, openPage, setPanel, setDialog, openFolder, setTag, tag } = useUi();

  const { workspaces, active: activeWs } = useWorkspaces();
  const pages = usePages();
  const folders = useFolders();
  const tags = useAllTags();
  const tagColors = useTagColors();
  const [treeSort, setTreeSort] = useTreeSort();

  const workspaceItems: MenuItem[] = [
    ...(workspaces ?? []).map((w): MenuItem => ({
      label: w.name,
      checked: w.id === activeWs?.id,
      onSelect: () => {
        void setActiveWorkspace(w.id);
        openFolder(null);
      },
    })),
    { divider: true },
    { label: "Neuer Workspace", icon: Plus, onSelect: () => setDialog("newWorkspace") },
    { label: "Workspaces bearbeiten", icon: Settings2, onSelect: () => setDialog("workspace") },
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
          "fixed inset-y-0 left-0 z-40 flex w-[280px] flex-col border-r border-line glass pt-[var(--top-gap)] transition-transform duration-200 lg:static lg:translate-x-0 lg:pt-0 " +
          (sidebarOpen ? "translate-x-0" : "-translate-x-full") +
          (sidebarCollapsed ? " lg:hidden" : "")
        }
      >
        <div className="flex items-center gap-2 px-3 pb-2 pt-3">
          <Logo size={30} />
          <Menu
            label={`Nodra ${activeWs?.name ?? ""}, Workspace wechseln`}
            className="flex min-w-0 flex-1 items-center gap-1 rounded-md px-2 py-1.5 text-left hover:bg-surface2"
            trigger={
              <>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="font-display block text-base font-semibold">Nodra</span>
                  <span className="block truncate text-[11px] text-muted">{activeWs?.name ?? ""}</span>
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
          <button
            type="button"
            aria-label="Seitenleiste einklappen"
            title="Seitenleiste einklappen"
            onClick={() => setSidebarCollapsed(true)}
            className={iconBtn + " max-lg:hidden"}
          >
            <PanelLeftClose size={18} />
          </button>
        </div>

        <nav className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          <button type="button" onClick={() => openFolder(null)} className={navBtn + " " + active("library")}>
            <Home size={17} /> Startseite
          </button>
          <button type="button" data-testid="nav-notes" onClick={() => setView("notes")} className={navBtn + " " + active("notes")}>
            <NotebookPen size={17} /> Notizen
          </button>
          <button type="button" data-testid="nav-today" onClick={() => activeWs && void openDay(activeWs.id)} className={navBtn + (view === "editor" && pages?.find((p) => p.id === pageId)?.daily === todayIso() ? " !bg-accent-soft !text-accent font-medium" : "")}>
            <CalendarDays size={17} /> Heute
          </button>
          <button type="button" onClick={() => setView("search")} className={navBtn + " " + active("search")}>
            <Search size={17} /> Suche
          </button>
          <button type="button" data-testid="nav-graph" onClick={() => setView("graph")} className={navBtn + " " + active("graph")}>
            <Waypoints size={17} /> Karte
          </button>
          <button type="button" data-testid="nav-tools" onClick={() => setView("tools")} className={navBtn + " " + active("tools")}>
            <Calculator size={17} /> Rechner
          </button>

          <SectionTitle>Favoriten</SectionTitle>
          {(pages ?? []).filter((p) => p.favorite).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => openPage(p.id, p.kind)}
              className={navBtn + (view === "editor" && pageId === p.id ? " !bg-accent-soft !text-accent" : "")}
            >
              <KindIcon kind={p.kind} note={p.note} className="shrink-0 text-muted" />
              <span className="truncate">{p.title}</span>
            </button>
          ))}

          {pages && !pages.some((p) => p.favorite) && (
            <p className="px-2.5 py-1 text-xs text-muted">Seiten mit Stern erscheinen hier.</p>
          )}

          {activeWs && (
            <PageTree
              pages={(pages ?? []).filter((p) => !isOwnArea(p))}
              folders={folders ?? []}
              workspaceId={activeWs.id}
              sort={treeSort}
              header={
                <SectionTitle
                  actions={
                    <>
                      <Menu
                        label="Seiten sortieren"
                        width={200}
                        className={iconBtn + " !h-6 !w-6 [@media(pointer:coarse)]:!h-10 [@media(pointer:coarse)]:!w-10 " + (treeSort !== "own" ? "!text-accent" : "")}
                        trigger={<ArrowUpDown size={14} />}
                        items={TREE_SORTS.map(([k, l]) => ({ label: l, checked: treeSort === k, onSelect: () => setTreeSort(k) }))}
                        align="right"
                      />
                      <button
                        type="button"
                        aria-label="Neuer Ordner"
                        title="Neuer Ordner"
                        onClick={() => setDialog("folder", "new:root")}
                        className={iconBtn + " !h-6 !w-6 [@media(pointer:coarse)]:!h-10 [@media(pointer:coarse)]:!w-10"}
                      >
                        <FolderPlus size={15} />
                      </button>
                      <button
                        type="button"
                        aria-label="Neue Seite"
                        title="Neue Seite"
                        onClick={() => void newPageAndOpen(activeWs.id, "text", "Neue Seite", null)}
                        className={iconBtn + " !h-6 !w-6 [@media(pointer:coarse)]:!h-10 [@media(pointer:coarse)]:!w-10"}
                      >
                        <Plus size={15} />
                      </button>
                    </>
                  }
                >
                  Seiten
                </SectionTitle>
              }
            />
          )}
          {pages?.filter((p) => !isOwnArea(p)).length === 0 && !folders?.length && <p className="px-2.5 py-1 text-xs text-muted">Noch keine Seiten.</p>}

          <SectionTitle
            actions={
              <button type="button" aria-label="Tags verwalten" title="Tags verwalten" data-testid="tags-manage" onClick={() => setDialog("tags")} className={iconBtn + " !h-6 !w-6 [@media(pointer:coarse)]:!h-10 [@media(pointer:coarse)]:!w-10"}>
                <Settings2 size={14} />
              </button>
            }
          >
            Tags
          </SectionTitle>
          {tags.length ? (
            <div className="flex flex-wrap gap-1.5 px-2.5">
              {tags.slice(0, 30).map((t) => (
                <button
                  key={t.tag}
                  type="button"
                  style={tag === t.tag ? undefined : tagStyle(colorOf(tagColors, t.tag))}
                  aria-pressed={tag === t.tag}
                  onClick={() => setTag(tag === t.tag ? null : t.tag)}
                  className={chip + " !px-2.5 !py-0.5 [@media(pointer:coarse)]:!py-1.5 " + (tag === t.tag ? "!border-accent !bg-accent-soft !text-accent" : "")}
                >
                  #{t.tag} <span className="opacity-60">{t.n}</span>
                </button>
              ))}
              {tags.length > 30 && (
                <button type="button" onClick={() => setDialog("tags")} className={chip + " !px-2.5 !py-0.5"}>
                  +{tags.length - 30} weitere
                </button>
              )}
            </div>
          ) : (
            <p className="px-2.5 py-1 text-xs text-muted">Tags vergibst du unter dem Seitentitel oder mit #wort im Text.</p>
          )}

          <div className="mt-5 border-t border-line pt-3">
            <button type="button" onClick={() => setView("trash")} className={navBtn + " " + active("trash")}>
              <Trash2 size={17} /> Papierkorb
            </button>
            <button type="button" onClick={() => setView("archive")} className={navBtn + " " + active("archive")}>
              <Archive size={17} /> Archiv
            </button>
          </div>
        </nav>

        <ProfileRow />
        <div className="flex gap-1 p-2 pb-1 pt-0">
          <button type="button" onClick={() => setPanel("ai")} className={navBtn + " flex-1"}>
            <Sparkles size={17} className="text-accent" /> KI
          </button>
          <button type="button" onClick={() => setDialog("settings")} className={navBtn + " flex-1"}>
            <Settings size={17} /> Einstellungen
          </button>
        </div>
        <button
          type="button"
          data-testid="app-version"
          onClick={() => {
            useUi.getState().setSettingsTab("ueber");
            setDialog("settings");
          }}
          className="-mt-1 px-4 pb-[max(0.4rem,var(--sab))] text-left text-[10.5px] text-muted hover:text-text"
        >
          Nodra {APP_VERSION}
        </button>
      </aside>
    </>
  );
}

/** Profil unten in der Seitenleiste: Avatar, Name und Stand des Kontos. Antippen öffnet das Profil. */
function ProfileRow() {
  const profile = useProfile();
  const email = useSync((s) => s.email);
  const phase = useSync((s) => s.phase);
  const setDialog = useUi((s) => s.setDialog);
  const signedIn = phase !== "off";
  const name = profile.name.trim() || (email ? email.split("@")[0] : "") || "Profil";
  const sub = !signedIn ? "Anmelden und synchronisieren" : phase === "syncing" ? "Gleicht ab …" : phase === "offline" ? "Offline" : phase === "error" || phase === "locked" || phase === "login" ? "Braucht dich" : "Synchron";
  return (
    <div className="relative border-t border-line p-2 pb-1">
      {profile.banner && (
        // Banner aus dem Profil schimmert leise durch und blendet nach oben aus
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{ backgroundImage: `url(${profile.banner})`, backgroundSize: "cover", backgroundPosition: `50% ${profile.bannerY}%`, maskImage: "linear-gradient(to top, #000 10%, transparent 95%)", WebkitMaskImage: "linear-gradient(to top, #000 10%, transparent 95%)" }}
        />
      )}
      <button
        type="button"
        data-testid="profile-open"
        onClick={() => setDialog("profile")}
        className="relative flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface2/70"
      >
        <Avatar name={profile.name} email={email} color={profile.color} src={profile.avatar} size={34} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{name}</span>
          <span className={"block truncate text-xs " + (phase === "error" || phase === "locked" || phase === "login" || phase === "offline" ? "text-danger" : "text-muted")}>{sub}</span>
        </span>
      </button>
    </div>
  );
}
