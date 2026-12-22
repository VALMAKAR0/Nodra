"use client";

import { useEffect, useState } from "react";
import { ClipboardPaste, Columns2, Copy, Scissors, SquarePen, X } from "lucide-react";
import { isPane } from "@/lib/pane";
import { useUi } from "@/store/ui";
import { ZoomImage } from "@/components/ui/ZoomImage";
import { useBack } from "@/lib/back";
import { watchAttachmentUrl } from "@/lib/attachments";
import { composite, parseAnn } from "@/lib/annot";
import { Annotate, type Edit } from "@/components/editor/Annotate";
import { copyImage, getImgClip, type ImgAttrs } from "@/lib/imageClip";
import { useEditorStore } from "@/store/editor";

type View = { att: string; ann: string | null };

/** Vollbild und Ausfüllen für Bilder in Seiten; hört auf Ereignisse aus dem Bildknoten und der Leiste */
export function ImageHost() {
  const [view, setView] = useState<View | null>(null);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; pos: number } | null>(null);
  useEffect(() => {
    const v = (e: Event) => setView((e as CustomEvent<View>).detail);
    const a = (e: Event) => setEdit((e as CustomEvent<Edit>).detail);
    const m = (e: Event) => setMenu((e as CustomEvent<{ x: number; y: number; pos: number }>).detail);
    window.addEventListener("nodra-image-menu", m);
    window.addEventListener("nodra-image-view", v);
    window.addEventListener("nodra-image-annotate", a);
    return () => {
      window.removeEventListener("nodra-image-menu", m);
      window.removeEventListener("nodra-image-view", v);
      window.removeEventListener("nodra-image-annotate", a);
    };
  }, []);
  return (
    <>
      {view && <FullView v={view} onClose={() => setView(null)} />}
      {edit && <Annotate e={edit} onClose={() => setEdit(null)} />}
      {menu && <ImageMenu m={menu} onClose={() => setMenu(null)} />}
    </>
  );
}

function useEsc(on: () => void) {
  useBack(true, () => {
    on();
    return true;
  });
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      on();
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [on]);
}

/** Bild samt Ausgefülltem als eine Bildadresse */
export function useAnnotated(att: string, ann: string | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => watchAttachmentUrl(att, setUrl), [att]);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    composite(url, parseAnn(ann))
      .then((u) => alive && setShown(u))
      .catch(() => alive && setShown(url));
    return () => {
      alive = false;
    };
  }, [url, ann]);
  return shown;
}

function FullView({ v, onClose }: { v: View; onClose: () => void }) {
  const shown = useAnnotated(v.att, v.ann);
  useEsc(onClose);
  return (
    <div role="dialog" aria-modal="true" aria-label="Bild im Vollbild" data-testid="img-viewer" className="fixed inset-0 z-[96] flex flex-col bg-black/92 pt-[var(--top-gap)]">
      <div className="flex justify-end gap-1 p-2">
        <button type="button" aria-label="Schließen" onClick={onClose} className="inline-flex h-11 w-11 items-center justify-center rounded-md text-white/80 hover:bg-white/10">
          <X size={22} />
        </button>
      </div>
      {shown && <ZoomImage src={shown} dark className="min-h-0 flex-1" testid="img-viewer-zoom" />}
    </div>
  );
}

