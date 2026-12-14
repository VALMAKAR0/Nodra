"use client";

import { Cloud, CloudOff, Loader2 } from "lucide-react";
import { useSync } from "@/lib/sync/engine";
import { useUi } from "@/store/ui";

/** Kleines Zeichen oben: Sync an, am Abgleichen oder gestört. Antippen öffnet die Einstellungen dazu. */
export function SyncChip() {
  const phase = useSync((s) => s.phase);
  const pending = useSync((s) => s.pending);
  const setDialog = useUi((s) => s.setDialog);
  const setTab = useUi((s) => s.setSettingsTab);
  if (phase === "off" || phase === "login") return null;
  const bad = phase === "offline" || phase === "error" || phase === "locked";
  const text = phase === "syncing" ? "Gleicht ab …" : phase === "offline" ? "Offline, gleicht später ab" : phase === "error" ? "Sync hat ein Problem" : phase === "locked" ? "Sync ist gesperrt" : pending ? `${pending} Änderungen offen` : "Synchron";
  return (
    <button
      type="button"
      data-testid="sync-chip"
      data-phase={phase}
      aria-label={"Cloud-Sync: " + text}
      title={"Cloud-Sync: " + text}
      onClick={() => {
        setTab("daten");
        setDialog("settings");
      }}
      className={"inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-surface2 " + (bad ? "text-danger" : "text-muted hover:text-text")}
    >
      {phase === "syncing" ? <Loader2 size={17} className="animate-spin" /> : bad ? <CloudOff size={17} /> : <Cloud size={17} />}
    </button>
  );
}
