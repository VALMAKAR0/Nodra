"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { FREE_COLORS, FREE_SIZES, type FreeBg, type FreeTool } from "@/lib/free/types";

/** Befehle der zuletzt benutzten Freihand-Fläche (für die Leiste oben) */
export type FreeApi = { id: string; undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean; bg: FreeBg; setBg: (b: FreeBg) => void; grow: () => void; clearSel: () => void; delSel: () => void; hasSel: boolean; copy?: (cut?: boolean) => void; paste?: () => void };

type FreeState = {
  tool: FreeTool;
  color: string;
  size: number;
  /** mit dem Finger zeichnen; aus: Finger scrollt, nur Stift und Maus zeichnen */
  finger: boolean;
  api: FreeApi | null;
  set: (p: Partial<Omit<FreeState, "set" | "setApi">>) => void;
  setApi: (a: FreeApi | null) => void;
};

const load = (): Partial<FreeState> => {
  try {
    return JSON.parse(localStorage.getItem("nodra-free") ?? "{}") as Partial<FreeState>;
  } catch {
    return {};
  }
};

export const useFree = create<FreeState>((set, get) => ({
  tool: "pen",
  color: FREE_COLORS[0]!,
  size: FREE_SIZES[1]!,
  finger: true,
  api: null,
  ...(typeof window === "undefined" ? {} : load()),
  set: (p) => {
    set(p);
    try {
      const { tool, color, size, finger } = { ...get(), ...p };
      localStorage.setItem("nodra-free", JSON.stringify({ tool, color, size, finger }));
    } catch {}
  },
  setApi: (api) => set({ api }),
}));

/** Tastatur für die aktive Freihand-Fläche: Strg+Z / Strg+Y / Entf */
export function useFreeKeys(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t.isContentEditable) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const api = useFree.getState().api;
      if (!api) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === "z") {
        e.preventDefault();
        if (e.shiftKey) api.redo();
        else api.undo();
      } else if (mod && k === "y") {
        e.preventDefault();
        api.redo();
      } else if (mod && (k === "c" || k === "x") && api.hasSel && api.copy) {
        e.preventDefault();
        api.copy(k === "x");
      } else if (mod && k === "v" && api.paste) {
        e.preventDefault();
        api.paste();
      } else if ((e.key === "Delete" || e.key === "Backspace") && api.hasSel) {
        e.preventDefault();
        api.delSel();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [active]);
}
