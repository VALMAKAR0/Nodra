import { create } from "zustand";
import type { SlashItem } from "@/lib/slashItems";

type SlashState = {
  open: boolean;
  items: SlashItem[];
  index: number;
  query: string;
  rect: { left: number; top: number; bottom: number } | null;
  command: ((item: SlashItem) => void) | null;
  set: (p: Partial<SlashState>) => void;
};

export const useSlash = create<SlashState>((set) => ({
  open: false,
  items: [],
  index: 0,
  query: "",
  rect: null,
  command: null,
  set: (p) => set(p),
}));
