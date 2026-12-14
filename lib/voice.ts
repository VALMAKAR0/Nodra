"use client";

import { create } from "zustand";
import type { Editor } from "@tiptap/react";
import { insertFiles } from "@/lib/insertFiles";
import { useEditorStore } from "@/store/editor";
import { useUi } from "@/store/ui";

// Sprachnotiz: Aufnahme als Audiodatei, die als Anhang mit Player in die Seite kommt (ohne Texterkennung)

export type Recording = { stop: () => Promise<File>; cancel: () => void };

export const canRecord = () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";

const clock = () => new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }).replace(":", ".");

export async function startRecording(): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported?.(t));
  const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks: BlobPart[] = [];
  rec.ondataavailable = (e) => {
    if (e.data && e.data.size) chunks.push(e.data);
  };
  rec.start(1000);
  const release = () => stream.getTracks().forEach((t) => t.stop());
  return {
    stop: () =>
      new Promise<File>((resolve) => {
        rec.onstop = () => {
          release();
          const mime = (rec.mimeType || type || "audio/webm").split(";")[0]!;
          const ext = mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm";
          resolve(new File(chunks, `Sprachnotiz ${clock()}.${ext}`, { type: mime }));
        };
        rec.stop();
      }),
    cancel: () => {
      rec.onstop = null;
      try {
        rec.stop();
      } catch {
        // schon beendet
      }
      release();
    },
  };
}

// Die Aufnahme gehört der App, nicht einem Knopf: sie läuft weiter, wenn die Tastatur und mit ihr die Leiste verschwindet.
type VoiceState = { on: boolean; secs: number; page: string | null };
const useVoiceStore = create<VoiceState>(() => ({ on: false, secs: 0, page: null }));
let current: Recording | null = null;
let ticker: ReturnType<typeof setInterval> | undefined;

function end() {
  clearInterval(ticker);
  current = null;
  useVoiceStore.setState({ on: false, secs: 0, page: null });
}

/** Seitenwechsel beendet die Aufnahme ohne Ergebnis, sie soll nicht in einer fremden Seite landen */
useUi.subscribe((s) => {
  if (current && useVoiceStore.getState().page !== s.pageId) {
    current.cancel();
    end();
    useEditorStore.getState().showNotice("Aufnahme abgebrochen, weil die Seite gewechselt wurde.");
  }
});

export async function toggleVoice() {
  const { showNotice } = useEditorStore.getState();
  if (current) {
    const r = current;
    end();
    const file = await r.stop();
    const ed = useEditorStore.getState().editor;
    if (ed && !ed.isDestroyed && file.size > 0) await insertFiles(ed, [file], "file");
    return;
  }
  try {
    current = await startRecording();
    const t0 = Date.now();
    useVoiceStore.setState({ on: true, secs: 0, page: useUi.getState().pageId });
    ticker = setInterval(() => useVoiceStore.setState({ secs: Math.round((Date.now() - t0) / 1000) }), 500);
  } catch (e) {
    end();
    const denied = e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError");
    showNotice(denied ? "Kein Zugriff auf das Mikrofon. Bitte in den Android-Einstellungen für Nodra erlauben." : "Die Aufnahme ließ sich nicht starten.");
  }
}

export function useVoice(_editor?: Editor | null) {
  const on = useVoiceStore((s) => s.on);
  const secs = useVoiceStore((s) => s.secs);
  return { on, secs, toggle: toggleVoice, supported: canRecord() };
}
