"use client";

import { useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, Folder as FolderIcon } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { ghostBtn, primaryBtn } from "@/components/ui/styles";
import { db, type Folder } from "@/lib/db";
import { activeWorkspaceId } from "@/lib/actions";
import { inkOn } from "@/lib/color";
import { ColorPanel, MoreColors } from "@/components/ui/ColorPicker";
import { AREA_COLORS, createArea, editArea, folderToArea, isArea, putInArea, removeArea } from "@/lib/areas";
import { folderCmp } from "@/lib/order";
import { toast } from "@/lib/toast";
import { useFolders, useWorkspaces } from "@/lib/hooks";
import { useUi } from "@/store/ui";

/** Ordner zum Ankreuzen, mit dem Ort, an dem er jetzt liegt */
function FolderChecks({ list, all, picked, onToggle }: { list: Folder[]; all: Folder[]; picked: string[]; onToggle: (id: string) => void }) {
  return (
    <ul className="scroll-thin max-h-64 space-y-1 overflow-y-auto" data-testid="area-folders">
      {list.map((f) => {
        const on = picked.includes(f.id);
        const at = all.find((x) => x.id === f.parent_id)?.name;
        return (
          <li key={f.id}>
            <button type="button" role="checkbox" aria-checked={on} aria-label={f.name} onClick={() => onToggle(f.id)} className={"flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-sm transition-colors " + (on ? "bg-accent-soft" : "hover:bg-surface2")}>
              <span className="nd-box" data-on={on}>
                <Check size={13} strokeWidth={3.2} />
              </span>
              <FolderIcon size={16} className="shrink-0 text-muted" />
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              {at && <span className="shrink-0 text-xs text-muted">in {at}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Bereich anlegen, umbenennen und färben, Ordner hineinholen, aus einem Ordner machen oder auflösen */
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
  const [more, setMore] = useState(false);
  const picked = color ?? folder?.color ?? AREA_COLORS[(used + 1) % AREA_COLORS.length]!;
  const close = () => setDialog(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const toggle = (fid: string) => setChosen((l) => (l.includes(fid) ? l.filter((x) => x !== fid) : [...l, fid]));
  // beim Anlegen: lose Ordner; beim Hinzufügen: alle, die noch nicht in diesem Bereich liegen
  const offer = folders.filter((f) => !isArea(f) && (mode === "new" ? !f.parent_id : f.parent_id !== id)).sort(folderCmp);

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (mode === "new") {
      const ws = active?.id ?? (await activeWorkspaceId());
      if (!ws) return;
      const f = await createArea(ws, value, picked);
      await putInArea(offer.filter((x) => chosen.includes(x.id)).map((x) => x.id), f.id);
      close();
      openFolder(f.id);
      return;
    }
    if (mode === "edit" && folder) await editArea(folder.id, value, picked);
    if (mode === "from" && folder) await folderToArea(folder.id, picked);
    close();
  };

  if (mode === "add") {
    const add = async () => {
      const ids = offer.filter((x) => chosen.includes(x.id)).map((x) => x.id);
      close();
      await putInArea(ids, id);
      toast(ids.length === 1 ? "1 Ordner hinzugefügt" : `${ids.length} Ordner hinzugefügt`);
    };
    return (
      <Dialog
        title={`Ordner für „${folder?.name ?? "Bereich"}“`}
        size="sm"
        onClose={close}
        footer={
          <>
            <button type="button" className={ghostBtn} onClick={close}>
              Abbrechen
            </button>
            <button type="button" data-testid="area-add-ok" disabled={!chosen.length} className={primaryBtn + " disabled:opacity-40"} onClick={() => void add()}>
              <Check size={16} /> Hinzufügen
            </button>
          </>
        }
      >
        {offer.length ? <FolderChecks list={offer} all={folders} picked={chosen} onToggle={toggle} /> : <p className="text-sm text-muted">Es gibt keinen Ordner, der noch nicht hier liegt.</p>}
      </Dialog>
    );
  }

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
            autoFocus={mode === "new"}
            value={value}
            onChange={(e) => setName(e.target.value)}
            aria-label="Name des Bereichs"
            placeholder="Name, zum Beispiel Berufsschule"
            className="h-12 w-full rounded-xl border border-line bg-bg px-3.5 text-base outline-none placeholder:text-muted focus:border-accent"
          />
        )}
        <div className="grid grid-cols-9 gap-1 px-1 sm:gap-1.5" role="radiogroup" aria-label="Farbe des Bereichs">
          {AREA_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={picked === c}
              aria-label={`Farbe ${c}`}
              data-area-color={c}
              onClick={() => setColor(c)}
              className="flex aspect-square w-full max-w-10 items-center justify-center rounded-xl ring-offset-2 ring-offset-surface transition-transform aria-checked:scale-110 aria-checked:ring-2 aria-checked:ring-text"
              style={{ background: c }}
            >
              {picked === c && <Check size={16} style={{ color: inkOn(c) }} />}
            </button>
          ))}
          <MoreColors open={more} onToggle={() => setMore(!more)} value={picked} presets={AREA_COLORS} className="aspect-square w-full max-w-10 rounded-xl ring-offset-2 ring-offset-surface" />
        </div>
        {more && <ColorPanel value={picked} onChange={setColor} onClose={() => setMore(false)} />}
        {mode === "new" && offer.length > 0 && (
          <div>
            <p className="mb-1.5 text-sm font-medium">Diese Ordner gleich hineinlegen</p>
            <FolderChecks list={offer} all={folders} picked={chosen} onToggle={toggle} />
          </div>
        )}
      </form>
    </Dialog>
  );
}
