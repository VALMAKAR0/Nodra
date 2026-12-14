"use client";

import { useEffect, useState } from "react";
import { ChevronRight, Folder as FolderIcon, FolderOpen, FolderPlus, MoreHorizontal, Pencil, FolderInput, Trash2, FilePlus2 } from "lucide-react";
import {
  DndContext, MouseSensor, TouchSensor, closestCenter, pointerWithin, useDroppable, useSensor, useSensors,
  type CollisionDetection, type DragEndEvent, type DragMoveEvent,
} from "@dnd-kit/core";
import type { Folder, Page } from "@/lib/db";
import { movePageToFolder, placeFolder } from "@/lib/actions";
import { endPoint } from "@/lib/dnd";
import { sortTreeFolders, sortTreePages, type TreeSort } from "@/lib/order";
import { useDraggable } from "@dnd-kit/core";
import { newPageAndOpen } from "@/lib/uiActions";
import { useUi } from "@/store/ui";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { iconBtn } from "@/components/ui/styles";
import { KindIcon } from "@/components/kindIcon";
import { usePageMenu } from "@/components/pageMenu";

const OPEN_KEY = "nodra-open-folders";

/** Wo ein gezogener Eintrag landen würde: davor, danach oder hinein */
type Pos = "before" | "after" | "into";
type Hint = { id: string; pos: Pos } | null;

/** Einfügestrich über oder unter einer Zeile */
function Line({ at, depth }: { at: "top" | "bottom"; depth: number }) {
  return (
    <span
      aria-hidden
      data-drop-line={at}
      className={"pointer-events-none absolute z-20 h-0.5 rounded-full bg-accent " + (at === "top" ? "-top-px" : "-bottom-px")}
      style={{ left: depth * 14 + 6, right: 4 }}
    >
      <span className="absolute -left-1 -top-[3px] h-2 w-2 rounded-full bg-accent" />
    </span>
  );
}

function readOpen(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(OPEN_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

const collide: CollisionDetection = (args) => {
  const hit = pointerWithin(args);
  return hit.length ? hit : closestCenter(args);
};

export function useFolderMenu() {
  const setDialog = useUi((s) => s.setDialog);
  return (f: Folder, workspaceId: string): MenuItem[] => [
    { label: "Neue Seite hier", icon: FilePlus2, onSelect: () => void newPageAndOpen(workspaceId, "text", "Neue Seite", f.id) },
    { label: "Neuer Unterordner", icon: FolderPlus, onSelect: () => setDialog("folder", "new:" + f.id) },
    { label: "Umbenennen", icon: Pencil, onSelect: () => setDialog("folder", "rename:" + f.id) },
    { label: "Verschieben", icon: FolderInput, onSelect: () => setDialog("move", "folder:" + f.id) },
    { divider: true },
    { label: "Ordner löschen", icon: Trash2, danger: true, onSelect: () => setDialog("folder", "delete:" + f.id) },
  ];
}

function PageRow({ page, depth, pos }: { page: Page; depth: number; pos: Pos | null }) {
  const view = useUi((s) => s.view);
  const pageId = useUi((s) => s.pageId);
  const openPage = useUi((s) => s.openPage);
  const menuFor = usePageMenu();
  const { setNodeRef: dropRef } = useDroppable({ id: page.id });
  const { setNodeRef: dragRef, listeners, transform, isDragging } = useDraggable({ id: page.id });
  const setNodeRef = (el: HTMLElement | null) => {
    dropRef(el);
    dragRef(el);
  };
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      data-page-row={page.id}
      style={{ transform: transform ? `translate(0px, ${transform.y}px)` : undefined, paddingLeft: depth * 14 }}
      className={
        "group relative flex touch-manipulation items-center rounded-md hover:bg-surface2 " +
        (view === "editor" && pageId === page.id ? "bg-accent-soft text-accent " : "") +
        (isDragging ? "relative z-10 bg-surface shadow-[var(--shadow)]" : "")
      }
    >
      <button type="button" onClick={() => openPage(page.id, page.kind)} className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2 text-left text-sm">
        <KindIcon kind={page.kind} note={page.note} className="shrink-0 opacity-70" />
        <span className="truncate">{page.title}</span>
      </button>
      <Menu
        label="Seitenmenü"
        className={iconBtn + " !h-7 !w-7 mr-1 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100 aria-expanded:opacity-100"}
        trigger={<MoreHorizontal size={15} />}
        items={menuFor(page)}
        align="right"
      />
      {pos === "before" && <Line at="top" depth={depth} />}
      {pos === "after" && <Line at="bottom" depth={depth} />}
    </div>
  );
}

function FolderRow({ folder, depth, open, toggle, workspaceId, pos }: { folder: Folder; depth: number; open: boolean; toggle: () => void; workspaceId: string; pos: Pos | null }) {
  const { setNodeRef: dropRef } = useDroppable({ id: "f:" + folder.id });
  const { setNodeRef: dragRef, listeners, transform, isDragging } = useDraggable({ id: "d:" + folder.id });
  const setNodeRef = (el: HTMLElement | null) => {
    dropRef(el);
    dragRef(el);
  };
  const openFolder = useUi((s) => s.openFolder);
  const cur = useUi((s) => (s.view === "library" ? s.folderId : null));
  const menu = useFolderMenu();
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      data-folder-row={folder.id}
      style={{ paddingLeft: depth * 14, transform: transform ? `translate(0px, ${transform.y}px)` : undefined }}
      className={"group relative flex touch-manipulation items-center rounded-md hover:bg-surface2 " + (pos === "into" ? "bg-accent-soft ring-1 ring-accent " : cur === folder.id ? "bg-accent-soft text-accent " : "") + (isDragging ? "relative z-10 bg-surface shadow-[var(--shadow)]" : "")}
    >
      <button type="button" aria-label={open ? "Ordner zuklappen" : "Ordner aufklappen"} aria-expanded={open} onClick={toggle} className="flex h-9 w-7 shrink-0 items-center justify-center text-muted">
        <ChevronRight size={14} className={"transition-transform " + (open ? "rotate-90" : "")} />
      </button>
      <button type="button" onClick={() => openFolder(folder.id)} className="flex min-w-0 flex-1 items-center gap-2 py-2 pr-1 text-left text-sm">
        {open ? <FolderOpen size={16} className="shrink-0 text-accent" /> : <FolderIcon size={16} className="shrink-0 text-accent" />}
        <span className="truncate">{folder.name}</span>
      </button>
      <Menu
        label="Ordnermenü"
        className={iconBtn + " !h-7 !w-7 mr-1 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 aria-expanded:opacity-100"}
        trigger={<MoreHorizontal size={15} />}
        items={menu(folder, workspaceId)}
        align="right"
      />
      {pos === "before" && <Line at="top" depth={depth} />}
      {pos === "after" && <Line at="bottom" depth={depth} />}
    </div>
  );
}

