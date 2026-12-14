"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, ChevronLeft, ChevronRight, ClipboardPaste, FileDown, Sparkles } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { chip, ghostBtn, primaryBtn } from "@/components/ui/styles";
import { db, type Page, type ReportDay, type ReportPlace, type ReportWeekState } from "@/lib/db";
import { download } from "@/lib/draw/export";
import { apiKey, costCents, estTokens, fmtCents, loadAi } from "@/lib/ai/settings";
import { runApi, runLocal } from "@/lib/ai/run";
import { bridgeText } from "@/lib/ai/tasks";
import { reportPdf, reportPdfName } from "@/lib/export/reportPdf";
import {
  addDays, fmtFull, fmtShort, hoursText, isFilled, mondayOf, parseHours, PLACES, saveDay, saveWeek, STATES, todayIso, weekId, weekPrompt, weekRange, weekStats, weekTitle, weekdayLong,
} from "@/lib/report";

// Berichtsheft: Woche für Woche, ein Eintrag pro Tag, wöchentlich abgeben

const field = "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-text outline-none placeholder:text-muted focus:border-accent";
const seg = (on: boolean) => "rounded-full px-3 py-1.5 text-xs font-medium transition-colors [@media(pointer:coarse)]:py-2 " + (on ? "bg-accent text-accent-contrast" : "text-muted hover:text-text");

function useSaved<T>(value: T, onSave: (v: T) => void, delay = 500) {
  const first = useRef(true);
  const latest = useRef(value);
  const save = useRef(onSave);
  save.current = onSave;
  latest.current = value;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    timer.current = setTimeout(() => save.current(latest.current), delay);
    return () => clearTimeout(timer.current);
  }, [value, delay]);
  // beim Verlassen sofort schreiben, wenn noch etwas aussteht
  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
        save.current(latest.current);
      }
    },
    [],
  );
}

function DayCard({ pageId, date, day, today }: { pageId: string; date: string; day?: ReportDay; today: string }) {
  const [text, setText] = useState(day?.text ?? "");
  const [hours, setHours] = useState(day?.hours != null ? String(day.hours).replace(".", ",") : "");
  const place: ReportPlace = day?.place ?? "betrieb";
  useSaved(text, (v) => void saveDay(pageId, date, { text: v }));
  useSaved(hours, (v) => void saveDay(pageId, date, { hours: parseHours(v) }), 400);
  const filled = isFilled(day) || text.trim().length > 0;
  const missing = date <= today && !filled;
  const noHours = place === "frei" || place === "krank";
  const pick = (id: ReportPlace) => {
    const def = PLACES.find((x) => x.id === id)?.hours ?? null;
    const h = def === null ? null : parseHours(hours) ?? def;
    setHours(h === null ? "" : String(h).replace(".", ","));
    void saveDay(pageId, date, { place: id, hours: h });
  };
  return (
    <section data-testid="day-card" data-date={date} data-missing={missing || undefined} className={"rounded-xl border p-3 sm:p-4 " + (date === today ? "border-accent" : "border-line")}>
      <header className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="min-w-[8.5rem] text-sm font-semibold">
          {weekdayLong(date)} <span className="font-normal text-muted">{fmtShort(date)}</span>
        </h3>
        {missing && (
          <span data-testid="day-missing" className="rounded-full bg-surface2 px-2 py-0.5 text-[11px] font-medium text-muted">
            fehlt
          </span>
        )}
        <div role="radiogroup" aria-label="Ort" className="ml-auto inline-flex flex-wrap rounded-full border border-line p-0.5">
          {PLACES.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={place === p.id} data-place={p.id} className={seg(place === p.id)} onClick={() => pick(p.id)}>
              {p.short}
            </button>
          ))}
        </div>
      </header>
      <div className="flex flex-col gap-2 sm:flex-row">
        <textarea
          aria-label={`Tätigkeit ${weekdayLong(date)}`}
          data-testid="day-text"
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={noHours ? "Optional: Grund oder Hinweis" : "Was hast du gemacht? Stichworte reichen."}
          className={field + " min-h-[5rem] flex-1 resize-y leading-relaxed"}
        />
        {!noHours && (
          <label className="flex shrink-0 items-center gap-2 text-xs text-muted sm:w-24 sm:flex-col sm:items-stretch sm:gap-1">
            Stunden
            <input aria-label={`Stunden ${weekdayLong(date)}`} data-testid="day-hours" inputMode="decimal" placeholder={String(PLACES.find((x) => x.id === place)?.hours ?? "")} value={hours} onChange={(e) => setHours(e.target.value)} className={field + " !w-24 text-right font-mono sm:!w-full"} />
          </label>
        )}
      </div>
    </section>
  );
}

