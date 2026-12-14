"use client";

import { useEffect, useState } from "react";
import { DatabaseBackup, X } from "lucide-react";
import { iconBtn } from "@/components/ui/styles";
import { db } from "@/lib/db";
import { lastBackup } from "@/lib/backup";
import { useUi } from "@/store/ui";

const DAY = 86400000;
const FIRST = "nodra-first-seen";
const SNOOZE = "nodra-backup-hint-until";

/** Erinnert freundlich an eine Sicherung, wenn die letzte lange her ist (14 Tage) und es etwas zu sichern gibt */
export function BackupBanner() {
  const [days, setDays] = useState<number | null>(null);
  const setDialog = useUi((s) => s.setDialog);
  const setTab = useUi((s) => s.setSettingsTab);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        if (!localStorage.getItem(FIRST)) localStorage.setItem(FIRST, String(Date.now()));
        if (Number(localStorage.getItem(SNOOZE) ?? 0) > Date.now()) return;
        const ref = lastBackup() ?? Number(localStorage.getItem(FIRST));
        const d = Math.floor((Date.now() - ref) / DAY);
        if (d < 14) return;
        const pages = await db.pages.filter((p) => !p.deleted_at).count();
        if (alive && pages >= 5) setDays(d);
      } catch {}
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (days === null) return null;
  const snooze = () => {
    try {
      localStorage.setItem(SNOOZE, String(Date.now() + 7 * DAY));
    } catch {}
    setDays(null);
  };
  return (
    <div data-testid="backup-banner" className="flex shrink-0 items-center gap-2 border-b border-line bg-surface px-3 py-1.5 text-sm sm:px-4">
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
        onClick={() => {
          setTab("daten");
          setDialog("settings");
          snooze();
        }}
      >
        <DatabaseBackup size={16} className="shrink-0 text-accent" />
        <span className="truncate">
          Seit {days} Tagen keine Sicherung. <span className="font-semibold text-accent underline underline-offset-2">Jetzt sichern</span>
        </span>
      </button>
      <button type="button" aria-label="Erinnerung für eine Woche ausblenden" className={iconBtn + " !h-8 !w-8"} onClick={snooze}>
        <X size={16} />
      </button>
    </div>
  );
}
