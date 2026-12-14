"use client";

import { useEffect, useState } from "react";

/** Bildschirmtastatur: offen, wenn der sichtbare Bereich deutlich kleiner ist als das Fenster war.
 *  `bottom` ist der Abstand, den eine fest unten angeheftete Leiste braucht, um über der Tastatur zu stehen
 *  (0, wenn das Fenster selbst schrumpft). */
export function useKeyboard(): { open: boolean; bottom: number } {
  const [s, setS] = useState({ open: false, bottom: 0 });
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    let max = Math.max(window.innerHeight, vv.height);
    const calc = () => {
      // Drehen oder Fensteränderung ohne Tastatur: Höchstwert neu bestimmen
      if (window.innerHeight > max) max = window.innerHeight;
      const open = max - vv.height > 140;
      const bottom = open ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
      setS((o) => (o.open === open && o.bottom === bottom ? o : { open, bottom }));
    };
    const reset = () => {
      max = Math.max(window.innerHeight, vv.height);
      calc();
    };
    vv.addEventListener("resize", calc);
    vv.addEventListener("scroll", calc);
    window.addEventListener("orientationchange", reset);
    calc();
    return () => {
      vv.removeEventListener("resize", calc);
      vv.removeEventListener("scroll", calc);
      window.removeEventListener("orientationchange", reset);
    };
  }, []);
  return s;
}
