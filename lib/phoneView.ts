"use client";

import { useSyncExternalStore } from "react";
import { isPane } from "@/lib/pane";

/** Handy-Breite (unter dem „sm“-Umbruch der App). Dort ist die Zeichnung nur zum Ansehen da. */
export const PHONE_QUERY = "(max-width: 639px)";

/** Handy-Breite jetzt; das zweite Fenster im geteilten Bild ist schmal, aber kein Handy */
export const isPhoneNow = () => !isPane() && window.matchMedia(PHONE_QUERY).matches;

const sub = (cb: () => void) => {
  const mq = window.matchMedia(PHONE_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

export function usePhoneView(): boolean {
  return useSyncExternalStore(
    sub,
    isPhoneNow,
    () => false,
  );
}
