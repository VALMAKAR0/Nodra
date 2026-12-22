"use client";

import { inkOn } from "@/lib/color";
import { useEffect, useState, type ReactNode } from "react";
import { BookOpenCheck, Calculator, CalendarDays, Folder as FolderIcon, FolderInput, FolderPlus, Plus, MoreHorizontal, Network, PenLine, Ruler, Star, StickyNote, Waypoints } from "lucide-react";
import { useDndContext, useDraggable, useDroppable } from "@dnd-kit/core";
import type { Folder, Page } from "@/lib/db";
import { useLongPress } from "@/lib/longpress";
import { openDay } from "@/lib/daily";
import { formatWhen } from "@/lib/format";
import { newNoteAndOpen, newPageAndOpen } from "@/lib/uiActions";
import { areaColor, isArea } from "@/lib/areas";
import { useWorkspaces } from "@/lib/hooks";
import { folderCmp } from "@/lib/order";
import { usePhoneView } from "@/lib/phoneView";
import { PageThumb } from "@/components/PageThumb";
import { PickBox } from "@/components/PickBox";
import { usePagePick } from "@/components/usePick";
import { TasksCard } from "@/components/TasksCard";
import { Termine } from "@/components/Termine";
import { KindIcon } from "@/components/kindIcon";
import { thumbKind } from "@/components/pageMenu";
import { useFolderMenu } from "@/components/folderMenu";
import { Menu } from "@/components/ui/Menu";
import { iconBtn } from "@/components/ui/styles";
import { useStartPrefs } from "@/lib/startPrefs";
import { useUi } from "@/store/ui";

const title = "mb-3 text-sm font-semibold text-muted";

/** Runde Schnellstart-Knöpfe wie auf einem Startbildschirm: groß genug für Finger und Stift */
function Launch({ icon, label, hint, onClick, testid }: { icon: ReactNode; label: string; hint: string; onClick: () => void; testid: string }) {
  return (
    <button type="button" data-testid={testid} data-grow title={hint} onClick={onClick} className="group flex w-[5.25rem] shrink-0 flex-col items-center gap-2 rounded-2xl py-1 sm:w-24">
      <span className="inline-flex h-16 w-16 items-center justify-center rounded-[22px] bg-chrome text-accent shadow-[var(--shadow-soft)] transition-[translate,background-color,border-radius] duration-200 group-hover:-translate-y-0.5 group-hover:rounded-[28px] group-hover:bg-surface2 motion-reduce:transition-none">
        {icon}
      </span>
      <span className="max-w-full truncate text-xs font-medium">{label}</span>
    </button>
  );
}

/** Eine der zuletzt bearbeiteten Seiten: große Vorschau, langes Halten wählt aus */
function ContinueCard({ page, main }: { page: Page; main?: boolean }) {
  const pk = usePagePick(page);
  return (
    <button
      type="button"
      data-testid={main ? "resume-card" : "resume-more"}
      data-page-card={page.id}
      data-flip={"c" + page.id}
      data-picked={pk.picking && pk.picked ? "1" : undefined}
      data-grow
      {...pk.press}
      onClick={pk.onOpen}
      className={
        "nd-card group relative flex min-w-0 touch-manipulation select-none flex-col overflow-hidden rounded-3xl bg-chrome p-2 text-left " +
        (main ? "w-[78%] shrink-0 snap-start md:w-auto" : "w-[52%] shrink-0 snap-start md:w-auto") +
        (pk.picking && pk.picked ? " ring-2 ring-accent" : "")
      }
    >
      <span className={"block w-full overflow-hidden rounded-2xl " + (main ? "h-40 md:h-48" : "h-40 md:h-48")}>
        <PageThumb kind={thumbKind(page)} src={page.kind === "drawing" || page.kind === "freehand" ? page.thumb : undefined} />
      </span>
      {pk.picking && (
        <span className="pointer-events-none absolute left-4 top-4 rounded-md bg-surface/90 p-0.5">
          <PickBox on={pk.picked} />
        </span>
      )}
      <span className="flex min-w-0 items-center gap-2 px-2 pt-2.5">
        <KindIcon kind={page.kind} note={page.note} size={16} className="shrink-0 text-accent" />
        <span className={"truncate font-semibold " + (main ? "text-base" : "text-sm")}>{page.title || "Ohne Titel"}</span>
      </span>
      <span className="px-2 pb-1 pt-0.5 text-xs text-muted">{formatWhen(page.updated_at)}</span>
    </button>
  );
}

