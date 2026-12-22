"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpenCheck, CalendarPlus, ChevronRight, Plus, StickyNote } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import type { Page } from "@/lib/db";
import { db } from "@/lib/db";
import { usePages, useWorkspaces } from "@/lib/hooks";
import { formatWhen } from "@/lib/format";
import { dailyTitle } from "@/lib/daily";
import { quickNote } from "@/lib/quickNote";
import { newNoteAndOpen, newPageAndOpen } from "@/lib/uiActions";
import { pageTree, textOf, type TNode } from "@/lib/export/tree";
import { dayId, isFilled, todayIso } from "@/lib/report";
import { chip, ghostBtn, primaryBtn } from "@/components/ui/styles";
import { useUi } from "@/store/ui";
import { usePagePick } from "@/components/usePick";
import { PickBox } from "@/components/PickBox";
import { PickBar } from "@/components/PickBar";

// „Notizen“: kurze Notizen aus den Tagesnotizen, normale Notizseiten und das Berichtsheft an einem Ort

const DAYS = 14;
const SHOW_LINES = 40;
const SHOW_PAGES = 10;

type Line = { day: string; page: Page; text: string };

/** Zeilen unter der Überschrift „Notizen“ einer Tagesseite (so sammelt die Schnellnotiz) */
function noteLines(tree: TNode[]): string[] {
  const out: string[] = [];
  let on = false;
  for (const n of tree) {
    if (n.type === "heading") {
      on = textOf(n).trim().toLowerCase() === "notizen";
      continue;
    }
    if (!on) continue;
    const t = n.type === "paragraph" ? textOf(n).trim() : n.type === "bulletList" || n.type === "orderedList" ? n.content.map((li) => textOf(li).trim()).join("\n") : "";
    for (const l of t.split("\n")) if (l.trim()) out.push(l.trim());
  }
  return out;
}

