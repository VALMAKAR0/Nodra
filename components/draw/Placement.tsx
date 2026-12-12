"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Boxes, Combine, Group, Merge, SquareMinus, Ungroup } from "lucide-react";
import { fmtNum, parseNum } from "@/lib/draw/geom";
import { partOf, refPoints, selParts, type Ref } from "@/lib/draw/part";
import { isGeo, LINE_TYPES, type Ent, type LineType } from "@/lib/draw/types";
import { useDraw } from "@/components/draw/store";
import { Select } from "@/components/ui/Select";

const chip = (on: boolean) =>
  "inline-flex h-7 min-w-7 items-center justify-center gap-1 rounded-md border px-1.5 text-xs font-medium transition-colors [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:min-w-9 " +
  (on ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:bg-surface2 hover:text-text");
const inputCls = "h-8 w-full rounded-md border border-line bg-surface px-2 text-right font-mono text-sm text-text outline-none focus:border-accent [@media(pointer:coarse)]:h-10";

/** Lage der Auswahl: Bezugspunkt wählen und X/Y eintippen (mm ab Blattrahmen links unten) */
export function Placement({ ents }: { ents: Ent[] }) {
  const refs = refPoints(ents);
  const named = refs.filter((r) => !/^[lmr][oum]$/.test(r.key));
  const grid = refs.filter((r) => /^[lmr][oum]$/.test(r.key));
  const ids = ents.map((e) => e.id).join(",");
  const [key, setKey] = useState<string>(() => named[0]?.key ?? "lu");
  useEffect(() => {
    setKey(named[0]?.key ?? "lu");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);
  const ref: Ref | undefined = refs.find((r) => r.key === key) ?? refs.find((r) => r.key === "lu");
  const scale = useDraw((s) => s.doc.sheet.scale);
  useEffect(() => {
    useDraw.getState().set({ refP: ref?.p ?? null });
    return () => useDraw.getState().set({ refP: null });
  }, [ref?.p[0], ref?.p[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ref) return null;
  const set = (x: number, y: number) => useDraw.getState().moveSelTo(ref.p, [x, y]);
  return (
    <div className="mb-1.5 flex flex-col gap-1.5 rounded-lg bg-surface2 p-2" data-testid="placement">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-text">Lage</span>
        <span className="text-[10px] text-muted">mm ab Rahmen links unten{scale[0] !== scale[1] ? " (Werkstückmaß)" : ""}</span>
      </div>
      <div className="flex items-start gap-2">
        <div className="grid shrink-0 grid-cols-3 gap-0.5" role="radiogroup" aria-label="Bezugspunkt am Rahmen">
          {grid.map((r) => (
            <button key={r.key} type="button" role="radio" aria-checked={key === r.key} aria-label={"Bezugspunkt " + r.key} data-ref={r.key} className={chip(key === r.key) + " !h-6 !min-w-6 !px-0 [@media(pointer:coarse)]:!h-8 [@media(pointer:coarse)]:!min-w-8"} onClick={() => setKey(r.key)}>
              <span className={"block rounded-full " + (key === r.key ? "h-2 w-2 bg-accent" : "h-1.5 w-1.5 bg-muted")} />
            </button>
          ))}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {named.length > 0 && named.length <= 12 && (
            <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Bezugspunkt">
              {named.map((r) => (
                <button key={r.key} type="button" role="radio" aria-checked={key === r.key} data-ref={r.key} className={chip(key === r.key)} onClick={() => setKey(r.key)}>
                  {r.label}
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-2 gap-1">
            <CoordField label="X" value={ref.p[0]} onSet={(v) => set(v, ref.p[1])} />
            <CoordField label="Y" value={ref.p[1]} onSet={(v) => set(ref.p[0], v)} />
          </div>
        </div>
      </div>
    </div>
  );
}

function CoordField({ label, value, onSet }: { label: string; value: number; onSet: (v: number) => void }) {
  return (
    <label className="flex items-center gap-1 text-xs text-muted">
      {label}
      <input
        key={value}
        aria-label={"Lage " + label}
        data-coord={label}
        inputMode="decimal"
        className={inputCls}
        defaultValue={fmtNum(value, 2)}
        onBlur={(e) => {
          const v = parseNum(e.target.value);
          if (v !== null && Math.abs(v - value) > 1e-9) onSet(v);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
      />
    </label>
  );
}

/** Teil, Gruppe, Linienart und Flächen verknüpfen */
export function PartTools({ ents }: { ents: Ent[] }) {
  const doc = useDraw((s) => s.doc);
  const st = useDraw.getState;
  const geos = ents.filter(isGeo);
  const one = ents.length === 1 ? ents[0]! : null;
  const partSize = one && isGeo(one) ? partOf(doc, one.id).size : 0;
  const grouped = ents.some((e) => e.g);
  const parts = geos.length >= 2 ? selParts(doc, ents.map((e) => e.id)).length : 0;
  const lts = [...new Set(geos.map((e) => e.lt))];
  return (
    <div className="mb-1.5 flex flex-col gap-1.5">
      {geos.length > 0 && (
        <label className="flex items-center gap-2 text-xs text-muted">
          Linienart
          <Select
            aria-label="Linienart ändern"
            data-testid="lt-change"
            className="h-8 flex-1 rounded-md border border-line bg-surface px-2 text-xs text-text [@media(pointer:coarse)]:h-10"
            value={lts.length === 1 ? lts[0] : ""}
            onChange={(e) => {
              const lt = e.target.value as LineType;
              if (!lt) return;
              st().update(geos.map((g) => ({ ...g, lt })));
            }}
          >
            {lts.length > 1 && <option value="">gemischt</option>}
            {LINE_TYPES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </Select>
        </label>
      )}
      <div className="flex flex-wrap gap-1">
        {one && isGeo(one) && partSize > 1 && (
          <button type="button" className={chip(false)} data-testid="sel-part" onClick={() => st().selectPart(one.id)}>
            <Boxes size={13} /> Ganzes Teil
          </button>
        )}
        {ents.length >= 2 && (
          <button type="button" className={chip(false)} data-testid="group" onClick={() => st().groupSel()}>
            <Group size={13} /> Zusammenfügen
          </button>
        )}
        {grouped && (
          <button type="button" className={chip(false)} data-testid="ungroup" onClick={() => st().ungroupSel()}>
            <Ungroup size={13} /> Trennen
          </button>
        )}
      </div>
      {parts >= 2 && (
        <div className="flex flex-col gap-1" data-testid="bool">
          <span className="text-[11px] text-muted">Flächen ({parts} Teile, das zuletzt gezeichnete liegt oben)</span>
          <div className="flex flex-wrap gap-1">
            <BoolBtn op="union" icon={<Merge size={13} />} label="Vereinigen" />
            <BoolBtn op="subtract" icon={<SquareMinus size={13} />} label="Ausschneiden" />
            <BoolBtn op="intersect" icon={<Combine size={13} />} label="Schnittmenge" />
          </div>
        </div>
      )}
    </div>
  );
}

function BoolBtn({ op, icon, label }: { op: "union" | "subtract" | "intersect"; icon: ReactNode; label: string }) {
  return (
    <button type="button" className={chip(false)} data-bool={op} onClick={() => useDraw.getState().boolSel(op)}>
      {icon} {label}
    </button>
  );
}

/** Fenster mit Griff oben: lässt sich verschieben, merkt sich die Lage; Doppeltippen auf den Griff setzt zurück */
export function MovablePanel({ id, children, className, testid }: { id: string; children: (grip: ReactNode) => ReactNode; className?: string; testid?: string }) {
  const key = "nodra-panel-" + id;
  const [pos, setPos] = useState<{ x: number; y: number } | null>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as { x: number; y: number }) : null;
    } catch {
      return null;
    }
  });
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; sx: number; sy: number; x0: number; y0: number } | null>(null);
  const clamp = (p: { x: number; y: number }) => {
    const el = box.current;
    const par = (el?.offsetParent as HTMLElement | null) ?? el?.parentElement;
    if (!el || !par) return p;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    return { x: Math.min(Math.max(4, p.x), Math.max(4, par.clientWidth - w - 4)), y: Math.min(Math.max(4, p.y), Math.max(4, par.clientHeight - Math.min(h, 80))) };
  };
  const grip = (
    <div
      data-testid="panel-grip"
      title="Ziehen zum Verschieben, doppelt tippen setzt zurück"
      className="flex h-4 cursor-grab touch-none items-center justify-center active:cursor-grabbing [@media(pointer:coarse)]:h-6"
      onPointerDown={(e) => {
        const el = box.current;
        const par = (el?.offsetParent as HTMLElement | null) ?? el?.parentElement;
        if (!el || !par) return;
        const r = el.getBoundingClientRect();
        const pr = par.getBoundingClientRect();
        drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x0: r.left - pr.left, y0: r.top - pr.top };
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        e.preventDefault();
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        setPos(clamp({ x: d.x0 + e.clientX - d.sx, y: d.y0 + e.clientY - d.sy }));
      }}
      onPointerUp={(e) => {
        if (drag.current?.id !== e.pointerId) return;
        drag.current = null;
        setPos((p) => {
          try {
            if (p) localStorage.setItem(key, JSON.stringify(p));
          } catch {}
          return p;
        });
      }}
      onDoubleClick={() => {
        setPos(null);
        try {
          localStorage.removeItem(key);
        } catch {}
      }}
    >
      <span className="h-1 w-8 rounded-full bg-line" />
    </div>
  );
  useEffect(() => {
    if (!pos) return;
    const fix = () => setPos((p) => (p ? clamp(p) : p));
    fix();
    window.addEventListener("resize", fix);
    return () => window.removeEventListener("resize", fix);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div ref={box} data-testid={testid} className={className + (pos ? " !right-auto" : "")} style={pos ? { left: pos.x, top: pos.y } : undefined}>
      {children(grip)}
    </div>
  );
}
