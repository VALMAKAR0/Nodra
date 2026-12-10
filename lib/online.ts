"use client";

import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";

/** Internetverbindung laut Browser (navigator.onLine), aktualisiert sich bei Wechsel */
export function useOnline(): boolean {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const upd = () => setOn(navigator.onLine);
    upd();
    window.addEventListener("online", upd);
    window.addEventListener("offline", upd);
    return () => {
      window.removeEventListener("online", upd);
      window.removeEventListener("offline", upd);
    };
  }, []);
  return on;
}

export type OfflineReady = "native" | "ready" | "pending" | "dev";

/** Kann die App ohne Netz starten? APK: immer (Dateien liegen in der App). Web: wenn der Service Worker die App gespeichert hat. */
export function useOfflineReady(): OfflineReady {
  const [st, setSt] = useState<OfflineReady>("pending");
  useEffect(() => {
    if (Capacitor.isNativePlatform()) return setSt("native");
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return setSt("dev");
    let alive = true;
    const check = async () => {
      try {
        const keys = await caches.keys();
        const has = keys.some((k) => k.startsWith("nodra-")) && !!navigator.serviceWorker.controller;
        if (alive) setSt(has ? "ready" : "pending");
      } catch {
        if (alive) setSt("pending");
      }
    };
    void check();
    navigator.serviceWorker.addEventListener("controllerchange", check);
    const t = setInterval(check, 5000);
    return () => {
      alive = false;
      clearInterval(t);
      navigator.serviceWorker.removeEventListener("controllerchange", check);
    };
  }, []);
  return st;
}
