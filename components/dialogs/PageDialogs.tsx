"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Check, FileText, Folder as FolderIcon, FolderInput, Home, Plus, Trash2 } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { Dialog } from "@/components/ui/Dialog";
import { ghostBtn, iconBtn, primaryBtn } from "@/components/ui/styles";
import { activeWorkspaceId, createFolder, createWorkspace, deleteFolder, folderContents, moveMany, trashMany, deleteWorkspace, descendants, emptyTrash, folderTree, moveFolder, renameFolder, renamePage, renameWorkspace, reorderWorkspaces, placeFolder, movePageToFolder } from "@/lib/actions";
import { db, type Folder } from "@/lib/db";
import { moveAndLeave } from "@/lib/uiActions";
import { usePage, useTrashed, useWorkspaces } from "@/lib/hooks";
import { useUi } from "@/store/ui";
import { areaColor, isArea } from "@/lib/areas";
import { folderCmp } from "@/lib/order";
import { vanish } from "@/lib/motion";
import { toast } from "@/lib/toast";

const field =
  "h-11 w-full rounded-md border border-line bg-bg px-3 text-sm outline-none placeholder:text-muted focus:border-accent";

export function RenameDialog() {
  const target = useUi((s) => s.dialogTarget);
  const setDialog = useUi((s) => s.setDialog);
  const page = usePage(target);
  const [value, setValue] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const current = value ?? page?.title ?? "";
  useEffect(() => {
    if (page) input.current?.select();
  }, [page?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    // auch wenn die Seite noch lädt: was getippt wurde, zählt
    if (target && (page || value !== null)) await renamePage(target, current);
    setDialog(null);
  };

  return (
    <Dialog
      title="Seite umbenennen"
      size="sm"
      onClose={() => setDialog(null)}
      footer={
        <>
          <button type="button" className={ghostBtn} onClick={() => setDialog(null)}>Abbrechen</button>
          <button type="submit" form="rename-form" className={primaryBtn}>Speichern</button>
        </>
      }
    >
      <form id="rename-form" onSubmit={submit}>
        <input
          ref={input}
          autoFocus
          value={current}
          onChange={(e) => setValue(e.target.value)}
          aria-label="Titel"
          placeholder="Ohne Titel"
          className={field}
        />
      </form>
    </Dialog>
  );
}

function FolderPicker({ folders, value, onChange, exclude }: { folders: Folder[]; value: string | null; onChange: (id: string | null) => void; exclude?: Set<string> }) {
  const row = (id: string | null, name: string, depth: number, area?: Folder) => (
    <li key={id ?? "root"}>
      <button
        type="button"
        role="radio"
        aria-checked={value === id}
        onClick={() => onChange(id)}
        style={{ paddingLeft: 12 + depth * 18 }}
        className={"flex min-h-11 w-full items-center gap-2.5 rounded-2xl py-2 pr-3 text-left text-sm " + (value === id ? "bg-accent-soft text-accent" : "hover:bg-surface2") + (area ? " font-semibold" : "")}
      >
        {area ? (
          <span aria-hidden="true" className="mx-0.5 h-3 w-3 shrink-0 rounded-[4px]" style={{ background: areaColor(area) }} />
        ) : id ? (
          <FolderIcon size={16} className="shrink-0" />
        ) : (
          <Home size={16} className="shrink-0" />
        )}
        <span className="flex-1 truncate">{name}</span>
        {value === id && <Check size={15} />}
      </button>
    </li>
  );
  const under = (parent: string | null) => folders.filter((f) => (f.parent_id ?? null) === parent && !exclude?.has(f.id)).sort(folderCmp);
  const walk = (list: Folder[], depth: number): React.ReactNode[] => list.flatMap((f) => [row(f.id, f.name, depth, isArea(f) ? f : undefined), ...walk(under(f.id), depth + 1)]);
  const top = under(null);
  const areas = top.filter(isArea);
  return (
    <ul role="radiogroup" aria-label="Ziel" className="scroll-thin max-h-80 space-y-0.5 overflow-y-auto">
      {walk(areas, 0)}
      {row(null, areas.length ? "Ohne Bereich" : "Oberste Ebene", 0)}
      {walk(
        top.filter((f) => !isArea(f)),
        1,
      )}
    </ul>
  );
}

export function MoveDialog() {
  const target = useUi((s) => s.dialogTarget) ?? "";
  const setDialog = useUi((s) => s.setDialog);
  const isMany = target.startsWith("many:");
  const [manyP, manyF] = isMany ? target.slice(5).split("|").map((x) => x.split(",").filter(Boolean)) : [[], []];
  const isFolder = target.startsWith("folder:");
  const id = isFolder ? target.slice(7) : isMany ? "" : target;
  const page = usePage(isFolder ? null : id);
  const folder = useLiveQuery(async () => (isFolder ? db.folders.get(id) : undefined), [id, isFolder]);
  const { workspaces, active } = useWorkspaces();
  const srcWs = isFolder ? folder?.workspace_id : page?.workspace_id;
  const [ws, setWs] = useState<string | null>(null);
  const wsId = ws ?? srcWs ?? active?.id ?? null;
  const folders = useLiveQuery(async () => (wsId ? folderTree(wsId) : []), [wsId]) ?? [];
  const [dest, setDest] = useState<string | null | undefined>(undefined);
  const current = isFolder ? (folder?.parent_id ?? null) : (page?.folder_id ?? null);
  const chosen = dest === undefined ? (wsId === srcWs ? current : null) : dest;
  const exclude = isFolder ? new Set([id, ...descendants(folders, id)]) : isMany ? new Set((manyF ?? []).flatMap((x) => [x, ...descendants(folders, x)])) : undefined;
  const nP = manyP?.length ?? 0;
  const nF = manyF?.length ?? 0;
  const name = isFolder ? folder?.name : isMany ? [nP ? `${nP} ${nP === 1 ? "Seite" : "Seiten"}` : "", nF ? `${nF} ${nF === 1 ? "Ordner" : "Ordner"}` : ""].filter(Boolean).join(" und ") : page?.title;

  const go = async () => {
    if (!wsId) return;
    if (isMany) {
      const ids = manyP ?? [];
      const before = await db.pages.bulkGet(ids);
      // erst das Fenster schließen, dann sieht man die Karten gehen
      setDialog(null);
      await vanish([...ids, ...(manyF ?? [])], chosen ? document.querySelector(`[data-folder-tile="${chosen}"]`) : null);
      await moveMany(ids, manyF ?? [], chosen ?? null);
      useUi.getState().setPicking(false);
      const n = ids.length + (manyF?.length ?? 0);
      // Rückgängig nur, wenn ausschließlich Seiten bewegt wurden
      toast(n === 1 ? "1 Eintrag verschoben" : `${n} Einträge verschoben`, manyF?.length ? undefined : {
        label: "Rückgängig",
        run: () => void db.transaction("rw", db.pages, async () => {
          for (const p of before) if (p) await db.pages.update(p.id, { folder_id: p.folder_id ?? null, updated_at: Date.now() });
        }),
      });
      return;
    }
    setDialog(null);
    const to = chosen ? folders.find((f) => f.id === chosen)?.name : null;
    const said = to ? `Nach „${to}“ verschoben` : "Verschoben";
    if (isFolder) {
      const was = folder?.parent_id ?? null;
      const from = folder?.workspace_id;
      if (chosen === was && wsId === from) return;
      await moveFolder(id, chosen, wsId);
      toast(said, wsId === from ? { label: "Rückgängig", run: () => void placeFolder(id, was) } : undefined);
    } else if (page) {
      const was = page.folder_id ?? null;
      const from = page.workspace_id;
      if (chosen === was && wsId === from) return;
      await moveAndLeave(page.id, wsId, chosen);
      toast(said, wsId === from ? { label: "Rückgängig", run: () => void movePageToFolder(page.id, was) } : undefined);
    }
  };

  return (
    <Dialog
      title={isMany ? "Auswahl verschieben" : isFolder ? "Ordner verschieben" : "Seite verschieben"}
      size="sm"
      onClose={() => setDialog(null)}
      footer={
        <>
          <button type="button" className={ghostBtn} onClick={() => setDialog(null)}>Abbrechen</button>
          <button type="button" data-testid="move-confirm" className={primaryBtn} onClick={() => void go()}>
            <FolderInput size={16} /> Hierher verschieben
          </button>
        </>
      }
    >
      <p className="mb-3 text-sm text-muted">{isMany ? name : `„${name}“`} verschieben nach:</p>
      {(workspaces?.length ?? 0) > 1 && !isMany && (
        <div className="no-scrollbar mb-3 flex gap-1.5 overflow-x-auto" role="radiogroup" aria-label="Workspace">
          {workspaces!.map((w) => (
            <button
              key={w.id}
              type="button"
              role="radio"
              aria-checked={w.id === wsId}
              onClick={() => {
                setWs(w.id);
                setDest(undefined);
              }}
              className={"shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium " + (w.id === wsId ? "border-accent bg-accent-soft text-accent" : "border-line text-muted")}
            >
              {w.name}
            </button>
          ))}
        </div>
      )}
      <FolderPicker folders={folders} value={chosen} onChange={setDest} exclude={exclude} />
    </Dialog>
  );
}

export function FolderDialog() {
  const target = useUi((s) => s.dialogTarget) ?? "";
  const setDialog = useUi((s) => s.setDialog);
  const openFolder = useUi((s) => s.openFolder);
  const [mode, arg] = [target.slice(0, target.indexOf(":")), target.slice(target.indexOf(":") + 1)];
  const folder = useLiveQuery(async () => (mode !== "new" ? db.folders.get(arg) : undefined), [mode, arg]);
  const { active } = useWorkspaces();
  const [manyP, manyF] = mode === "many" ? arg.split("|").map((x) => x.split(",").filter(Boolean)) : [[], []];
  const content = useLiveQuery(async () => {
    if (mode === "delete" && folder) {
      const c = await folderContents(folder.id);
      return { folders: c.folders.map((f) => f.name), pages: c.pages.map((p) => p.title), top: [folder.name] };
    }
    if (mode === "many") {
      const fs: string[] = [];
      const ps: string[] = [];
      const top: string[] = [];
      for (const id of manyF ?? []) {
        const f = await db.folders.get(id);
        if (!f) continue;
        top.push(f.name);
        const c = await folderContents(id);
        fs.push(...c.folders.map((x) => x.name));
        ps.push(...c.pages.map((x) => x.title));
      }
      for (const id of manyP ?? []) {
        const p = await db.pages.get(id);
        if (p && !ps.includes(p.title)) ps.push(p.title);
      }
      return { folders: fs, pages: ps, top };
    }
    return null;
  }, [mode, folder?.id, arg]);
  const [name, setName] = useState<string | null>(null);
  const value = name ?? (mode === "rename" ? (folder?.name ?? "") : "");

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (mode === "new") {
      const ws = active?.id ?? (await activeWorkspaceId());
      if (!ws) return;
      const f = await createFolder(ws, arg === "root" ? null : arg, value);
      setDialog(null);
      openFolder(f.id);
      return;
    }
    // auch wenn der Ordner noch lädt: was getippt wurde, zählt
    if (mode === "rename" && name !== null) await renameFolder(arg, value);
    if (mode === "delete" && folder) {
      setDialog(null);
      await vanish([folder.id]);
      await deleteFolder(folder.id);
      if (useUi.getState().folderId === folder.id) openFolder(folder.parent_id);
      return;
    }
    if (mode === "many") {
      setDialog(null);
      await vanish([...(manyP ?? []), ...(manyF ?? [])]);
      await trashMany(manyP ?? [], manyF ?? []);
      useUi.getState().setPicking(false);
      return;
    }
    setDialog(null);
  };

  if (mode === "delete" || mode === "many")
    return (
      <Dialog
        title={mode === "many" ? "Auswahl löschen?" : "Ordner löschen?"}
        size="sm"
        onClose={() => setDialog(null)}
        footer={
          <>
            <button type="button" className={ghostBtn} onClick={() => setDialog(null)}>Abbrechen</button>
            <button type="button" data-testid="folder-delete" className="inline-flex items-center justify-center rounded-md bg-danger px-3.5 py-2 text-sm font-medium text-white hover:opacity-90" onClick={() => void submit()}>
              Löschen
            </button>
          </>
        }
      >
        <p className="text-sm">
          {mode === "many" ? "Die Auswahl kommt in den Papierkorb." : folder ? `„${folder.name}“ kommt in den Papierkorb.` : "Der Ordner kommt in den Papierkorb."}{" "}
          Seiten lassen sich von dort wiederherstellen, ihr Ordner kommt dann mit.
        </p>
        {content && (content.pages.length > 0 || content.folders.length > 0 || (mode === "many" && content.top.length > 0)) && (
          <div className="mt-3 rounded-lg border border-line" data-testid="delete-list">
            <p className="border-b border-line px-3 py-1.5 text-xs font-medium text-muted">
              Geht mit: {[mode === "many" && content.top.length ? `${content.top.length} Ordner` : "", content.folders.length ? `${content.folders.length} Unterordner` : "", content.pages.length ? `${content.pages.length} ${content.pages.length === 1 ? "Seite" : "Seiten"}` : ""].filter(Boolean).join(", ")}
            </p>
            <ul className="max-h-48 overflow-y-auto px-3 py-1.5 text-sm">
              {(mode === "many" ? content.top : []).map((n, i) => (
                <li key={"t" + i} className="flex items-center gap-2 py-0.5"><FolderIcon size={14} className="shrink-0 text-accent" /> <span className="truncate">{n}</span></li>
              ))}
              {content.folders.map((n, i) => (
                <li key={"f" + i} className="flex items-center gap-2 py-0.5 pl-3"><FolderIcon size={14} className="shrink-0 text-muted" /> <span className="truncate">{n}</span></li>
              ))}
              {content.pages.map((n, i) => (
                <li key={"p" + i} className="flex items-center gap-2 py-0.5 pl-3 text-muted"><FileText size={14} className="shrink-0" /> <span className="truncate">{n}</span></li>
              ))}
            </ul>
          </div>
        )}
      </Dialog>
    );

  return (
    <Dialog
      title={mode === "new" ? "Neuer Ordner" : "Ordner umbenennen"}
      size="sm"
      onClose={() => setDialog(null)}
      footer={
        <>
          <button type="button" className={ghostBtn} onClick={() => setDialog(null)}>Abbrechen</button>
          <button type="submit" form="folder-form" className={primaryBtn}>
            <Check size={16} /> {mode === "new" ? "Anlegen" : "Speichern"}
          </button>
        </>
      }
    >
      <form id="folder-form" onSubmit={submit}>
        <input autoFocus value={value} onChange={(e) => setName(e.target.value)} aria-label="Name des Ordners" placeholder="Name, zum Beispiel Lernfeld 5" className={field} />
      </form>
    </Dialog>
  );
}

