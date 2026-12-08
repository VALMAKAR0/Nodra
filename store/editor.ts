import { create } from "zustand";
import type { Editor } from "@tiptap/react";

export type FormulaEdit = { pos: number | null; latex: string; block: boolean };

type EditorState = {
  editor: Editor | null;
  words: number;
  saving: boolean;
  notice: string | null;
  formula: FormulaEdit | null;
  setEditor: (e: Editor | null) => void;
  setWords: (n: number) => void;
  setSaving: (s: boolean) => void;
  setFormula: (f: FormulaEdit | null) => void;
  showNotice: (msg: string) => void;
};

let noticeTimer: ReturnType<typeof setTimeout> | undefined;

export const useEditorStore = create<EditorState>((set) => ({
  editor: null,
  words: 0,
  saving: false,
  notice: null,
  formula: null,
  setEditor: (editor) => set({ editor }),
  setWords: (words) => set({ words }),
  setSaving: (saving) => set({ saving }),
  setFormula: (formula) => set({ formula }),
  showNotice: (notice) => {
    set({ notice });
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => set({ notice: null }), 6000);
  },
}));
