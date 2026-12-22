"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Plus } from "lucide-react";
import { useBack } from "@/lib/back";
import { hexToHsv, hsvToHex, inkOn, normalizeHex, type Hsv } from "@/lib/color";

// 10 Spalten: Graustufen, kräftige Töne, dann drei helle und drei dunkle Abstufungen.
const GRID = [
  "000000 434343 666666 999999 b7b7b7 cccccc d9d9d9 efefef f3f3f3 ffffff",
  "980000 ff0000 ff9900 ffff00 00ff00 00ffff 4a86e8 0000ff 9900ff ff00ff",
  "e6b8af f4cccc fce5cd fff2cc d9ead3 d0e0e3 c9daf8 cfe2f3 d9d2e9 ead1dc",
  "dd7e6b ea9999 f9cb9c ffe599 b6d7a8 a2c4c9 a4c2f4 9fc5e8 b4a7d6 d5a6bd",
  "cc4125 e06666 f6b26b ffd966 93c47d 76a5af 6d9eeb 6fa8dc 8e7cc3 c27ba0",
  "a61c00 cc0000 e69138 f1c232 6aa84f 45818e 3c78d8 3d85c6 674ea7 a64d79",
  "85200c 990000 b45f06 bf9000 38761d 134f5c 1155cc 0b5394 351c75 741b47",
  "5b0f00 660000 783f04 7f6000 274e13 0c343d 1c4587 073763 20124d 4c1130",
].flatMap((r) => r.split(" ").map((c) => "#" + c));

const RAINBOW = "conic-gradient(from 0deg, #ff5f6d, #ffc371, #f4f44a, #7cff8a, #4fd1ff, #8b7cff, #ff6ba8, #ff5f6d)";
const HUES = "linear-gradient(90deg, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)";
const TAB_KEY = "nodra-color-tab";

/**
 * Regenbogen-Knopf hinter den festen Farben. Ist eine eigene Farbe gewählt,
 * zeigt er sie in der Mitte.
 */
export function MoreColors({ open, onToggle, value, presets, className }: { open: boolean; onToggle: () => void; value?: string | null; presets: readonly string[]; className: string }) {
  const own = value && !presets.includes(value) ? value : null;
  return (
    <button
      type="button"
      aria-label="Mehr Farben"
      title="Mehr Farben"
      aria-expanded={open}
      data-testid="more-colors"
      onClick={onToggle}
      className={"relative flex items-center justify-center overflow-hidden transition-transform " + className + (own ? " scale-110 ring-2 ring-text" : open ? " scale-110" : "")}
      style={{ background: RAINBOW }}
    >
      {own ? (
        <span className="flex h-[68%] w-[68%] items-center justify-center rounded-[inherit]" style={{ background: own }}>
          <Check size={12} style={{ color: inkOn(own) }} />
        </span>
      ) : (
        <Plus size={14} className="text-black/70" strokeWidth={2.5} />
      )}
    </button>
  );
}

/** Aufklappbare Farbauswahl: Raster mit vielen Farben oder stufenlos mit Hex-Code */
export function ColorPanel({ value, onChange, onClose }: { value: string; onChange: (hex: string) => void; onClose: () => void }) {
  const [tab, setTab] = useState<"grid" | "free">("grid");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    try {
      if (localStorage.getItem(TAB_KEY) === "free") setTab("free");
    } catch {}
    box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);
  const pickTab = (t: "grid" | "free") => {
    setTab(t);
    try {
      localStorage.setItem(TAB_KEY, t);
    } catch {}
  };
  // Zurück und Esc schließen erst die Farben, dann das Fenster
  useBack(true, () => {
    onClose();
    return true;
  });
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      close.current();
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, []);

  return (
    <div ref={box} data-testid="color-panel" className="w-full rounded-2xl border border-line bg-surface p-3">
      <div role="tablist" aria-label="Art der Farbauswahl" className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-surface2 p-1">
        {(
          [
            ["grid", "Raster"],
            ["free", "Stufenlos"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            data-color-tab={k}
            onClick={() => pickTab(k)}
            className="h-9 rounded-lg text-sm font-medium text-muted transition-colors aria-selected:bg-surface aria-selected:text-text aria-selected:shadow-sm [@media(pointer:coarse)]:h-10"
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "grid" ? (
        <div className="mx-auto grid max-w-sm grid-cols-10 gap-1" role="radiogroup" aria-label="Farbraster">
          {GRID.map((c, i) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={value === c}
              aria-label={c}
              title={c}
              data-grid-color={c}
              onClick={() => onChange(c)}
              className={"flex aspect-square w-full items-center justify-center rounded-full border border-black/15 aria-checked:ring-2 aria-checked:ring-text " + (i >= 10 && i < 20 ? "mb-1.5" : i < 10 ? "mb-0.5" : "")}
              style={{ background: c }}
            >
              {value === c && <Check size={12} style={{ color: inkOn(c) }} />}
            </button>
          ))}
        </div>
      ) : (
        <Smooth value={value} onChange={onChange} />
      )}
    </div>
  );
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));

