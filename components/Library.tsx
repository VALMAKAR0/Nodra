"use client";

import { inkOn } from "@/lib/color";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpDown, BookOpenCheck, ChevronRight, StickyNote, Download, FileText, FileUp, Folder as FolderIcon, FolderPlus, Hash, LayoutGrid, List, MoreHorizontal, Network, PenLine, Plus,
  Ruler, Star, X,
} from "lucide-react";
import { DndContext, MouseSensor, TouchSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, useSortable, arrayMove } from "@dnd-kit/sortable";
import { Check, CheckSquare, FolderInput, Trash2 } from "lucide-react";
import type { Folder, Page } from "@/lib/db";
import { movePageToFolder, placeFolder, reorderPages, toggleFavorite } from "@/lib/actions";
import { endPoint } from "@/lib/dnd";
import { formatWhen } from "@/lib/format";
import { newNoteAndOpen, newPageAndOpen } from "@/lib/uiActions";
import { isOwnArea, pageTags, useFolders, usePages, useWorkspaces } from "@/lib/hooks";
import { promptInstall, usePwa } from "@/lib/pwa";
import { useUi } from "@/store/ui";
import { usePhoneView } from "@/lib/phoneView";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { chip, iconBtn, ghostBtn, primaryBtn } from "@/components/ui/styles";
import { StartPanel } from "@/components/StartPanel";
import { PickBar } from "@/components/PickBar";
import { PickBox } from "@/components/PickBox";
import { usePagePick } from "@/components/usePick";
import { areaColor, isArea } from "@/lib/areas";
import { useProfile } from "@/lib/profile";
import { loadTermine, upcoming, whenText, daysUntil } from "@/lib/termine";
import { useFlip, vanish } from "@/lib/motion";
import { useLongPress, buzz } from "@/lib/longpress";
import { PageThumb } from "@/components/PageThumb";
import { KindIcon } from "@/components/kindIcon";
import { thumbKind, usePageMenu } from "@/components/pageMenu";
import { useFolderMenu } from "@/components/folderMenu";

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

function Sortable({ id, children }: { id: string; children: React.ReactNode }) {
  const { setNodeRef, listeners, attributes, transform, transition, isDragging } = useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      role={undefined}
      tabIndex={undefined}
      data-sortable={id}
      style={{ transform: transform ? `translate(${transform.x}px, ${transform.y}px)` : undefined, transition }}
      className={"touch-manipulation " + (isDragging ? "relative z-20 opacity-80 shadow-[var(--shadow)]" : "")}
    >
      {children}
    </div>
  );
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
  const { setNodeRef: dropRef, isOver } = useDroppable({ id: "f:" + folder.id });
  const picking = useUi((s) => s.picking);
  const picked = useUi((s) => s.pickFolders.includes(folder.id));
  const togglePick = useUi((s) => s.togglePick);
  const { setNodeRef: dragRef, listeners, transform, isDragging } = useDraggable({ id: "d:" + folder.id, disabled: picking });
  const openFolder = useUi((s) => s.openFolder);
  const menu = useFolderMenu();
  const press = useLongPress(() => togglePick("folder", folder.id), { touch: false });
  return (
    <div
      {...press}
      data-flip={"d" + folder.id}
      data-grow
      ref={(el) => {
        dropRef(el);
        dragRef(el);
      }}
      {...listeners}
      data-folder-tile={folder.id}
      data-picked={picked ? "1" : undefined}
      style={transform ? { transform: `translate(${transform.x}px, ${transform.y}px)` } : undefined}
      className={
        "nd-card group relative flex touch-manipulation select-none items-center gap-1 rounded-2xl bg-chrome " +
        (isOver ? "bg-accent-soft ring-2 ring-accent" : picked ? "ring-2 ring-accent" : "") +
        (isDragging ? " z-20 opacity-80 shadow-[var(--shadow)]" : "")
      }
    >
      <button type="button" onClick={() => (picking ? togglePick("folder", folder.id) : openFolder(folder.id))} className="flex min-w-0 flex-1 items-center gap-3 px-3.5 py-3 text-left">
        {picking ? <PickBox on={picked} /> : <FolderIcon size={20} className="shrink-0 fill-accent-soft text-accent" />}
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{folder.name}</span>
          <span className="text-xs text-muted">{count === 1 ? "1 Eintrag" : `${count} Einträge`}</span>
        </span>
      </button>
      {!picking && <Menu label="Ordnermenü" className={iconBtn + " mr-1 !h-8 !w-8"} trigger={<MoreHorizontal size={16} />} items={menu(folder, workspaceId)} align="right" />}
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
  const pk = usePagePick(page, { touch: false });
  const picking = pk.picking;
  const menuFor = usePageMenu();
  return (
    <article data-page-card={page.id} data-flip={"p" + page.id} data-grow data-picked={picking && pk.picked ? "1" : undefined} {...pk.press} className={"nd-card group relative select-none overflow-hidden rounded-2xl bg-chrome " + (picking && pk.picked ? "ring-2 ring-accent" : "")}>
      {picking && (
        <span className="pointer-events-none absolute left-2 top-2 z-10 rounded-md bg-surface/90 p-0.5">
          <PickBox on={pk.picked} />
        </span>
      )}
      <button type="button" onClick={pk.onOpen} className="block w-full text-left">
        <div className="m-2 mb-0 aspect-[5/3] overflow-hidden rounded-xl">
          <PageThumb kind={thumbKind(page)} src={page.kind === "drawing" || page.kind === "freehand" ? page.thumb : undefined} />
        </div>
        <div className="space-y-1 p-3">
          <div className="flex items-center gap-2">
            <KindIcon kind={page.kind} note={page.note} size={15} className="shrink-0 text-accent" />
            <h3 className="truncate text-sm font-semibold">{page.title}</h3>
          </div>
          <p className="text-xs text-muted">{formatWhen(page.updated_at)}</p>
        </div>
      </button>
      <div className={(picking ? "hidden " : "") + "absolute right-1.5 top-1.5 flex gap-1 rounded-lg bg-surface/90 p-0.5 opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:transition-opacity [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100 has-[[aria-expanded=true]]:opacity-100"}>
        <FavButton page={page} className={iconBtn + " !h-8 !w-8"} />
        <Menu label="Seitenmenü" className={iconBtn + " !h-8 !w-8"} trigger={<MoreHorizontal size={16} />} items={menuFor(page)} align="right" />
      </div>
    </article>
  );
}

