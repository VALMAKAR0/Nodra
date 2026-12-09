"use client";

import { ArrowDownToLine, X } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { ghostBtn, iconBtn, primaryBtn } from "@/components/ui/styles";
import { notesSince, openExternal, releasesUrl, useUpdate } from "@/lib/update";
import { APP_VERSION } from "@/lib/version";
import { useUi } from "@/store/ui";

export function UpdateBanner() {
  const u = useUpdate();
  const setDialog = useUi((s) => s.setDialog);
  if (!u.latest || !u.newer || u.dismissed) return null;
  return (
    <div data-testid="update-banner" className="flex shrink-0 items-center gap-2 border-b border-line bg-accent-soft px-3 py-1.5 text-sm text-accent sm:px-4">
      <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => setDialog("update")}>
        <ArrowDownToLine size={16} className="shrink-0" />
        <span className="truncate">
          Neue Version {u.latest.version} verfügbar. <span className="font-semibold underline underline-offset-2">Ansehen</span>
        </span>
      </button>
      <button type="button" aria-label="Hinweis schließen" className={iconBtn + " !h-8 !w-8 !text-accent"} onClick={u.dismiss}>
        <X size={16} />
      </button>
    </div>
  );
}

export function UpdateDialog() {
  const u = useUpdate();
  const setDialog = useUi((s) => s.setDialog);
  const l = u.latest;
  const busy = u.progress !== null;
  return (
    <Dialog
      title="Update"
      size="sm"
      onClose={() => setDialog(null)}
      footer={
        l && u.newer ? (
          <>
            <button type="button" className={ghostBtn} onClick={() => openExternal(l.apk)}>
              Im Browser laden
            </button>
            <button type="button" data-testid="update-install" className={primaryBtn} disabled={busy} onClick={() => void u.install()}>
              <ArrowDownToLine size={16} /> {busy ? `Lädt … ${u.progress} %` : "Installieren"}
            </button>
          </>
        ) : undefined
      }
    >
      <p className="text-sm text-muted">
        Installiert: <span className="font-medium text-text">{APP_VERSION}</span>
        {l && (
          <>
            {" · "}Neueste: <span className="font-medium text-text">{l.version}</span>
          </>
        )}
      </p>
      {!l && <p className="mt-3 text-sm">Noch keine Update-Informationen geladen.</p>}
      {l && !u.newer && <p className="mt-3 text-sm">Du hast die neueste Version.</p>}
      {busy && (
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-surface2">
          <div className="h-full bg-accent transition-[width]" style={{ width: `${u.progress}%` }} />
        </div>
      )}
      {u.installError && <p className="mt-3 text-sm text-danger">{u.installError}</p>}
      {l &&
        notesSince(l, APP_VERSION).map((n) => (
          <section key={n.version} className="mt-5">
            <h3 className="text-sm font-semibold">
              Version {n.version} <span className="font-normal text-muted">· {n.date.split("-").reverse().join(".")}</span>
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {n.notes.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </section>
        ))}
      {l && u.newer && (
        <p className="mt-5 text-xs text-muted">
          Deine Seiten bleiben beim Update erhalten. Android fragt einmal, ob Nodra Apps installieren darf.
          {releasesUrl && " Alle Versionen findest du im Release-Repo."}
        </p>
      )}
    </Dialog>
  );
}
