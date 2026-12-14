"use client";

import { Dialog } from "@/components/ui/Dialog";
import { primaryBtn } from "@/components/ui/styles";
import { markSeen, notesFor, seenVersion } from "@/lib/whatsNew";
import { APP_VERSION } from "@/lib/version";
import { useUi } from "@/store/ui";
import { useState } from "react";

export function WhatsNewDialog() {
  const setDialog = useUi((s) => s.setDialog);
  const [list] = useState(() => notesFor(seenVersion()));
  const close = () => {
    markSeen();
    setDialog(null);
  };
  return (
    <Dialog
      title="Was ist neu"
      size="md"
      onClose={close}
      footer={
        <button type="button" data-testid="whatsnew-ok" className={primaryBtn} onClick={close}>
          Verstanden
        </button>
      }
    >
      <p className="mb-3 text-sm text-muted">Nodra {APP_VERSION}</p>
      <div className="space-y-4" data-testid="whatsnew">
        {list.map((n) => (
          <section key={n.version}>
            <h4 className="mb-1.5 flex items-baseline gap-2 text-sm font-semibold">
              {n.version}
              <span className="text-xs font-normal text-muted">{new Date(n.date).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" })}</span>
            </h4>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted marker:text-line">
              {n.notes.map((t) => (
                <li key={t} className="text-text/90">
                  {t}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Dialog>
  );
}
