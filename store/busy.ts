import { create } from "zustand";

// „Ich arbeite gerade“: alles, was beim Importieren oder Einfügen dauern kann, meldet sich hier an

export type BusyTask = { id: number; label: string; done?: number; total?: number };
type Update = (p: { label?: string; done?: number; total?: number }) => void;

export const useBusy = create<{ tasks: BusyTask[] }>(() => ({ tasks: [] }));

const MIN_MS = 600; // lang genug, dass man die Anzeige auch wahrnimmt
let nextId = 0;

/** einmal zeichnen lassen, bevor die Arbeit den Hauptprozess belegt */
const painted = () =>
  new Promise<void>((res) => {
    const t = setTimeout(res, 120);
    // zwei Bilder abwarten: beim ersten wird die Anzeige angelegt, beim zweiten steht sie auf dem Schirm
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        clearTimeout(t);
        res();
      }),
    );
  });

export async function busy<T>(label: string, fn: (update: Update) => Promise<T>): Promise<T> {
  const id = ++nextId;
  const started = Date.now();
  useBusy.setState((s) => ({ tasks: [...s.tasks, { id, label }] }));
  const update: Update = (p) => useBusy.setState((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, ...p } : t)) }));
  try {
    await painted();
    return await fn(update);
  } finally {
    setTimeout(() => useBusy.setState((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) })), Math.max(0, MIN_MS - (Date.now() - started)));
  }
}
