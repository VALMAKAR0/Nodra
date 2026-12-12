"use client";

import { useEffect, useRef, useState } from "react";
import { Maximize, Minus, Plus } from "lucide-react";

type V = { k: number; x: number; y: number };

/** Bild mit Zoom: zwei Finger, Mausrad oder Knöpfe; ziehen verschiebt; doppelt tippen wechselt zwischen eingepasst und 2,5-fach */
export function ZoomImage({ src, className, dark, testid, controls = true }: { src: string; className?: string; dark?: boolean; testid?: string; controls?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [v, setV] = useState<V>({ k: 1, x: 0, y: 0 });
  const vr = useRef(v);
  vr.current = v;
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; k: number; mx: number; my: number; x: number; y: number } | null>(null);
  const pan = useRef<{ sx: number; sy: number; x: number; y: number; moved: boolean } | null>(null);
  const lastTap = useRef(0);

  const clamp = (n: V): V => {
    const el = box.current;
    if (!el) return n;
    const k = Math.min(12, Math.max(1, n.k));
    if (k === 1) return { k: 1, x: 0, y: 0 };
    const w = el.clientWidth;
    const h = el.clientHeight;
    const mx = (w * (k - 1)) / 2;
    const my = (h * (k - 1)) / 2;
    return { k, x: Math.min(mx, Math.max(-mx, n.x)), y: Math.min(my, Math.max(-my, n.y)) };
  };
  /** um den Punkt (px, py) relativ zur Mitte zoomen */
  const zoomAt = (k: number, px: number, py: number, from: V = vr.current) => {
    const f = k / from.k;
    setV(clamp({ k, x: px - (px - from.x) * f, y: py - (py - from.y) * f }));
  };
  const center = (cx: number, cy: number) => {
    const r = box.current!.getBoundingClientRect();
    return [cx - r.left - r.width / 2, cy - r.top - r.height / 2] as const;
  };

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const [px, py] = center(e.clientX, e.clientY);
      zoomAt(vr.current.k * Math.exp(-e.deltaY * 0.0018), px, py);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => setV({ k: 1, x: 0, y: 0 }), [src]);

  return (
    <div
      ref={box}
      data-testid={testid}
      data-zoom={v.k.toFixed(2)}
      className={"relative touch-none select-none overflow-hidden " + (v.k > 1 ? "cursor-grab active:cursor-grabbing " : "") + (className ?? "")}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (ptrs.current.size === 2) {
          const [a, b] = [...ptrs.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
          const [mx, my] = center((a.x + b.x) / 2, (a.y + b.y) / 2);
          pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), k: vr.current.k, mx, my, x: vr.current.x, y: vr.current.y };
          pan.current = null;
        } else pan.current = { sx: e.clientX, sy: e.clientY, x: vr.current.x, y: vr.current.y, moved: false };
      }}
      onPointerMove={(e) => {
        if (!ptrs.current.has(e.pointerId)) return;
        ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const pc = pinch.current;
        if (pc && ptrs.current.size >= 2) {
          const [a, b] = [...ptrs.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
          const k = pc.k * (Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, pc.d));
          zoomAt(k, pc.mx, pc.my, { k: pc.k, x: pc.x, y: pc.y });
          return;
        }
        const p = pan.current;
        if (!p) return;
        const dx = e.clientX - p.sx;
        const dy = e.clientY - p.sy;
        if (Math.hypot(dx, dy) > 4) p.moved = true;
        if (vr.current.k > 1) setV(clamp({ ...vr.current, x: p.x + dx, y: p.y + dy }));
      }}
      onPointerUp={(e) => {
        ptrs.current.delete(e.pointerId);
        if (ptrs.current.size < 2) pinch.current = null;
        const p = pan.current;
        pan.current = null;
        if (p && !p.moved && ptrs.current.size === 0) {
          const now = Date.now();
          if (now - lastTap.current < 320) {
            lastTap.current = 0;
            const [px, py] = center(e.clientX, e.clientY);
            if (vr.current.k > 1.05) setV({ k: 1, x: 0, y: 0 });
            else zoomAt(2.5, px, py);
          } else lastTap.current = now;
        }
      }}
      onPointerCancel={(e) => {
        ptrs.current.delete(e.pointerId);
        pinch.current = null;
        pan.current = null;
      }}
    >
      <img
        src={src}
        alt=""
        draggable={false}
        className="pointer-events-none block h-full w-full object-contain"
        style={{ transform: `translate(${v.x}px, ${v.y}px) scale(${v.k})`, transformOrigin: "center", transition: pinch.current || pan.current ? "none" : "transform 0.12s ease-out" }}
      />
      {controls && (
        <div className={"absolute bottom-2 right-2 flex gap-1 rounded-lg p-0.5 shadow " + (dark ? "bg-white/10" : "bg-surface/90")}>
          {[
            ["Verkleinern", <Minus key="m" size={15} />, () => zoomAt(vr.current.k / 1.5, 0, 0)],
            ["Vergrößern", <Plus key="p" size={15} />, () => zoomAt(vr.current.k * 1.5, 0, 0)],
            ["Einpassen", <Maximize key="f" size={14} />, () => setV({ k: 1, x: 0, y: 0 })],
          ].map(([l, ic, fn]) => (
            <button
              key={l as string}
              type="button"
              aria-label={l as string}
              title={l as string}
              onClick={fn as () => void}
              className={"inline-flex h-8 w-8 items-center justify-center rounded-md [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10 " + (dark ? "text-white/80 hover:bg-white/10" : "text-muted hover:bg-surface2 hover:text-text")}
            >
              {ic as React.ReactNode}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
