import { useEffect, useRef, type MouseEvent, type PointerEvent } from "react";

export function buzz(ms = 12) {
  try {
    navigator.vibrate?.(ms);
  } catch {}
}

/**
 * Lange halten. `touch: false` nimmt nur die Maus (für Elemente, die auf dem Tablet schon per Ziehen-Sensor
 * auf das Halten reagieren). Der Klick danach wird verschluckt.
 */
export function useLongPress(onLong: () => void, opts: { touch?: boolean } = {}) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const start = useRef({ x: 0, y: 0 });
  const fired = useRef(false);
  const cancel = () => clearTimeout(timer.current);
  useEffect(() => cancel, []);
  return {
    onPointerDown: (e: PointerEvent) => {
      fired.current = false;
      cancel();
      if (e.button !== 0 || (opts.touch === false && e.pointerType !== "mouse")) return;
      start.current = { x: e.clientX, y: e.clientY };
      timer.current = setTimeout(() => {
        fired.current = true;
        buzz();
        onLong();
      }, 450);
    },
    onPointerMove: (e: PointerEvent) => {
      if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 8) cancel();
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onClickCapture: (e: MouseEvent) => {
      if (!fired.current) return;
      fired.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
    onContextMenu: (e: MouseEvent) => {
      // Android öffnet beim langen Halten sonst sein eigenes Menü
      if (fired.current || opts.touch !== false) e.preventDefault();
    },
  };
}