function Smooth({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value));
  const [text, setText] = useState(value);
  const now = useRef(hsv);
  now.current = hsv;
  const field = useRef<HTMLDivElement>(null);
  const hex = hsvToHex(hsv);

  // Farbe von außen geändert (Raster, feste Farbe): übernehmen
  useEffect(() => {
    if (value !== hsvToHex(now.current)) setHsv(hexToHsv(value));
    setText(value);
  }, [value]);

  // beim Ziehen nur die Vorschau, übernommen wird beim Loslassen
  const move = (next: Hsv) => {
    now.current = next;
    setHsv(next);
    setText(hsvToHex(next));
  };
  const commit = () => onChange(hsvToHex(now.current));
  const at = (e: React.PointerEvent) => {
    const r = field.current!.getBoundingClientRect();
    move({ h: now.current.h, s: clamp((e.clientX - r.left) / r.width), v: clamp(1 - (e.clientY - r.top) / r.height) });
  };
  const typed = () => {
    const c = normalizeHex(text);
    if (c) onChange(c);
    else setText(value);
  };

  return (
    <div className="mx-auto max-w-sm space-y-3">
      <div
        ref={field}
        tabIndex={0}
        role="slider"
        aria-label="Sättigung und Helligkeit"
        aria-valuetext={hex}
        aria-valuenow={Math.round(hsv.s * 100)}
        data-testid="color-field"
        className="relative h-36 w-full cursor-crosshair touch-none rounded-xl"
        style={{ background: `linear-gradient(0deg, #000, transparent), linear-gradient(90deg, #fff, hsl(${hsv.h} 100% 50%))` }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          at(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) at(e);
        }}
        onPointerUp={commit}
        onKeyDown={(e) => {
          const step: Record<string, [number, number]> = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, 0.02], ArrowDown: [0, -0.02] };
          const d = step[e.key];
          if (!d) return;
          e.preventDefault();
          move({ h: hsv.h, s: clamp(hsv.s + d[0]), v: clamp(hsv.v + d[1]) });
          commit();
        }}
      >
        <span aria-hidden="true" className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,.5)]" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: hex }} />
      </div>
      <input
        type="range"
        min={0}
        max={359}
        value={Math.round(hsv.h) % 360}
        aria-label="Farbton"
        data-testid="color-hue"
        onChange={(e) => move({ ...now.current, h: Number(e.target.value) })}
        onPointerUp={commit}
        onKeyUp={commit}
        className="nodra-hue my-1 block w-full"
        style={{ background: HUES }}
      />
      <div className="flex items-center gap-2.5">
        <span aria-hidden="true" className="h-10 w-10 shrink-0 rounded-xl border border-line" style={{ background: hex }} />
        <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-line bg-bg px-3 focus-within:border-accent">
          <span className="text-xs text-muted">Hex</span>
          <input
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              // sechs Stellen sind eindeutig, dann gleich übernehmen
              if (/^\s*#?[0-9a-f]{6}\s*$/i.test(e.target.value)) onChange(normalizeHex(e.target.value)!);
            }}
            onBlur={typed}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault(); // nicht das Formular darum abschicken
              typed();
            }}
            maxLength={9}
            spellCheck={false}
            autoCapitalize="off"
            aria-label="Hex-Code"
            data-testid="color-hex"
            className="min-w-0 flex-1 bg-transparent font-mono text-sm uppercase outline-none"
          />
        </label>
      </div>
    </div>
  );
}