export function WorkspaceDialog() {
  const setDialog = useUi((s) => s.setDialog);
  const openFolder = useUi((s) => s.openFolder);
  const { workspaces, active } = useWorkspaces();
  const list = workspaces ?? [];
  const [confirm, setConfirm] = useState<string | null>(null);
  const counts = useLiveQuery(async () => {
    const m: Record<string, number> = {};
    for (const p of await db.pages.toArray()) if (!p.deleted_at) m[p.workspace_id] = (m[p.workspace_id] ?? 0) + 1;
    return m;
  }, []);
  const move = (i: number, d: number) => {
    const ids = list.map((w) => w.id);
    const [x] = ids.splice(i, 1);
    ids.splice(i + d, 0, x!);
    void reorderWorkspaces(ids);
  };
  return (
    <Dialog
      title="Workspaces"
      size="sm"
      onClose={() => setDialog(null)}
      footer={
        <>
          <button type="button" className={ghostBtn} onClick={() => setDialog("newWorkspace")}>
            <Plus size={16} /> Neuer Workspace
          </button>
          <button type="button" className={primaryBtn} onClick={() => setDialog(null)}>Fertig</button>
        </>
      }
    >
      <ul className="space-y-2" data-testid="ws-list">
        {list.map((w, i) => (
          <li key={w.id} className="rounded-xl border border-line p-2">
            <div className="flex items-center gap-1.5">
              <input
                defaultValue={w.name}
                aria-label={`Name von ${w.name}`}
                onBlur={(e) => e.target.value.trim() !== w.name && void renameWorkspace(w.id, e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                className={field + " !h-10 flex-1"}
              />
              <button type="button" aria-label="Nach oben" disabled={i === 0} onClick={() => move(i, -1)} className={iconBtn + " disabled:opacity-30"}>
                <ArrowUp size={16} />
              </button>
              <button type="button" aria-label="Nach unten" disabled={i === list.length - 1} onClick={() => move(i, 1)} className={iconBtn + " disabled:opacity-30"}>
                <ArrowDown size={16} />
              </button>
              <button type="button" aria-label={`${w.name} löschen`} disabled={list.length < 2} onClick={() => setConfirm(confirm === w.id ? null : w.id)} className={iconBtn + " hover:!text-danger disabled:opacity-30"}>
                <Trash2 size={16} />
              </button>
            </div>
            <p className="mt-1 px-1 text-xs text-muted">
              {counts?.[w.id] ?? 0} Seiten{w.id === active?.id ? " · aktiv" : ""}
            </p>
            {confirm === w.id && (
              <div className="mt-2 rounded-lg bg-danger/10 p-3 text-sm">
                <p>Alle Seiten und Ordner in „{w.name}“ werden endgültig gelöscht. Das lässt sich nicht rückgängig machen.</p>
                <button
                  type="button"
                  data-testid="ws-delete"
                  className="mt-2 inline-flex items-center rounded-md bg-danger px-3 py-1.5 text-xs font-medium text-white"
                  onClick={async () => {
                    await deleteWorkspace(w.id);
                    setConfirm(null);
                    openFolder(null);
                  }}
                >
                  Endgültig löschen
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {list.length < 2 && <p className="mt-3 text-xs text-muted">Der letzte Workspace lässt sich nicht löschen.</p>}
    </Dialog>
  );
}

export function NewWorkspaceDialog() {
  const setDialog = useUi((s) => s.setDialog);
  const setView = useUi((s) => s.setView);
  const [name, setName] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    await createWorkspace(name);
    setDialog(null);
    setView("library");
  };

  return (
    <Dialog
      title="Neuer Workspace"
      size="sm"
      onClose={() => setDialog(null)}
      footer={
        <>
          <button type="button" className={ghostBtn} onClick={() => setDialog(null)}>Abbrechen</button>
          <button type="submit" form="ws-form" className={primaryBtn}>
            <Check size={16} /> Anlegen
          </button>
        </>
      }
    >
      <form id="ws-form" onSubmit={submit}>
        <p className="mb-3 text-sm text-muted">Workspaces halten Seiten getrennt, zum Beispiel Schule und Privat.</p>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="Name des Workspaces"
          placeholder="Name, zum Beispiel Schule"
          className={field}
        />
      </form>
    </Dialog>
  );
}

export function EmptyTrashDialog() {
  const setDialog = useUi((s) => s.setDialog);
  const { active } = useWorkspaces();
  const trashed = useTrashed();
  const n = trashed?.length ?? 0;

  return (
    <Dialog
      title="Papierkorb leeren?"
      size="sm"
      onClose={() => setDialog(null)}
      footer={
        <>
          <button type="button" className={ghostBtn} onClick={() => setDialog(null)}>Abbrechen</button>
          <button
            type="button"
            className="inline-flex items-center justify-center rounded-md bg-danger px-3.5 py-2 text-sm font-medium text-white hover:opacity-90"
            onClick={async () => {
              if (active) await emptyTrash(active.id);
              setDialog(null);
            }}
          >
            Endgültig löschen
          </button>
        </>
      }
    >
      <p className="text-sm">
        {n === 1 ? "Eine Seite wird" : `${n} Seiten werden`} endgültig gelöscht. Das lässt sich nicht rückgängig machen.
      </p>
    </Dialog>
  );
}