type Draft = { s: "idle" } | { s: "confirm"; cents: number } | { s: "bridge"; text: string } | { s: "run"; info: string } | { s: "result"; text: string } | { s: "error"; msg: string };

export function ReportPage({ page }: { page: Page }) {
  const today = todayIso();
  const [monday, setMonday] = useState(() => mondayOf(today));
  const [weekend, setWeekend] = useState(false);
  const days = useLiveQuery(() => db.reportDays.where("page_id").equals(page.id).toArray(), [page.id]);
  const weeks = useLiveQuery(() => db.reportWeeks.where("page_id").equals(page.id).toArray(), [page.id]);
  const wk = weeks?.find((w) => w.week === monday);
  const inWeek = useMemo(() => (days ?? []).filter((d) => d.date >= monday && d.date < addDays(monday, 7)), [days, monday]);
  const showSat = weekend || inWeek.some((d) => (d.date === addDays(monday, 5) || d.date === addDays(monday, 6)) && isFilled(d));
  const span = showSat ? 7 : 5;
  const st = weekStats(monday, inWeek, today, span);
  const state: ReportWeekState = wk?.state ?? "offen";
  const [summary, setSummary] = useState("");
  const [draft, setDraft] = useState<Draft>({ s: "idle" });
  const [paste, setPaste] = useState("");
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);

  // beim Wochenwechsel den Wochenbericht dieser Woche laden
  const loaded = useRef("");
  useEffect(() => {
    if (weeks === undefined) return;
    if (loaded.current !== monday) {
      loaded.current = monday;
      setSummary(wk?.summary ?? "");
      setDraft({ s: "idle" });
      setPaste("");
    }
  }, [monday, weeks, wk?.summary]);
  const sumMonday = useRef(monday);
  sumMonday.current = loaded.current || monday;
  useSaved(summary, (v) => void saveWeek(page.id, sumMonday.current, { summary: v }), 600);

  const go = (n: number) => setMonday((m) => addDays(m, n * 7));
  const setState = (s: ReportWeekState) => void saveWeek(page.id, monday, { state: s });

  const weekRows = useMemo(() => {
    const set = new Set<string>();
    for (const d of days ?? []) if (isFilled(d)) set.add(mondayOf(d.date));
    for (const w of weeks ?? []) if (w.state !== "offen" || w.summary.trim()) set.add(w.week);
    set.add(monday);
    return [...set].sort().reverse();
  }, [days, weeks, monday]);

  const aiStart = () => {
    const p = weekPrompt(monday, inWeek);
    if (!inWeek.some((d) => d.text.trim())) return setDraft({ s: "error", msg: "Trag zuerst für ein paar Tage Stichworte ein." });
    const cfg = loadAi();
    if (cfg.provider === "bruecke") return setDraft({ s: "bridge", text: bridgeText(p) });
    if (cfg.provider === "api") {
      if (!apiKey()) return setDraft({ s: "error", msg: "Für die Claude API fehlt der Schlüssel. Trag ihn unter Einstellungen → KI ein." });
      if (cfg.askCost) return setDraft({ s: "confirm", cents: costCents(cfg.model, estTokens(p.system + p.user), 300) });
    }
    void aiRun();
  };
  const aiRun = async () => {
    const cfg = loadAi();
    const p = weekPrompt(monday, inWeek);
    const ac = new AbortController();
    abort.current = ac;
    setDraft({ s: "run", info: cfg.provider === "api" ? "Claude schreibt …" : "Startet …" });
    try {
      const out = cfg.provider === "api" ? await runApi(p, cfg.model, ac.signal) : await runLocal(p, cfg.local, (_x, info) => setDraft({ s: "run", info }));
      if (ac.signal.aborted) return;
      setDraft({ s: "result", text: out.text.trim() });
    } catch (e) {
      if ((e as Error).name === "AbortError") return setDraft({ s: "idle" });
      setDraft({ s: "error", msg: e instanceof Error ? e.message : "Die Anfrage ist fehlgeschlagen." });
    }
  };
  const sendBridge = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {}
    if (Capacitor.isNativePlatform()) {
      try {
        const { Share } = await import("@capacitor/share");
        await Share.share({ text, dialogTitle: "An Claude schicken" });
      } catch {}
    } else window.open("https://claude.ai/new", "_blank", "noopener");
  };
  const readClip = async () => {
    try {
      setPaste(await navigator.clipboard.readText());
    } catch {}
  };

  const pdf = async () => {
    setBusy(true);
    try {
      await download(await reportPdf({ title: page.title, monday, days: inWeek, summary, weekend: showSat }), reportPdfName(page.title, monday));
    } finally {
      setBusy(false);
    }
  };

  const isNow = monday === mondayOf(today);
  // erst anzeigen, wenn die Einträge geladen sind (sonst starten die Felder leer)
  if (days === undefined || weeks === undefined) return <div data-testid="report-loading" className="py-10 text-center text-sm text-muted">Lädt …</div>;
  return (
    <div data-testid="report-page">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button type="button" aria-label="Vorige Woche" data-testid="week-prev" className={chip + " !px-2"} onClick={() => go(-1)}>
          <ChevronLeft size={16} />
        </button>
        <div className="min-w-[11rem] text-center">
          <p data-testid="week-title" className="text-sm font-semibold">
            {weekTitle(monday)}
          </p>
          <p className="text-xs text-muted">{weekRange(monday, 5)}</p>
        </div>
        <button type="button" aria-label="Nächste Woche" data-testid="week-next" className={chip + " !px-2"} onClick={() => go(1)}>
          <ChevronRight size={16} />
        </button>
        {!isNow && (
          <button type="button" data-testid="week-today" className={chip} onClick={() => setMonday(mondayOf(today))}>
            Diese Woche
          </button>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <span data-testid="week-hours" className="text-sm font-medium">
            {hoursText(st.hours)}
          </span>
          {st.missing.length > 0 && (
            <span data-testid="week-missing" className="rounded-full bg-surface2 px-2.5 py-1 text-xs font-medium text-muted">
              {st.missing.length === 1 ? "1 Tag fehlt" : `${st.missing.length} Tage fehlen`}
            </span>
          )}
        </div>
      </div>

      <div role="radiogroup" aria-label="Status der Woche" className="mb-4 inline-flex rounded-full border border-line p-0.5">
        {STATES.map((s) => (
          <button key={s.id} type="button" role="radio" aria-checked={state === s.id} data-state={s.id} className={seg(state === s.id)} onClick={() => setState(s.id)}>
            {s.label}
          </button>
        ))}
      </div>
      {state === "abgegeben" && wk?.submitted_at && <p className="-mt-2 mb-4 text-xs text-muted">Abgegeben am {fmtFull(new Date(wk.submitted_at).toISOString().slice(0, 10))}</p>}

      <div className="flex flex-col gap-3">
        {Array.from({ length: span }, (_, i) => addDays(monday, i)).map((d) => (
          <DayCard key={page.id + d} pageId={page.id} date={d} day={inWeek.find((x) => x.date === d)} today={today} />
        ))}
      </div>
      {!showSat && (
        <button type="button" className={chip + " mt-3"} data-testid="show-weekend" onClick={() => setWeekend(true)}>
          Samstag und Sonntag zeigen
        </button>
      )}

      <section className="mt-6" aria-label="Wochenbericht">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold">Wochenbericht</h3>
          <div className="ml-auto flex flex-wrap gap-2">
            <button type="button" data-testid="ai-draft" className={chip} onClick={aiStart} disabled={draft.s === "run"}>
              <Sparkles size={14} /> Entwurf aus den Stichworten
            </button>
            <button type="button" data-testid="week-pdf" className={chip} onClick={pdf} disabled={busy}>
              <FileDown size={14} /> {busy ? "PDF wird erstellt …" : "Wochenblatt als PDF"}
            </button>
          </div>
        </div>
        <textarea
          aria-label="Wochenbericht"
          data-testid="week-summary"
          rows={6}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="Zusammenfassung der Woche. Du kannst sie selbst schreiben oder dir aus den Stichworten einen Entwurf machen lassen."
          className={field + " resize-y leading-relaxed"}
        />
        {draft.s === "confirm" && (
          <div data-testid="ai-confirm" className="mt-2 rounded-lg border border-line p-3 text-sm">
            <p>Das schickt deine Stichworte an die Claude API, {fmtCents(draft.cents)}.</p>
            <div className="mt-2 flex gap-2">
              <button type="button" className={primaryBtn} onClick={() => void aiRun()}>
                Entwurf schreiben
              </button>
              <button type="button" className={ghostBtn} onClick={() => setDraft({ s: "idle" })}>
                Abbrechen
              </button>
            </div>
          </div>
        )}
        {draft.s === "run" && (
          <p role="status" className="mt-2 text-sm text-muted">
            {draft.info}{" "}
            <button type="button" className="underline" onClick={() => abort.current?.abort()}>
              Abbrechen
            </button>
          </p>
        )}
        {draft.s === "error" && (
          <p role="alert" data-testid="ai-error" className="mt-2 text-sm text-danger">
            {draft.msg}
          </p>
        )}
        {draft.s === "bridge" && (
          <div data-testid="ai-bridge" className="mt-2 rounded-lg border border-line p-3 text-sm">
            <p className="mb-2 text-muted">Die Anfrage geht über die Claude-App. Kopiere sie, lass dir den Bericht schreiben und füge die Antwort hier ein.</p>
            <div className="mb-2 flex flex-wrap gap-2">
              <button type="button" className={chip} onClick={() => void sendBridge(draft.text)}>
                An Claude schicken
              </button>
              <button type="button" className={chip} onClick={() => void readClip()}>
                <ClipboardPaste size={14} /> Antwort einfügen
              </button>
            </div>
            <textarea aria-label="Antwort von Claude" rows={5} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Antwort hier einfügen" className={field} />
            <div className="mt-2 flex gap-2">
              <button type="button" className={primaryBtn} disabled={!paste.trim()} onClick={() => setDraft({ s: "result", text: paste.trim() })}>
                Als Entwurf übernehmen
              </button>
              <button type="button" className={ghostBtn} onClick={() => setDraft({ s: "idle" })}>
                Abbrechen
              </button>
            </div>
          </div>
        )}
        {draft.s === "result" && (
          <div data-testid="ai-result" className="mt-2 rounded-lg border border-accent p-3 text-sm">
            <p className="mb-1 text-xs font-medium text-muted">Entwurf, prüfe ihn und passe ihn an</p>
            <p className="whitespace-pre-wrap leading-relaxed">{draft.text}</p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                data-testid="ai-accept"
                className={primaryBtn}
                onClick={() => {
                  setSummary(draft.text);
                  setDraft({ s: "idle" });
                }}
              >
                <Check size={16} /> {summary.trim() ? "Bericht ersetzen" : "Übernehmen"}
              </button>
              <button type="button" className={ghostBtn} onClick={() => setDraft({ s: "idle" })}>
                Verwerfen
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="mt-8" aria-label="Alle Wochen">
        <h3 className="mb-2 text-sm font-semibold">Alle Wochen</h3>
        <ul data-testid="week-list" className="divide-y divide-line rounded-xl border border-line text-sm">
          {weekRows.map((m) => {
            const s = (weeks ?? []).find((w) => w.week === m)?.state ?? "offen";
            const ds = (days ?? []).filter((d) => d.date >= m && d.date < addDays(m, 7));
            const h = weekStats(m, ds, today).hours;
            return (
              <li key={weekId(page.id, m)}>
                <button type="button" data-week={m} aria-current={m === monday || undefined} className={"flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-surface2 " + (m === monday ? "bg-surface2" : "")} onClick={() => setMonday(m)}>
                  <span className="w-24 shrink-0 font-medium">{weekTitle(m)}</span>
                  <span className="min-w-0 flex-1 truncate text-xs text-muted">{weekRange(m, 5)}</span>
                  <span className="shrink-0 text-xs text-muted">{hoursText(h)}</span>
                  <span className={"shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium " + (s === "abgegeben" ? "bg-accent text-accent-contrast" : "bg-surface2 text-muted")}>{STATES.find((x) => x.id === s)?.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
