"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { ZoomImage } from "@/components/ui/ZoomImage";
import { useBack } from "@/lib/back";
import { watchAttachmentUrl } from "@/lib/attachments";
import { composite, parseAnn } from "@/lib/annot";
import { Annotate, type Edit } from "@/components/editor/Annotate";

type View = { att: string; ann: string | null };

/** Vollbild und Ausfüllen für Bilder in Seiten; hört auf Ereignisse aus dem Bildknoten und der Leiste */
export function ImageHost() {
  const [view, setView] = useState<View | null>(null);
  const [edit, setEdit] = useState<Edit | null>(null);
  useEffect(() => {
    const v = (e: Event) => setView((e as CustomEvent<View>).detail);
    const a = (e: Event) => setEdit((e as CustomEvent<Edit>).detail);
    window.addEventListener("nodra-image-view", v);
    window.addEventListener("nodra-image-annotate", a);
    return () => {
      window.removeEventListener("nodra-image-view", v);
      window.removeEventListener("nodra-image-annotate", a);
    };
  }, []);
  return (
    <>
      {view && <FullView v={view} onClose={() => setView(null)} />}
      {edit && <Annotate e={edit} onClose={() => setEdit(null)} />}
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

function FullView({ v, onClose }: { v: View; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => watchAttachmentUrl(v.att, setUrl), [v.att]);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    composite(url, parseAnn(v.ann))
      .then((u) => alive && setShown(u))
      .catch(() => alive && setShown(url));
    return () => {
      alive = false;
    };
  }, [url, v.ann]);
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
