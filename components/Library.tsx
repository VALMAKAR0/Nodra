"use client";

import { useEffect, useState } from "react";
import {
  ArrowUpDown, ChevronRight, Download, FileText, FileUp, Folder as FolderIcon, FolderPlus, Hash, LayoutGrid, List, MoreHorizontal, Network, PenLine, Plus,
  Ruler, Star, X,
} from "lucide-react";
import { DndContext, MouseSensor, TouchSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import type { Folder, Page } from "@/lib/db";
import { movePageToFolder, toggleFavorite } from "@/lib/actions";
import { formatWhen } from "@/lib/format";
import { newPageAndOpen } from "@/lib/uiActions";
import { pageTags, useFolders, usePages, useWorkspaces } from "@/lib/hooks";
import { promptInstall, usePwa } from "@/lib/pwa";
import { useUi } from "@/store/ui";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { chip, iconBtn, primaryBtn } from "@/components/ui/styles";
import { PageThumb } from "@/components/PageThumb";
import { KindIcon } from "@/components/kindIcon";
import { thumbKind, usePageMenu } from "@/components/pageMenu";
import { useFolderMenu } from "@/components/PageTree";

type KindFilter = "all" | "text" | "drawing" | "freehand" | "mindmap";
type Sort = "updated" | "created" | "name" | "own";
const KINDS: [KindFilter, string][] = [
  ["all", "Alle"],
  ["text", "Seiten"],
  ["drawing", "Zeichnungen"],
  ["freehand", "Freihand"],
  ["mindmap", "Mindmaps"],
];
const SORTS: [Sort, string][] = [
  ["updated", "Zuletzt geändert"],
  ["created", "Erstellt"],
  ["name", "Name"],
  ["own", "Eigene Reihenfolge"],
];

function sortPages(list: Page[], sort: Sort) {
  const l = [...list];
  if (sort === "updated") l.sort((a, b) => b.updated_at - a.updated_at);
  if (sort === "created") l.sort((a, b) => b.created_at - a.created_at);
  if (sort === "name") l.sort((a, b) => a.title.localeCompare(b.title, "de", { numeric: true }));
  if (sort === "own") l.sort((a, b) => a.order - b.order);
  return l;
}

function usePref<T extends string>(key: string, init: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(init);
  useEffect(() => {
    try {
      const s = localStorage.getItem(key);
      if (s) setV(s as T);
    } catch {}
  }, [key]);
  return [
    v,
    (n: T) => {
      setV(n);
      try {
        localStorage.setItem(key, n);
      } catch {}
    },
  ];
}

function Draggable({ id, children }: { id: string; children: React.ReactNode }) {
  const { setNodeRef, listeners, attributes, transform, isDragging } = useDraggable({ id });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      role={undefined}
      tabIndex={undefined}
      style={transform ? { transform: `translate(${transform.x}px, ${transform.y}px)` } : undefined}
      className={"touch-manipulation " + (isDragging ? "relative z-20 opacity-80 shadow-[var(--shadow)]" : "")}
    >
      {children}
    </div>
  );
}

function FolderTile({ folder, count, workspaceId }: { folder: Folder; count: number; workspaceId: string }) {
  const { setNodeRef, isOver } = useDroppable({ id: "f:" + folder.id });
  const openFolder = useUi((s) => s.openFolder);
  const menu = useFolderMenu();
  return (
    <div
      ref={setNodeRef}
      data-folder-tile={folder.id}
      className={"group relative flex items-center gap-1 rounded-xl border bg-surface transition-colors " + (isOver ? "border-accent bg-accent-soft" : "border-line hover:border-accent")}
    >
      <button type="button" onClick={() => openFolder(folder.id)} className="flex min-w-0 flex-1 items-center gap-3 px-3.5 py-3 text-left">
        <FolderIcon size={20} className="shrink-0 fill-accent-soft text-accent" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{folder.name}</span>
          <span className="text-xs text-muted">{count === 1 ? "1 Eintrag" : `${count} Einträge`}</span>
        </span>
      </button>
      <Menu label="Ordnermenü" className={iconBtn + " mr-1 !h-8 !w-8"} trigger={<MoreHorizontal size={16} />} items={menu(folder, workspaceId)} align="right" />
    </div>
  );
}

