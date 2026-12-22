"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  DndContext, MouseSensor, TouchSensor, closestCenter, pointerWithin, useDraggable, useDroppable, useSensor, useSensors,
  type CollisionDetection, type DragEndEvent, type DragMoveEvent,
} from "@dnd-kit/core";
import { ChevronRight, Folder as FolderIcon, FolderOpen, FolderPlus, MoreHorizontal, Plus } from "lucide-react";
import type { Folder } from "@/lib/db";
import { placeFolder } from "@/lib/actions";
import { areaColor, isArea } from "@/lib/areas";
import { endPoint } from "@/lib/dnd";
import { folderCmp } from "@/lib/order";
import { useUi } from "@/store/ui";
import { Menu } from "@/components/ui/Menu";
import { iconBtn } from "@/components/ui/styles";
import { useFolderMenu } from "@/components/folderMenu";

const OPEN_KEY = "nodra-open-folders";
const SHUT_KEY = "nodra-closed-areas";

/** Wo ein gezogener Ordner landen würde: davor, danach oder hinein */
type Pos = "before" | "after" | "into";
type Hint = { id: string; pos: Pos } | null;

function readSet(key: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(key) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

function useStoredSet(key: string): [Set<string>, (id: string, force?: boolean) => void] {
  const [set, setSet] = useState<Set<string>>(() => new Set());
  useEffect(() => setSet(readSet(key)), [key]);
  return [
    set,
    (id, force) =>
      setSet((o) => {
        const n = new Set(o);
        if (force ?? !n.has(id)) n.add(id);
        else n.delete(id);
        try {
          localStorage.setItem(key, JSON.stringify([...n]));
        } catch {}
        return n;
      }),
  ];
}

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

const collide: CollisionDetection = (args) => {
  const hit = pointerWithin(args);
  return hit.length ? hit : closestCenter(args);
};

const rowMenu = " !h-8 !w-8 mr-0.5 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100 aria-expanded:opacity-100";

function useDrag(id: string) {
  const { setNodeRef: dropRef } = useDroppable({ id: "f:" + id });
  const { setNodeRef: dragRef, listeners, transform, isDragging } = useDraggable({ id: "d:" + id });
  return {
    ref: (el: HTMLElement | null) => {
      dropRef(el);
      dragRef(el);
    },
    listeners,
    style: transform ? { transform: `translate(0px, ${transform.y}px)` } : undefined,
    isDragging,
  };
}

function FolderRow({ folder, depth, open, toggle, hasKids, workspaceId, pos }: { folder: Folder; depth: number; open: boolean; toggle: () => void; hasKids: boolean; workspaceId: string; pos: Pos | null }) {
  const d = useDrag(folder.id);
  const openFolder = useUi((s) => s.openFolder);
  const cur = useUi((s) => (s.view === "library" ? s.folderId : null));
  const menu = useFolderMenu();
  return (
    <div
      ref={d.ref}
      {...d.listeners}
      data-folder-row={folder.id}
      style={{ paddingLeft: depth * 14, ...d.style }}
      className={
        "group relative flex touch-manipulation items-center rounded-xl transition-colors hover:bg-surface2 " +
        (pos === "into" ? "bg-accent-soft ring-1 ring-accent " : cur === folder.id ? "bg-surface2 font-medium " : "") +
        (d.isDragging ? "z-10 bg-raised shadow-[var(--shadow)] " : "")
      }
    >
      {hasKids ? (
        <button type="button" aria-label={open ? "Ordner zuklappen" : "Ordner aufklappen"} aria-expanded={open} onClick={toggle} className="flex h-9 w-7 shrink-0 items-center justify-center text-muted">
          <ChevronRight size={14} className={"transition-transform duration-200 " + (open ? "rotate-90" : "")} />
        </button>
      ) : (
        <span className="w-3 shrink-0" />
      )}
      <button type="button" onClick={() => openFolder(folder.id)} className="flex h-9 min-w-0 flex-1 items-center gap-2.5 pl-0.5 pr-1 text-left text-sm [@media(pointer:coarse)]:h-10">
        {open && hasKids ? <FolderOpen size={16} className="shrink-0 text-muted" /> : <FolderIcon size={16} className="shrink-0 text-muted" />}
        <span className="truncate">{folder.name}</span>
      </button>
      <Menu label="Ordnermenü" className={iconBtn + rowMenu} trigger={<MoreHorizontal size={15} />} items={menu(folder, workspaceId)} align="right" />
      {pos === "before" && <Line at="top" depth={depth} />}
      {pos === "after" && <Line at="bottom" depth={depth} />}
    </div>
  );
}

function AreaRow({ area, open, toggle, count, workspaceId, pos }: { area: Folder; open: boolean; toggle: () => void; count: number; workspaceId: string; pos: Pos | null }) {
  const d = useDrag(area.id);
  const openFolder = useUi((s) => s.openFolder);
  const cur = useUi((s) => (s.view === "library" ? s.folderId : null));
  const menu = useFolderMenu();
  const color = areaColor(area);
  return (
    <div
      ref={d.ref}
      {...d.listeners}
      data-area-row={area.id}
      style={d.style}
      className={
        "group relative flex touch-manipulation items-center gap-0.5 rounded-xl transition-colors hover:bg-surface2 " +
        (pos === "into" ? "bg-accent-soft ring-1 ring-accent " : cur === area.id ? "bg-surface2 " : "") +
        (d.isDragging ? "z-10 bg-raised shadow-[var(--shadow)] " : "")
      }
    >
      <button type="button" onClick={() => openFolder(area.id)} className="flex h-10 min-w-0 flex-1 items-center gap-2.5 pl-2 text-left">
        <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-[4px]" style={{ background: color }} />
        <span className="truncate text-sm font-semibold">{area.name}</span>
      </button>
      <Menu label={`Bereich ${area.name} bearbeiten`} className={iconBtn + rowMenu} trigger={<MoreHorizontal size={15} />} items={menu(area, workspaceId)} align="right" />
      <button
        type="button"
        aria-label={open ? `${area.name} zuklappen` : `${area.name} aufklappen`}
        aria-expanded={open}
        onClick={toggle}
        className="mr-1 flex h-9 w-8 shrink-0 items-center justify-center gap-0.5 text-muted"
      >
        {!open && count > 0 && <span className="text-[11px] tabular-nums">{count}</span>}
        <ChevronRight size={14} className={"transition-transform duration-200 " + (open ? "rotate-90" : "")} />
      </button>
      {pos === "before" && <Line at="top" depth={0} />}
      {pos === "after" && <Line at="bottom" depth={0} />}
    </div>
  );
}

function RootDrop({ children, active }: { children: ReactNode; active: boolean }) {
  const { setNodeRef } = useDroppable({ id: "f:root" });
  return (
    <div ref={setNodeRef} className={"rounded-xl " + (active ? "bg-accent-soft ring-1 ring-accent" : "")}>
      {children}
    </div>
  );
}

/** Aufklappen mit weicher Höhe */
function Fold({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div className="nd-fold" data-open={open} inert={!open}>
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}

const sectionTitle = "flex h-9 items-center justify-between gap-2 pl-2.5 pr-1";
const titleText = "text-xs font-semibold text-muted";

export function AreaTree({ folders, workspaceId }: { folders: Folder[]; workspaceId: string }) {
  const setDialog = useUi((s) => s.setDialog);
  const [open, toggle] = useStoredSet(OPEN_KEY);
  const [shut, toggleShut] = useStoredSet(SHUT_KEY);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
  );
  const [hint, setHint] = useState<Hint>(null);

  const known = new Set(folders.map((f) => f.id));
  const parentOf = (f: Folder) => (f.parent_id && known.has(f.parent_id) ? f.parent_id : null);
  const kids = (id: string | null) => folders.filter((f) => parentOf(f) === id && !isArea(f)).sort(folderCmp);
  const areas = folders.filter(isArea).sort(folderCmp);
  const loose = kids(null);

  /** Wohin würde das Gezogene fallen? Der Strich und das Ablegen nutzen dieselbe Rechnung */
  const resolve = (e: Pick<DragMoveEvent, "active" | "over" | "activatorEvent" | "delta">): { hint: Hint; run: () => void } | null => {
    const { active, over } = e;
    if (!over) return null;
    const fid = String(active.id).slice(2);
    const oid = String(over.id);
    const dragged = folders.find((f) => f.id === fid);
    if (!dragged || oid === "f:" + fid) return null;
    const into = (target: string | null, run: () => void) => ({ hint: { id: target ? "f:" + target : "f:root", pos: "into" as Pos }, run });
    if (oid === "f:root") return isArea(dragged) ? null : into(null, () => void placeFolder(fid, null));
    const target = folders.find((f) => f.id === oid.slice(2));
    if (!target) return null;
    const pt = endPoint(e);
    const r = over.rect;
    const frac = pt && r.height ? (pt.y - r.top) / r.height : 0.5;
    const before = (par: string | null) => ({ hint: { id: oid, pos: "before" as Pos }, run: () => void placeFolder(fid, par, target.id) });
    const after = (par: string | null, sibs: Folder[]) => {
      const rest = sibs.filter((f) => f.id !== fid);
      const next = rest[rest.findIndex((f) => f.id === target.id) + 1];
      return { hint: { id: oid, pos: "after" as Pos }, run: () => void placeFolder(fid, par, next?.id) };
    };
    // Bereiche lassen sich nur untereinander umsortieren
    if (isArea(dragged)) return !isArea(target) ? null : frac < 0.5 ? before(null) : after(null, areas);
    // Ordner auf einen Bereich: hinein
    if (isArea(target))
      return into(target.id, () => {
        toggleShut(target.id, false);
        void placeFolder(fid, target.id);
      });
    const par = parentOf(target);
    if (frac < 0.25) return before(par);
    if (frac > 0.75 && !open.has(target.id)) return after(par, kids(par));
    return into(target.id, () => {
      toggle(target.id, true);
      void placeFolder(fid, target.id);
    });
  };

  const onDragMove = (e: DragMoveEvent) => {
    const h = resolve(e)?.hint ?? null;
    setHint((o) => (o?.id === h?.id && o?.pos === h?.pos ? o : h));
  };
  const onDragEnd = (e: DragEndEvent) => {
    setHint(null);
    resolve(e)?.run();
  };
  const posOf = (id: string): Pos | null => (hint?.id === "f:" + id ? hint.pos : null);

  const level = (list: Folder[], depth: number): ReactNode =>
    list.map((f) => {
      const sub = kids(f.id);
      return (
        <div key={f.id}>
          <FolderRow folder={f} depth={depth} open={open.has(f.id)} hasKids={sub.length > 0} toggle={() => toggle(f.id)} workspaceId={workspaceId} pos={posOf(f.id)} />
          {sub.length > 0 && <Fold open={open.has(f.id)}>{level(sub, depth + 1)}</Fold>}
        </div>
      );
    });

  return (
    <DndContext sensors={sensors} collisionDetection={collide} onDragMove={onDragMove} onDragEnd={onDragEnd} onDragCancel={() => setHint(null)}>
      <div className={sectionTitle}>
        <h3 className={titleText}>{areas.length ? "Bereiche" : "Ordner"}</h3>
        <div className="flex">
          <button type="button" aria-label="Neuer Ordner" title="Neuer Ordner" onClick={() => setDialog("folder", "new:root")} className={iconBtn + " !h-8 !w-8"}>
            <FolderPlus size={15} />
          </button>
          <button type="button" data-testid="area-new" aria-label="Neuer Bereich" title="Neuer Bereich" onClick={() => setDialog("area", "new")} className={iconBtn + " !h-8 !w-8"}>
            <Plus size={16} />
          </button>
        </div>
      </div>
      <div className="space-y-1">
        {areas.map((a) => {
          const sub = kids(a.id);
          const isOpen = !shut.has(a.id);
          return (
            <div key={a.id} data-area={a.name}>
              <AreaRow area={a} open={isOpen} toggle={() => toggleShut(a.id)} count={sub.length} workspaceId={workspaceId} pos={posOf(a.id)} />
              <Fold open={isOpen}>
                <div className="ml-[13px] border-l-2 pl-1" style={{ borderColor: `color-mix(in srgb, ${areaColor(a)} 40%, transparent)` }}>
                  {sub.length ? (
                    level(sub, 0)
                  ) : (
                    <button type="button" onClick={() => setDialog("folder", "new:" + a.id)} className="flex h-9 w-full items-center gap-2 rounded-xl px-2 text-left text-xs text-muted hover:bg-surface2 hover:text-text">
                      <FolderPlus size={14} /> Ordner anlegen
                    </button>
                  )}
                </div>
              </Fold>
            </div>
          );
        })}
      </div>
      {areas.length > 0 && loose.length > 0 && (
        <RootDrop active={hint?.id === "f:root"}>
          <div className={sectionTitle + " mt-2"}>
            <h3 className={titleText}>Ohne Bereich</h3>
          </div>
        </RootDrop>
      )}
      {level(loose, 0)}
      {!areas.length && !loose.length && (
        <p className="px-2.5 py-1 text-xs leading-relaxed text-muted">Lege einen Bereich an, zum Beispiel Berufsschule oder Werkstatt, und sortiere deine Ordner hinein.</p>
      )}
    </DndContext>
  );
}
