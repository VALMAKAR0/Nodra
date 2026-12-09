"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Check, Folder as FolderIcon, FolderInput, Home, Plus, Trash2 } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { Dialog } from "@/components/ui/Dialog";
import { ghostBtn, iconBtn, primaryBtn } from "@/components/ui/styles";
import {
  createFolder, createWorkspace, deleteFolder, deleteWorkspace, descendants, emptyTrash, folderTree, moveFolder, renameFolder, renamePage,
  renameWorkspace, reorderWorkspaces,
} from "@/lib/actions";
import { db, type Folder } from "@/lib/db";
import { moveAndLeave } from "@/lib/uiActions";
import { usePage, useTrashed, useWorkspaces } from "@/lib/hooks";
import { useUi } from "@/store/ui";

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
    if (page) await renamePage(page.id, current);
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
  const row = (id: string | null, name: string, depth: number) => (
    <li key={id ?? "root"}>
      <button
        type="button"
        role="radio"
        aria-checked={value === id}
        onClick={() => onChange(id)}
        style={{ paddingLeft: 12 + depth * 16 }}
        className={"flex w-full items-center gap-2.5 py-2.5 pr-3 text-left text-sm " + (value === id ? "bg-accent-soft text-accent" : "hover:bg-surface2")}
      >
        {id ? <FolderIcon size={16} className="shrink-0" /> : <Home size={16} className="shrink-0" />}
        <span className="flex-1 truncate">{name}</span>
        {value === id && <Check size={15} />}
      </button>
    </li>
  );
  const walk = (parent: string | null, depth: number): React.ReactNode[] =>
    folders
      .filter((f) => f.parent_id === parent && !exclude?.has(f.id))
      .flatMap((f) => [row(f.id, f.name, depth), ...walk(f.id, depth + 1)]);
  return (
    <ul role="radiogroup" aria-label="Ziel" className="scroll-thin max-h-72 overflow-y-auto rounded-xl border border-line">
      {row(null, "Oberste Ebene", 0)}
      {walk(null, 1)}
    </ul>
  );
}

export function MoveDialog() {
  const target = useUi((s) => s.dialogTarget) ?? "";
  const setDialog = useUi((s) => s.setDialog);
  const isFolder = target.startsWith("folder:");
  const id = isFolder ? target.slice(7) : target;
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
  const exclude = isFolder ? new Set([id, ...descendants(folders, id)]) : undefined;
  const name = isFolder ? folder?.name : page?.title;

  const go = async () => {
    if (!wsId) return;
    if (isFolder) await moveFolder(id, chosen, wsId);
    else if (page) await moveAndLeave(page.id, wsId, chosen);
    setDialog(null);
  };

  return (
    <Dialog
      title={isFolder ? "Ordner verschieben" : "Seite verschieben"}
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
      <p className="mb-3 text-sm text-muted">„{name}“ verschieben nach:</p>
      {(workspaces?.length ?? 0) > 1 && (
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
  const count = useLiveQuery(async () => {
    if (mode !== "delete" || !folder) return null;
    const ids = new Set([folder.id, ...descendants(await folderTree(folder.workspace_id), folder.id)]);
    const ps = (await db.pages.where("workspace_id").equals(folder.workspace_id).toArray()).filter((p) => !p.deleted_at && p.folder_id && ids.has(p.folder_id));
    return { pages: ps.length, folders: ids.size - 1 };
  }, [mode, folder?.id]);
  const [name, setName] = useState<string | null>(null);
  const value = name ?? (mode === "rename" ? (folder?.name ?? "") : "");

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (mode === "new" && active) {
      const f = await createFolder(active.id, arg === "root" ? null : arg, value);
      setDialog(null);
      openFolder(f.id);
      return;
    }
    if (mode === "rename" && folder) await renameFolder(folder.id, value);
    if (mode === "delete" && folder) {
      await deleteFolder(folder.id);
      if (useUi.getState().folderId === folder.id) openFolder(folder.parent_id);
    }
    setDialog(null);
  };

  if (mode === "delete")
    return (
      <Dialog
        title="Ordner löschen?"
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
          {folder ? `„${folder.name}“ wird gelöscht.` : "Der Ordner wird gelöscht."}
          {count && count.pages > 0 && ` ${count.pages === 1 ? "Die Seite darin kommt" : `Die ${count.pages} Seiten darin kommen`} in den Papierkorb.`}
          {count && count.folders > 0 && ` ${count.folders === 1 ? "Ein Unterordner wird" : `${count.folders} Unterordner werden`} mitgelöscht.`}
        </p>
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
