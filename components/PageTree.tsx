"use client";

import { useEffect, useState } from "react";
import { ChevronRight, Folder as FolderIcon, FolderOpen, FolderPlus, MoreHorizontal, Pencil, FolderInput, Trash2, FilePlus2 } from "lucide-react";
import {
  DndContext, MouseSensor, TouchSensor, closestCenter, pointerWithin, useDroppable, useSensor, useSensors,
  type CollisionDetection, type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Folder, Page } from "@/lib/db";
import { movePageToFolder, placeFolder, reorderPages } from "@/lib/actions";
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

function PageRow({ page, depth }: { page: Page; depth: number }) {
  const view = useUi((s) => s.view);
  const pageId = useUi((s) => s.pageId);
  const openPage = useUi((s) => s.openPage);
  const menuFor = usePageMenu();
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: page.id });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      data-page-row={page.id}
      style={{ transform: CSS.Translate.toString(transform ? { ...transform, x: 0 } : null), transition, paddingLeft: depth * 14 }}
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

function FolderRow({ folder, depth, open, toggle, workspaceId }: { folder: Folder; depth: number; open: boolean; toggle: () => void; workspaceId: string }) {
  const { setNodeRef: dropRef, isOver } = useDroppable({ id: "f:" + folder.id });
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
      className={"group flex touch-manipulation items-center rounded-md hover:bg-surface2 " + (isOver ? "bg-accent-soft ring-1 ring-accent " : cur === folder.id ? "bg-accent-soft text-accent " : "") + (isDragging ? "relative z-10 bg-surface shadow-[var(--shadow)]" : "")}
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
    </div>
  );
}

function RootDrop({ children }: { children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: "f:root" });
  return (
    <div ref={setNodeRef} className={"rounded-md " + (isOver ? "bg-accent-soft ring-1 ring-accent" : "")}>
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

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const aid = String(active.id);
    if (aid.startsWith("d:")) {
      // Ordner: auf Ordner = hinein, oberes Drittel = davor; auf „Seiten“ = oberste Ebene
      const fid = aid.slice(2);
      const oid = String(over.id);
      if (oid === "f:root") return void placeFolder(fid, null);
      if (!oid.startsWith("f:") || oid === "f:" + fid) return;
      const target = oid.slice(2);
      const tf = folders.find((f) => f.id === target);
      const pt = endPoint(e);
      const r = over.rect;
      if (tf && pt && pt.y < r.top + r.height * 0.3) return void placeFolder(fid, tf.parent_id && known.has(tf.parent_id) ? tf.parent_id : null, target);
      toggle(target, true);
      return void placeFolder(fid, target);
    }
    const page = pages.find((p) => p.id === active.id);
    if (!page) return;
    const oid = String(over.id);
    if (oid.startsWith("f:")) {
      const target = oid === "f:root" ? null : oid.slice(2);
      if (target !== folderOf(page)) {
        void movePageToFolder(page.id, target);
        if (target) toggle(target, true);
      }
      return;
    }
    const overPage = pages.find((p) => p.id === oid);
    if (!overPage) return;
    if (folderOf(overPage) === folderOf(page)) {
      if (sort !== "own") return;
      const sibs = pages.filter((p) => folderOf(p) === folderOf(page));
      const from = sibs.findIndex((p) => p.id === page.id);
      const to = sibs.findIndex((p) => p.id === overPage.id);
      const rest = pages.filter((p) => folderOf(p) !== folderOf(page));
      void reorderPages([...arrayMove(sibs, from, to), ...rest].map((p) => p.id));
    } else void movePageToFolder(page.id, folderOf(overPage), overPage.id);
  };

  const level = (parent: string | null, depth: number): React.ReactNode => {
    const subs = sortTreeFolders(folders.filter((f) => (f.parent_id && known.has(f.parent_id) ? f.parent_id : null) === parent), sort);
    const ps = sortTreePages(pages.filter((p) => folderOf(p) === parent), sort);
    return (
      <>
        {subs.map((f) => (
          <div key={f.id}>
            <FolderRow folder={f} depth={depth} open={open.has(f.id)} toggle={() => toggle(f.id)} workspaceId={workspaceId} />
            {open.has(f.id) && level(f.id, depth + 1)}
          </div>
        ))}
        <SortableContext items={ps.map((p) => p.id)} strategy={verticalListSortingStrategy}>
          {ps.map((p) => (
            <PageRow key={p.id} page={p} depth={depth} />
          ))}
        </SortableContext>
        {parent && !subs.length && !ps.length && (
          <p className="py-1 text-xs text-muted" style={{ paddingLeft: depth * 14 + 10 }}>
            Leer
          </p>
        )}
      </>
    );
  };

  return (
    <DndContext sensors={sensors} collisionDetection={collide} onDragEnd={onDragEnd}>
      <RootDrop>{header}</RootDrop>
      {level(null, 0)}
    </DndContext>
  );
}

