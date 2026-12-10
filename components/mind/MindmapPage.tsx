"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import { MindMap } from "@/components/mind/MindMap";
import type { Page } from "@/lib/db";
import { loadDoc, saveDoc, stashDoc } from "@/lib/docStore";
import { eid } from "@/lib/draw/types";
import { mindLinks, mindText, newMind, parseMind, type MindDoc } from "@/lib/mind/types";
import { useEditorStore } from "@/store/editor";

// Mindmap-Seite: Element „mindmap“ im Yjs-Dokument; Knoten mit Seitenlink zählen als Verlinkung (Rückverweise)

function findEl(frag: Y.XmlFragment): Y.XmlElement | null {
  for (const n of frag.toArray()) if (n instanceof Y.XmlElement && n.nodeName === "mindmap") return n;
  return null;
}

const previewOf = (d: MindDoc) => mindText(d).slice(0, 160);

export function MindmapPage({ page }: { page: Page }) {
  const [state, setState] = useState<{ ydoc: Y.Doc; el: Y.XmlElement; doc: MindDoc } | null>(null);
  const setSaving = useEditorStore((s) => s.setSaving);
  const pending = useRef<MindDoc | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flushRef = useRef<(hiding?: boolean) => Promise<void>>(async () => {});
  const [h, setH] = useState(520);

  useEffect(() => {
    const upd = () => setH(Math.max(360, window.innerHeight - 330));
    upd();
    window.addEventListener("resize", upd);
    return () => window.removeEventListener("resize", upd);
  }, []);

  useEffect(() => {
    let alive = true;
    void loadDoc(page.id).then(async ({ ydoc }) => {
      const frag = ydoc.getXmlFragment("default");
      let el = findEl(frag);
      if (!el) {
        const d = newMind(page.title && page.title !== "Neue Mindmap" ? page.title : "Thema");
        el = new Y.XmlElement("mindmap");
        el.setAttribute("id", eid());
        el.setAttribute("data", JSON.stringify(d));
        frag.insert(0, [el]);
        await saveDoc(page.id, ydoc, previewOf(d), { text: mindText(d), links: mindLinks(d), htags: [] });
      }
      if (alive) setState({ ydoc, el, doc: parseMind(el.getAttribute("data") as string) });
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
      await saveDoc(page.id, state.ydoc, previewOf(d), { text: mindText(d), links: mindLinks(d), htags: [] });
      if (!pending.current) setSaving(false);
    };
    flushRef.current = flush;
    const onHide = () => void flush(true);
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onHide);
      void flush();
    };
  }, [state, page.id, setSaving]);

  const onChange = useCallback(
    (d: MindDoc) => {
      pending.current = d;
      setSaving(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flushRef.current(), 400);
    },
    [setSaving],
  );

  if (!state) return <div className="h-64" aria-busy="true" />;
  return (
    <div data-testid="mindmap-page">
      <MindMap id={"page:" + page.id} doc={state.doc} onChange={onChange} height={h} title={page.title} />
      <p className="mt-2 text-xs text-muted">Tab: Kind · Enter: daneben · doppelt antippen: Text · Entf: löschen · Knoten ziehen: frei anordnen · Strg+Mausrad oder zwei Finger: zoomen</p>
    </div>
  );
}