function FavRow({ page }: { page: Page }) {
  const pk = usePagePick(page);
  return (
    <button
      type="button"
      data-testid="fav-row"
      data-page-card={page.id}
      data-flip={"f" + page.id}
      data-grow
      {...pk.press}
      onClick={pk.onOpen}
      className={"flex w-full min-w-0 touch-manipulation select-none items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors hover:bg-surface2 " + (pk.picking && pk.picked ? "bg-accent-soft" : "")}
    >
      {pk.picking ? <PickBox on={pk.picked} /> : <KindIcon kind={page.kind} note={page.note} size={17} className="shrink-0 text-accent" />}
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{page.title || "Ohne Titel"}</span>
      <span className="shrink-0 text-xs text-muted">{formatWhen(page.updated_at)}</span>
    </button>
  );
}

/** Ordner im Bereich: antippen öffnet, ziehen verschiebt ihn in einen anderen Bereich, halten wählt aus */
function AreaChip({ folder, count }: { folder: Folder; count: number }) {
  const openFolder = useUi((s) => s.openFolder);
  const picking = useUi((s) => s.picking);
  const picked = useUi((s) => s.pickFolders.includes(folder.id));
  const togglePick = useUi((s) => s.togglePick);
  const { setNodeRef: dropRef, isOver } = useDroppable({ id: "f:" + folder.id });
  const { setNodeRef: dragRef, listeners, transform, isDragging } = useDraggable({ id: "d:" + folder.id, disabled: picking });
  const press = useLongPress(() => togglePick("folder", folder.id), { touch: false });
  return (
    <button
      ref={(el) => {
        dropRef(el);
        dragRef(el);
      }}
      type="button"
      {...press}
      {...listeners}
      data-grow
      data-area-folder={folder.id}
      data-picked={picked ? "1" : undefined}
      onClick={() => (picking ? togglePick("folder", folder.id) : openFolder(folder.id))}
      style={transform ? { transform: `translate(${transform.x}px, ${transform.y}px)` } : undefined}
      className={
        "relative inline-flex min-h-10 max-w-full touch-manipulation select-none items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-sm shadow-[var(--shadow-soft)] transition-colors hover:bg-surface2 " +
        (picked || isOver ? "bg-accent-soft ring-2 ring-accent " : "") +
        (isDragging ? "z-30 shadow-[var(--shadow)]" : "")
      }
    >
      {picking ? <PickBox on={picked} /> : <FolderIcon size={14} className="shrink-0 text-muted" />}
      <span className="truncate">{folder.name}</span>
      <span className="text-xs text-muted">{count || ""}</span>
    </button>
  );
}

