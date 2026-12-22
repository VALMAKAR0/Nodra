"use client";

import { Check, FolderInput, Star, Trash2, X } from "lucide-react";
import { db } from "@/lib/db";
import { trashPagesWithUndo } from "@/lib/removal";
import { useUi } from "@/store/ui";

/** Leiste unten, solange etwas ausgewählt ist */
export function PickBar({ allHere, onPickAll }: { allHere?: boolean; onPickAll?: () => void }) {
  const pages = useUi((s) => s.pickPages);
  const folders = useUi((s) => s.pickFolders);
  const setPicking = useUi((s) => s.setPicking);
  const setDialog = useUi((s) => s.setDialog);
  const n = pages.length + folders.length;
  const target = `many:${pages.join(",")}|${folders.join(",")}`;

  const remove = async () => {
    // Ordner mitsamt Inhalt: erst zeigen, was mitgeht
    if (folders.length) return setDialog("folder", target);
    const ids = [...pages];
    setPicking(false);
    await trashPagesWithUndo(ids);
  };
  const favorite = async () => {
    const list = await db.pages.bulkGet(pages);
    const on = list.some((p) => p && !p.favorite);
    await db.pages.where("id").anyOf(pages).modify({ favorite: on, updated_at: Date.now() });
    setPicking(false);
  };

  const act = "inline-flex h-11 items-center gap-2 rounded-full px-3.5 text-sm font-medium transition-colors hover:bg-surface2 disabled:opacity-35";
  return (
    <div className="pointer-events-none sticky bottom-3 z-30 mt-6 flex justify-center">
      <div data-testid="pick-bar" className="nd-rise pointer-events-auto flex max-w-full items-center gap-0.5 rounded-full bg-raised p-1.5 shadow-[var(--shadow)]">
        <button type="button" aria-label="Auswahl beenden" title="Abbrechen" onClick={() => setPicking(false)} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface2">
          <X size={18} />
        </button>
        <span className="min-w-[5.5rem] shrink-0 px-1 text-sm font-semibold tabular-nums" data-testid="pick-count">
          {n} <span className="max-sm:hidden">ausgewählt</span>
        </span>
        {onPickAll && (
          <button type="button" aria-label={allHere ? "Keine hier" : "Alle hier"} onClick={onPickAll} className={act}>
            <Check size={17} /> <span className="max-md:hidden">{allHere ? "Keine hier" : "Alle hier"}</span>
          </button>
        )}
        <button type="button" data-testid="pick-fav" aria-label="Favorit" disabled={!pages.length} onClick={() => void favorite()} className={act}>
          <Star size={17} /> <span className="max-md:hidden">Favorit</span>
        </button>
        <button type="button" data-testid="pick-move" aria-label="Verschieben" disabled={!n} onClick={() => setDialog("move", target)} className={act}>
          <FolderInput size={17} /> <span className="max-md:hidden">Verschieben</span>
        </button>
        <button type="button" data-testid="pick-delete" aria-label="Löschen" disabled={!n} onClick={() => void remove()} className={act + " text-danger"}>
          <Trash2 size={17} /> <span className="max-md:hidden">Löschen</span>
        </button>
      </div>
    </div>
  );
}
