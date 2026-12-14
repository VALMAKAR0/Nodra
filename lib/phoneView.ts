"use client";

import { useSyncExternalStore } from "react";

/** Handy-Breite (unter dem „sm“-Umbruch der App). Dort ist die Zeichnung nur zum Ansehen da. */
export const PHONE_QUERY = "(max-width: 639px)";

const sub = (cb: () => void) => {
  const mq = window.matchMedia(PHONE_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

export function usePhoneView(): boolean {
  return useSyncExternalStore(
    sub,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false,
  );
}
