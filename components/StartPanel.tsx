"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ArrowRight, BookOpenCheck, Calculator, CalendarDays, Network, PenLine, Ruler, StickyNote } from "lucide-react";
import type { Page } from "@/lib/db";
import { openDay } from "@/lib/daily";
import { formatWhen } from "@/lib/format";
import { newNoteAndOpen, newPageAndOpen } from "@/lib/uiActions";
import { useProfile } from "@/lib/profile";
import { useWorkspaces } from "@/lib/hooks";
import { usePhoneView } from "@/lib/phoneView";
import { PageThumb } from "@/components/PageThumb";
import { Termine } from "@/components/Termine";
import { KindIcon } from "@/components/kindIcon";
import { thumbKind } from "@/components/pageMenu";
import { useStartPrefs } from "@/lib/startPrefs";
import { useUi } from "@/store/ui";

const DAYS = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

/** Gruß nach Tageszeit, Datum ausgeschrieben */
function hello(d: Date): { greet: string; date: string } {
  const h = d.getHours();
  const greet = h < 5 ? "Gute Nacht" : h < 11 ? "Guten Morgen" : h < 17 ? "Guten Tag" : "Guten Abend";
  return { greet, date: `${DAYS[d.getDay()]}, ${d.getDate()}. ${MONTHS[d.getMonth()]}` };
}

function Tile({ icon, label, hint, onClick, testid }: { icon: ReactNode; label: string; hint?: string; onClick: () => void; testid: string }) {
  return (
    <button
      type="button"
      data-testid={testid}
      onClick={onClick}
      className="group flex min-w-0 items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 text-left transition-[transform,border-color,box-shadow] duration-150 hover:border-accent hover:shadow-[var(--shadow)] active:scale-[0.98] motion-reduce:transition-none"
    >
      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent transition-transform duration-150 group-hover:scale-105 motion-reduce:transition-none">{icon}</span>
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-sm font-medium">{label}</span>
        {hint && <span className="mt-0.5 block truncate text-[11px] text-muted">{hint}</span>}
      </span>
    </button>
  );
}

/** Kopf der Startseite: Gruß, Schnellstart und „Weitermachen“ mit der zuletzt bearbeiteten Seite */
export function StartPanel({ pages }: { pages: Page[] }) {
  const { active } = useWorkspaces();
  const profile = useProfile();
  const prefs = useStartPrefs();
  const phone = usePhoneView();
  const openPage = useUi((s) => s.openPage);
  const setView = useUi((s) => s.setView);
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  const ws = active?.id;
  const reports = pages.filter((p) => p.kind === "report").sort((a, b) => b.updated_at - a.updated_at);
  const last = [...pages].filter((p) => !p.daily).sort((a, b) => b.updated_at - a.updated_at)[0];
  const first = profile.name.trim().split(/\s+/)[0] ?? "";
  const hi = now ? hello(now) : null;

  return (
    <section className="mt-5" data-testid="start-panel" aria-label="Schnellstart">
      {hi && (
        <p className="mb-3 text-sm text-muted" data-testid="start-greeting">
          <span className="font-medium text-text">
            {hi.greet}
            {first ? `, ${first}` : ""}
          </span>{" "}
          · {hi.date}
        </p>
      )}
      {prefs.quick && (
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 2xl:grid-cols-7">
        <Tile testid="quick-today" icon={<CalendarDays size={18} />} label="Heute" hint="Tagesnotiz" onClick={() => ws && void openDay(ws)} />
        <Tile testid="quick-note" icon={<StickyNote size={18} />} label="Notiz" hint="Kurz festhalten" onClick={() => ws && void newNoteAndOpen(ws, null)} />
        {!phone && <Tile testid="quick-drawing" icon={<Ruler size={18} />} label="Zeichnung" hint="Technisch zeichnen" onClick={() => ws && void newPageAndOpen(ws, "drawing", "Neue Zeichnung", null)} />}
        <Tile testid="quick-freehand" icon={<PenLine size={18} />} label="Freihand" hint="Mit Stift schreiben" onClick={() => ws && void newPageAndOpen(ws, "freehand", "Neue Freihand-Seite", null)} />
        <Tile testid="quick-mindmap" icon={<Network size={18} />} label="Mindmap" hint="Gedanken ordnen" onClick={() => ws && void newPageAndOpen(ws, "mindmap", "Neue Mindmap", null)} />
        <Tile
          testid="quick-report"
          icon={<BookOpenCheck size={18} />}
          label="Berichtsheft"
          hint={reports.length ? "Weiterführen" : "Anlegen"}
          onClick={() => (reports[0] ? openPage(reports[0].id, "report") : ws && void newPageAndOpen(ws, "report", "Berichtsheft", null))}
        />
        <Tile testid="quick-tools" icon={<Calculator size={18} />} label="Rechner" hint="Platte, Teilen, Treppe" onClick={() => setView("tools")} />
      </div>
      )}

      {prefs.termine && <Termine />}

      {prefs.resume && last && (
        <button
          type="button"
          data-testid="resume-card"
          onClick={() => openPage(last.id, last.kind)}
          className="group mt-4 flex w-full items-center gap-4 overflow-hidden rounded-xl border border-line bg-surface p-2.5 text-left transition-[border-color,box-shadow] duration-150 hover:border-accent hover:shadow-[var(--shadow)]"
        >
          <span className="block aspect-[5/3] w-28 shrink-0 overflow-hidden rounded-lg border border-line sm:w-36">
            <PageThumb kind={thumbKind(last)} src={last.kind === "drawing" || last.kind === "freehand" ? last.thumb : undefined} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-medium uppercase tracking-wider text-muted">Weitermachen</span>
            <span className="mt-0.5 flex items-center gap-2">
              <KindIcon kind={last.kind} note={last.note} size={16} className="shrink-0 text-accent" />
              <span className="truncate text-base font-semibold">{last.title || "Ohne Titel"}</span>
            </span>
            <span className="mt-0.5 block text-xs text-muted">Zuletzt bearbeitet: {formatWhen(last.updated_at)}</span>
          </span>
          <ArrowRight size={18} className="mr-2 shrink-0 text-muted transition-transform duration-150 group-hover:translate-x-1 group-hover:text-accent motion-reduce:transition-none" />
        </button>
      )}
    </section>
  );
}
