"use client";

import { useEffect, useState } from "react";
import { BookOpenCheck, X } from "lucide-react";
import { iconBtn } from "@/components/ui/styles";
import { checkReminder, todayIso, type Reminder } from "@/lib/report";
import { useUi } from "@/store/ui";

const SNOOZE = "nodra-report-hint";

/** Erinnert ans Berichtsheft: heute noch nichts eingetragen (ab 15 Uhr) oder eine Woche nicht abgegeben. Nur wenn es ein Berichtsheft gibt. */
export function ReportReminder() {
  const [r, setR] = useState<Reminder | null>(null);
  const openPage = useUi((s) => s.openPage);
  const pageId = useUi((s) => s.pageId);
  const view = useUi((s) => s.view);

  useEffect(() => {
    let alive = true;
    const run = async () => {
      try {
        const found = await checkReminder();
        const key = found ? `${found.kind}:${found.monday}:${todayIso()}` : "";
        if (alive) setR(found && localStorage.getItem(SNOOZE) !== key ? found : null);
      } catch {}
    };
    void run();
    const t = setInterval(run, 10 * 60 * 1000);
    const vis = () => document.visibilityState === "visible" && void run();
    document.addEventListener("visibilitychange", vis);
    return () => {
      alive = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", vis);
    };
  }, []);

  if (!r || (view === "editor" && pageId === r.pageId)) return null;
  const snooze = () => {
    try {
      localStorage.setItem(SNOOZE, `${r.kind}:${r.monday}:${todayIso()}`);
    } catch {}
    setR(null);
  };
  return (
    <div data-testid="report-banner" className="flex shrink-0 items-center gap-2 border-b border-line bg-surface px-3 py-1.5 text-sm sm:px-4">
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
        onClick={() => {
          openPage(r.pageId, "report");
          snooze();
        }}
      >
        <BookOpenCheck size={16} className="shrink-0 text-accent" />
        <span className="truncate">
          {r.text} <span className="font-semibold text-accent underline underline-offset-2">Berichtsheft öffnen</span>
        </span>
      </button>
      <button type="button" aria-label="Erinnerung für heute ausblenden" className={iconBtn + " !h-8 !w-8"} onClick={snooze}>
        <X size={16} />
      </button>
    </div>
  );
}
