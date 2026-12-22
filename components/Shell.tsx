"use client";

import { TagsDialog } from "@/components/dialogs/TagsDialog";
import { AreaDialog } from "@/components/dialogs/AreaDialog";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { prefetchExport } from "@/lib/export";
import { Capacitor } from "@capacitor/core";
import { useUi } from "@/store/ui";
import { Sidebar } from "@/components/Sidebar";
import { Topbar } from "@/components/Topbar";
import { Library } from "@/components/Library";
import { EditorView } from "@/components/editor/EditorView";
import { SearchView } from "@/components/views/SearchView";
import { ToolsView } from "@/components/views/ToolsView";
import { GraphView } from "@/components/views/GraphView";
import { TrashView, ArchiveView } from "@/components/views/TrashArchive";
import { SidePanel } from "@/components/panels/SidePanel";
import { CommandPalette } from "@/components/dialogs/CommandPalette";
import { SettingsDialog } from "@/components/dialogs/SettingsDialog";
import { ChoiceHost } from "@/components/editor/ChoiceHost";
import { BusyHost } from "@/components/BusyHost";
import { ExportDialog, ImportDialog, ShareDialog } from "@/components/dialogs/ExportImportShare";
import { FeaturePopoverHost } from "@/components/ui/FeaturePopoverHost";
import { LinkDialog } from "@/components/dialogs/LinkDialog";
import { FormulaDialog } from "@/components/dialogs/FormulaDialog";
import { ImageEditor } from "@/components/dialogs/ImageEditor";
import { DrawingOverlay } from "@/components/draw/DrawingOverlay";
import { EmptyTrashDialog, FolderDialog, MoveDialog, NewWorkspaceDialog, RenameDialog, WorkspaceDialog } from "@/components/dialogs/PageDialogs";
import { setOriginPage } from "@/lib/attachments";
import { animateTheme, applyLook, loadLook } from "@/lib/appearance";
import { applyTypo, loadTypo } from "@/lib/typography";
import { initErrorLog } from "@/lib/errorLog";
import { markSeen, seenVersion } from "@/lib/whatsNew";
import { APP_VERSION } from "@/lib/version";
import { WhatsNewDialog } from "@/components/dialogs/WhatsNew";
import { ProfileDialog } from "@/components/dialogs/ProfileDialog";
import { Intro, introDue } from "@/components/Intro";
import { FeedbackDialog } from "@/components/dialogs/Feedback";
import { ensureSeed, purgeTrash, trashDays, requestPersistentStorage } from "@/lib/actions";
import { useWorkspaces } from "@/lib/hooks";
import { usePwaSetup } from "@/lib/pwa";
import { setupInsets } from "@/lib/insets";
import { useUpdate } from "@/lib/update";
import { usePageIndexSync } from "@/lib/pageIndex";
import { backfillIndex } from "@/lib/indexer";
import { UpdateBanner, UpdateDialog } from "@/components/UpdateUi";
import { Minimize2 } from "lucide-react";
import { BackupBanner } from "@/components/BackupBanner";
import { ReportReminder } from "@/components/report/ReportReminder";
import { BottomBar } from "@/components/BottomBar";
import { NotesView } from "@/components/views/NotesView";
import { SplitView } from "@/components/SplitView";
import { usePhoneView } from "@/lib/phoneView";
import { useAppLinks } from "@/lib/appLinks";
import { initSync } from "@/lib/sync/engine";
import { useShareInbox } from "@/lib/share";
import { OnlineToast } from "@/components/OfflineStatus";
import { ToastHost } from "@/components/Toast";
import { growInto, watchTaps } from "@/lib/motion";
import { installBack, runBack, setBackFallback, useBack } from "@/lib/back";
import { useEditorStore } from "@/store/editor";

