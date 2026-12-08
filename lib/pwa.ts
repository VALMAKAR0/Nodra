"use client";

import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { create } from "zustand";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

type PwaState = {
  event: InstallEvent | null;
  installed: boolean;
  ios: boolean;
  set: (p: Partial<Omit<PwaState, "set">>) => void;
};

export const usePwa = create<PwaState>((set) => ({
  event: null,
  installed: false,
  ios: false,
  set: (p) => set(p),
}));

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export function usePwaSetup() {
  const set = usePwa((s) => s.set);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;

    const ua = navigator.userAgent;
    set({ installed: isStandalone(), ios: /iphone|ipad|ipod/i.test(ua) });

    const onPrompt = (e: Event) => {
      e.preventDefault();
      set({ event: e as InstallEvent });
    };
    const onInstalled = () => set({ event: null, installed: true });
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [set]);
}

export async function promptInstall() {
  const { event, set } = usePwa.getState();
  if (!event) return;
  await event.prompt();
  const { outcome } = await event.userChoice;
  set({ event: null, installed: outcome === "accepted" });
}