function Section({ title, hint, action, children }: { title: string; hint?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mt-8 first:mt-0">
      <div className="mb-2 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{title}</h2>
          {hint && <p className="text-xs text-muted">{hint}</p>}
        </div>
        {action}
      </div>
      <div className="overflow-hidden rounded-xl border border-line bg-surface">{children}</div>
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-4 py-5 text-sm text-muted">{children}</p>;
}

/** Vorschau einer Notiz: der Text nach der ersten Zeile (die ist der Titel) */
function noteSub(p: Page): string {
  const rest = (p.text ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const body = p.autoTitle ? rest.slice(1) : rest;
  return body.join(" · ").slice(0, 140);
}

function PageLine({ page, sub }: { page: Page; sub?: string }) {
  const pk = usePagePick(page);
  return (
    <button
      type="button"
      data-testid="note-row"
      data-page-card={page.id}
      data-picked={pk.picking && pk.picked ? "1" : undefined}
      {...pk.press}
      onClick={pk.onOpen}
      className={"flex w-full select-none items-center gap-3 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-surface2 " + (pk.picking && pk.picked ? "bg-accent-soft" : "")}
    >
      {pk.picking ? <PickBox on={pk.picked} /> : <StickyNote size={17} className="shrink-0 text-accent" />}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{page.title}</span>
        {(sub ?? noteSub(page)) && <span className="block truncate text-xs text-muted">{sub ?? noteSub(page)}</span>}
      </span>
      <span className="hidden shrink-0 text-xs text-muted sm:block">{formatWhen(page.updated_at)}</span>
      <ChevronRight size={15} className="shrink-0 text-muted" />
    </button>
  );
}

function ReportLine({ page }: { page: Page }) {
  const openPage = useUi((s) => s.openPage);
  const day = useLiveQuery(() => db.reportDays.get(dayId(page.id, todayIso())), [page.id]);
  const filled = isFilled(day);
  return (
    <button
      type="button"
      data-testid="report-row"
      onClick={() => openPage(page.id, page.kind)}
      className="flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-surface2"
    >
      <BookOpenCheck size={17} className="shrink-0 text-accent" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{page.title}</span>
        <span className={"block truncate text-xs " + (filled ? "text-muted" : "text-accent")}>{day === undefined ? "" : filled ? "Heute ist eingetragen" : "Heute fehlt noch ein Eintrag"}</span>
      </span>
      <ChevronRight size={15} className="shrink-0 text-muted" />
    </button>
  );
}

export function NotesView() {
  const pages = usePages();
  const { active } = useWorkspaces();
  const openPage = useUi((s) => s.openPage);
  const openFolder = useUi((s) => s.openFolder);
  const picking = useUi((s) => s.picking);
  const [lines, setLines] = useState<Line[] | null>(null);
  const [allPages, setAllPages] = useState(false);

  const daily = useMemo(
    () => (pages ?? []).filter((p) => p.daily).sort((a, b) => b.daily!.localeCompare(a.daily!)).slice(0, DAYS),
    [pages],
  );
  // die Tagesseiten ändern sich oft: neu lesen, wenn sich eine geändert hat
  const stamp = daily.map((p) => p.id + p.updated_at).join("|");
  useEffect(() => {
    let alive = true;
    void (async () => {
      const out: Line[] = [];
      for (const p of daily) {
        try {
          for (const text of noteLines(await pageTree(p)).reverse()) out.push({ day: p.daily!, page: p, text });
        } catch {
          // Seite lässt sich nicht lesen: überspringen
        }
      }
      if (alive) setLines(out);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp]);

  const notes = useMemo(() => (pages ?? []).filter((p) => p.note && p.kind === "text" && !p.daily).sort((a, b) => b.updated_at - a.updated_at), [pages]);
  const reports = useMemo(() => (pages ?? []).filter((p) => p.kind === "report"), [pages]);
  const shown = allPages ? notes : notes.slice(0, SHOW_PAGES);
  const grouped = useMemo(() => {
    const g: { day: string; page: Page; items: string[] }[] = [];
    for (const l of (lines ?? []).slice(0, SHOW_LINES)) {
      const last = g[g.length - 1];
      if (last && last.day === l.day) last.items.push(l.text);
      else g.push({ day: l.day, page: l.page, items: [l.text] });
    }
    return g;
  }, [lines]);

  return (
    <div className="scroll-thin h-full overflow-y-auto" data-testid="notes-view">
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-2xl font-semibold sm:text-3xl">Notizen</h1>
          <div className="flex flex-wrap items-center gap-2 whitespace-nowrap">
            <button type="button" data-testid="notes-quick" onClick={() => active && void quickNote(active.id)} className={ghostBtn}>
              <CalendarPlus size={16} /> Kurz notieren
            </button>
            <button type="button" data-testid="notes-new" onClick={() => active && void newNoteAndOpen(active.id, null)} className={primaryBtn}>
              <Plus size={16} /> Neue Notiz
            </button>
          </div>
        </div>

        <Section title="Kurznotizen" hint="Aus deinen Tagesnotizen, neueste zuerst. Antippen öffnet den Tag.">
          {lines === null ? (
            <Empty>Lädt …</Empty>
          ) : !grouped.length ? (
            <Empty>Noch keine. „Kurz notieren“ hängt eine Zeile mit Uhrzeit an die Tagesnotiz.</Empty>
          ) : (
            grouped.map((g) => (
              <button
                key={g.day}
                type="button"
                data-testid="quick-day"
                onClick={() => openPage(g.page.id, "text")}
                className="block w-full border-b border-line px-4 py-3 text-left last:border-0 hover:bg-surface2"
              >
                <span className="mb-1 block text-xs font-semibold text-accent">{g.day === todayIso() ? "Heute" : dailyTitle(g.day)}</span>
                {g.items.map((t, i) => (
                  <span key={i} data-testid="quick-line" className="block text-sm leading-relaxed">
                    {t}
                  </span>
                ))}
              </button>
            ))
          )}
        </Section>

        <Section
          title="Notizen"
          hint={notes.length ? `${notes.length} ${notes.length === 1 ? "Notiz" : "Notizen"}, zuletzt geändert zuerst` : undefined}
          action={
            <button type="button" className={chip} onClick={() => openFolder(null)}>
              Alle Seiten
            </button>
          }
        >
          {pages === undefined ? <Empty>Lädt …</Empty> : !notes.length ? <Empty>Noch keine Notizen. „Neue Notiz“ legt eine an, die erste Zeile wird zum Titel. Normale Seiten findest du auf der Startseite und in deinen Bereichen.</Empty> : shown.map((p) => <PageLine key={p.id} page={p} />)}
          {notes.length > SHOW_PAGES && (
            <button type="button" onClick={() => setAllPages(!allPages)} className="w-full px-4 py-2.5 text-center text-xs font-medium text-muted hover:bg-surface2 hover:text-text">
              {allPages ? "Weniger anzeigen" : `Alle ${notes.length} anzeigen`}
            </button>
          )}
        </Section>

        <Section title="Berichtsheft" hint="Dein Ausbildungsnachweis, Tag für Tag">
          {pages === undefined ? (
            <Empty>Lädt …</Empty>
          ) : reports.length ? (
            reports.map((p) => <ReportLine key={p.id} page={p} />)
          ) : (
            <div className="px-4 py-5">
              <p className="mb-3 text-sm text-muted">Noch kein Berichtsheft. Es erinnert dich ans Eintragen und macht ein Wochenblatt als PDF.</p>
              <button type="button" data-testid="report-new" onClick={() => active && void newPageAndOpen(active.id, "report", "Berichtsheft", null)} className={primaryBtn}>
                <BookOpenCheck size={16} /> Berichtsheft anlegen
              </button>
            </div>
          )}
        </Section>
        {picking && <PickBar />}
      </div>
    </div>
  );
}
