"use client";

import { useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Check } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { ghostBtn, primaryBtn } from "@/components/ui/styles";
import { db } from "@/lib/db";
import { AREA_COLORS, createArea, editArea, folderToArea, removeArea } from "@/lib/areas";
import { useFolders, useWorkspaces } from "@/lib/hooks";
import { useUi } from "@/store/ui";

/** Bereich anlegen, umbenennen und färben, aus einem Ordner machen oder auflösen */
export function AreaDialog() {
  const target = useUi((s) => s.dialogTarget) ?? "new";
  const setDialog = useUi((s) => s.setDialog);
  const openFolder = useUi((s) => s.openFolder);
  const [mode, id] = target.includes(":") ? [target.slice(0, target.indexOf(":")), target.slice(target.indexOf(":") + 1)] : [target, ""];
  const folder = useLiveQuery(async () => (id ? db.folders.get(id) : undefined), [id]);
  const { active } = useWorkspaces();
  const folders = useFolders() ?? [];
  const [name, setName] = useState<string | null>(null);
  const [color, setColor] = useState<string | null>(null);
  const value = name ?? folder?.name ?? "";
  const used = folders.filter((f) => f.area).length;
  const picked = color ?? folder?.color ?? AREA_COLORS[(used + 1) % AREA_COLORS.length]!;
  const close = () => setDialog(null);

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (mode === "new" && active) {
      const f = await createArea(active.id, value, picked);
      close();
      openFolder(f.id);
      return;
    }
    if (mode === "edit" && folder) await editArea(folder.id, value, picked);
    if (mode === "from" && folder) await folderToArea(folder.id, picked);
    close();
  };

  if (mode === "remove") {
    const drop = async (withContent: boolean) => {
      if (folder) await removeArea(folder.id, withContent);
      if (useUi.getState().folderId === id) openFolder(null);
      close();
    };
    return (
      <Dialog title="Bereich löschen?" size="sm" onClose={close}>
        <p className="text-sm">
          „{folder?.name}“ verschwindet. Was soll mit den Ordnern und Seiten darin passieren?
        </p>
        <div className="mt-4 flex flex-col gap-2">
          <button type="button" data-testid="area-keep" className={primaryBtn + " !justify-start !py-3"} onClick={() => void drop(false)}>
            Ordner und Seiten behalten
          </button>
          <button type="button" data-testid="area-trash" className="rounded-md px-3.5 py-3 text-left text-sm font-medium text-danger hover:bg-danger/10" onClick={() => void drop(true)}>
            Alles in den Papierkorb
          </button>
          <button type="button" className={ghostBtn} onClick={close}>
            Abbrechen
          </button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      title={mode === "new" ? "Neuer Bereich" : mode === "from" ? "Zum Bereich machen" : "Bereich bearbeiten"}
      size="sm"
      onClose={close}
      footer={
        <>
          <button type="button" className={ghostBtn} onClick={close}>
            Abbrechen
          </button>
          <button type="submit" form="area-form" data-testid="area-save" className={primaryBtn}>
            <Check size={16} /> {mode === "new" ? "Anlegen" : "Speichern"}
          </button>
        </>
      }
    >
      <form id="area-form" onSubmit={submit} className="space-y-4">
        {mode === "from" ? (
          <p className="text-sm text-muted">Der Ordner „{folder?.name}“ wird ein Bereich. Seine Unterordner werden die Ordner darin.</p>
        ) : (
          <input
            autoFocus
            value={value}
            onChange={(e) => setName(e.target.value)}
            aria-label="Name des Bereichs"
            placeholder="Name, zum Beispiel Berufsschule"
            className="h-12 w-full rounded-xl border border-line bg-bg px-3.5 text-base outline-none placeholder:text-muted focus:border-accent"
          />
        )}
        <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Farbe des Bereichs">
          {AREA_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={picked === c}
              aria-label={`Farbe ${c}`}
              data-area-color={c}
              onClick={() => setColor(c)}
              className="flex h-10 w-10 items-center justify-center rounded-xl ring-offset-2 ring-offset-surface transition-transform aria-checked:scale-110 aria-checked:ring-2 aria-checked:ring-text"
              style={{ background: c }}
            >
              {picked === c && <Check size={16} className="text-white" />}
            </button>
          ))}
        </div>
      </form>
    </Dialog>
  );
}
