"use client";

import {
  Archive, ChevronsUpDown, Home, PanelLeftClose, MoreHorizontal, Plus, Search, Settings, Sparkles, Trash2, X,
} from "lucide-react";
import {
  DndContext, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { tagList } from "@/lib/sampleData";
import type { Page } from "@/lib/db";
import { reorderPages, setActiveWorkspace } from "@/lib/actions";
import { newPageAndOpen } from "@/lib/uiActions";
import { usePages, useWorkspaces } from "@/lib/hooks";
import { useUi } from "@/store/ui";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { Planned } from "@/components/ui/Planned";
import { Logo } from "@/components/ui/Logo";
import { chip, iconBtn } from "@/components/ui/styles";
import { KindIcon } from "@/components/kindIcon";
import { usePageMenu } from "@/components/pageMenu";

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

function SortableRow({ page }: { page: Page }) {
  const view = useUi((s) => s.view);
  const pageId = useUi((s) => s.pageId);
  const openPage = useUi((s) => s.openPage);
  const menuFor = usePageMenu();
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: page.id });

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      style={{ transform: CSS.Translate.toString(transform ? { ...transform, x: 0 } : null), transition }}
      className={
        "group flex touch-manipulation items-center rounded-md hover:bg-surface2 " +
        (view === "editor" && pageId === page.id ? "bg-accent-soft text-accent " : "") +
        (isDragging ? "relative z-10 bg-surface shadow-[var(--shadow)]" : "")
      }
    >
      <button type="button" onClick={() => openPage(page.id, page.kind)} className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2 text-left text-sm">
        <KindIcon kind={page.kind} className="shrink-0 opacity-70" />
        <span className="truncate">{page.title}</span>
      </button>
      <Menu
        label="Seitenmenü"
        className={iconBtn + " !h-7 !w-7 mr-1 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100 aria-expanded:opacity-100"}
        trigger={<MoreHorizontal size={15} />}
        items={menuFor(page)}
        align="right"
      />
    </div>
  );
}

export function Sidebar() {
  const { view, pageId, sidebarOpen, sidebarCollapsed, setSidebarOpen, setSidebarCollapsed, setView, openPage, setPanel, setDialog } = useUi();

  const { workspaces, active: activeWs } = useWorkspaces();
  const pages = usePages();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
  );

  const workspaceItems: MenuItem[] = [
    ...(workspaces ?? []).map((w): MenuItem => ({
      label: w.name,
      checked: w.id === activeWs?.id,
      onSelect: () => {
        void setActiveWorkspace(w.id);
        setView("library");
      },
    })),
    { divider: true },
    { label: "Neuer Workspace", icon: Plus, onSelect: () => setDialog("newWorkspace") },
  ];

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!pages || !over || active.id === over.id) return;
    const from = pages.findIndex((p) => p.id === active.id);
    const to = pages.findIndex((p) => p.id === over.id);
    if (from < 0 || to < 0) return;
    void reorderPages(arrayMove(pages, from, to).map((p) => p.id));
  };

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
          (sidebarOpen ? "translate-x-0" : "-translate-x-full") +
          (sidebarCollapsed ? " lg:hidden" : "")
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
            title="Seitenleiste einklappen (Strg B)"
            onClick={() => setSidebarCollapsed(true)}
            className={iconBtn + " hidden lg:inline-flex"}
          >
            <PanelLeftClose size={18} />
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
          {(pages ?? []).filter((p) => p.favorite).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => openPage(p.id, p.kind)}
              className={navBtn + (view === "editor" && pageId === p.id ? " !bg-accent-soft !text-accent" : "")}
            >
              <KindIcon kind={p.kind} className="shrink-0 text-muted" />
              <span className="truncate">{p.title}</span>
            </button>
          ))}

          {pages && !pages.some((p) => p.favorite) && (
            <p className="px-2.5 py-1 text-xs text-muted">Seiten mit Stern erscheinen hier.</p>
          )}

          <SectionTitle
            actions={
              <button
                type="button"
                aria-label="Neue Seite"
                title="Neue Seite"
                onClick={() => activeWs && void newPageAndOpen(activeWs.id)}
                className={iconBtn + " !h-6 !w-6 [@media(pointer:coarse)]:!h-10 [@media(pointer:coarse)]:!w-10"}
              >
                <Plus size={15} />
              </button>
            }
          >
            Seiten
          </SectionTitle>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={(pages ?? []).map((p) => p.id)} strategy={verticalListSortingStrategy}>
              {(pages ?? []).map((p) => (
                <SortableRow key={p.id} page={p} />
              ))}
            </SortableContext>
          </DndContext>
          {pages?.length === 0 && <p className="px-2.5 py-1 text-xs text-muted">Noch keine Seiten.</p>}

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