export function Shell() {
  const { view, dialog, theme, setTheme, setDialog, setSidebarCollapsed, setSpellcheck } = useUi();
  const { active } = useWorkspaces();
  const mainRef = useRef<HTMLElement>(null);
  const [intro, setIntro] = useState(false);
  // Einleitung: beim ersten Öffnen (nach dem Ladebildschirm) und auf Wunsch aus dem Profil
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (introDue()) {
      const wait = () => (document.getElementById("nodra-splash") && !document.getElementById("nodra-splash")!.classList.contains("is-done") ? (timer = setTimeout(wait, 400)) : (timer = setTimeout(() => setIntro(true), 500)));
      wait();
    }
    const again = () => setIntro(true);
    window.addEventListener("nodra-intro", again);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("nodra-intro", again);
    };
  }, []);
  usePwaSetup();
  usePageIndexSync();
  const panel = useUi((s) => s.panel);
  const sidebarOpen = useUi((s) => s.sidebarOpen);
  const focus = useUi((s) => s.focus);
  const phone = usePhoneView();
  useAppLinks(active?.id);
  useEffect(() => void initSync(), []);
  useShareInbox(active?.id);

  // Zurück-Geste: offene Ebenen schließen, zuletzt vorherige Ansicht
  useEffect(() => {
    // Web-App: Export-Bausteine vorab holen (die APK hat alles dabei)
    if (navigator.onLine && !Capacitor.isNativePlatform()) prefetchExport();
  }, []);

  useEffect(() => {
    installBack();
    (window as unknown as { __nodraBack?: () => boolean }).__nodraBack = runBack;
    type Loc = { view: string; pageId: string | null; folderId: string | null; tag: string | null; mode?: string };
    const hist: Loc[] = [];
    let restoring = false;
    const locOf = (s: Loc): Loc => ({ view: s.view, pageId: s.pageId, folderId: s.folderId, tag: s.tag, mode: s.mode });
    const same = (a: Loc, b: Loc) => a.view === b.view && a.pageId === b.pageId && a.folderId === b.folderId && a.tag === b.tag;
    const unsub = useUi.subscribe((s, prev) => {
      const a = locOf(prev as Loc);
      const b = locOf(s as Loc);
      if (same(a, b) || restoring) return;
      hist.push(a);
      if (hist.length > 50) hist.shift();
    });
    setBackFallback(() => {
      const ui = useUi.getState();
      let to = hist.pop();
      while (to && same(to, locOf(ui as Loc))) to = hist.pop();
      if (!to) {
        if (ui.view === "library" && !ui.folderId && !ui.tag) return false;
        to = { view: "library", pageId: null, folderId: null, tag: null };
      }
      restoring = true;
      useUi.setState({ view: to.view as typeof ui.view, pageId: to.pageId, folderId: to.folderId, tag: to.tag, ...(to.mode ? { mode: to.mode as typeof ui.mode } : {}), sidebarOpen: false, panel: null });
      restoring = false;
      return true;
    });
    return () => {
      unsub();
      setBackFallback(null);
    };
  }, []);
  useBack(!!dialog, () => {
    if (useUi.getState().dialog === "imageEdit") useEditorStore.getState().setImageEdit(null);
    setDialog(null);
    return true;
  });
  const picking = useUi((s) => s.picking);
  useBack(picking, () => {
    useUi.getState().setPicking(false);
    return true;
  });
  useEffect(() => {
    if (!picking) return;
    const esc = (e: KeyboardEvent) => {
      // Fenster und Menüs schließen zuerst sich selbst
      if (e.key === "Escape" && !useUi.getState().dialog && !document.querySelector("[role=menu]")) useUi.getState().setPicking(false);
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [picking]);
  useBack(focus, () => {
    useUi.getState().setFocus(false);
    return true;
  });
  useBack(!!panel, () => {
    useUi.getState().setPanel(null);
    return true;
  });
  useBack(sidebarOpen, () => {
    useUi.getState().setSidebarOpen(false);
    return true;
  });

  useEffect(() => {
    const done = () => {
      const el = document.getElementById("nodra-splash");
      if (!el) return;
      // Der Ablauf braucht gut 5 Sekunden. Bei reduzierter Bewegung und in automatischen Tests kürzer, Antippen überspringt ihn.
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const auto = navigator.webdriver && !location.search.includes("splash");
      const total = auto ? 0 : calm ? 700 : 4300;
      const hide = () => el.classList.add("is-done");
      const t = setTimeout(hide, Math.max(0, total - performance.now()));
      el.addEventListener("pointerdown", () => {
        if (performance.now() > 1200) {
          clearTimeout(t);
          hide();
        }
      });
    };
    setOriginPage(useUi.getState().pageId);
    const unsub = useUi.subscribe((st) => setOriginPage(st.pageId));
    void ensureSeed()
      .then((seeded) => {
        if (seeded && useUi.getState().view === "library" && !useUi.getState().pageId) useUi.getState().openPage(seeded.start, "text");
      })
      .catch(() => {})
      .then(done)
      .then(requestPersistentStorage)
      .then(() => purgeTrash(trashDays()))
      .then(() => backfillIndex())
      .catch(() => {});
    const safety = setTimeout(done, 4000);
    return () => {
      clearTimeout(safety);
      unsub();
    };
  }, []);

  useEffect(() => setupInsets(), []);
  useEffect(() => watchTaps(), []);
  useEffect(() => applyLook(loadLook()), []);
  useEffect(() => applyTypo(loadTypo()), []);
  useEffect(() => initErrorLog(), []);
  // nach einem Update die Neuerungen zeigen; bei Erstinstallation nur merken
  useEffect(() => {
    const seen = seenVersion();
    if (!seen) return markSeen();
    if (seen === APP_VERSION) return;
    const t = setTimeout(() => {
      if (!useUi.getState().dialog) useUi.getState().setDialog("whatsnew");
      else markSeen();
    }, 1800);
    return () => clearTimeout(t);
  }, []);
  const pageKey = useUi((s) => s.view);
  const activeId = (active as { id?: string } | null | undefined)?.id;
  const openedPage = useUi((s) => s.pageId);
  const openedFolder = useUi((s) => s.folderId);
  // Auswahl gilt nur für die Ansicht und den Ordner, in denen sie begonnen wurde
  useEffect(() => useUi.getState().clearPick(), [view, openedFolder]);
  useLayoutEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    el.classList.remove("nodra-view");
    // aus einer Karte geöffnet: das Fenster wächst aus ihr heraus, sonst blendet es weich ein
    if (growInto(el)) return;
    void el.offsetWidth;
    el.classList.add("nodra-view");
  }, [pageKey, activeId, openedPage, openedFolder]);

  useEffect(() => {
    const t = setTimeout(() => void useUpdate.getState().check(), 1500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("nodra-theme");
      if (saved === "light" || saved === "dark" || saved === "system") setTheme(saved);
      if (localStorage.getItem("nodra-sidebar") === "collapsed") setSidebarCollapsed(true);
      if (localStorage.getItem("nodra-spell") === "off") setSpellcheck(false);
      if (localStorage.getItem("nodra-paper") === "on") useUi.getState().setPaper(true);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const themeFirst = useRef(true);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () =>
      document.documentElement.classList.toggle("dark", theme === "dark" || (theme === "system" && mq.matches));
    const want = theme === "dark" || (theme === "system" && mq.matches);
    if (themeFirst.current || document.documentElement.classList.contains("dark") === want) apply();
    else animateTheme(apply);
    themeFirst.current = false;
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setDialog(useUi.getState().dialog === "palette" ? null : "palette");
      }
      // Fokusmodus: Strg+Umschalt+F an, Esc aus
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        const st = useUi.getState();
        if (st.view === "editor") st.setFocus(!st.focus);
      }
      if (e.key === "Escape" && useUi.getState().focus && !useUi.getState().dialog && !document.querySelector('[role="dialog"], [role="menu"]')) useUi.getState().setFocus(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setDialog]);

  return (
    <div className={"nodra-ambient flex h-dvh overflow-clip pt-[var(--top-gap)] " + (focus ? "is-focus " : "") + (phone && !focus ? "has-bb" : "")}>
      {!focus && <Sidebar />}
      <div className="flex min-w-0 flex-1 flex-col">
        {!focus && (
          <>
            <UpdateBanner />
            <BackupBanner />
            <ReportReminder />
          </>
        )}
        <OnlineToast />
        {!focus && <Topbar />}
        {focus && (
          <button
            type="button"
            data-testid="focus-exit"
            onClick={() => useUi.getState().setFocus(false)}
            className="fixed right-3 top-[max(0.75rem,env(safe-area-inset-top))] z-50 inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/80 px-3 py-1.5 text-xs font-medium text-muted opacity-60 backdrop-blur transition-opacity hover:opacity-100 focus-visible:opacity-100 [@media(pointer:coarse)]:py-2.5"
          >
            <Minimize2 size={14} /> Fokus beenden
          </button>
        )}
        <div className="flex min-h-0 flex-1">
          <main ref={mainRef} data-view={view} className={"min-w-0 flex-1 " + (view === "editor" ? "nodra-page" : "")}>
            {!active && <div className="h-full" aria-busy="true" />}
            {active && view === "library" && <Library />}
            {active && view === "notes" && <NotesView />}
            {active && view === "editor" && (
              <SplitView>
                <EditorView />
              </SplitView>
            )}
            {active && view === "search" && <SearchView />}
            {active && view === "tools" && <ToolsView />}
            {active && view === "graph" && <GraphView />}
            {active && view === "trash" && <TrashView />}
            {active && view === "archive" && <ArchiveView />}
          </main>
          <SidePanel />
        </div>
        <BottomBar />
      </div>

      {dialog === "palette" && <CommandPalette />}
      {dialog === "settings" && <SettingsDialog />}
      {dialog === "update" && <UpdateDialog />}
      {dialog === "whatsnew" && <WhatsNewDialog />}
      {dialog === "profile" && <ProfileDialog />}
      {dialog === "feedback" && <FeedbackDialog />}
      {dialog === "export" && <ExportDialog />}
      {dialog === "import" && <ImportDialog />}
      {dialog === "share" && <ShareDialog />}
      {dialog === "rename" && <RenameDialog />}
      {dialog === "link" && <LinkDialog />}
      {dialog === "formula" && <FormulaDialog />}
      {dialog === "imageEdit" && <ImageEditor />}
      <DrawingOverlay />
      {dialog === "move" && <MoveDialog />}
      {dialog === "newWorkspace" && <NewWorkspaceDialog />}
      {dialog === "workspace" && <WorkspaceDialog />}
      {dialog === "folder" && <FolderDialog />}
      {dialog === "area" && <AreaDialog />}
      {dialog === "tags" && <TagsDialog />}
      {dialog === "emptyTrash" && <EmptyTrashDialog />}
      <FeaturePopoverHost />
      <ChoiceHost />
      <BusyHost />
      <ToastHost />
      {intro && <Intro onClose={() => setIntro(false)} />}
    </div>
  );
}