/** Menü beim Halten auf ein Bild (oder Rechtsklick): kopieren, ausschneiden, einfügen */
function ImageMenu({ m, onClose }: { m: { x: number; y: number; pos: number }; onClose: () => void }) {
  const editor = useEditorStore((s) => s.editor);
  const showNotice = useEditorStore((s) => s.showNotice);
  const node = editor?.state.doc.nodeAt(m.pos);
  const ok = node?.type.name === "image";
  useEsc(onClose);
  if (!editor || !node || !ok) return null;
  const a = node.attrs as Record<string, unknown>;
  const attrs: ImgAttrs = { att: String(a.att), width: Number(a.width ?? 100), align: String(a.align ?? "center"), wrap: !!a.wrap, ann: (a.ann as string | null) ?? null };
  const clip = getImgClip();
  const end = m.pos + node.nodeSize;
  const copy = async (withAnn: boolean, cut: boolean) => {
    onClose();
    const sys = await copyImage(attrs, withAnn);
    if (cut) editor.chain().focus().deleteRange({ from: m.pos, to: end }).run();
    showNotice(cut ? "Bild ausgeschnitten. Zum Einfügen aufs Zielbild oder in die Seite halten." : sys ? "Bild kopiert." : "Bild kopiert. Einfügen geht über das Menü am Bild.");
  };
  const paste = () => {
    onClose();
    if (!clip) return;
    editor.chain().focus().insertContentAt(end, { type: "image", attrs: { ...clip, alt: "" } }).run();
  };
  const w = 280;
  const left = Math.max(8, Math.min(m.x, window.innerWidth - w - 8));
  const top = Math.max(8, Math.min(m.y, window.innerHeight - 320));
  const row = "flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-surface2 [@media(pointer:coarse)]:py-3";
  return (
    <div className="fixed inset-0 z-[97]" data-testid="img-menu-backdrop" onPointerDown={onClose} onContextMenu={(e) => e.preventDefault()}>
      <div
        role="menu"
        aria-label="Bild"
        data-testid="img-menu"
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute rounded-xl border border-line bg-surface p-1.5 shadow-[0_12px_32px_rgba(0,0,0,.35)]"
        style={{ left, top, width: w }}
      >
        <button type="button" role="menuitem" data-testid="img-copy" onClick={() => copy(false, false)} className={row}>
          <Copy size={17} className="mt-0.5 shrink-0 text-muted" />
          <span>
            <span className="block text-sm font-medium text-text">Bild kopieren</span>
            <span className="block text-xs text-muted">Mit Drehung und Zuschnitt, ohne das Ausgefüllte</span>
          </span>
        </button>
        {!isPane() && (
          <button
            type="button"
            role="menuitem"
            data-testid="img-beside"
            onClick={() => {
              onClose();
              useUi.getState().setBeside({ att: attrs.att, ann: attrs.ann ?? null });
            }}
            className={row}
          >
            <Columns2 size={17} className="mt-0.5 shrink-0 text-muted" />
            <span>
              <span className="block text-sm font-medium text-text">Neben der Seite zeigen</span>
              <span className="block text-xs text-muted">Groß ansehen und dabei weiterschreiben</span>
            </span>
          </button>
        )}
        {attrs.ann && (
          <button type="button" role="menuitem" data-testid="img-copy-ann" onClick={() => copy(true, false)} className={row}>
            <SquarePen size={17} className="mt-0.5 shrink-0 text-muted" />
            <span>
              <span className="block text-sm font-medium text-text">Kopieren mit Ausgefülltem</span>
              <span className="block text-xs text-muted">Alles bleibt danach verschiebbar und radierbar</span>
            </span>
          </button>
        )}
        <button type="button" role="menuitem" data-testid="img-cut" onClick={() => copy(true, true)} className={row}>
          <Scissors size={17} className="mt-0.5 shrink-0 text-muted" />
          <span>
            <span className="block text-sm font-medium text-text">Ausschneiden</span>
            <span className="block text-xs text-muted">Mit allem Ausgefüllten</span>
          </span>
        </button>
        {clip && (
          <button type="button" role="menuitem" data-testid="img-paste" onClick={paste} className={row}>
            <ClipboardPaste size={17} className="mt-0.5 shrink-0 text-muted" />
            <span>
              <span className="block text-sm font-medium text-text">Bild darunter einfügen</span>
              <span className="block text-xs text-muted">{clip.ann ? "Mit Ausgefülltem, weiter bearbeitbar" : "Ohne Ausgefülltes"}</span>
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