function PageRow({ page }: { page: Page }) {
  const pk = usePagePick(page, { touch: false });
  const menuFor = usePageMenu();
  return (
    <div data-page-card={page.id} data-flip={"r" + page.id} data-grow data-picked={pk.picking && pk.picked ? "1" : undefined} {...pk.press} className={"flex select-none items-center gap-1 rounded-2xl hover:bg-surface2 " + (pk.picking && pk.picked ? "bg-accent-soft" : "")}>
      <button type="button" onClick={pk.onOpen} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left">
        {pk.picking ? <PickBox on={pk.picked} /> : <KindIcon kind={page.kind} note={page.note} className="shrink-0 text-accent" />}
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{page.title}</span>
        <span className="hidden w-32 shrink-0 text-xs text-muted sm:block">{formatWhen(page.updated_at)}</span>
      </button>
      {!pk.picking && (
        <>
          <FavButton page={page} className={iconBtn} />
          <Menu label="Seitenmenü" className={iconBtn + " mr-2"} trigger={<MoreHorizontal size={16} />} items={menuFor(page)} align="right" />
        </>
      )}
    </div>
  );
}

const DAYS = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

/** Gruß nach Tageszeit; darunter das Datum und, falls eingetragen, der nächste Termin */
function greeting(name: string): { greet: string; date: string } {
  const d = new Date();
  const h = d.getHours();
  const word = h < 5 ? "Gute Nacht" : h < 11 ? "Guten Morgen" : h < 17 ? "Guten Tag" : "Guten Abend";
  const first = name.trim().split(/\s+/)[0] ?? "";
  const next = upcoming(loadTermine()).find((t) => daysUntil(t.date) >= 0);
  const date = `${DAYS[d.getDay()]}, ${d.getDate()}. ${MONTHS[d.getMonth()]}` + (next ? `. Nächster Termin: ${next.title}, ${whenText(daysUntil(next.date))}.` : "");
  return { greet: first ? `${word}, ${first}` : word, date };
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
  const every = usePages() ?? [];
  const all = every.filter((p) => !isOwnArea(p));
  const profile = useProfile();
  const folders = useFolders() ?? [];
  const [kind, setKind] = usePref<KindFilter>("nodra-lib-kind", "all");
  const [sort, setSort] = usePref<Sort>("nodra-lib-sort", "updated");
  const folderMenu = useFolderMenu();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 350, tolerance: 8 } }),
  );

  const known = new Set(folders.map((f) => f.id));
  const cur = folderId && known.has(folderId) ? folders.find((f) => f.id === folderId)! : null;
  const fid = cur?.id ?? null;
  const parentOf = (f: Folder) => (f.parent_id && known.has(f.parent_id) ? f.parent_id : null);
  const folderOf = (p: Page) => (p.folder_id && known.has(p.folder_id) ? p.folder_id : null);
  const path: Folder[] = [];
  for (let f = cur; f && path.length < 20; f = parentOf(f) ? folders.find((x) => x.id === parentOf(f!)) ?? null : null) path.unshift(f);

  // alter Filter „Berichtsheft“ gibt es hier nicht mehr
  const byKind = (p: Page) => (kind as string) === "all" || (kind as string) === "report" || p.kind === kind;
  const tl = tag?.toLowerCase();
  const pages = sortPages(
    all.filter((p) => byKind(p) && (tl ? pageTags(p).some((t) => t.toLowerCase() === tl) : folderOf(p) === fid)),
    sort,
  );
  const subFolders = tag ? [] : folders.filter((f) => parentOf(f) === fid && !isArea(f));
  const inFolder = !!fid && all.some((p) => folderOf(p) === fid);
  const countIn = (id: string) => all.filter((p) => folderOf(p) === id).length + folders.filter((f) => parentOf(f) === id).length;
  const showInstall = !installDismissed && !pwa.installed && (pwa.event !== null || pwa.ios);

  const phone = usePhoneView();
  const newItems: MenuItem[] = [
    { label: "Neue Seite", icon: FileText, onSelect: () => active && void newPageAndOpen(active.id, "text", "Neue Seite", fid) },
    { label: "Notiz", icon: StickyNote, onSelect: () => active && void newNoteAndOpen(active.id, fid) },
    ...(phone ? [] : [{ label: "Zeichnung", icon: Ruler, onSelect: () => active && void newPageAndOpen(active.id, "drawing", "Neue Zeichnung", fid) } as MenuItem]),
    { label: "Ordner", icon: FolderPlus, onSelect: () => setDialog("folder", "new:" + (fid ?? "root")) },
    { label: "Freihand-Seite", icon: PenLine, onSelect: () => active && void newPageAndOpen(active.id, "freehand", "Neue Freihand-Seite", fid) },
    { label: "Mindmap", icon: Network, onSelect: () => active && void newPageAndOpen(active.id, "mindmap", "Neue Mindmap", fid) },
    { label: "Berichtsheft", icon: BookOpenCheck, onSelect: () => active && void newPageAndOpen(active.id, "report", "Berichtsheft", fid) },
    { divider: true },
    { label: "Importieren", icon: FileUp, onSelect: () => setDialog("import") },
  ];
  const sortItems: MenuItem[] = SORTS.map(([k, l]) => ({ label: l, checked: sort === k, onSelect: () => setSort(k) }));

  const onDragEnd = (e: DragEndEvent) => {
    const id = String(e.active.id);
    // am Tablet: halten und ohne Bewegen loslassen wählt aus
    if (e.activatorEvent.type.startsWith("touch") && Math.hypot(e.delta.x, e.delta.y) < 10) {
      const ui = useUi.getState();
      return ui.togglePick(id.startsWith("d:") ? "folder" : "page", id.replace(/^d:/, ""));
    }
    const over = e.over ? String(e.over.id) : null;
    if (!over) return;
    // Ordner gezogen: auf einen Ordner = hinein, an dessen linken Rand = davor
    if (id.startsWith("d:")) {
      const fidDrag = id.slice(2);
      if (!over.startsWith("f:") || over === "f:" + fidDrag) return;
      if (over === "f:root") return void placeFolder(fidDrag, null);
      const target = over.slice(2);
      const tf = folders.find((x) => x.id === target);
      const pt = endPoint(e);
      const r = e.over?.rect;
      if (tf && pt && r && pt.x < r.left + r.width * 0.25 && document.querySelector(`[data-folder-tile="${target}"]`)) return void placeFolder(fidDrag, parentOf(tf), target);
      return void placeFolder(fidDrag, target);
    }
    const p = all.find((x) => x.id === id);
    if (!p) return;
    if (over.startsWith("f:")) {
      const target = over === "f:root" ? null : over.slice(2);
      if (folderOf(p) !== target) void vanish([id], target ? document.querySelector(`[data-folder-tile="${target}"]`) : null).then(() => movePageToFolder(id, target));
      return;
    }
    // eigene Reihenfolge: Seite auf Seite
    if (sort === "own" && over !== id) {
      const ids = pages.map((x) => x.id);
      const from = ids.indexOf(id);
      const to = ids.indexOf(over);
      if (from < 0 || to < 0) return;
      const moved = arrayMove(pages, from, to);
      const rest = all.filter((x) => !moved.includes(x)).sort((a, b) => a.order - b.order);
      void reorderPages([...moved, ...rest].map((x) => x.id));
    }
  };
  const picking = useUi((s) => s.picking);
  const pickPages = useUi((s) => s.pickPages);
  const pickFolders = useUi((s) => s.pickFolders);
  const setPicking = useUi((s) => s.setPicking);
  const allHere = pages.length + subFolders.length > 0 && pages.every((p) => pickPages.includes(p.id)) && subFolders.every((f) => pickFolders.includes(f.id));
  const pickAll = () =>
    useUi.setState(
      allHere
        ? { pickPages: pickPages.filter((x) => !pages.some((p) => p.id === x)), pickFolders: pickFolders.filter((x) => !subFolders.some((f) => f.id === x)) }
        : { pickPages: [...new Set([...pickPages, ...pages.map((p) => p.id)])], pickFolders: [...new Set([...pickFolders, ...subFolders.map((f) => f.id)])] },
    );
  const Wrap = sort === "own" && !picking ? Sortable : Draggable;

  const gridRef = useRef<HTMLDivElement>(null);
  useFlip(gridRef);
  const atStart = !fid && !tag;
  const hi = greeting(profile.name);

  return (
    <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragStart={() => buzz()} onDragEnd={onDragEnd}>
    <div className="scroll-thin h-full overflow-y-auto">
      <div ref={gridRef} className="mx-auto max-w-6xl px-4 py-5 sm:px-8 sm:py-7">
        {(cur || tag) && (
          <nav aria-label="Ordnerpfad" className="mb-1 flex flex-wrap items-center gap-0.5 text-sm" data-testid="breadcrumb">
            <Crumb id="f:root" label="Start" last={false} onClick={() => openFolder(null)} />
            {path.map((f, i) => (
              <span key={f.id} className="flex items-center gap-0.5">
                <ChevronRight size={14} className="text-muted" />
                <Crumb id={"f:" + f.id} label={f.name} last={i === path.length - 1 && !tag} onClick={() => openFolder(f.id)} />
              </span>
            ))}
          </nav>
        )}
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div className="flex min-w-0 flex-1 basis-60 items-center gap-3">
            {tag && <Hash size={24} className="shrink-0 text-accent" />}
            {cur && isArea(cur) && (
              <span aria-hidden="true" className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl font-display text-xl font-semibold" style={{ background: areaColor(cur), color: inkOn(areaColor(cur)) }}>
                {cur.name.slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="min-w-0" data-testid="page-head">
              {atStart ? (
                <>
                  <h1 className="font-display text-[1.75rem] font-semibold leading-tight tracking-tight sm:text-4xl" data-testid="start-greeting">
                    {hi.greet}
                  </h1>
                  <p className="mt-1 text-sm text-muted">{hi.date}</p>
                </>
              ) : (
                <>
                  <h1 className="truncate text-3xl font-semibold tracking-tight">{tag ?? cur?.name}</h1>
                  <p className="mt-0.5 truncate text-sm text-muted">{tag ? `Alle Seiten mit diesem Tag in ${active?.name ?? ""}` : cur && isArea(cur) ? "Bereich" : active?.name}</p>
                </>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {tag && (
              <button type="button" className={chip + " !py-1.5"} onClick={() => setTag(null)}>
                <X size={13} /> Filter aufheben
              </button>
            )}
            {cur && active && (
              <Menu label={isArea(cur) ? "Bereichsmenü" : "Ordnermenü"} className={iconBtn} trigger={<MoreHorizontal size={18} />} items={folderMenu(cur, active.id)} align="right" />
            )}
            <button
              type="button"
              aria-pressed={picking}
              data-testid="pick-toggle"
              onClick={() => setPicking(!picking)}
              className={"inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors " + (picking ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface2 hover:text-text")}
            >
              <CheckSquare size={16} /> {picking ? "Fertig" : "Auswählen"}
            </button>
            <Menu label="Neu" className={primaryBtn + " !rounded-full !px-5 min-h-10"} trigger={<><Plus size={16} /> Neu</>} items={newItems} align="right" />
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

        {atStart && <StartPanel pages={all} all={every} folders={folders} count={countIn} />}

        {subFolders.length > 0 && (
          <section className="mt-8" data-testid="folder-grid">
            <div className="mb-3 flex min-h-9 items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-muted">{atStart && folders.some(isArea) ? "Ordner ohne Bereich" : "Ordner"}</h2>
              {cur && isArea(cur) && (
                <button type="button" data-testid="area-fill" onClick={() => setDialog("area", "add:" + cur.id)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm text-muted hover:bg-surface2 hover:text-text">
                  <FolderInput size={14} /> Ordner hinzufügen
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
              {subFolders.map((f) => active && <FolderTile key={f.id} folder={f} count={countIn(f.id)} workspaceId={active.id} />)}
            </div>
          </section>
        )}

        {cur && isArea(cur) && !subFolders.length && !inFolder && (
          <div className="mt-8 rounded-3xl bg-chrome px-6 py-10 text-center">
            <p className="font-medium">In diesem Bereich liegt noch kein Ordner</p>
            <p className="mt-1 text-sm text-muted">Hole vorhandene Ordner herein oder lege einen neuen an.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button type="button" data-testid="area-fill" className={primaryBtn + " !rounded-full"} onClick={() => setDialog("area", "add:" + cur.id)}>
                <FolderInput size={16} /> Ordner hineinholen
              </button>
              <button type="button" className={ghostBtn + " !rounded-full"} onClick={() => setDialog("folder", "new:" + cur.id)}>
                <FolderPlus size={16} /> Neuer Ordner
              </button>
            </div>
          </div>
        )}

        {/* ein Ordner, der nur Unterordner hat, braucht keinen leeren Seitenblock */}
        {(!fid || inFolder || (!subFolders.length && !(cur && isArea(cur)))) && (
        <section className={subFolders.length ? "mt-10" : "mt-8"}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="mr-auto text-sm font-semibold text-muted sm:mr-2">{tag ? "Seiten" : fid ? "Seiten hier" : "Seiten ohne Ordner"}</h2>
            <div className="no-scrollbar order-last flex w-full gap-1.5 overflow-x-auto sm:order-none sm:w-auto sm:flex-1" role="radiogroup" aria-label="Art">
              {KINDS.map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={kind === k}
                  onClick={() => setKind(k)}
                  className={chip + " shrink-0" + (kind === k ? " !border-accent !bg-accent-soft !text-accent" : "")}
                >
                  {l}
                </button>
              ))}
            </div>
            <Menu label={`Sortieren: ${SORTS.find(([k]) => k === sort)?.[1] ?? ""}`} className={chip} trigger={<><ArrowUpDown size={13} /> {SORTS.find(([k]) => k === sort)?.[1]}</>} items={sortItems} align="right" />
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
            <div className="rounded-3xl bg-chrome px-6 py-12 text-center">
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
          ) : (
            <SortableContext items={pages.map((p) => p.id)} strategy={rectSortingStrategy}>
              {layout === "cards" ? (
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
                  {pages.map((p) => (
                    <Wrap key={p.id} id={p.id}>
                      <PageCard page={p} />
                    </Wrap>
                  ))}
                </div>
              ) : (
                <div className="rounded-3xl bg-chrome p-2">
                  {pages.map((p) => (
                    <Wrap key={p.id} id={p.id}>
                      <PageRow page={p} />
                    </Wrap>
                  ))}
                </div>
              )}
            </SortableContext>
          )}
          {sort === "own" && !picking && pages.length > 1 && <p className="mt-2 text-xs text-muted">Eigene Reihenfolge: Karte gedrückt halten und an die neue Stelle ziehen. Auf einen Ordner ziehen legt sie hinein.</p>}
        </section>
        )}
        {picking && <PickBar allHere={allHere} onPickAll={pickAll} />}
      </div>
    </div>
    </DndContext>
  );
}
