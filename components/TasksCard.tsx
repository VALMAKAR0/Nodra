"use client";

import { useMemo, useState } from "react";
import { CalendarDays, Check, ListChecks } from "lucide-react";
import { chip } from "@/components/ui/styles";
import { usePages } from "@/lib/hooks";
import { collectTasks, dueLabel, groupOf, setTaskDone, type TaskRow } from "@/lib/tasks";
import { todayIso } from "@/lib/report";
import { useWorkspaces } from "@/lib/hooks";
import { openDay } from "@/lib/daily";
import { useUi } from "@/store/ui";

type Filter = "faellig" | "offen" | "erledigt";
const FILTERS: [Filter, string][] = [
  ["faellig", "Fällig"],
  ["offen", "Alle offen"],
  ["erledigt", "Erledigt"],
];
const LIMIT = 8;

/** Aufgaben aus allen Seiten (Checklisten), Fälligkeit mit „@morgen“, „@fr“ oder „@15.12.“ im Text */
export function TasksCard() {
  const pages = usePages();
  const { active } = useWorkspaces();
  const openPage = useUi((s) => s.openPage);
  const [filter, setFilter] = useState<Filter>("faellig");
  const [all, setAll] = useState(false);
  const today = todayIso();
  const tasks = useMemo(() => collectTasks(pages ?? []), [pages]);
  const open = tasks.filter((t) => !t.done);
  const overdue = open.filter((t) => groupOf(t, today) === "ueberfaellig").length;

  const rows = useMemo(() => {
    const g = (t: TaskRow) => groupOf(t, today);
    const order = { ueberfaellig: 0, heute: 1, woche: 2, spaeter: 3, ohne: 4, erledigt: 5 } as const;
    const list =
      filter === "erledigt"
        ? tasks.filter((t) => t.done)
        : filter === "offen"
          ? open
          : open.filter((t) => ["ueberfaellig", "heute", "woche"].includes(g(t)));
    return [...list].sort((a, b) => order[g(a)] - order[g(b)] || (a.due ?? "9").localeCompare(b.due ?? "9") || a.page.title.localeCompare(b.page.title, "de"));
  }, [tasks, open, filter, today]);

  if (!tasks.length) return null;
  const shown = all ? rows : rows.slice(0, LIMIT);
  return (
    <section className="mt-8" data-testid="tasks-card" aria-label="Aufgaben">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-2 flex items-center gap-1.5 text-sm font-semibold text-muted">
          <ListChecks size={15} /> Aufgaben
          {overdue > 0 && (
            <span data-testid="tasks-overdue" className="rounded-full bg-danger/15 px-2 py-0.5 text-[11px] font-medium text-danger">
              {overdue} überfällig
            </span>
          )}
        </h2>
        <div className="no-scrollbar flex flex-1 gap-1.5 overflow-x-auto" role="radiogroup" aria-label="Aufgaben anzeigen">
          {FILTERS.map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={filter === k} data-filter={k} onClick={() => (setFilter(k), setAll(false))} className={chip + (filter === k ? " !border-accent !bg-accent-soft !text-accent" : "")}>
              {l}
              {k === "offen" && <span className="opacity-70">{open.length}</span>}
            </button>
          ))}
        </div>
        {active && (
          <button type="button" data-testid="open-today" className={chip} onClick={() => void openDay(active.id)}>
            <CalendarDays size={13} /> Heute
          </button>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-line px-4 py-5 text-sm text-muted">
          {filter === "faellig" ? "Nichts fällig. Schreib „@morgen“ oder „@fr“ hinter einen Punkt einer Checkliste, dann taucht er hier auf." : filter === "offen" ? "Keine offenen Aufgaben." : "Noch nichts erledigt."}
        </p>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line" data-testid="task-list">
          {shown.map((t) => {
            const g = groupOf(t, today);
            return (
              <li key={t.page.id + ":" + t.i} data-testid="task-row" data-group={g} className="flex items-center gap-2 px-2 py-1.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={t.done}
                  aria-label={(t.done ? "Wieder öffnen: " : "Erledigt: ") + t.text}
                  data-testid="task-check"
                  onClick={() => void setTaskDone(t.page.id, t, !t.done)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                >
                  <span className={"flex h-5 w-5 items-center justify-center rounded border-2 transition-colors " + (t.done ? "border-accent bg-accent text-accent-contrast" : "border-muted")}>{t.done && <Check size={13} strokeWidth={3} />}</span>
                </button>
                <button type="button" className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left" onClick={() => openPage(t.page.id, t.page.kind)}>
                  <span className={"min-w-0 flex-1 truncate text-sm " + (t.done ? "text-muted line-through" : "")}>{t.text}</span>
                  <span className="hidden max-w-[10rem] shrink-0 truncate text-xs text-muted sm:block">{t.page.title}</span>
                  {t.due && (
                    <span className={"shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium " + (!t.done && g === "ueberfaellig" ? "bg-danger/15 text-danger" : !t.done && g === "heute" ? "bg-accent text-accent-contrast" : "bg-surface2 text-muted")}>
                      {dueLabel(t.due, today)}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {rows.length > LIMIT && (
        <button type="button" data-testid="tasks-more" className={chip + " mt-2"} onClick={() => setAll(!all)}>
          {all ? "Weniger zeigen" : `Alle ${rows.length} zeigen`}
        </button>
      )}
    </section>
  );
}
