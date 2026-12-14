"use client";

import { useEffect, useRef, useState } from "react";
import { liveQuery } from "dexie";
import { ArrowLeftRight, ChevronDown, Columns2, X } from "lucide-react";
import { useUi } from "@/store/ui";
import { db } from "@/lib/db";
import { usePage, usePages } from "@/lib/hooks";
import { paneUrl } from "@/lib/pane";
import { useWide } from "@/lib/wide";
import { requestRescan } from "@/lib/sync/engine";
import { KindIcon } from "@/components/kindIcon";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { iconBtn } from "@/components/ui/styles";

const RATIO_KEY = "nodra-split-ratio";

const readRatio = () => {
  try {
    const v = Number(localStorage.getItem(RATIO_KEY));
    return v >= 0.3 && v <= 0.7 ? v : 0.5;
  } catch {
    return 0.5;
  }
};

/**
 * Zwei Seiten nebeneinander: links die offene Seite, rechts eine zweite in einem eigenen Fenster (/pane/).
 * Beide lassen sich ganz normal bearbeiten, ein Strich in der Mitte ändert die Breite.
 */
export function SplitView({ children }: { children: React.ReactNode }) {
  const splitId = useUi((s) => s.splitId);
  const pageId = useUi((s) => s.pageId);
  const wide = useWide();
  const [ratio, setRatio] = useState(0.5);
  const [drag, setDrag] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => setRatio(readRatio()), []);

  // die gleiche Seite nicht zweimal offen halten
  useEffect(() => {
    if (splitId && splitId === pageId) useUi.getState().setSplit(null);
  }, [splitId, pageId]);

  // Änderungen im zweiten Fenster gehen am Abgleich vorbei: nach einer Pause noch einmal prüfen lassen
  useEffect(() => {
    if (!splitId) return;
    let first = true;
    const sub = liveQuery(async () => [(await db.pages.get(splitId))?.updated_at, (await db.docs.get(splitId))?.updated_at, await db.attachments.count()]).subscribe({
      next: () => {
        if (first) first = false;
        else requestRescan();
      },
      error: () => {},
    });
    return () => {
      sub.unsubscribe();
      requestRescan(1500);
    };
  }, [splitId]);

  const on = !!splitId && wide && splitId !== pageId;
  const move = (e: React.PointerEvent) => {
    if (!drag || !box.current) return;
    const r = box.current.getBoundingClientRect();
    setRatio(Math.min(0.7, Math.max(0.3, (e.clientX - r.left) / r.width)));
  };
  const end = () => {
    setDrag(false);
    try {
      localStorage.setItem(RATIO_KEY, String(ratio));
    } catch {}
  };

  return (
    <div ref={box} className="flex h-full min-h-0" data-testid={on ? "split-view" : undefined}>
      <div className="h-full min-w-0" style={{ width: on ? `${ratio * 100}%` : "100%", flexShrink: 0 }}>
        {children}
      </div>
      {on && (
        <>
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Breite der beiden Seiten"
            data-testid="split-handle"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDrag(true);
            }}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            className="group relative z-10 flex w-3 shrink-0 cursor-col-resize touch-none items-center justify-center"
          >
            <span className={"h-full w-px bg-line transition-colors group-hover:bg-accent " + (drag ? "!bg-accent" : "")} />
            <span className="absolute top-1/2 h-10 w-1 -translate-y-1/2 rounded-full bg-line group-hover:bg-accent" />
          </div>
          <SplitSide id={splitId!} drag={drag} />
        </>
      )}
    </div>
  );
}

function SplitSide({ id, drag }: { id: string; drag: boolean }) {
  const page = usePage(id);
  const pages = usePages();
  const pageId = useUi((s) => s.pageId);
  const mine = usePage(pageId);
  const setSplit = useUi((s) => s.setSplit);

  const items: MenuItem[] = (pages ?? [])
    .filter((p) => p.id !== pageId && p.id !== id)
    .sort((a, b) => b.updated_at - a.updated_at)
    .slice(0, 14)
    .map((p) => ({ label: p.title || "Ohne Titel", onSelect: () => setSplit(p.id) }));

  const swap = () => {
    if (!page || !mine) return;
    useUi.getState().openPage(page.id, page.kind);
    setSplit(mine.id);
  };

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col" data-testid="split-side">
      <div className="flex h-10 shrink-0 items-center gap-1 border-b border-line bg-surface pl-3 pr-1.5">
        {page && <KindIcon kind={page.kind} note={page.note} size={15} className="shrink-0 text-muted" />}
        <span className="min-w-0 flex-1 truncate text-sm font-medium" data-testid="split-title">{page ? page.title || "Ohne Titel" : ""}</span>
        {items.length > 0 && (
          <Menu label="Andere Seite rechts zeigen" className={iconBtn + " !h-8 !w-8"} trigger={<ChevronDown size={15} />} items={items} align="right" width={260} />
        )}
        <button type="button" aria-label="Seiten tauschen" title="Seiten tauschen" data-testid="split-swap" onClick={swap} className={iconBtn + " !h-8 !w-8"}>
          <ArrowLeftRight size={15} />
        </button>
        <button type="button" aria-label="Geteilte Ansicht schließen" title="Schließen" data-testid="split-close" onClick={() => setSplit(null)} className={iconBtn + " !h-8 !w-8"}>
          <X size={16} />
        </button>
      </div>
      <iframe key={id} title="Zweite Seite" data-testid="split-frame" src={paneUrl(id)} className={"min-h-0 w-full flex-1 border-0 bg-bg " + (drag ? "pointer-events-none" : "")} />
    </div>
  );
}

/** Knopf in der Kopfleiste: zweite Seite aussuchen oder die geteilte Ansicht schließen */
export function SplitButton() {
  const wide = useWide();
  const splitId = useUi((s) => s.splitId);
  const pageId = useUi((s) => s.pageId);
  const setSplit = useUi((s) => s.setSplit);
  const pages = usePages();
  if (!wide) return null;
  if (splitId) {
    return (
      <button type="button" aria-label="Geteilte Ansicht schließen" aria-pressed title="Geteilte Ansicht schließen" data-testid="split-toggle" onClick={() => setSplit(null)} className={iconBtn + " !bg-accent-soft !text-accent"}>
        <Columns2 size={19} />
      </button>
    );
  }
  const items: MenuItem[] = (pages ?? [])
    .filter((p) => p.id !== pageId)
    .sort((a, b) => b.updated_at - a.updated_at)
    .slice(0, 14)
    .map((p) => ({ label: p.title || "Ohne Titel", onSelect: () => setSplit(p.id) }));
  if (!items.length) return null;
  return <Menu label="Zwei Seiten nebeneinander" className={iconBtn} trigger={<Columns2 size={19} />} items={items} align="right" width={260} />;
}
