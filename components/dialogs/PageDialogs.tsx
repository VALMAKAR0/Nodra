"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, FolderInput } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { ghostBtn, primaryBtn } from "@/components/ui/styles";
import { createWorkspace, emptyTrash, renamePage } from "@/lib/actions";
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

export function MoveDialog() {
  const target = useUi((s) => s.dialogTarget);
  const setDialog = useUi((s) => s.setDialog);
  const page = usePage(target);
  const { workspaces } = useWorkspaces();
  const others = (workspaces ?? []).filter((w) => w.id !== page?.workspace_id);

  return (
    <Dialog title="Seite verschieben" size="sm" onClose={() => setDialog(null)}>
      {others.length === 0 ? (
        <div className="text-sm">
          <p className="text-muted">Es gibt noch keinen zweiten Workspace, in den sich die Seite verschieben ließe.</p>
          <button type="button" className={primaryBtn + " mt-4"} onClick={() => setDialog("newWorkspace")}>
            Neuen Workspace anlegen
          </button>
        </div>
      ) : (
        <>
          <p className="mb-3 text-sm text-muted">„{page?.title}“ verschieben nach:</p>
          <ul className="overflow-hidden rounded-xl border border-line">
            {others.map((w) => (
              <li key={w.id} className="border-b border-line last:border-0">
                <button
                  type="button"
                  className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-surface2"
                  onClick={async () => {
                    if (page) await moveAndLeave(page.id, w.id);
                    setDialog(null);
                  }}
                >
                  <FolderInput size={16} className="text-muted" />
                  <span className="flex-1 truncate">{w.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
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
