"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw, X } from "lucide-react";
import { toSvg } from "@/lib/draw/export";
import { sheetSize } from "@/lib/draw/render";
import { useBack } from "@/lib/back";
import type { DrawingDoc } from "@/lib/draw/types";

const SPEEDS = [0.5, 1, 2, 4] as const;
const FRAMES = 90;

/** Zeitraffer: das Blatt baut sich Objekt für Objekt in der Reihenfolge auf, in der es gezeichnet wurde. Nur ansehen, nichts wird geändert. */
export function Timelapse({ doc, onClose }: { doc: DrawingDoc; onClose: () => void }) {
  const total = doc.ents.length;
  const [W, H] = sheetSize(doc.sheet);
  const steps = Math.min(total, FRAMES);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(total > 0);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const timer = useRef<number | null>(null);
  useBack(true, () => {
    onClose();
    return true;
  });

  // Wie viele Objekte bei Bild f sichtbar sind (gleichmäßig verteilt, das letzte Bild zeigt alles)
  const shown = (f: number) => (steps === 0 ? 0 : Math.ceil((f / steps) * total));
  const n = shown(frame);

  useEffect(() => {
    if (!playing) return;
    timer.current = window.setInterval(() => {
      setFrame((f) => {
        if (f >= steps) {
          setPlaying(false);
          return f;
        }
        return f + 1;
      });
    }, 110 / speed);
    return () => {
      if (timer.current) window.clearInterval(timer.current);
    };
  }, [playing, speed, steps]);

  const svg = useMemo(() => {
    const part: DrawingDoc = { ...doc, ents: doc.ents.slice(0, n), with: undefined };
    return toSvg(part, { mode: "print", bg: "#fff" });
  }, [doc, n]);

  const last = frame >= steps;
  return (
    <div className="fixed inset-0 z-[96] flex flex-col bg-black/85 text-white backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Zeitraffer" data-testid="timelapse" onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className="flex h-12 shrink-0 items-center gap-2 px-3">
        <h2 className="flex-1 text-sm font-semibold">Zeitraffer</h2>
        <span data-testid="timelapse-count" className="text-xs tabular-nums text-white/70">
          {n} von {total} Objekten
        </span>
        <button type="button" aria-label="Schließen" onClick={onClose} className="inline-flex h-9 w-9 items-center justify-center rounded-md text-white/80 hover:bg-white/10 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11">
          <X size={18} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-3">
        <div
          className="overflow-hidden rounded-md shadow-2xl [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
          style={{ aspectRatio: `${W} / ${H}`, width: `min(100%, calc((100dvh - 10.5rem) * ${W / H}))` }}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
        <button
          type="button"
          data-testid="timelapse-play"
          aria-label={playing ? "Pause" : last ? "Nochmal abspielen" : "Abspielen"}
          disabled={total === 0}
          onClick={() => {
            if (last) setFrame(0);
            setPlaying((p) => (last ? true : !p));
          }}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-black transition-transform active:scale-95 disabled:opacity-40 [@media(pointer:coarse)]:h-12 [@media(pointer:coarse)]:w-12"
        >
          {playing ? <Pause size={18} /> : last && total > 0 ? <RotateCcw size={18} /> : <Play size={18} />}
        </button>
        <input
          type="range"
          aria-label="Position"
          data-testid="timelapse-slider"
          min={0}
          max={steps}
          value={frame}
          onChange={(e) => {
            setPlaying(false);
            setFrame(Number(e.target.value));
          }}
          className="h-2 min-w-[8rem] flex-1 accent-white"
        />
        <div className="flex gap-1" role="radiogroup" aria-label="Geschwindigkeit">
          {SPEEDS.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={speed === s} onClick={() => setSpeed(s)} className={"h-8 rounded-full px-2.5 text-xs tabular-nums [@media(pointer:coarse)]:h-10 " + (speed === s ? "bg-white text-black" : "text-white/70 hover:bg-white/10")}>
              {s}×
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
