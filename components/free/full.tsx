"use client";

import { useMemo } from "react";
import { create } from "zustand";
import { Annotate, type Edit } from "@/components/editor/Annotate";
import { freeToAnn } from "@/lib/free/toAnn";
import type { FreeDoc } from "@/lib/free/types";

// Vollbild-Editor für Freihand-Flächen: die Ausfüll-Werkzeuge (Stifte, Marker, Radierer, Formen, Text) auf Papier

type Open = { n: number; doc: FreeDoc; onSave: (d: FreeDoc) => void };
type St = { cur: Open | null; open: (doc: FreeDoc, onSave: (d: FreeDoc) => void) => void; close: () => void };
let n = 0;

export const useFreeFull = create<St>((set) => ({
  cur: null,
  open: (doc, onSave) => set({ cur: { n: ++n, doc, onSave } }),
  close: () => set({ cur: null }),
}));

export const openFreeFull = (doc: FreeDoc, onSave: (d: FreeDoc) => void) => useFreeFull.getState().open(doc, onSave);

export function FreeFullHost() {
  const cur = useFreeFull((s) => s.cur);
  const close = useFreeFull((s) => s.close);
  const edit = useMemo<Edit | null>(() => (cur ? { pos: -1, att: "", ann: JSON.stringify({ v: 1, items: freeToAnn(cur.doc) }) } : null), [cur]);
  if (!cur || !edit) return null;
  return <Annotate key={cur.n} e={edit} onClose={close} free={{ doc: cur.doc, onSave: cur.onSave }} />;
}
