"use client";

import { useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import { DrawingEditor } from "@/components/draw/DrawingEditor";
import type { Page } from "@/lib/db";
import { loadDoc, saveDoc, stashDoc } from "@/lib/docStore";
import { eid, newBook, pages, parseBook, type Book } from "@/lib/draw/types";
import { toThumb } from "@/lib/draw/export";
import { db } from "@/lib/db";
import { fmtNum } from "@/lib/draw/geom";
import { useEditorStore } from "@/store/editor";

function findEl(frag: Y.XmlFragment): Y.XmlElement | null {
  for (const n of frag.toArray()) if (n instanceof Y.XmlElement && n.nodeName === "drawing") return n;
  return null;
}

const previewOf = (b: Book) => {
  const d = b.sheets[0]!;
  const n = b.sheets.reduce((a, x) => a + x.ents.length, 0);
  const parts = [d.sheet.fields.title, pages(b).length > 1 ? `${pages(b).length} Blätter` : d.sheet.format === "frei" ? "Freies Format" : `${d.sheet.format} ${d.sheet.orient}`, `${fmtNum(d.sheet.scale[0], 2)}:${fmtNum(d.sheet.scale[1], 2)}`, `${n} Objekte`];
  return parts.filter(Boolean).join(" · ");
};

export function DrawingPage({ page }: { page: Page }) {
  const [state, setState] = useState<{ ydoc: Y.Doc; el: Y.XmlElement; doc: Book } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = useRef<Book | null>(null);
  const flushRef = useRef<(hiding?: boolean) => Promise<void>>(async () => {});
  const lastDoc = useRef<Book | null>(null);
  const setSaving = useEditorStore((s) => s.setSaving);

  useEffect(() => {
    let alive = true;
    void loadDoc(page.id).then(async ({ ydoc }) => {
      const frag = ydoc.getXmlFragment("default");
      let el = findEl(frag);
      if (!el) {
        const d = newBook();
        d.sheets[0]!.sheet.fields.title = page.title === "Neue Zeichnung" ? "" : page.title;
        el = new Y.XmlElement("drawing");
        el.setAttribute("id", eid());
        el.setAttribute("data", JSON.stringify(d));
        frag.insert(0, [el]);
        await saveDoc(page.id, ydoc, previewOf(d));
      }
      if (alive) setState({ ydoc, el, doc: parseBook(el.getAttribute("data") as string) });
    });
    return () => {
      alive = false;
    };
  }, [page.id, page.title]);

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
    const onHide = () => void flush(true);
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onHide);
    flushRef.current = flush;
    const thumb = () => {
      const d = lastDoc.current;
      if (!d) return;
      lastDoc.current = null;
      void toThumb(pages(d)[0]!)
        .then((t) => db.pages.update(page.id, { thumb: t }))
        .catch(() => {});
    };
    const onVis = () => {
      if (document.visibilityState === "hidden") thumb();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onHide);
      document.removeEventListener("visibilitychange", onVis);
      void flush();
      thumb();
    };
  }, [state, page.id, setSaving]);

  if (!state) return <div className="h-full" aria-busy="true" />;
  return (
    <DrawingEditor
      key={page.id}
      embedded
      initial={state.doc}
      title={page.title}
      onChange={(d) => {
        pending.current = d;
        lastDoc.current = d;
        setSaving(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => void flushRef.current(), 600);
      }}
    />
  );
}
