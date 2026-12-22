"use client";

import { useEffect, useState } from "react";
import { animateTheme, applyLook, loadLook, saveLook, type Lift, type Mode } from "@/lib/appearance";
import { useUi, type Theme } from "@/store/ui";

const darkFor = (theme: Theme) => theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);

/** Hell, Grau, Dunkel, Auto und die Helligkeit an einer Stelle; jeder Wechsel läuft als weiche Blende */
export function useAppearance() {
  const theme = useUi((s) => s.theme);
  const setTheme = useUi((s) => s.setTheme);
  const [lift, setLiftState] = useState<Lift>("normal");
  const [dark, setDark] = useState(true);

  useEffect(() => {
    const read = () => {
      setLiftState(loadLook().lift);
      setDark(document.documentElement.classList.contains("dark"));
    };
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-lift"] });
    window.addEventListener("nodra-look", read);
    return () => {
      mo.disconnect();
      window.removeEventListener("nodra-look", read);
    };
  }, []);

  const mode: Mode = theme === "light" ? "light" : theme === "system" ? "system" : lift === "grau" ? "grau" : "dark";

  const change = (nextTheme: Theme, nextLift: Lift) => {
    const look = { ...loadLook(), lift: nextLift };
    animateTheme(() => {
      document.documentElement.classList.toggle("dark", darkFor(nextTheme));
      applyLook(look);
    });
    saveLook(look, false);
    setTheme(nextTheme);
  };

  return {
    mode,
    lift,
    dark,
    setMode: (m: Mode) => {
      if (m === mode) return;
      const cur = loadLook().lift;
      if (m === "grau") change("dark", "grau");
      else change(m, cur === "grau" ? "normal" : cur);
    },
    setLift: (l: Lift) => {
      if (l !== loadLook().lift) change(theme, l);
    },
  };
}
