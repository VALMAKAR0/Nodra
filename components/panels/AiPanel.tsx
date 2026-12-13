"use client";

import { Select } from "@/components/ui/Select";
import { useEffect, useRef, useState } from "react";
import { BookOpenCheck, Check, ClipboardCopy, ClipboardPaste, ExternalLink, KeyRound, Languages, Layers, ListChecks, Loader2, MessageCircleQuestion, Network, Send, Settings, Sparkles, SpellCheck, Square, Tags, Wand2, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { useEditorStore } from "@/store/editor";
import { useUi } from "@/store/ui";
import { ghostBtn, primaryBtn } from "@/components/ui/styles";
import { applyResult, selectedChars, sourceText, type Apply } from "@/lib/ai/apply";
import { runApi, runLocal, stopLocal } from "@/lib/ai/run";
import { API_MODELS, costCents, estTokens, fmtCents, LOCAL_MODELS, loadAi, PROVIDERS, saveAi, apiKey, type AiSettings, type Provider } from "@/lib/ai/settings";
import { bridgeText, buildPrompt, parseResult, TASKS, type Result, type TaskId } from "@/lib/ai/tasks";

const ICONS: Record<TaskId, LucideIcon> = {
  zusammenfassen: ListChecks,
  verbessern: SpellCheck,
  vereinfachen: Wand2,
  erklaeren: Sparkles,
  uebersetzen: Languages,
  lernkarten: Layers,
  quiz: BookOpenCheck,
  tags: Tags,
  mindmap: Network,
  frage: MessageCircleQuestion,
};

type Step =
  | { s: "idle" }
  | { s: "confirm"; task: TaskId; prompt: ReturnType<typeof buildPrompt>; cents: number }
  | { s: "bridge"; task: TaskId; text: string; sent: boolean }
  | { s: "run"; task: TaskId; info: string; pct: number | null }
  | { s: "result"; task: TaskId; r: Result; raw: string; note?: string }
  | { s: "error"; task: TaskId; msg: string };

export function AiPanel() {
  const editor = useEditorStore((s) => s.editor);
  const pageId = useUi((s) => s.pageId);
  const view = useUi((s) => s.view);
  const setDialog = useUi((s) => s.setDialog);
  const openKi = () => {
    useUi.getState().setSettingsTab("ki");
    setDialog("settings");
  };
  const [cfg, setCfg] = useState<AiSettings>(() => loadAi());
  const [step, setStep] = useState<Step>({ s: "idle" });
  const [ask, setAsk] = useState("");
  /** die zuletzt gesendete Frage, bleibt über der Antwort sichtbar */
  const [asked, setAsked] = useState<string | null>(null);
  const [paste, setPaste] = useState("");
  const [sel, setSel] = useState(0);
  const [done, setDone] = useState<string | null>(null);
  const [pick, setPick] = useState<Set<string>>(new Set());
  const src = useRef<{ from: number; to: number; whole: boolean } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const ed = view === "editor" ? editor : null;

  useEffect(() => {
    if (!ed) return;
    const up = () => setSel(selectedChars(ed));
    up();
    ed.on("selectionUpdate", up);
    return () => {
      ed.off("selectionUpdate", up);
    };
  }, [ed]);

  const update = (p: Partial<AiSettings>) => {
    const n = { ...cfg, ...p };
    setCfg(n);
    saveAi(n);
  };
  const useSel = cfg.scope === "auswahl" && sel > 0;

  const start = (task: TaskId) => {
    setDone(null);
    const s = ed ? sourceText(ed, useSel ? "auswahl" : "seite") : { text: "", from: 0, to: 0, whole: true };
    src.current = s;
    if (task !== "frage" && !s.text.trim()) return setStep({ s: "error", task, msg: ed ? "Die Seite ist leer." : "Öffne zuerst eine Textseite." });
    const prompt = buildPrompt(task, task === "frage" && !ed ? "" : s.text, ask);
    // Frage wie im Chat: erscheint über der Antwort, das Eingabefeld wird leer
    setAsked(task === "frage" ? ask.trim() : null);
    if (task === "frage") setAsk("");
    if (cfg.provider === "bruecke") return setStep({ s: "bridge", task, text: bridgeText(prompt), sent: false });
    if (cfg.provider === "api") {
      if (!apiKey()) return setStep({ s: "error", task, msg: "Für die Claude API fehlt der Schlüssel. Trag ihn unter Einstellungen → KI ein." });
      const cents = costCents(cfg.model, estTokens(prompt.system + prompt.user), Math.min(prompt.maxTokens, 300 + estTokens(s.text)));
      if (cfg.askCost) return setStep({ s: "confirm", task, prompt, cents });
    }
    void exec(task, prompt);
  };

  const exec = async (task: TaskId, prompt: ReturnType<typeof buildPrompt>) => {
    setStep({ s: "run", task, info: cfg.provider === "api" ? "Claude schreibt …" : "Startet …", pct: null });
    const ac = new AbortController();
    abort.current = ac;
    try {
      const out =
        cfg.provider === "api"
          ? await runApi(prompt, cfg.model, ac.signal)
          : await runLocal(prompt, cfg.local, (p, info) => setStep({ s: "run", task, info, pct: p < 1 ? p : null }));
      if (ac.signal.aborted) return;
      const note = cfg.provider === "api" ? `Verbraucht: ${out.usage.inTok + out.usage.outTok} Tokens, ${fmtCents(costCents(cfg.model, out.usage.inTok, out.usage.outTok))}.` : undefined;
      finish(task, out.text, note);
    } catch (e) {
      if ((e as Error).name === "AbortError") return setStep({ s: "idle" });
      setStep({ s: "error", task, msg: e instanceof Error ? e.message : "Die Anfrage ist fehlgeschlagen." });
    }
  };

  const finish = (task: TaskId, raw: string, note?: string) => {
    try {
      const r = parseResult(task, raw);
      if (r.kind === "tags") setPick(new Set(r.tags));
      setStep({ s: "result", task, r, raw, note });
    } catch (e) {
      setStep({ s: "error", task, msg: (e instanceof Error ? e.message : "Antwort nicht lesbar.") + " Bei Lernkarten, Quiz, Tags und Mindmap muss die Antwort das verlangte Format haben." });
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
    if (step.s === "bridge") setStep({ ...step, sent: true });
  };

  const readClip = async () => {
    try {
      setPaste(await navigator.clipboard.readText());
    } catch {
      setDone("Einfügen aus der Zwischenablage ist hier nicht erlaubt. Lange ins Feld drücken und „Einfügen“ wählen.");
    }
  };

  const apply = async (how: Apply) => {
    if (step.s !== "result" || !src.current) return;
    let r = step.r;
    if (r.kind === "tags") r = { ...r, tags: r.tags.filter((t) => pick.has(t)) };
    if (!ed && r.kind !== "text") return setDone("Öffne eine Textseite zum Einfügen.");
    if (!ed) return;
    setDone(await applyResult(ed, r, src.current, how, pageId ?? undefined));
    setStep({ s: "idle" });
  };

  const provider = PROVIDERS.find((p) => p.id === cfg.provider)!;
  const busy = step.s === "run";

  return (
    <>
      <div className="scroll-thin min-h-0 flex-1 space-y-4 overflow-y-auto p-4" data-testid="ai-panel">
        <div className="flex items-center gap-2">
          <Select aria-label="Weg der KI" data-testid="ai-provider" value={cfg.provider} onChange={(e) => update({ provider: e.target.value as Provider })} className="h-9 min-w-0 flex-1 rounded-md border border-line bg-surface px-2 text-sm [@media(pointer:coarse)]:h-11">
            {PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </Select>
          <button type="button" aria-label="KI-Einstellungen" title="KI-Einstellungen" className={ghostBtn + " !px-2.5"} onClick={() => openKi()}>
            <Settings size={16} />
          </button>
        </div>
        <p className="text-xs leading-relaxed text-muted">
          {provider.hint}
          {cfg.provider === "lokal" && ` Modell: ${LOCAL_MODELS[cfg.local].label} (${LOCAL_MODELS[cfg.local].dl} beim ersten Mal).`}
          {cfg.provider === "api" && ` Modell: ${API_MODELS.find((m) => m.id === cfg.model)?.label}.`}
        </p>

        {ed ? (
          <div className="flex rounded-lg border border-line p-0.5 text-sm" role="radiogroup" aria-label="Was geht an die KI">
            {(
              [
                ["auswahl", sel ? `Auswahl (${sel} Zeichen)` : "Auswahl"],
                ["seite", "Ganze Seite"],
              ] as const
            ).map(([k, l]) => (
              <button key={k} type="button" role="radio" aria-checked={cfg.scope === k} data-scope={k} onClick={() => update({ scope: k })} className={"flex-1 rounded-md px-2 py-1.5 " + (cfg.scope === k ? "bg-accent-soft font-medium text-accent" : "text-muted hover:bg-surface2")}>
                {l}
              </button>
            ))}
          </div>
        ) : (
          <p className="rounded-md bg-surface2 px-3 py-2 text-xs text-muted">Öffne eine Textseite, dann arbeitet die KI mit ihrem Inhalt. Fragen gehen auch ohne Seite.</p>
        )}
        {ed && cfg.scope === "auswahl" && !sel && <p className="-mt-2 text-xs text-muted">Ohne Markierung nimmt die KI die ganze Seite.</p>}

        <div className="grid grid-cols-3 gap-1.5">
          {TASKS.map((t) => {
            const Icon = ICONS[t.id];
            return (
              <button key={t.id} type="button" title={t.hint} data-task={t.id} disabled={busy || !ed} onClick={() => start(t.id)} className="flex flex-col items-center gap-1 rounded-lg border border-line px-1 py-2.5 text-xs font-medium text-text hover:border-accent hover:bg-accent-soft disabled:opacity-40 [@media(pointer:coarse)]:py-3">
                <Icon size={17} className="text-accent" />
                {t.label}
              </button>
            );
          })}
        </div>

        {asked && step.s !== "idle" && (
          <div className="flex justify-end" data-testid="ai-asked">
            <p className="max-w-[88%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-surface2 px-3 py-2 text-sm">{asked}</p>
          </div>
        )}

        {step.s === "confirm" && (
          <div className="rounded-lg border border-line p-3 text-sm" data-testid="ai-confirm">
            <p>
              Diese Anfrage kostet <strong>{fmtCents(step.cents)}</strong> über die Claude API.
            </p>
            <div className="mt-2 flex justify-end gap-2">
              <button type="button" className={ghostBtn + " !py-1.5"} onClick={() => setStep({ s: "idle" })}>Abbrechen</button>
              <button type="button" className={primaryBtn + " !py-1.5"} data-testid="ai-confirm-ok" onClick={() => void exec(step.task, step.prompt)}>Senden</button>
            </div>
          </div>
        )}

        {step.s === "bridge" && (
          <div className="space-y-2.5 rounded-lg border border-accent/40 bg-accent-soft/40 p-3 text-sm" data-testid="ai-bridge">
            <p className="font-medium">So geht es über deine Claude-App:</p>
            <button type="button" className={primaryBtn + " w-full"} data-testid="ai-bridge-send" onClick={() => void sendBridge(step.text)}>
              {step.sent ? <Check size={16} /> : <ExternalLink size={16} />}
              {step.sent ? "Kopiert, nochmal senden" : Capacitor.isNativePlatform() ? "1. An die Claude-App schicken" : "1. Kopieren und Claude öffnen"}
            </button>
            <p className="text-xs text-muted">{Capacitor.isNativePlatform() ? "Im Teilen-Menü Claude wählen und absenden." : "Die Anfrage ist kopiert. In Claude einfügen und absenden."} Dann die Antwort kopieren:</p>
            <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={4} placeholder="2. Antwort von Claude hier einfügen" aria-label="Antwort von Claude" data-testid="ai-bridge-answer" className="w-full resize-y rounded-md border border-line bg-surface px-2.5 py-2 text-sm outline-none focus:border-accent" />
            <div className="flex gap-2">
              <button type="button" className={ghostBtn + " flex-1 !py-1.5"} onClick={() => void readClip()}>
                <ClipboardPaste size={15} /> Einfügen
              </button>
              <button type="button" className={primaryBtn + " flex-1 !py-1.5"} disabled={!paste.trim()} data-testid="ai-bridge-ok" onClick={() => (finish(step.task, paste), setPaste(""))}>
                3. Übernehmen
              </button>
            </div>
            <details className="text-xs text-muted">
              <summary className="cursor-pointer">Anfrage ansehen</summary>
              <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-surface p-2 font-sans">{step.text}</pre>
            </details>
            <button type="button" className="text-xs text-muted underline" onClick={() => setStep({ s: "idle" })}>Abbrechen</button>
          </div>
        )}

        {step.s === "run" && (
          <div className="rounded-lg border border-line p-3 text-sm" data-testid="ai-run" role="status">
            <div className="flex items-center gap-2">
              <Loader2 size={16} className="animate-spin text-accent" />
              <span className="flex-1">{step.info}</span>
              <button type="button" aria-label="Abbrechen" className={ghostBtn + " !px-2 !py-1"} onClick={() => (abort.current?.abort(), stopLocal(), setStep({ s: "idle" }))}>
                <Square size={13} />
              </button>
            </div>
            {step.pct !== null && (
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface2">
                <div className="h-full bg-accent transition-all" style={{ width: `${Math.round(step.pct * 100)}%` }} />
              </div>
            )}
          </div>
        )}

        {step.s === "error" && (
          <div className="rounded-lg border border-danger/40 bg-danger/5 p-3 text-sm text-danger" role="alert" data-testid="ai-error">
            {step.msg}
            <div className="mt-2 flex gap-2">
              <button type="button" className={ghostBtn + " !py-1"} onClick={() => setStep({ s: "idle" })}>Schließen</button>
              {cfg.provider === "api" && !apiKey() && (
                <button type="button" className={ghostBtn + " !py-1"} onClick={() => openKi()}>
                  <KeyRound size={14} /> Schlüssel eintragen
                </button>
              )}
            </div>
          </div>
        )}

        {step.s === "result" && <ResultView step={step} pick={pick} setPick={setPick} onApply={(h) => void apply(h)} onDrop={() => setStep({ s: "idle" })} canInsert={!!ed} />}
        {done && (
          <p className="rounded-md bg-accent-soft px-3 py-2 text-sm" role="status" data-testid="ai-done">
            {done}
          </p>
        )}
      </div>
      <div className="flex gap-2 border-t border-line p-3 pb-[max(0.75rem,var(--sab))]">
        <textarea
          rows={2}
          value={ask}
          onChange={(e) => setAsk(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && ask.trim() && !busy) {
              e.preventDefault();
              start("frage");
            }
          }}
          placeholder={ed ? "Frag etwas zu dieser Seite" : "Frag etwas"}
          aria-label="Frage an die KI"
          data-testid="ai-ask"
          className="min-w-0 flex-1 resize-none rounded-md border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-accent"
        />
        <button type="button" aria-label="Senden" disabled={!ask.trim() || busy} onClick={() => start("frage")} className={primaryBtn + " self-end !px-3 disabled:opacity-50"}>
          <Send size={16} />
        </button>
      </div>
    </>
  );
}

function ResultView({ step, pick, setPick, onApply, onDrop, canInsert }: { step: Extract<Step, { s: "result" }>; pick: Set<string>; setPick: (s: Set<string>) => void; onApply: (h: Apply) => void; onDrop: () => void; canInsert: boolean }) {
  const r = step.r;
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(r.kind === "text" ? r.text : step.raw);
      setCopied(true);
    } catch {}
  };
  return (
    <div className="space-y-2.5 rounded-lg border border-line p-3" data-testid="ai-result">
      <div className="scroll-thin max-h-[45vh] overflow-y-auto text-sm">
        {r.kind === "text" && <p className="whitespace-pre-wrap leading-relaxed">{r.text}</p>}
        {r.kind === "cards" && (
          <ol className="space-y-1.5">
            {r.cards.map((c, i) => (
              <li key={i} className="rounded-md bg-surface2 px-2.5 py-1.5">
                <p className="font-medium">{c.f}</p>
                <p className="text-muted">{c.a}</p>
              </li>
            ))}
          </ol>
        )}
        {r.kind === "quiz" && (
          <ol className="space-y-2">
            {r.qs.map((q, i) => (
              <li key={i}>
                <p className="font-medium">
                  {i + 1}. {q.q}
                </p>
                <ul className="mt-0.5 space-y-0.5 pl-3">
                  {q.o.map((o, k) => (
                    <li key={k} className={k === q.r ? "font-medium text-accent" : "text-muted"}>
                      {"ABCDEFGH"[k]}) {o}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        )}
        {r.kind === "tags" && (
          <div className="flex flex-wrap gap-1.5">
            {r.tags.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={pick.has(t)}
                onClick={() => {
                  const n = new Set(pick);
                  if (n.has(t)) n.delete(t);
                  else n.add(t);
                  setPick(n);
                }}
                className="rounded-full border px-2.5 py-1 text-sm aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent"
              >
                #{t}
              </button>
            ))}
          </div>
        )}
        {r.kind === "mind" && <MindOutline t={r.tree} />}
      </div>
      {step.note && <p className="text-xs text-muted">{step.note}</p>}
      <div className="flex flex-wrap gap-2">
        {r.kind === "text" && r.replace && canInsert && (
          <button type="button" className={primaryBtn + " !py-1.5"} data-testid="ai-replace" onClick={() => onApply("ersetzen")}>
            Ersetzen
          </button>
        )}
        {canInsert && (
          <button type="button" className={(r.kind === "text" && r.replace ? ghostBtn : primaryBtn) + " !py-1.5"} data-testid="ai-insert" onClick={() => onApply("einfuegen")}>
            {r.kind === "tags" ? `${pick.size} Tags hinzufügen` : r.kind === "text" ? "Darunter einfügen" : "In die Seite einfügen"}
          </button>
        )}
        <button type="button" className={ghostBtn + " !py-1.5"} onClick={() => void copy()}>
          {copied ? <Check size={15} /> : <ClipboardCopy size={15} />} Kopieren
        </button>
        <button type="button" aria-label="Verwerfen" className={ghostBtn + " !px-2 !py-1.5"} onClick={onDrop}>
          <X size={15} />
        </button>
      </div>
    </div>
  );
}

function MindOutline({ t, d = 0 }: { t: { t: string; c?: { t: string; c?: unknown[] }[] }; d?: number }) {
  return (
    <div style={{ paddingLeft: d ? 12 : 0 }}>
      <p className={d === 0 ? "font-semibold" : d === 1 ? "font-medium" : "text-muted"}>{t.t}</p>
      {(t.c ?? []).map((c, i) => (
        <MindOutline key={i} t={c as { t: string; c?: { t: string }[] }} d={d + 1} />
      ))}
    </div>
  );
}