function RootDrop({ children, active }: { children: React.ReactNode; active: boolean }) {
  const { setNodeRef } = useDroppable({ id: "f:root" });
  return (
    <div ref={setNodeRef} className={"rounded-md " + (active ? "bg-accent-soft ring-1 ring-accent" : "")}>
      {children}
    </div>
  );
}

export function PageTree({ pages, folders, workspaceId, header, sort = "own" }: { pages: Page[]; folders: Folder[]; workspaceId: string; header: React.ReactNode; sort?: TreeSort }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  useEffect(() => setOpen(readOpen()), []);
  const toggle = (id: string, force?: boolean) =>
    setOpen((o) => {
      const n = new Set(o);
      if (force ?? !n.has(id)) n.add(id);
      else n.delete(id);
      try {
        localStorage.setItem(OPEN_KEY, JSON.stringify([...n]));
      } catch {}
      return n;
    });
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
  );
  const known = new Set(folders.map((f) => f.id));
  const folderOf = (p: Page) => (p.folder_id && known.has(p.folder_id) ? p.folder_id : null);

  const own = sort === "own";
  const [hint, setHint] = useState<Hint>(null);

  /** Wohin würde das Gezogene fallen? Der Strich und das Ablegen nutzen dieselbe Rechnung */
  const resolve = (e: Pick<DragMoveEvent, "active" | "over" | "activatorEvent" | "delta">): { hint: Hint; run: () => void } | null => {
    const { active, over } = e;
    if (!over || active.id === over.id) return null;
    const aid = String(active.id);
    const oid = String(over.id);
    const pt = endPoint(e);
    const r = over.rect;
    const frac = pt && r.height ? (pt.y - r.top) / r.height : 0.5;
    const zone: Pos = own && frac < 0.25 ? "before" : own && frac > 0.75 ? "after" : "into";
    const parentOfFolder = (f: Folder) => (f.parent_id && known.has(f.parent_id) ? f.parent_id : null);
    const into = (target: string | null, run: () => void) => ({ hint: { id: target ? "f:" + target : "f:root", pos: "into" as Pos }, run });

    if (aid.startsWith("d:")) {
      // Ordner: auf Ordner = hinein, am oberen oder unteren Rand = davor/danach
      const fid = aid.slice(2);
      if (oid === "f:root") return into(null, () => void placeFolder(fid, null));
      if (oid === "f:" + fid) return null;
      if (oid.startsWith("f:")) {
        const target = oid.slice(2);
        const tf = folders.find((f) => f.id === target);
        if (!tf) return null;
        const par = parentOfFolder(tf);
        const z: Pos = zone === "after" && open.has(target) ? "into" : zone;
        if (z === "before") return { hint: { id: oid, pos: "before" }, run: () => void placeFolder(fid, par, target) };
        if (z === "after") {
          const sibs = sortTreeFolders(folders.filter((f) => parentOfFolder(f) === par && f.id !== fid), "own");
          const next = sibs[sibs.findIndex((f) => f.id === target) + 1];
          return { hint: { id: oid, pos: "after" }, run: () => void placeFolder(fid, par, next?.id) };
        }
        return into(target, () => {
          toggle(target, true);
          void placeFolder(fid, target);
        });
      }
      // auf eine Seite gezogen: in deren Ordner (Ordner stehen immer über den Seiten)
      const pg = pages.find((p) => p.id === oid);
      if (!pg) return null;
      const where = folderOf(pg);
      return into(where, () => void placeFolder(fid, where));
    }

    const page = pages.find((p) => p.id === active.id);
    if (!page) return null;
    if (oid.startsWith("f:")) {
      const target = oid === "f:root" ? null : oid.slice(2);
      return into(target, () => {
        if (target !== folderOf(page)) void movePageToFolder(page.id, target);
        if (target) toggle(target, true);
      });
    }
    const overPage = pages.find((p) => p.id === oid);
    if (!overPage) return null;
    const where = folderOf(overPage);
    if (!own) {
      // Bei fester Sortierung zählt nur der Ordner
      if (where === folderOf(page)) return null;
      return into(where, () => void movePageToFolder(page.id, where));
    }
    const sibs = sortTreePages(pages.filter((p) => folderOf(p) === where && p.id !== page.id), "own");
    const idx = sibs.findIndex((p) => p.id === overPage.id);
    const before = frac < 0.5 ? sibs[idx] : sibs[idx + 1];
    return { hint: { id: oid, pos: frac < 0.5 ? "before" : "after" }, run: () => void movePageToFolder(page.id, where, before?.id) };
  };

  const setHintIf = (h: Hint) => setHint((o) => (o?.id === h?.id && o?.pos === h?.pos ? o : h));
  const onDragMove = (e: DragMoveEvent) => setHintIf(resolve(e)?.hint ?? null);
  const onDragEnd = (e: DragEndEvent) => {
    setHint(null);
    resolve(e)?.run();
  };

  const posOf = (id: string): Pos | null => (hint && hint.id === id ? hint.pos : null);

  const level = (parent: string | null, depth: number): React.ReactNode => {
    const subs = sortTreeFolders(folders.filter((f) => (f.parent_id && known.has(f.parent_id) ? f.parent_id : null) === parent), sort);
    const ps = sortTreePages(pages.filter((p) => folderOf(p) === parent), sort);
    return (
      <>
        {subs.map((f) => (
          <div key={f.id}>
            <FolderRow folder={f} depth={depth} open={open.has(f.id)} toggle={() => toggle(f.id)} workspaceId={workspaceId} pos={posOf("f:" + f.id)} />
            {open.has(f.id) && level(f.id, depth + 1)}
          </div>
        ))}
        {ps.map((p) => (
          <PageRow key={p.id} page={p} depth={depth} pos={posOf(p.id)} />
        ))}
        {parent && !subs.length && !ps.length && (
          <p className="py-1 text-xs text-muted" style={{ paddingLeft: depth * 14 + 10 }}>
            Leer
          </p>
        )}
      </>
    );
  };

  return (
    <DndContext sensors={sensors} collisionDetection={collide} onDragMove={onDragMove} onDragEnd={onDragEnd} onDragCancel={() => setHint(null)}>
      <RootDrop active={posOf("f:root") === "into"}>{header}</RootDrop>
      {level(null, 0)}
    </DndContext>
  );
}

