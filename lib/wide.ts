"use client";

import { useSyncExternalStore } from "react";

const WIDE = "(min-width: 900px)";

/** Breit genug für zwei Seiten nebeneinander (Tablet quer, Rechner) */
export function useWide(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(WIDE);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}
