"use client";

import { create } from "zustand";
import { FREE_COLORS, FREE_SIZES, type FreeBg, type FreeTool } from "@/lib/free/types";

/** Befehle der zuletzt benutzten Freihand-Fläche (für die Leiste oben) */
export type FreeApi = { id: string; undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean; bg: FreeBg; setBg: (b: FreeBg) => void; grow: () => void; clearSel: () => void; delSel: () => void; hasSel: boolean };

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
