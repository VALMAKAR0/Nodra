"use client";

import { useState } from "react";
import { Bug, Check, Copy, Lightbulb, Loader2, Send, Share2, Trash2 } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { ghostBtn, primaryBtn } from "@/components/ui/styles";
import { recentErrors } from "@/lib/errorLog";
import { sendFeedback } from "@/lib/feedbackApi";
import { canShare } from "@/lib/saveFile";
import { APP_VERSION } from "@/lib/version";
import { useUi } from "@/store/ui";

type Kind = "fehler" | "vorschlag";
type Entry = { id: string; kind: Kind; title: string; date: number; text: string; sent?: boolean };

const KEY = "nodra-feedback";
const load = (): Entry[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as Entry[];
  } catch {
    return [];
  }
};
const save = (l: Entry[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(l.slice(0, 50)));
  } catch {}
};

/** Was an Geräteinfo mitgeht: ohne Namen, ohne Inhalte der Seiten */
export function deviceInfo(): string {
  const d = document.documentElement.dataset;
  const native = !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
  return [
    `Nodra ${APP_VERSION} (${native ? "App" : "Browser"})`,
    navigator.userAgent,
    `Fenster ${window.innerWidth} × ${window.innerHeight}, Skalierung ${window.devicePixelRatio}`,
    `Sprache ${navigator.language}, Farbwelt ${d.theme ?? "?"}, Glas ${d.glass ?? "?"}, Bewegung ${d.motion ?? "?"}`,
  ].join("\n");
}

const field = "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-text outline-none placeholder:text-muted focus:border-accent";
const label = "mb-1 block text-xs font-medium text-muted";

