import { create } from "zustand";
import type { Editor } from "@tiptap/react";

/** onDone: Bild außerhalb des Texteditors (z. B. Aufgabe der Zeichnung), bekommt die neue Anhang-ID */
export type ImageTarget = { pos: number; att: string; onDone?: (id: string) => void; auto?: boolean };

export type DrawTarget = { pos: number; id: string };

export type FormulaEdit = { pos: number | null; latex: string; block: boolean };

type EditorState = {
  editor: Editor | null;
  words: number;
  saving: boolean;
  notice: string | null;
  formula: FormulaEdit | null;
  imageEdit: ImageTarget | null;
  drawEdit: DrawTarget | null;
  setEditor: (e: Editor | null) => void;
  setWords: (n: number) => void;
  setSaving: (s: boolean) => void;
  setFormula: (f: FormulaEdit | null) => void;
  setImageEdit: (t: ImageTarget | null) => void;
  setDrawEdit: (t: DrawTarget | null) => void;
  showNotice: (msg: string) => void;
};

let noticeTimer: ReturnType<typeof setTimeout> | undefined;

export const useEditorStore = create<EditorState>((set) => ({
  editor: null,
  words: 0,
  saving: false,
  notice: null,
  formula: null,
  imageEdit: null,
  drawEdit: null,
  setEditor: (editor) => set({ editor }),
  setWords: (words) => set({ words }),
  setSaving: (saving) => set({ saving }),
  setFormula: (formula) => set({ formula }),
  setImageEdit: (imageEdit) => set({ imageEdit }),
  setDrawEdit: (drawEdit) => set({ drawEdit }),
  showNotice: (notice) => {
    set({ notice });
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => set({ notice: null }), 6000);
  },
}));