function Crumb({ id, label, onClick, last }: { id: string; label: string; onClick: () => void; last: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled: last });
  return (
    <button
      ref={setNodeRef}
      type="button"
      onClick={onClick}
      className={"rounded-md px-1.5 py-0.5 " + (last ? "font-semibold text-text" : "text-muted hover:bg-surface2 hover:text-text") + (isOver ? " bg-accent-soft ring-1 ring-accent" : "")}
    >
      {label}
    </button>
  );
}

function FavButton({ page, className }: { page: Page; className: string }) {
  return (
    <button
      type="button"
      aria-label={page.favorite ? "Aus Favoriten entfernen" : "Zu Favoriten"}
      aria-pressed={page.favorite}
      title={page.favorite ? "Aus Favoriten entfernen" : "Zu Favoriten"}
      onClick={() => void toggleFavorite(page.id)}
      className={className}
    >
      <Star size={16} className={page.favorite ? "fill-accent text-accent" : ""} />
    </button>
  );
}

function PageCard({ page }: { page: Page }) {
  const open = useUi((s) => s.openPage);
  const menuFor = usePageMenu();
  return (
    <article className="group relative overflow-hidden rounded-xl border border-line bg-surface transition-shadow hover:shadow-[var(--shadow)]">
      <button type="button" onClick={() => open(page.id, page.kind)} className="block w-full text-left">
        <div className="aspect-[5/3] w-full overflow-hidden border-b border-line">
          <PageThumb kind={thumbKind(page)} src={page.kind === "drawing" || page.kind === "freehand" ? page.thumb : undefined} />
        </div>
        <div className="space-y-1 p-3">
          <div className="flex items-center gap-2">
            <KindIcon kind={page.kind} size={15} className="shrink-0 text-accent" />
            <h3 className="truncate text-sm font-semibold">{page.title}</h3>
          </div>
          <p className="text-xs text-muted">{formatWhen(page.updated_at)}</p>
        </div>
      </button>
      <div className="absolute right-1.5 top-1.5 flex gap-1 rounded-lg bg-surface/90 p-0.5 opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:transition-opacity [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100 has-[[aria-expanded=true]]:opacity-100">
        <FavButton page={page} className={iconBtn + " !h-8 !w-8"} />
        <Menu label="Seitenmenü" className={iconBtn + " !h-8 !w-8"} trigger={<MoreHorizontal size={16} />} items={menuFor(page)} align="right" />
      </div>
    </article>
  );
}

function PageRow({ page }: { page: Page }) {
  const open = useUi((s) => s.openPage);
  const menuFor = usePageMenu();
  return (
    <div className="flex items-center gap-1 border-b border-line last:border-0 hover:bg-surface2">
      <button type="button" onClick={() => open(page.id, page.kind)} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left">
        <KindIcon kind={page.kind} className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{page.title}</span>
        <span className="hidden w-32 shrink-0 text-xs text-muted sm:block">{formatWhen(page.updated_at)}</span>
      </button>
      <FavButton page={page} className={iconBtn} />
      <Menu label="Seitenmenü" className={iconBtn + " mr-2"} trigger={<MoreHorizontal size={16} />} items={menuFor(page)} align="right" />
    </div>
  );
}

