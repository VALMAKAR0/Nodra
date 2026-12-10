"use client";

import { History, Layers, ListChecks, Network, Send, Sparkles, Tags, X, BookOpenCheck, Wand2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { FeatureKey } from "@/lib/plannedFeatures";
import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Version } from "@/lib/db";
import { restoreVersion, saveVersionNow } from "@/lib/docStore";
import { useUi } from "@/store/ui";
import { Planned } from "@/components/ui/Planned";
import { ghostBtn, iconBtn, primaryBtn } from "@/components/ui/styles";

const actions: { k: FeatureKey; icon: LucideIcon; label: string }[] = [
  { k: "aiAsk", icon: ListChecks, label: "Zusammenfassen" },
  { k: "aiAsk", icon: Wand2, label: "Umformulieren" },
  { k: "aiAsk", icon: Sparkles, label: "Erklären" },
  { k: "aiFlashcards", icon: Layers, label: "Lernkarten" },
  { k: "aiQuiz", icon: BookOpenCheck, label: "Quiz" },
  { k: "aiTags", icon: Tags, label: "Tags vorschlagen" },
  { k: "aiMindmap", icon: Network, label: "Zu Mindmap" },
];

function Shell({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  const setPanel = useUi((s) => s.setPanel);
  return (
    <aside
      aria-label={title}
      className="fixed inset-0 z-40 flex flex-col bg-surface lg:static lg:inset-auto lg:z-auto lg:w-[360px] lg:shrink-0 lg:border-l lg:border-line"
    >
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-4">
        {icon}
        <h2 className="flex-1 text-sm font-semibold">{title}</h2>
        <button type="button" aria-label="Schließen" onClick={() => setPanel(null)} className={iconBtn}>
          <X size={18} />
        </button>
      </div>
      {children}
    </aside>
  );
}

export function SidePanel() {
  const panel = useUi((s) => s.panel);
  if (panel === "ai") {
    return (
      <Shell title="Claude" icon={<Sparkles size={18} className="text-accent" />}>
        <div className="scroll-thin min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <p className="text-sm leading-relaxed text-muted">
            Claude hilft dir beim Schreiben, Lernen und Ordnen. Standardmäßig geht nur der markierte Text an Claude.
          </p>
          <div className="grid grid-cols-2 gap-2">
            {actions.map(({ k, icon: Icon, label }) => (
              <Planned key={label} k={k} className={ghostBtn + " !justify-start"}>
                <Icon size={15} className="text-accent" /> {label}
              </Planned>
            ))}
          </div>
        </div>
        <div className="flex gap-2 border-t border-line p-3 pb-[max(0.75rem,var(--sab))]">
          <textarea
            rows={2}
            placeholder="Frag Claude etwas zu dieser Seite"
            aria-label="Nachricht an Claude"
            className="min-w-0 flex-1 resize-none rounded-md border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-accent"
          />
          <Planned k="aiAsk" label="Senden" className={primaryBtn + " self-end !px-3"}>
            <Send size={16} />
          </Planned>
        </div>
      </Shell>
    );
  }
  if (panel === "history") {
    return (
      <Shell title="Seitenverlauf" icon={<History size={18} className="text-accent" />}>
        <HistoryList />
      </Shell>
    );
  }
  return null;
}

const REASON: Record<Version["reason"], string> = { auto: "automatisch", manual: "gesichert", restore: "vor Wiederherstellen" };

function when(t: number) {
  const d = new Date(t);
  const now = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = (day(now) - day(d)) / 86400000;
  const hm = d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  if (diff === 0) return `Heute, ${hm}`;
  if (diff === 1) return `Gestern, ${hm}`;
  return `${d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" })}, ${hm}`;
}

function HistoryList() {
  const pageId = useUi((s) => s.pageId);
  const page = useLiveQuery(() => (pageId ? db.pages.get(pageId) : undefined), [pageId]);
  const versions = useLiveQuery(async () => (pageId ? (await db.versions.where("page_id").equals(pageId).sortBy("created_at")).reverse() : []), [pageId]);
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (!pageId || !page) return <p className="p-4 text-sm text-muted">Keine Seite offen.</p>;
  const curWords = (page.text ?? page.preview ?? "").match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
  const save = async () => {
    setBusy(true);
    await saveVersionNow(pageId);
    setBusy(false);
    setMsg("Stand gesichert.");
  };
  const restore = async (v: Version) => {
    setBusy(true);
    const ok = await restoreVersion(pageId, v.id);
    setBusy(false);
    setConfirm(null);
    if (ok) {
      useUi.getState().bumpDoc();
      setMsg(`Stand von ${when(v.created_at)} wiederhergestellt. Der vorherige Stand liegt oben im Verlauf.`);
    }
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="history-panel">
      <div className="flex flex-col gap-2 border-b border-line p-3">
        <button type="button" disabled={busy} data-testid="history-save" onClick={() => void save()} className={primaryBtn + " justify-center"}>
          Stand jetzt sichern
        </button>
        <p className="text-xs leading-relaxed text-muted">Beim Arbeiten sichert Nodra höchstens alle 10 Minuten einen Stand, je Seite die letzten 60. Wiederherstellen sichert vorher den jetzigen Stand.</p>
        {msg && (
          <p role="status" className="text-xs font-medium text-accent">
            {msg}
          </p>
        )}
      </div>
      <ul className="scroll-thin min-h-0 flex-1 overflow-y-auto p-2">
        {versions && versions.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">Noch keine früheren Stände. Der erste entsteht beim Schreiben oder mit „Stand jetzt sichern“.</li>}
        {versions?.map((v) => {
          const delta = page.kind === "text" ? v.words - curWords : 0;
          return (
            <li key={v.id} data-version={v.id} className="rounded-lg px-3 py-2.5 hover:bg-surface2">
              <div className="flex items-center gap-3">
                <span className={"h-2 w-2 shrink-0 rounded-full " + (v.reason === "auto" ? "bg-muted" : "bg-accent")} />
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpen(open === v.id ? null : v.id)}>
                  <span className="block text-sm font-medium">{when(v.created_at)}</span>
                  <span className="block truncate text-xs text-muted">
                    {REASON[v.reason]}
                    {page.kind === "text" && ` · ${v.words} Wörter${delta ? ` (${delta > 0 ? "+" : ""}${delta} zu jetzt)` : ""}`}
                    {page.kind !== "text" && v.preview ? ` · ${v.preview}` : ""}
                  </span>
                </button>
                {confirm === v.id ? (
                  <span className="flex gap-1">
                    <button type="button" disabled={busy} data-testid="history-restore-confirm" onClick={() => void restore(v)} className={primaryBtn + " !px-2.5 !py-1 text-xs"}>
                      Ja
                    </button>
                    <button type="button" onClick={() => setConfirm(null)} className={ghostBtn + " !px-2.5 !py-1 text-xs"}>
                      Nein
                    </button>
                  </span>
                ) : (
                  <button type="button" data-testid="history-restore" onClick={() => setConfirm(v.id)} className={ghostBtn + " !px-2.5 !py-1 text-xs"}>
                    Wiederherstellen
                  </button>
                )}
              </div>
              {open === v.id && (
                <div className="mt-2 max-h-64 overflow-y-auto whitespace-pre-wrap rounded-md border border-line bg-bg p-2.5 text-xs leading-relaxed text-text" data-testid="history-preview">
                  {(v.text ?? v.preview) || "Leer"}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
