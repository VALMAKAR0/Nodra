import { create } from "zustand";
import type { Editor } from "@tiptap/react";

type EditorState = {
  editor: Editor | null;
  words: number;
  saving: boolean;
  setEditor: (e: Editor | null) => void;
  setWords: (n: number) => void;
  setSaving: (s: boolean) => void;
};

export const useEditorStore = create<EditorState>((set) => ({
  editor: null,
  words: 0,
  saving: false,
  setEditor: (editor) => set({ editor }),
  setWords: (words) => set({ words }),
  setSaving: (saving) => set({ saving }),
}));
