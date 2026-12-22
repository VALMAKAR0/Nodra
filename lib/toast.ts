import { create } from "zustand";

export type Toast = { id: number; text: string; action?: { label: string; run: () => void } };

export const useToast = create<{ toast: Toast | null }>(() => ({ toast: null }));
let n = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Kurze Meldung unten, auf Wunsch mit „Rückgängig“ */
export function toast(text: string, action?: Toast["action"]) {
  clearTimeout(timer);
  useToast.setState({ toast: { id: ++n, text, action } });
  timer = setTimeout(dismissToast, action ? 6000 : 3000);
}
export function dismissToast() {
  clearTimeout(timer);
  useToast.setState({ toast: null });
}
