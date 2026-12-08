"use client";

import { Archive as ArchiveIcon, RotateCcw, Trash2 } from "lucide-react";
import { trashed } from "@/lib/sampleData";
import { Planned } from "@/components/ui/Planned";
import { ghostBtn } from "@/components/ui/styles";
import { KindIcon } from "@/components/kindIcon";

export function TrashView() {
  return (
    <div className="scroll-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-8">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Papierkorb</h1>
          <Planned k="trashEmpty" className={ghostBtn}>
            <Trash2 size={15} /> Papierkorb leeren
          </Planned>
        </div>
        <ul className="mt-5 overflow-hidden rounded-xl border border-line bg-surface">
          {trashed.map((p) => (
            <li key={p.id} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0">
              <KindIcon kind={p.kind} className="shrink-0 text-muted" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{p.title}</span>
                <span className="text-xs text-muted">{p.updated}</span>
              </span>
              <Planned k="trashRestore" className={ghostBtn + " !px-3 !py-1.5 text-xs"}>
                <RotateCcw size={14} /> Wiederherstellen
              </Planned>
            </li>
          ))}
        </ul>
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
