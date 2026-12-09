"use client";

import { useEffect, useRef } from "react";
import { Capacitor } from "@capacitor/core";

// Zurück-Geste (Android): oberstes offenes Element schließt sich zuerst.
// Handler liefern true, wenn sie etwas geschlossen oder abgebrochen haben.
type Handler = () => boolean;
type Entry = { id: number; fn: () => Handler };

const stack: Entry[] = [];
let seq = 0;
let fallback: (() => boolean) | null = null;

export function pushBack(fn: () => Handler): () => void {
  const e = { id: ++seq, fn };
  stack.push(e);
  return () => {
    const i = stack.indexOf(e);
    if (i >= 0) stack.splice(i, 1);
  };
}

/** Letzte Stufe, wenn nichts offen ist (z. B. vorherige Seite) */
export function setBackFallback(fn: (() => boolean) | null) {
  fallback = fn;
}

export function runBack(): boolean {
  for (let i = stack.length - 1; i >= 0; i--) {
    const e = stack[i];
    if (e && e.fn()()) return true;
  }
  return fallback ? fallback() : false;
}

/** Registriert einen Zurück-Handler, solange active wahr ist. Später geöffnete liegen oben. */
export function useBack(active: boolean, handler: Handler) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!active) return;
    return pushBack(() => ref.current);
  }, [active]);
}

let installed = false;

export function installBack() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  if (!Capacitor.isNativePlatform()) return;
  void import("@capacitor/app").then(({ App }) => {
    void App.addListener("backButton", () => {
      if (!runBack()) void App.minimizeApp();
    });
  });
}
