import { openDay } from "@/lib/daily";
import { useEditorStore } from "@/store/editor";
import { useUi } from "@/store/ui";

// Schnellnotiz: öffnet die Tagesnotiz, setzt den Cursor ans Ende und beginnt eine neue Zeile (auf Wunsch mit Uhrzeit)

const KEY = "nodra-quick-time";
export const loadQuickTime = (): boolean => {
  try {
    return localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
};
export const saveQuickTime = (on: boolean) => {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {}
};

const clock = () => new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });

/** Wartet, bis der Editor der Seite bereit ist (er wird nach dem Öffnen neu aufgebaut) */
async function editorFor(pageId: string, ms = 4000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const ed = useEditorStore.getState().editor;
    if (ed && !ed.isDestroyed && useUi.getState().pageId === pageId && ed.view?.dom?.isConnected) return ed;
    await new Promise((r) => setTimeout(r, 80));
  }
  return null;
}

export async function quickNote(workspaceId: string) {
  const page = await openDay(workspaceId);
  const ed = await editorFor(page.id);
  if (!ed) return;
  await new Promise((r) => setTimeout(r, 150));
  const last = ed.state.doc.lastChild;
  const text = loadQuickTime() ? clock() + " " : "";
  const emptyEnd = last?.type.name === "paragraph" && last.content.size === 0;
  const chain = ed.chain().focus("end");
  if (!emptyEnd) chain.insertContent({ type: "paragraph" });
  if (text) chain.insertContent(text);
  chain.scrollIntoView().run();
}
