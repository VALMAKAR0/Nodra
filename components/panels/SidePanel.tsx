"use client";

import { History, ListTree, Sparkles, X } from "lucide-react";
import { useEffect } from "react";
import { useEditorStore } from "@/store/editor";
import { headings, jumpTo } from "@/components/editor/textExtras";
import { AiPanel } from "@/components/panels/AiPanel";
import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Version } from "@/lib/db";
import { restoreVersion, saveVersionNow } from "@/lib/docStore";
import { useUi } from "@/store/ui";
import { ghostBtn, iconBtn, primaryBtn } from "@/components/ui/styles";

function Shell({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  const setPanel = useUi((s) => s.setPanel);
  return (
    <aside
      aria-label={title}
      className="fixed inset-0 z-40 flex flex-col bg-surface lg:static lg:inset-auto lg:z-auto lg:my-2 lg:mr-2 lg:w-[360px] lg:shrink-0 lg:overflow-hidden lg:rounded-[26px]"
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
      <Shell title="KI" icon={<Sparkles size={18} className="text-accent" />}>
        <AiPanel />
      </Shell>
    );
  }
  if (panel === "outline") {
    return (
      <Shell title="Gliederung" icon={<ListTree size={18} className="text-accent" />}>
        <Outline />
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


/** Überschriften der offenen Seite, antippen springt hin */
function Outline() {
  const editor = useEditorStore((s) => s.editor);
  const [, force] = useState(0);
  useEffect(() => {
    if (!editor) return;
    const u = () => force((x) => x + 1);
    editor.on("update", u);
    return () => {
      editor.off("update", u);
    };
  }, [editor]);
  if (!editor || editor.isDestroyed) return <p className="p-4 text-sm text-muted">Keine Textseite offen.</p>;
  const hs = headings(editor.state);
  if (!hs.length) return <p className="p-4 text-sm text-muted">Noch keine Überschriften auf dieser Seite.</p>;
  const min = Math.min(...hs.map((h) => h.level));
  return (
    <nav className="scroll-thin flex-1 overflow-y-auto p-2" data-testid="outline">
      {hs.map((h, i) => (
        <button
          key={i}
          type="button"
          onClick={() => jumpTo(editor, h.pos)}
          style={{ paddingLeft: `${0.6 + (h.level - min) * 1.1}rem` }}
          className={"block w-full truncate rounded-md py-1.5 pr-2 text-left text-sm hover:bg-surface2 [@media(pointer:coarse)]:py-2.5 " + (h.level === min ? "font-medium text-text" : "text-muted")}
        >
          {h.text}
        </button>
      ))}
    </nav>
  );
}
