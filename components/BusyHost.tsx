"use client";

import { createPortal } from "react-dom";
import { Loader2 } from "lucide-react";
import { useBusy } from "@/store/busy";

export function BusyHost() {
  const task = useBusy((s) => s.tasks[s.tasks.length - 1]);
  if (!task || typeof document === "undefined") return null;
  const part = task.total && task.total > 1 ? Math.min(1, (task.done ?? 0) / task.total) : null;
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-[95] flex justify-center px-4">
      <div role="status" aria-live="polite" data-testid="busy" className="w-full max-w-xs rounded-2xl border border-line glass-raised px-4 py-3 shadow-[var(--shadow)]">
        <div className="flex items-center gap-2.5">
          <Loader2 size={17} className="shrink-0 animate-spin text-accent" />
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-text">{task.label}</span>
          {part !== null && (
            <span className="shrink-0 text-xs tabular-nums text-muted">
              {Math.min(task.total!, (task.done ?? 0) + 1)} / {task.total}
            </span>
          )}
        </div>
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-surface2">
          {part === null ? <div className="nodra-busy-run h-full w-2/5 rounded-full bg-accent" /> : <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${Math.max(6, part * 100)}%` }} />}
        </div>
      </div>
    </div>,
    document.body,
  );
}