function AreaCard({ area, folders, count, workspaceId }: { area: Folder; folders: Folder[]; count: (id: string) => number; workspaceId: string }) {
  const openFolder = useUi((s) => s.openFolder);
  const setDialog = useUi((s) => s.setDialog);
  const menu = useFolderMenu();
  const color = areaColor(area);
  const sub = folders.filter((f) => f.parent_id === area.id).sort(folderCmp);
  const pages = count(area.id) - sub.length;
  const { setNodeRef, isOver } = useDroppable({ id: "f:" + area.id });
  const drag = useDndContext().active;
  // der gezogene Ordner darf nicht hinter der Nachbarkarte verschwinden
  const hosting = sub.some((f) => drag?.id === "d:" + f.id);
  return (
    <div ref={setNodeRef} data-area-card={area.id} data-flip={"a" + area.id} className={"nd-card relative flex min-w-0 flex-col gap-3 rounded-3xl bg-chrome p-4 " + (isOver ? "ring-2 ring-accent " : "") + (hosting ? "z-20" : "")}>
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl">
        <span className="absolute -right-8 -top-10 h-28 w-28 rounded-full opacity-25 blur-2xl" style={{ background: color }} />
      </span>
      <div className="relative flex items-center gap-3">
        <button type="button" data-grow onClick={() => openFolder(area.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <span aria-hidden="true" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl font-display text-lg font-semibold" style={{ background: color, color: inkOn(color) }}>
            {area.name.trim().slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate font-display text-lg font-semibold">{area.name}</span>
            <span className="block text-xs text-muted">
              {sub.length === 1 ? "1 Ordner" : `${sub.length} Ordner`}
              {pages > 0 ? (pages === 1 ? " und 1 Seite" : ` und ${pages} Seiten`) : ""}
            </span>
          </span>
        </button>
        <Menu label={`Menü für ${area.name}`} className={iconBtn + " !rounded-full"} trigger={<MoreHorizontal size={17} />} items={menu(area, workspaceId)} align="right" />
      </div>
      <div className="relative flex flex-wrap gap-1.5">
        {sub.slice(0, 8).map((f) => (
          <AreaChip key={f.id} folder={f} count={count(f.id)} />
        ))}
        {sub.length > 8 && (
          <button type="button" onClick={() => openFolder(area.id)} className="min-h-9 rounded-full px-3 text-sm text-muted hover:bg-surface2">
            +{sub.length - 8} weitere
          </button>
        )}
        {sub.length === 0 && (
          <button type="button" data-testid="area-fill" onClick={() => setDialog("area", "add:" + area.id)} className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-accent px-3.5 text-sm font-medium text-accent-contrast">
            <FolderInput size={14} /> Ordner hineinholen
          </button>
        )}
        <button type="button" onClick={() => setDialog("folder", "new:" + area.id)} aria-label={`Ordner in ${area.name} anlegen`} className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm text-muted transition-colors hover:bg-surface2 hover:text-text">
          <Plus size={14} /> Ordner
        </button>
      </div>
    </div>
  );
}

/** Startseite: Schnellstart, Weitermachen, Termine, Aufgaben, Favoriten und Bereiche */
export function StartPanel({ pages, all, folders, count }: { pages: Page[]; all: Page[]; folders: Folder[]; count: (id: string) => number }) {
  const { active } = useWorkspaces();
  const prefs = useStartPrefs();
  const phone = usePhoneView();
  const openPage = useUi((s) => s.openPage);
  const setView = useUi((s) => s.setView);
  const setDialog = useUi((s) => s.setDialog);
  const ws = active?.id;
  const reports = all.filter((p) => p.kind === "report").sort((a, b) => b.updated_at - a.updated_at);
  const last = [...pages].filter((p) => !p.daily).sort((a, b) => b.updated_at - a.updated_at).slice(0, 3);
  const favs = all.filter((p) => p.favorite).sort((a, b) => b.updated_at - a.updated_at);
  const areas = folders.filter(isArea).sort(folderCmp);
  const side = prefs.termine || prefs.favorites;

  return (
    <section data-testid="start-panel" aria-label="Schnellstart" className="space-y-8">
      {prefs.quick && (
        <div className="no-scrollbar -mx-4 mt-6 flex gap-1 overflow-x-auto px-4 pb-1 sm:-mx-1 sm:flex-wrap sm:gap-x-2 sm:gap-y-3 sm:overflow-visible sm:px-1">
          <Launch testid="quick-today" icon={<CalendarDays size={26} />} label="Heute" hint="Tagesnotiz öffnen" onClick={() => ws && void openDay(ws)} />
          <Launch testid="quick-note" icon={<StickyNote size={26} />} label="Notiz" hint="Kurz festhalten" onClick={() => ws && void newNoteAndOpen(ws, null)} />
          {!phone && <Launch testid="quick-drawing" icon={<Ruler size={26} />} label="Zeichnung" hint="Technisch zeichnen" onClick={() => ws && void newPageAndOpen(ws, "drawing", "Neue Zeichnung", null)} />}
          <Launch testid="quick-freehand" icon={<PenLine size={26} />} label="Freihand" hint="Mit dem Stift schreiben" onClick={() => ws && void newPageAndOpen(ws, "freehand", "Neue Freihand-Seite", null)} />
          <Launch testid="quick-mindmap" icon={<Network size={26} />} label="Mindmap" hint="Gedanken ordnen" onClick={() => ws && void newPageAndOpen(ws, "mindmap", "Neue Mindmap", null)} />
          <Launch
            testid="quick-report"
            icon={<BookOpenCheck size={26} />}
            label="Berichtsheft"
            hint={reports.length ? "Weiterführen" : "Anlegen"}
            onClick={() => (reports[0] ? openPage(reports[0].id, "report") : ws && void newPageAndOpen(ws, "report", "Berichtsheft", null))}
          />
          <Launch testid="quick-tools" icon={<Calculator size={26} />} label="Rechner" hint="Platte, Teilen, Treppe" onClick={() => setView("tools")} />
          <Launch testid="quick-graph" icon={<Waypoints size={26} />} label="Karte" hint="Verbindungen deiner Seiten" onClick={() => setView("graph")} />
        </div>
      )}

      {prefs.resume && last.length > 0 && (
        <div data-testid="resume">
          <h2 className={title}>Weitermachen</h2>
          <div className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-[1.6fr_1fr_1fr] md:overflow-visible md:px-0">
            {last.map((p, i) => (
              <ContinueCard key={p.id} page={p} main={i === 0} />
            ))}
          </div>
        </div>
      )}

      {prefs.areas && (
        <div data-testid="areas">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-muted">Bereiche</h2>
            {areas.length > 0 && (
              <button type="button" data-testid="area-add" onClick={() => setDialog("area", "new")} className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm text-muted hover:bg-surface2 hover:text-text">
                <Plus size={14} /> Bereich
              </button>
            )}
          </div>
          {areas.length ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">{ws && areas.map((a) => <AreaCard key={a.id} area={a} folders={folders} count={count} workspaceId={ws} />)}</div>
          ) : (
            <div className="flex flex-wrap items-center gap-4 rounded-3xl bg-chrome p-5">
              <span aria-hidden="true" className="flex -space-x-2">
                {["#4f7cff", "#139e8b", "#c4861c"].map((c) => (
                  <span key={c} className="h-10 w-10 rounded-2xl ring-2 ring-[color:var(--chrome)]" style={{ background: c }} />
                ))}
              </span>
              <p className="min-w-[14rem] flex-1 text-sm text-muted">
                Fasse deine Ordner zu Bereichen zusammen, zum Beispiel <span className="font-medium text-text">Berufsschule</span> und <span className="font-medium text-text">Werkstatt</span>.
              </p>
              <button type="button" data-testid="area-add" onClick={() => setDialog("area", "new")} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-4 text-sm font-medium text-accent-contrast">
                <FolderPlus size={16} /> Bereich anlegen
              </button>
            </div>
          )}
        </div>
      )}
      {(side || prefs.tasks) && (
        <div className={"grid gap-x-8 gap-y-8 " + (side && prefs.tasks ? "xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]" : "")}>
          {prefs.tasks && <TasksCard />}
          {side && (
            <div className="space-y-8 empty:hidden">
              {prefs.termine && <Termine />}
              {prefs.favorites && (
                <div data-testid="favorites">
                  <h2 className={title}>Favoriten</h2>
                  <div className="rounded-3xl bg-chrome p-2">
                    {favs.length ? (
                      favs.slice(0, 6).map((p) => <FavRow key={p.id} page={p} />)
                    ) : (
                      <p className="flex items-center gap-2 px-3 py-3 text-sm text-muted">
                        <Star size={16} className="shrink-0" /> Seiten mit Stern erscheinen hier.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

    </section>
  );
}
