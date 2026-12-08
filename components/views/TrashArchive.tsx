"use client";

import { Archive as ArchiveIcon, RotateCcw, Trash2 } from "lucide-react";
import { restorePage } from "@/lib/actions";
import { formatWhen } from "@/lib/format";
import { useTrashed } from "@/lib/hooks";
import { useUi } from "@/store/ui";
import { Planned } from "@/components/ui/Planned";
import { ghostBtn } from "@/components/ui/styles";
import { KindIcon } from "@/components/kindIcon";

export function TrashView() {
  const trashed = useTrashed() ?? [];
  const setDialog = useUi((s) => s.setDialog);

  return (
    <div className="scroll-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-8">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Papierkorb</h1>
          <button
            type="button"
            disabled={trashed.length === 0}
            onClick={() => setDialog("emptyTrash")}
            className={ghostBtn + " disabled:pointer-events-none disabled:opacity-50"}
          >
            <Trash2 size={15} /> Papierkorb leeren
          </button>
        </div>
        {trashed.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-line px-6 py-14 text-center">
            <Trash2 size={28} className="mx-auto text-muted" />
            <p className="mt-3 font-medium">Der Papierkorb ist leer</p>
            <p className="mt-1 text-sm text-muted">Gelöschte Seiten bleiben hier, bis du den Papierkorb leerst.</p>
          </div>
        ) : (
          <ul className="mt-5 overflow-hidden rounded-xl border border-line bg-surface">
            {trashed.map((p) => (
              <li key={p.id} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0">
                <KindIcon kind={p.kind} className="shrink-0 text-muted" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{p.title || "Ohne Titel"}</span>
                  <span className="text-xs text-muted">Gelöscht: {formatWhen(p.deleted_at ?? p.updated_at)}</span>
                </span>
                <button type="button" onClick={() => void restorePage(p.id)} className={ghostBtn + " !px-3 !py-1.5 text-xs"}>
                  <RotateCcw size={14} /> Wiederherstellen
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function ArchiveView() {
  return (
    <div className="scroll-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-8">
        <h1 className="text-2xl font-semibold tracking-tight">Archiv</h1>
        <div className="mt-6 rounded-xl border border-dashed border-line px-6 py-14 text-center">
          <ArchiveIcon size={28} className="mx-auto text-muted" />
          <p className="mt-3 font-medium">Nichts archiviert</p>
          <p className="mt-1 text-sm text-muted">Archivierte Seiten tauchen hier auf und lassen sich zurückholen.</p>
          <Planned k="archiveRestore" className={ghostBtn + " mt-4"}>
            Aus dem Archiv holen
          </Planned>
        </div>
      </div>
    </div>
  );
}
