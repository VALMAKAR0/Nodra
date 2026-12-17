"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import { FreeSurface } from "@/components/free/FreeSurface";
import { openFreeFull } from "@/components/free/full";
import { useFreeKeys } from "@/components/free/store";
import type { Page } from "@/lib/db";
import { db } from "@/lib/db";
import { loadDoc, saveDoc, stashDoc } from "@/lib/docStore";
import { eid } from "@/lib/draw/types";
import { freeThumb } from "@/lib/free/render";
import { newFree, parseFree, type FreeDoc } from "@/lib/free/types";
import { Maximize2 } from "lucide-react";
import { useEditorStore } from "@/store/editor";
import { useUi } from "@/store/ui";

// Freihand-Seite: eine große Fläche, gespeichert als Element „freehand“ im Yjs-Dokument

function findEl(frag: Y.XmlFragment): Y.XmlElement | null {
  for (const n of frag.toArray()) if (n instanceof Y.XmlElement && n.nodeName === "freehand") return n;
  return null;
}

const previewOf = (d: FreeDoc) => {
  const n = d.items.length + (d.a?.length ?? 0);
  return `${n} ${n === 1 ? "Strich" : "Striche"}`;
};

export function FreehandPage({ page }: { page: Page }) {
  const [state, setState] = useState<{ ydoc: Y.Doc; el: Y.XmlElement; doc: FreeDoc } | null>(null);
  const mode = useUi((s) => s.mode);
  useFreeKeys(true);
  const setSaving = useEditorStore((s) => s.setSaving);
  const pending = useRef<FreeDoc | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flushRef = useRef<(hiding?: boolean) => Promise<void>>(async () => {});
  const dirty = useRef(false);

  useEffect(() => {
    let alive = true;
    void loadDoc(page.id).then(async ({ ydoc }) => {
      const frag = ydoc.getXmlFragment("default");
      let el = findEl(frag);
      if (!el) {
        const d = newFree(1100);
        el = new Y.XmlElement("freehand");
        el.setAttribute("id", eid());
        el.setAttribute("data", JSON.stringify(d));
        frag.insert(0, [el]);
        await saveDoc(page.id, ydoc, previewOf(d));
      }
      if (alive) setState({ ydoc, el, doc: parseFree(el.getAttribute("data") as string) });
    });
    return () => {
      alive = false;
    };
  }, [page.id]);

  useEffect(() => {
    if (!state) return;
    const flush = async (hiding = false) => {
      clearTimeout(timer.current);
      const d = pending.current;
      if (!d) return;
      pending.current = null;
      state.ydoc.transact(() => state.el.setAttribute("data", JSON.stringify(d)));
      if (hiding) stashDoc(page.id, state.ydoc);
      await saveDoc(page.id, state.ydoc, previewOf(d));
      if (!pending.current) setSaving(false);
    };
    flushRef.current = flush;
    const thumb = () => {
      if (!dirty.current) return;
      dirty.current = false;
      const d = parseFree(state.el.getAttribute("data") as string);
      void freeThumb(d)
        .then((t) => db.pages.update(page.id, { thumb: t }))
        .catch(() => {});
    };
    const onHide = () => {
      void flush(true);
      if (document.visibilityState === "hidden") thumb();
    };
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onHide);
      void flush().then(thumb);
    };
  }, [state, page.id, setSaving]);

  const onChange = useCallback(
    (d: FreeDoc) => {
      pending.current = d;
      dirty.current = true;
      setSaving(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flushRef.current(), 400);
    },
    [setSaving],
  );

  const full = () =>
    openFreeFull(pending.current ?? parseFree(state?.el.getAttribute("data") as string), (d) => {
      setState((s) => (s ? { ...s, doc: d } : s));
      onChange(d);
    });
  if (!state) return <div className="h-64" aria-busy="true" />;
  return (
    <div data-testid="freehand-page">
      <div className={"overflow-hidden rounded-lg border " + (mode === "freihand" ? "border-accent/60" : "border-line")}>
        <FreeSurface id={"page:" + page.id} doc={state.doc} onChange={onChange} editable={mode === "freihand"} />
      </div>
      <button type="button" data-testid="free-full-open" onClick={full} className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-xs text-muted hover:bg-surface2 hover:text-text [@media(pointer:coarse)]:h-10">
        <Maximize2 size={14} /> Vollbild
      </button>
      {mode !== "freihand" && (
        <p className="mt-2 text-xs text-muted">
          Zum Zeichnen oben „Freihand“ wählen. <button type="button" className="text-accent underline" onClick={() => useUi.setState({ mode: "freihand", ribbonOpen: true })}>Jetzt zeichnen</button>
        </p>
      )}
    </div>
  );
}