export function FeedbackDialog() {
  const setDialog = useUi((s) => s.setDialog);
  const [kind, setKind] = useState<Kind>("fehler");
  const [title, setTitle] = useState("");
  const [what, setWhat] = useState("");
  const [extra, setExtra] = useState("");
  const [why, setWhy] = useState("");
  const [prio, setPrio] = useState<"nice" | "wichtig">("nice");
  const [withInfo, setWithInfo] = useState(true);
  const [withLog, setWithLog] = useState(true);
  const [done, setDone] = useState<string | null>(null);
  const [list, setList] = useState<Entry[]>(() => load());
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  const isBug = kind === "fehler";
  const errors = recentErrors();

  const build = () => {
    const parts = [`${isBug ? "FEHLER" : "VORSCHLAG"}: ${title.trim()}`, "", what.trim()];
    if (isBug && extra.trim()) parts.push("", "Was sollte stattdessen passieren:", extra.trim());
    if (!isBug) {
      if (why.trim()) parts.push("", "Warum wäre es praktisch:", why.trim());
      if (extra.trim()) parts.push("", "Was dafür nötig sein könnte:", extra.trim());
      parts.push("", `Wichtigkeit: ${prio === "wichtig" ? "wichtig" : "nice to have"}`);
    }
    if (withInfo) parts.push("", "Gerät:", deviceInfo());
    if (isBug && withLog) parts.push("", "Letzte Fehler:", errors.length ? errors.join("\n") : "keine");
    return parts.join("\n");
  };

  const finish = (how: string, sent = false) => {
    const text = build();
    const e: Entry = { id: Date.now().toString(36), kind, title: title.trim(), date: Date.now(), text, sent };
    const next = [e, ...list];
    setList(next);
    save(next);
    setDone(how);
    setTitle("");
    setWhat("");
    setExtra("");
    setWhy("");
  };

  /** direkt zu uns schicken */
  const send = async () => {
    setBusy(true);
    setFail(null);
    try {
      await sendFeedback({
        kind,
        title: title.trim(),
        body: [what.trim(), isBug ? (extra.trim() ? `\nSollte stattdessen: ${extra.trim()}` : "") : [why.trim() && `\nWarum praktisch: ${why.trim()}`, extra.trim() && `\nDafür nötig: ${extra.trim()}`].filter(Boolean).join("")].join(""),
        priority: isBug ? undefined : prio,
        app_version: APP_VERSION,
        device: withInfo ? deviceInfo() : undefined,
        log: isBug && withLog ? errors.join("\n") : undefined,
      });
      finish("Gesendet. Danke dir!", true);
    } catch (e) {
      setFail((e instanceof Error ? e.message : "Senden hat nicht geklappt.") + " Du kannst es kopieren oder teilen.");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    const text = build();
    try {
      await navigator.clipboard.writeText(text);
      finish("Kopiert. Jetzt einfach an Markus schicken, zum Beispiel per Nachricht.");
    } catch {
      finish("Gespeichert. Das Kopieren ging nicht, der Text steht unten in der Liste.");
    }
  };
  const share = async () => {
    const text = build();
    try {
      if (canShare()) {
        const { Share } = await import("@capacitor/share");
        await Share.share({ title: `Nodra: ${title.trim()}`, text, dialogTitle: "Rückmeldung senden" });
      } else if (navigator.share) await navigator.share({ title: `Nodra: ${title.trim()}`, text });
      else return void copy();
      finish("Geteilt.");
    } catch {
      /* abgebrochen */
    }
  };

  const ok = title.trim().length > 2 && what.trim().length > 2;
  return (
    <Dialog
      title="Rückmeldung"
      size="md"
      onClose={() => setDialog(null)}
      footer={
        <>
          <button type="button" data-testid="fb-copy" className={ghostBtn} disabled={!ok} onClick={() => void copy()}>
            <Copy size={16} /> Kopieren
          </button>
          <button type="button" data-testid="fb-share" className={ghostBtn} disabled={!ok} onClick={() => void share()}>
            <Share2 size={16} /> Teilen
          </button>
          <button type="button" data-testid="fb-send" className={primaryBtn} disabled={!ok || busy} onClick={() => void send()}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Senden
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div role="radiogroup" aria-label="Art der Rückmeldung" className="grid grid-cols-2 gap-2">
          {(
            [
              ["fehler", "Fehler melden", Bug],
              ["vorschlag", "Verbesserungsvorschlag", Lightbulb],
            ] as const
          ).map(([k, t, Icon]) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} data-kind={k} onClick={() => setKind(k)} className="flex items-center justify-center gap-2 rounded-xl border border-line px-3 py-2.5 text-sm font-medium text-muted transition-colors aria-checked:border-accent aria-checked:bg-accent-soft aria-checked:text-accent">
              <Icon size={16} />
              {t}
            </button>
          ))}
        </div>

        <label className="block">
          <span className={label}>{isBug ? "Kurz gesagt, was ist kaputt?" : "Kurz gesagt, was wünschst du dir?"}</span>
          <input data-testid="fb-title" className={field} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={isBug ? "Zum Beispiel: Linie verschwindet beim Verschieben" : "Zum Beispiel: Stückliste als PDF"} />
        </label>
        <label className="block">
          <span className={label}>{isBug ? "Was hast du gemacht, was ist passiert?" : "Beschreibe die Idee"}</span>
          <textarea data-testid="fb-what" rows={4} className={field} value={what} onChange={(e) => setWhat(e.target.value)} />
        </label>

        {isBug ? (
          <label className="block">
            <span className={label}>Was sollte stattdessen passieren? (optional)</span>
            <textarea rows={2} className={field} value={extra} onChange={(e) => setExtra(e.target.value)} />
          </label>
        ) : (
          <>
            <label className="block">
              <span className={label}>Warum wäre das praktisch? (optional)</span>
              <textarea rows={2} className={field} value={why} onChange={(e) => setWhy(e.target.value)} />
            </label>
            <label className="block">
              <span className={label}>Was wäre dafür nötig, zum Beispiel Angaben, Maße oder Beispiele? (optional)</span>
              <textarea rows={2} className={field} value={extra} onChange={(e) => setExtra(e.target.value)} />
            </label>
            <div role="radiogroup" aria-label="Wichtigkeit" className="flex gap-2">
              {(
                [
                  ["nice", "Nice to have"],
                  ["wichtig", "Wichtig"],
                ] as const
              ).map(([k, t]) => (
                <button key={k} type="button" role="radio" aria-checked={prio === k} onClick={() => setPrio(k)} className="rounded-full border border-line px-3 py-1.5 text-xs font-medium text-muted transition-colors aria-checked:border-accent aria-checked:bg-accent-soft aria-checked:text-accent">
                  {t}
                </button>
              ))}
            </div>
          </>
        )}

        <div className="space-y-2 rounded-xl border border-line p-3">
          <p className="text-xs text-muted">Das geht mit. Du siehst es hier vor dem Senden und kannst es abwählen. Der Inhalt deiner Seiten und Zeichnungen geht nie mit. „Senden“ schickt es direkt an Nodra (mit einer anonymen Kennung dieser Installation, ohne Namen), „Kopieren“ und „Teilen“ bleiben bei dir.</p>
          <label className="flex items-start gap-2.5 text-sm">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--color-accent)]" checked={withInfo} onChange={(e) => setWithInfo(e.target.checked)} />
            <span>
              Geräteinfo
              {withInfo && <pre className="mt-1 whitespace-pre-wrap break-words font-mono text-[11px] text-muted">{deviceInfo()}</pre>}
            </span>
          </label>
          {isBug && (
            <label className="flex items-start gap-2.5 text-sm">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--color-accent)]" checked={withLog} onChange={(e) => setWithLog(e.target.checked)} />
              <span>
                Letzte Fehler dieser Sitzung ({errors.length})
                {withLog && errors.length > 0 && <pre className="mt-1 whitespace-pre-wrap break-words font-mono text-[11px] text-muted">{errors.join("\n")}</pre>}
              </span>
            </label>
          )}
        </div>

        {done && (
          <p role="status" data-testid="fb-done" className="flex items-start gap-2 rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">
            <Check size={16} className="mt-0.5 shrink-0" /> {done}
          </p>
        )}

        {fail && (
          <p role="alert" data-testid="fb-fail" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
            {fail}
          </p>
        )}

        {list.length > 0 && (
          <details className="rounded-xl border border-line">
            <summary className="cursor-pointer list-none px-3 py-2 text-sm font-medium">Meine Rückmeldungen ({list.length})</summary>
            <ul className="divide-y divide-line border-t border-line">
              {list.map((e) => (
                <li key={e.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                  {e.kind === "fehler" ? <Bug size={14} className="shrink-0 text-muted" /> : <Lightbulb size={14} className="shrink-0 text-muted" />}
                  <span className="min-w-0 flex-1 truncate">{e.title}</span>
                  <span className="shrink-0 text-xs text-muted">{e.sent ? "gesendet · " : ""}{new Date(e.date).toLocaleDateString("de-DE")}</span>
                  <button type="button" aria-label="Aus der Liste entfernen" className="shrink-0 text-muted hover:text-danger" onClick={() => {
                    const n = list.filter((x) => x.id !== e.id);
                    setList(n);
                    save(n);
                  }}>
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </Dialog>
  );
}
