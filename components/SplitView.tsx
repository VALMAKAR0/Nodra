"use client";

import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { liveQuery } from "dexie";
import { ArrowLeftRight, ChevronDown, Columns2, Image as ImageIcon, PenLine, X } from "lucide-react";
import { useUi } from "@/store/ui";
import { useEditorStore } from "@/store/editor";
import { useAnnotated } from "@/components/editor/ImageHost";
import { ZoomImage } from "@/components/ui/ZoomImage";
import { useBack } from "@/lib/back";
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
 * Statt der zweiten Seite kann dort auch ein Bild stehen.
 */
export function SplitView({ children }: { children: React.ReactNode }) {
  const splitId = useUi((s) => s.splitId);
  const pageId = useUi((s) => s.pageId);
  const wide = useWide();
  const beside = useUi((s) => s.beside);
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

  const second = !!splitId && wide && splitId !== pageId;
  const on = second || !!beside;
  // ein Bild geht auch hochkant: dann liegt es oben und die Seite darunter
  const stack = !!beside && !wide;
  const move = (e: React.PointerEvent) => {
    if (!drag || !box.current) return;
    const r = box.current.getBoundingClientRect();
    const at = stack ? (r.bottom - e.clientY) / r.height : (e.clientX - r.left) / r.width;
    setRatio(Math.min(0.7, Math.max(0.3, at)));
  };
  const share = on ? `${ratio * 100}%` : "100%";
  const end = () => {
    setDrag(false);
    try {
      localStorage.setItem(RATIO_KEY, String(ratio));
    } catch {}
  };

  return (
    <div ref={box} className={"flex h-full min-h-0 " + (stack ? "flex-col-reverse" : "")} data-testid={on ? "split-view" : undefined}>
      <div className={stack ? "min-h-0 w-full" : "h-full min-w-0"} style={stack ? { height: share, flexShrink: 0 } : { width: share, flexShrink: 0 }}>
        {children}
      </div>
      {on && (
        <>
          <div
            role="separator"
            aria-orientation={stack ? "horizontal" : "vertical"}
            aria-label={beside ? "Aufteilung zwischen Seite und Bild" : "Breite der beiden Seiten"}
            data-testid="split-handle"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDrag(true);
            }}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            className={"group relative z-10 flex shrink-0 touch-none items-center justify-center " + (stack ? "h-4 cursor-row-resize" : "w-3 cursor-col-resize")}
          >
            <span className={"bg-line transition-colors group-hover:bg-accent " + (stack ? "h-px w-full " : "h-full w-px ") + (drag ? "!bg-accent" : "")} />
            <span className={"absolute rounded-full bg-line group-hover:bg-accent " + (stack ? "left-1/2 h-1 w-10 -translate-x-1/2" : "top-1/2 h-10 w-1 -translate-y-1/2")} />
          </div>
          {beside ? <ImageSide key={beside.att} att={beside.att} ann={beside.ann} /> : <SplitSide id={splitId!} drag={drag} />}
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

const findImage = (editor: Editor, att: string) => {
  let hit: { pos: number; ann: string | null } | null = null;
  editor.state.doc.descendants((n, pos) => {
    if (!hit && n.type.name === "image" && n.attrs.att === att) hit = { pos, ann: (n.attrs.ann as string | null) ?? null };
    return !hit;
  });
  return hit as { pos: number; ann: string | null } | null;
};

/** Ein Bild (Arbeitsblatt, Foto) groß neben der Seite, zum Zoomen */
function ImageSide({ att, ann }: { att: string; ann: string | null }) {
  const editor = useEditorStore((s) => s.editor);
  const src = useAnnotated(att, ann);
  const [here, setHere] = useState(false);
  const close = () => useUi.getState().setBeside(null);
  useBack(true, () => {
    close();
    return true;
  });
  // Ausgefülltes zieht mit, solange das Bild auf der offenen Seite liegt
  useEffect(() => {
    if (!editor) return setHere(false);
    const sync = () => {
      const hit = editor.isDestroyed ? null : findImage(editor, att);
      setHere(!!hit);
      const cur = useUi.getState().beside;
      if (hit && cur?.att === att && cur.ann !== hit.ann) useUi.getState().setBeside({ att, ann: hit.ann });
    };
    sync();
    editor.on("update", sync);
    return () => {
      editor.off("update", sync);
    };
  }, [editor, att]);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col" data-testid="split-image">
      <div className="flex h-11 shrink-0 items-center gap-1 border-b border-line bg-surface pl-3 pr-1.5">
        <ImageIcon size={15} className="shrink-0 text-muted" />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">Bild</span>
        {here && editor && (
          <button
            type="button"
            data-testid="split-image-fill"
            onClick={() => {
              const hit = findImage(editor, att);
              if (hit) window.dispatchEvent(new CustomEvent("nodra-image-annotate", { detail: { pos: hit.pos, att, ann: hit.ann } }));
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-muted hover:bg-surface2 hover:text-text"
          >
            <PenLine size={15} /> Ausfüllen
          </button>
        )}
        <button type="button" aria-label="Bild daneben schließen" title="Schließen" data-testid="split-close" onClick={close} className={iconBtn + " !h-9 !w-9"}>
          <X size={16} />
        </button>
      </div>
      <div className="relative min-h-0 flex-1 bg-surface2">{src && <ZoomImage src={src} className="h-full w-full" testid="split-image-zoom" />}</div>
    </div>
  );
}

/** Knopf in der Kopfleiste: zweite Seite aussuchen oder die geteilte Ansicht schließen */
export function SplitButton() {
  const wide = useWide();
  const splitId = useUi((s) => s.splitId);
  const pageId = useUi((s) => s.pageId);
  const setSplit = useUi((s) => s.setSplit);
  const beside = useUi((s) => s.beside);
  const pages = usePages();
  if (!wide) return null;
  if (splitId || beside) {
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
