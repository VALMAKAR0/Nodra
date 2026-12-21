"use client";

import { useEffect, useState } from "react";

// Was auf der Startseite steht. Jeder Block lässt sich ausblenden (Einstellungen → Erscheinung → Startseite).

export type StartPrefs = { quick: boolean; resume: boolean; termine: boolean; tasks: boolean; recent: boolean };
export const START_DEFAULT: StartPrefs = { quick: true, resume: true, termine: true, tasks: true, recent: true };
export const START_LABELS: [keyof StartPrefs, string, string][] = [
  ["quick", "Schnellstart-Kacheln", "Heute, Notiz, Zeichnung, Freihand, Mindmap, Berichtsheft, Rechner."],
  ["resume", "Weitermachen", "Die zuletzt bearbeitete Seite als große Karte."],
  ["termine", "Termine", "Prüfungen und Abgaben mit Countdown."],
  ["tasks", "Aufgaben", "Offene Aufgaben aus allen Seiten."],
  ["recent", "Zuletzt geändert", "Die nächsten vier Seiten als Karten."],
];

const KEY = "nodra-start";

export function loadStartPrefs(): StartPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<StartPrefs>;
    return { ...START_DEFAULT, ...Object.fromEntries(Object.entries(raw).filter(([k, v]) => k in START_DEFAULT && typeof v === "boolean")) };
  } catch {
    return START_DEFAULT;
  }
}

export function saveStartPrefs(p: Partial<StartPrefs>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...loadStartPrefs(), ...p }));
    window.dispatchEvent(new Event("nodra-start"));
  } catch {}
}

export function useStartPrefs(): StartPrefs {
  const [p, setP] = useState<StartPrefs>(() => loadStartPrefs());
  useEffect(() => {
    const r = () => setP(loadStartPrefs());
    window.addEventListener("nodra-start", r);
    return () => window.removeEventListener("nodra-start", r);
  }, []);
  return p;
}
