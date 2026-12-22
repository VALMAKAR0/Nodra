"use client";

import { X } from "lucide-react";
import { dismissToast, useToast } from "@/lib/toast";

export function ToastHost() {
  const t = useToast((s) => s.toast);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(1rem+var(--sab))] z-[90] flex justify-center px-4 [.has-bb_&]:bottom-[calc(5rem+var(--sab))]">
      {t && (
        <div key={t.id} data-testid="toast" className="nd-rise pointer-events-auto flex max-w-full items-center gap-2 rounded-full bg-raised py-1.5 pl-4 pr-1.5 text-sm shadow-[var(--shadow)]">
          <span className="min-w-0 py-1 leading-snug">{t.text}</span>
          {t.action && (
            <button
              type="button"
              data-testid="toast-action"
              className="shrink-0 rounded-full bg-accent px-3.5 py-1.5 text-sm font-medium text-accent-contrast"
              onClick={() => {
                t.action!.run();
                dismissToast();
              }}
            >
              {t.action.label}
            </button>
          )}
          <button type="button" aria-label="Meldung schließen" onClick={dismissToast} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface2">
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
