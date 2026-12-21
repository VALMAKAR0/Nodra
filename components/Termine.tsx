"use client";

import { useEffect, useState } from "react";
import { CalendarClock, GraduationCap, Plus, Send, X } from "lucide-react";
import { chip } from "@/components/ui/styles";
import { KIND_LABEL, daysUntil, loadTermine, newTermin, saveTermine, upcoming, whenText, type Termin } from "@/lib/termine";

const ICON = { pruefung: GraduationCap, abgabe: Send, sonst: CalendarClock } as const;
const input = "h-10 min-w-0 rounded-md border border-line bg-bg px-3 text-sm outline-none focus:border-accent [@media(pointer:coarse)]:h-11";

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Termine mit Countdown: Prüfung, Abgabe, Klassenarbeit. Je näher, desto auffälliger. */
export function Termine() {
  const [list, setList] = useState<Termin[]>(() => loadTermine());
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [kind, setKind] = useState<Termin["kind"]>("pruefung");
  useEffect(() => {
    const r = () => setList(loadTermine());
    window.addEventListener("nodra-termine", r);
    return () => window.removeEventListener("nodra-termine", r);
  }, []);
  const shown = upcoming(list);
  if (!shown.length && !adding) {
    return (
      <div className="mt-4">
        <button type="button" data-testid="termin-add" onClick={() => setAdding(true)} className={chip + " !py-1.5"}>
          <Plus size={13} /> Termin eintragen (Prüfung, Abgabe …)
        </button>
      </div>
    );
  }
  const ok = title.trim().length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(date);
  const save = () => {
    if (!ok) return;
    saveTermine([...loadTermine(), newTermin(title, date, kind)]);
    setTitle("");
    setDate("");
    setAdding(false);
  };
  const remove = (id: string) => saveTermine(loadTermine().filter((t) => t.id !== id));
  return (
    <div className="mt-4" data-testid="termine">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-muted">Termine</h2>
        {!adding && (
          <button type="button" data-testid="termin-add" onClick={() => setAdding(true)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted hover:bg-surface2 hover:text-text">
            <Plus size={13} /> Termin
          </button>
        )}
      </div>
      <ul className="flex flex-wrap gap-2">
        {shown.map((t) => {
          const d = daysUntil(t.date);
          const Icon = ICON[t.kind];
          const tone = d < 0 ? "border-line text-muted" : d <= 1 ? "border-danger/60 bg-danger/10 text-danger" : d <= 7 ? "border-accent bg-accent-soft text-accent" : "border-line text-text";
          return (
            <li key={t.id} data-termin={t.title} data-days={d} className={"group flex min-w-0 items-center gap-2 rounded-xl border px-3 py-2 text-sm " + tone}>
              <Icon size={16} className="shrink-0" />
              <span className="min-w-0">
                <span className="block truncate font-medium">{t.title}</span>
                <span className="block text-[11px] opacity-80">
                  {KIND_LABEL[t.kind]} · {whenText(d)} · {t.date.split("-").reverse().join(".")}
                </span>
              </span>
              <button
                type="button"
                aria-label={`${t.title} entfernen`}
                onClick={() => remove(t.id)}
                className="ml-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md opacity-70 hover:bg-surface2 hover:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-70 [@media(hover:hover)]:group-focus-within:opacity-70"
              >
                <X size={14} />
              </button>
            </li>
          );
        })}
      </ul>
      {adding && (
        <form
          className="mt-3 flex flex-wrap items-end gap-2 rounded-xl border border-line bg-surface p-3"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <label className="min-w-[10rem] flex-1 text-xs text-muted">
            Name
            <input data-testid="termin-title" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="z. B. Gesellenprüfung Teil 1" className={input + " mt-1 block w-full"} />
          </label>
          <label className="text-xs text-muted">
            Datum
            <input data-testid="termin-date" type="date" min={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} className={input + " mt-1 block"} />
          </label>
          <div className="flex gap-1.5" role="radiogroup" aria-label="Art">
            {(Object.keys(KIND_LABEL) as Termin["kind"][]).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={chip + " !py-2" + (kind === k ? " !border-accent !bg-accent-soft !text-accent" : "")}>
                {KIND_LABEL[k]}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            <button type="submit" data-testid="termin-save" disabled={!ok} className="inline-flex h-10 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-contrast disabled:opacity-40 [@media(pointer:coarse)]:h-11">
              Speichern
            </button>
            <button type="button" onClick={() => setAdding(false)} className="inline-flex h-10 items-center rounded-md px-3 text-sm text-muted hover:bg-surface2 [@media(pointer:coarse)]:h-11">
              Abbrechen
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
