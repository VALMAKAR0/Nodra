"use client";

import {
  Archive, Calculator, Waypoints, CalendarDays, ChevronsUpDown, Home, NotebookPen, PanelLeftClose, Plus, Search, Settings, Settings2, Sparkles, Trash2, X,
} from "lucide-react";
import { setActiveWorkspace } from "@/lib/actions";
import { useFolders, usePages, useWorkspaces } from "@/lib/hooks";
import { APP_VERSION } from "@/lib/version";
import { useUi } from "@/store/ui";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { Logo } from "@/components/ui/Logo";
import { iconBtn } from "@/components/ui/styles";
import { openDay } from "@/lib/daily";
import { todayIso } from "@/lib/report";
import { newPageAndOpen } from "@/lib/uiActions";
import { AreaTree } from "@/components/AreaTree";
import { mark } from "@/lib/motion";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { bannerStyle, useProfile } from "@/lib/profile";
import { useSync } from "@/lib/sync/engine";

const navBtn =
  "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm text-text transition-colors hover:bg-surface2 [@media(pointer:coarse)]:py-2.5";

export function Sidebar() {
  const { view, pageId, sidebarOpen, sidebarCollapsed, setSidebarOpen, setSidebarCollapsed, setView, openPage, setPanel, setDialog, openFolder, folderId } = useUi();

  const { workspaces, active: activeWs } = useWorkspaces();
  const pages = usePages();
  const folders = useFolders();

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

  const active = (v: string) => (view === v ? "!bg-raised font-semibold shadow-[var(--shadow-soft)]" : "");
  const home = view === "library" && !folderId;
  const todayOpen = view === "editor" && pages?.find((p) => p.id === pageId)?.daily === todayIso();
  const dock = (v: "graph" | "tools" | "archive" | "trash", label: string, Icon: typeof Home, testid?: string) => (
    <button
      type="button"
      data-testid={testid}
      onClick={() => setView(v)}
      className={"flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] text-muted transition-colors hover:bg-surface2 hover:text-text " + (view === v ? "!bg-raised !text-text shadow-[var(--shadow-soft)]" : "")}
    >
      <Icon size={18} />
      <span className="max-w-full truncate">{label}</span>
    </button>
  );

  return (
    <>
      {sidebarOpen && (
        <div className="nodra-fade fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setSidebarOpen(false)} aria-hidden="true" />
      )}
      <aside
        aria-label="Seitenleiste"
        className={
          "nd-sidebar fixed inset-y-0 left-0 z-40 flex w-[280px] flex-col overflow-hidden rounded-r-[26px] bg-chrome pt-[var(--top-gap)] transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] lg:static lg:my-2 lg:ml-2 lg:w-[272px] lg:translate-x-0 lg:rounded-[26px] lg:pt-0 " +
          (sidebarOpen ? "translate-x-0 shadow-[var(--shadow)]" : "-translate-x-[105%]") +
          (sidebarCollapsed ? " lg:hidden" : "")
        }
      >
        <div className="flex items-center gap-2 px-3 pb-2 pt-3">
          <Logo size={30} />
          <Menu
            label={`Nodra ${activeWs?.name ?? ""}, Workspace wechseln`}
            className="flex min-w-0 flex-1 items-center gap-1 rounded-xl px-2 py-1.5 text-left hover:bg-surface2"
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

        <nav className="shrink-0 space-y-0.5 px-2">
          <div className="flex items-center gap-1">
            <button type="button" data-testid="nav-home" onClick={() => openFolder(null)} className={navBtn + " min-w-0 flex-1 " + (home ? active("library") : "")}>
              <Home size={17} /> Startseite
            </button>
            <button
              type="button"
              aria-label="Neue Seite"
              title="Neue Seite"
              data-grow
              onClick={() => activeWs && void newPageAndOpen(activeWs.id, "text", "Neue Seite", null)}
              className={iconBtn + " !h-9 !w-9 shrink-0 !rounded-full bg-surface2 !text-accent [@media(pointer:coarse)]:!h-11 [@media(pointer:coarse)]:!w-11"}
            >
              <Plus size={17} />
            </button>
          </div>
          <button type="button" data-testid="nav-notes" onClick={() => setView("notes")} className={navBtn + " " + active("notes")}>
            <NotebookPen size={17} /> Notizen
          </button>
          <button type="button" data-testid="nav-today" onClick={() => activeWs && void openDay(activeWs.id)} className={navBtn + (todayOpen ? " !bg-raised font-semibold shadow-[var(--shadow-soft)]" : "")}>
            <CalendarDays size={17} /> Heute
          </button>
          <button type="button" onClick={() => setView("search")} className={navBtn + " " + active("search")}>
            <Search size={17} /> Suche
          </button>
        </nav>

        <div className="nd-scrollfade no-scrollbar min-h-0 flex-1 overflow-y-auto px-2 pb-3 pt-2">
          {activeWs && <AreaTree folders={folders ?? []} workspaceId={activeWs.id} />}
        </div>

        <div className="flex gap-1 px-2 pb-1">
          {dock("graph", "Karte", Waypoints, "nav-graph")}
          {dock("tools", "Rechner", Calculator, "nav-tools")}
          {dock("archive", "Archiv", Archive)}
          {dock("trash", "Papierkorb", Trash2)}
        </div>

        <ProfileRow />
        <div className="flex items-center gap-1 px-2 pb-[max(0.5rem,var(--sab))]">
          <button type="button" onClick={() => setPanel("ai")} className={navBtn + " !w-auto"}>
            <Sparkles size={17} className="text-accent" /> KI
          </button>
          <button type="button" onClick={() => setDialog("settings")} className={navBtn + " !w-auto flex-1"}>
            <Settings size={17} /> Einstellungen
          </button>
          <button
            type="button"
            data-testid="app-version"
            onClick={() => {
              useUi.getState().setSettingsTab("ueber");
              setDialog("settings");
            }}
            className="shrink-0 rounded-lg px-2 py-2 text-[10.5px] text-muted hover:bg-surface2 hover:text-text"
          >
            {APP_VERSION}
          </button>
        </div>
      </aside>
    </>
  );
}

const ROW_FADE = "linear-gradient(100deg, rgba(0,0,0,.3) 30%, #000 95%)";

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
    <div className="relative mx-2 mb-1 mt-1 overflow-hidden rounded-2xl bg-surface/70 p-1">
      {/* dasselbe Banner wie im Profil (Bild oder Farbverlauf), zur Schrift hin etwas zurückgenommen */}
      <span
        aria-hidden="true"
        data-testid="sidebar-banner"
        data-custom={profile.banner ? "1" : "0"}
        className={"pointer-events-none absolute inset-0 " + (profile.banner ? "opacity-60" : "")}
        style={{ ...bannerStyle(profile), maskImage: ROW_FADE, WebkitMaskImage: ROW_FADE }}
      />
      <button
        type="button"
        data-testid="profile-open"
        onClick={(e) => {
          mark("avatar", e.currentTarget.querySelector("[data-testid=avatar]"));
          setDialog("profile");
        }}
        className="relative flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-surface2/70"
      >
        <Avatar name={profile.name} email={email} color={profile.color} src={profile.avatar} size={34} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{name}</span>
          <span className={"block truncate text-xs " + (phase === "error" || phase === "locked" || phase === "login" || phase === "offline" ? "text-danger" : profile.banner ? "text-text/85" : "text-muted")}>{sub}</span>
        </span>
      </button>
    </div>
  );
}