export function Library() {
  const layout = useUi((s) => s.layout);
  const setLayout = useUi((s) => s.setLayout);
  const setDialog = useUi((s) => s.setDialog);
  const folderId = useUi((s) => s.folderId);
  const openFolder = useUi((s) => s.openFolder);
  const tag = useUi((s) => s.tag);
  const setTag = useUi((s) => s.setTag);
  const installDismissed = useUi((s) => s.installDismissed);
  const dismissInstall = useUi((s) => s.dismissInstall);
  const pwa = usePwa();
  const { active } = useWorkspaces();
  const all = usePages() ?? [];
  const folders = useFolders() ?? [];
  const [kind, setKind] = usePref<KindFilter>("nodra-lib-kind", "all");
  const [sort, setSort] = usePref<Sort>("nodra-lib-sort", "updated");
  const folderMenu = useFolderMenu();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 8 } }),
  );

  const known = new Set(folders.map((f) => f.id));
  const cur = folderId && known.has(folderId) ? folders.find((f) => f.id === folderId)! : null;
  const fid = cur?.id ?? null;
  const parentOf = (f: Folder) => (f.parent_id && known.has(f.parent_id) ? f.parent_id : null);
  const folderOf = (p: Page) => (p.folder_id && known.has(p.folder_id) ? p.folder_id : null);
  const path: Folder[] = [];
  for (let f = cur; f && path.length < 20; f = parentOf(f) ? folders.find((x) => x.id === parentOf(f!)) ?? null : null) path.unshift(f);

  const byKind = (p: Page) => kind === "all" || p.kind === kind;
  const tl = tag?.toLowerCase();
  const pages = sortPages(
    all.filter((p) => byKind(p) && (tl ? pageTags(p).some((t) => t.toLowerCase() === tl) : folderOf(p) === fid)),
    sort,
  );
  const subFolders = tag ? [] : folders.filter((f) => parentOf(f) === fid);
  const countIn = (id: string) => all.filter((p) => folderOf(p) === id).length + folders.filter((f) => parentOf(f) === id).length;
  const recent = [...all].sort((a, b) => b.updated_at - a.updated_at).slice(0, 4);
  const showRecent = !fid && !tag && all.length > 4;

  const showInstall = !installDismissed && !pwa.installed && (pwa.event !== null || pwa.ios);

  const newItems: MenuItem[] = [
    { label: "Neue Seite", icon: FileText, onSelect: () => active && void newPageAndOpen(active.id, "text", "Neue Seite", fid) },
    { label: "Zeichnung", icon: Ruler, onSelect: () => active && void newPageAndOpen(active.id, "drawing", "Neue Zeichnung", fid) },
    { label: "Ordner", icon: FolderPlus, onSelect: () => setDialog("folder", "new:" + (fid ?? "root")) },
    { label: "Freihand-Seite", icon: PenLine, onSelect: () => active && void newPageAndOpen(active.id, "freehand", "Neue Freihand-Seite", fid) },
    { label: "Mindmap", icon: Network, onSelect: () => active && void newPageAndOpen(active.id, "mindmap", "Neue Mindmap", fid) },
    { divider: true },
    { label: "Importieren", icon: FileUp, onSelect: () => setDialog("import") },
  ];
  const sortItems: MenuItem[] = SORTS.map(([k, l]) => ({ label: l, checked: sort === k, onSelect: () => setSort(k) }));

  const onDragEnd = (e: DragEndEvent) => {
    const id = String(e.active.id);
    const over = e.over ? String(e.over.id) : null;
    if (!over?.startsWith("f:")) return;
    const target = over === "f:root" ? null : over.slice(2);
    const p = all.find((x) => x.id === id);
    if (p && folderOf(p) !== target) void movePageToFolder(id, target);
  };

  const title = tag ? `#${tag}` : (cur?.name ?? "Bibliothek");

  return (
    <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragEnd={onDragEnd}>
    <div className="scroll-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
        {(cur || tag) && (
          <nav aria-label="Ordnerpfad" className="mb-1 flex flex-wrap items-center gap-0.5 text-sm" data-testid="breadcrumb">
            <Crumb id="f:root" label="Bibliothek" last={false} onClick={() => openFolder(null)} />
            {path.map((f, i) => (
              <span key={f.id} className="flex items-center gap-0.5">
                <ChevronRight size={14} className="text-muted" />
                <Crumb id={"f:" + f.id} label={f.name} last={i === path.length - 1 && !tag} onClick={() => openFolder(f.id)} />
              </span>
            ))}
          </nav>
        )}
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            {tag && <Hash size={22} className="shrink-0 text-accent" />}
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-semibold tracking-tight">{tag ? tag : title}</h1>
              <p className="mt-0.5 truncate text-sm text-muted">{tag ? `Alle Seiten mit diesem Tag in ${active?.name ?? ""}` : active?.name}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {tag && (
              <button type="button" className={chip + " !py-1.5"} onClick={() => setTag(null)}>
                <X size={13} /> Filter aufheben
              </button>
            )}
            {cur && active && (
              <Menu label="Ordnermenü" className={iconBtn} trigger={<MoreHorizontal size={18} />} items={folderMenu(cur, active.id)} align="right" />
            )}
            <Menu label="Neu" className={primaryBtn} trigger={<><Plus size={16} /> Neu</>} items={newItems} align="right" />
          </div>
        </div>

        {showInstall && !fid && !tag && (
          <div className="mt-5 flex items-center gap-3 rounded-xl border border-line bg-accent-soft px-4 py-3">
            <Download size={18} className="shrink-0 text-accent" />
            <p className="flex-1 text-sm">
              {pwa.event
                ? "Nodra als App installieren, damit es wie eine eigene App startet."
                : "Zum Installieren: Teilen-Symbol tippen, dann „Zum Home-Bildschirm“."}
            </p>
            {pwa.event && (
              <button type="button" onClick={() => void promptInstall()} className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-contrast">
                Installieren
              </button>
            )}
            <button type="button" aria-label="Hinweis ausblenden" onClick={dismissInstall} className={iconBtn + " !h-8 !w-8"}>
              <X size={16} />
            </button>
          </div>
        )}

        {showRecent && (
          <section className="mt-8">
            <h2 className="mb-3 text-sm font-semibold text-muted">Zuletzt geändert</h2>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {recent.map((p) => (
                <PageCard key={p.id} page={p} />
              ))}
            </div>
          </section>
        )}

        {subFolders.length > 0 && (
          <section className={showRecent ? "mt-10" : "mt-8"} data-testid="folder-grid">
            <h2 className="mb-3 text-sm font-semibold text-muted">Ordner</h2>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
              {subFolders.map((f) => active && <FolderTile key={f.id} folder={f} count={countIn(f.id)} workspaceId={active.id} />)}
            </div>
          </section>
        )}

        <section className={showRecent || subFolders.length ? "mt-10" : "mt-8"}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="mr-2 text-sm font-semibold text-muted">{tag ? "Seiten" : fid ? "Seiten in diesem Ordner" : "Seiten"}</h2>
            <div className="no-scrollbar flex flex-1 gap-1.5 overflow-x-auto" role="radiogroup" aria-label="Art">
              {KINDS.map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={kind === k}
                  onClick={() => setKind(k)}
                  className={chip + (kind === k ? " !border-accent !bg-accent-soft !text-accent" : "")}
                >
                  {l}
                </button>
              ))}
            </div>
            <Menu label="Sortieren" className={chip} trigger={<><ArrowUpDown size={13} /> {SORTS.find(([k]) => k === sort)?.[1]}</>} items={sortItems} align="right" />
            <div className="flex rounded-md border border-line bg-surface p-0.5" role="group" aria-label="Ansicht">
              <button
                type="button"
                aria-label="Kartenansicht"
                aria-pressed={layout === "cards"}
                onClick={() => setLayout("cards")}
                className={iconBtn + " !h-7 !w-7 " + (layout === "cards" ? "!bg-accent-soft !text-accent" : "")}
              >
                <LayoutGrid size={15} />
              </button>
              <button
                type="button"
                aria-label="Listenansicht"
                aria-pressed={layout === "list"}
                onClick={() => setLayout("list")}
                className={iconBtn + " !h-7 !w-7 " + (layout === "list" ? "!bg-accent-soft !text-accent" : "")}
              >
                <List size={15} />
              </button>
            </div>
          </div>

          {pages.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line px-6 py-12 text-center">
              <p className="font-medium">{tag ? "Keine Seiten mit diesem Tag" : all.length === 0 && !fid ? "Noch keine Seiten in diesem Workspace" : fid ? "Dieser Ordner ist leer" : "Keine Seiten auf dieser Ebene"}</p>
              <p className="mt-1 text-sm text-muted">
                {tag ? "Tags vergibst du unter dem Seitentitel oder mit #wort im Text." : fid ? "Lege hier eine Seite an oder zieh eine Seite auf den Ordner." : "Lege eine Seite an, sie wird lokal gespeichert."}
              </p>
              {!tag && (
                <button type="button" className={primaryBtn + " mt-4"} onClick={() => active && void newPageAndOpen(active.id, "text", "Neue Seite", fid)}>
                  <Plus size={16} /> Neue Seite
                </button>
              )}
            </div>
          ) : layout === "cards" ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
              {pages.map((p) => (
                <Draggable key={p.id} id={p.id}>
                  <PageCard page={p} />
                </Draggable>
              ))}
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-line bg-surface">
              {pages.map((p) => (
                <Draggable key={p.id} id={p.id}>
                  <PageRow page={p} />
                </Draggable>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
    </DndContext>
  );
}
