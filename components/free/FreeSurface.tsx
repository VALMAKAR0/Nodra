"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import { useFree } from "@/components/free/store";
import { annLayerSvg, bgSvg, strokePath, shapeSvg } from "@/lib/free/render";
import { FREE_W, fid, itemBox, itemPoints, moveItem, type FreeDoc, type FreeItem, type Shape, type Stroke } from "@/lib/free/types";

/** Zwischenablage für Freihand-Striche (zwischen Flächen) */
let freeClip: FreeItem[] | null = null;

// Freihand-Fläche: Stift, Marker, Radierer (ganze Striche), Lasso zum Verschieben, Formen. Maus, Stift und Finger über Pointer Events.

type Box = [number, number, number, number];

function inPoly(x: number, y: number, poly: number[]) {
  let c = false;
  const n = poly.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[2 * i]!, yi = poly[2 * i + 1]!, xj = poly[2 * j]!, yj = poly[2 * j + 1]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

const segDist = (px: number, py: number, a: [number, number], b: [number, number]) => {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const L2 = dx * dx + dy * dy;
  const t = L2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / L2));
  return Math.hypot(px - a[0] - dx * t, py - a[1] - dy * t);
};

function hitItem(it: FreeItem, x: number, y: number, r: number) {
  const b = itemBox(it);
  if (x < b[0] - r || x > b[2] + r || y < b[1] - r || y > b[3] + r) return false;
  const pts = itemPoints(it);
  const w = (it.t === "stroke" && it.tool === "marker" ? it.size * 1.6 : it.size) + r;
  if (pts.length === 1) return Math.hypot(pts[0]![0] - x, pts[0]![1] - y) < w;
  for (let i = 0; i + 1 < pts.length; i++) if (segDist(x, y, pts[i]!, pts[i + 1]!) < w) return true;
  return false;
}

const unionBox = (items: FreeItem[]): Box | null => {
  if (!items.length) return null;
  const bs = items.map(itemBox);
  return [Math.min(...bs.map((b) => b[0])), Math.min(...bs.map((b) => b[1])), Math.max(...bs.map((b) => b[2])), Math.max(...bs.map((b) => b[3]))];
};

export function FreeSurface({ id, doc, onChange, editable, className }: { id: string; doc: FreeDoc; onChange: (d: FreeDoc) => void; editable: boolean; className?: string }) {
  const tool = useFree((s) => s.tool);
  const color = useFree((s) => s.color);
  const size = useFree((s) => s.size);
  const finger = useFree((s) => s.finger);
  const [cur, setCur] = useState(doc);
  const curRef = useRef(doc);
  const past = useRef<FreeDoc[]>([]);
  const future = useRef<FreeDoc[]>([]);
  const [rev, setRev] = useState(0);
  const [live, setLive] = useState<FreeItem | null>(null);
  const [lasso, setLasso] = useState<number[] | null>(null);
  const [sel, setSel] = useState<string[]>([]);
  const [drag, setDrag] = useState<[number, number] | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const press = useRef<{ mode: "draw" | "erase" | "lasso" | "move" | "shape"; x0: number; y0: number; removed?: Set<string> } | null>(null);
  const lastPen = useRef(0);
  const liveRef = useRef<FreeItem | null>(null);

  // von außen geänderte Daten (Wiederherstellen, anderes Gerät) übernehmen
  useEffect(() => {
    if (doc !== curRef.current && JSON.stringify(doc) !== JSON.stringify(curRef.current)) {
      curRef.current = doc;
      setCur(doc);
    }
  }, [doc]);

  const commit = useCallback(
    (d: FreeDoc) => {
      past.current = [...past.current.slice(-99), curRef.current];
      future.current = [];
      curRef.current = d;
      setCur(d);
      setRev((r) => r + 1);
      onChange(d);
    },
    [onChange],
  );

  const undo = useCallback(() => {
    const p = past.current.pop();
    if (!p) return;
    future.current.push(curRef.current);
    curRef.current = p;
    setCur(p);
    setSel([]);
    setRev((r) => r + 1);
    onChange(p);
  }, [onChange]);
  const redo = useCallback(() => {
    const n = future.current.pop();
    if (!n) return;
    past.current.push(curRef.current);
    curRef.current = n;
    setCur(n);
    setRev((r) => r + 1);
    onChange(n);
  }, [onChange]);

  const selItems = useMemo(() => cur.items.filter((i) => sel.includes(i.id)), [cur, sel]);
  const selBox = useMemo(() => unionBox(selItems), [selItems]);

  const delSel = useCallback(() => {
    if (!sel.length) return;
    commit({ ...curRef.current, items: curRef.current.items.filter((i) => !sel.includes(i.id)) });
    setSel([]);
  }, [sel, commit]);
  const dupSel = () => {
    const copies = selItems.map((i) => ({ ...moveItem(i, 16, 16), id: fid() }));
    commit({ ...curRef.current, items: [...curRef.current.items, ...copies] });
    setSel(copies.map((c) => c.id));
  };

  // Befehle für die Leiste oben (die zuletzt benutzte Fläche)
  const publish = useCallback(() => {
    useFree.getState().setApi({
      id,
      undo,
      redo,
      canUndo: past.current.length > 0,
      canRedo: future.current.length > 0,
      bg: curRef.current.bg,
      setBg: (bg) => commit({ ...curRef.current, bg }),
      grow: () => commit({ ...curRef.current, h: curRef.current.h + 200 }),
      clearSel: () => setSel([]),
      delSel,
      hasSel: sel.length > 0,
      copy: (cut) => {
        const items = curRef.current.items.filter((i) => sel.includes(i.id));
        if (!items.length) return;
        freeClip = JSON.parse(JSON.stringify(items)) as FreeItem[];
        if (cut) {
          commit({ ...curRef.current, items: curRef.current.items.filter((i) => !sel.includes(i.id)) });
          setSel([]);
        }
      },
      paste: () => {
        if (!freeClip?.length) return;
        const copies = freeClip.map((i) => ({ ...moveItem(i, 16, 16), id: fid() }));
        freeClip = copies;
        commit({ ...curRef.current, items: [...curRef.current.items, ...copies] });
        setSel(copies.map((c) => c.id));
      },
    });
  }, [id, undo, redo, commit, delSel, sel]);
  useEffect(() => {
    const a = useFree.getState().api;
    if (editable && (!a || a.id === id)) publish();
  }, [editable, publish, rev, id]);
  useEffect(
    () => () => {
      if (useFree.getState().api?.id === id) useFree.getState().setApi(null);
    },
    [id],
  );
  useEffect(() => {
    if (tool !== "lasso") setSel([]);
  }, [tool]);

  const pos = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect();
    const k = FREE_W / r.width;
    return [(e.clientX - r.left) * k, (e.clientY - r.top) * k] as [number, number];
  };

  const eraseAt = (x: number, y: number, removed: Set<string>) => {
    const r = Math.max(6, size * 2);
    let hit = false;
    for (const it of curRef.current.items) if (!removed.has(it.id) && hitItem(it, x, y, r)) {
      removed.add(it.id);
      hit = true;
    }
    if (hit) setCur({ ...curRef.current, items: curRef.current.items.filter((i) => !removed.has(i.id)) });
  };

  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!editable || e.button > 0) return;
    if (e.pointerType === "pen") lastPen.current = performance.now();
    if (e.pointerType === "touch" && (!finger || performance.now() - lastPen.current < 700)) return;
    e.preventDefault();
    e.stopPropagation();
    publish();
    svg.current?.setPointerCapture(e.pointerId);
    const [x, y] = pos(e);
    const pr = e.pointerType === "pen" ? e.pressure || 0.5 : 0.5;
    if (tool === "pen" || tool === "marker") {
      const s: Stroke = { id: fid(), t: "stroke", tool, color, size, pts: [x, y, pr] };
      liveRef.current = s;
      setLive(s);
      press.current = { mode: "draw", x0: x, y0: y };
    } else if (tool === "eraser") {
      const removed = new Set<string>();
      press.current = { mode: "erase", x0: x, y0: y, removed };
      eraseAt(x, y, removed);
    } else if (tool === "lasso") {
      if (selBox && x >= selBox[0] && x <= selBox[2] && y >= selBox[1] && y <= selBox[3]) {
        press.current = { mode: "move", x0: x, y0: y };
        setDrag([0, 0]);
      } else {
        setSel([]);
        press.current = { mode: "lasso", x0: x, y0: y };
        setLasso([x, y]);
      }
    } else {
      const s: Shape = { id: fid(), t: tool, color, size, a: [x, y], b: [x, y] };
      liveRef.current = s;
      setLive(s);
      press.current = { mode: "shape", x0: x, y0: y };
    }
  };

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const p = press.current;
    if (!p) return;
    const evs = "getCoalescedEvents" in e.nativeEvent ? (e.nativeEvent.getCoalescedEvents() as PointerEvent[]) : [];
    const list = evs.length ? evs : [e.nativeEvent];
    if (p.mode === "draw") {
      const s = liveRef.current as Stroke;
      const pts = s.pts.slice();
      for (const ev of list) {
        const [x, y] = pos(ev);
        const lx = pts[pts.length - 3]!, ly = pts[pts.length - 2]!;
        if (Math.hypot(x - lx, y - ly) < 0.8) continue;
        pts.push(x, y, ev.pointerType === "pen" ? ev.pressure || 0.5 : 0.5);
      }
      const n = { ...s, pts };
      liveRef.current = n;
      setLive(n);
    } else if (p.mode === "erase") {
      // auch zwischen den Ereignissen radieren (schnelle Wischbewegung)
      const step = Math.max(3, size);
      for (const ev of list) {
        const [x, y] = pos(ev);
        const n = Math.max(1, Math.ceil(Math.hypot(x - p.x0, y - p.y0) / step));
        for (let k = 1; k <= n; k++) eraseAt(p.x0 + ((x - p.x0) * k) / n, p.y0 + ((y - p.y0) * k) / n, p.removed!);
        p.x0 = x;
        p.y0 = y;
      }
    } else if (p.mode === "lasso") {
      const [x, y] = pos(e);
      setLasso((l) => (l ? [...l, x, y] : [x, y]));
    } else if (p.mode === "move") {
      const [x, y] = pos(e);
      setDrag([x - p.x0, y - p.y0]);
    } else if (p.mode === "shape") {
      let [x, y] = pos(e);
      const s = liveRef.current as Shape;
      // Umschalt: gerade Linien, Quadrat, Kreis
      if (e.shiftKey) {
        const dx = x - s.a[0], dy = y - s.a[1];
        if (s.t === "rect" || s.t === "ellipse") {
          const m = Math.max(Math.abs(dx), Math.abs(dy));
          x = s.a[0] + Math.sign(dx || 1) * m;
          y = s.a[1] + Math.sign(dy || 1) * m;
        } else if (Math.abs(dx) > Math.abs(dy)) y = s.a[1];
        else x = s.a[0];
      }
      const n = { ...s, b: [x, y] as [number, number] };
      liveRef.current = n;
      setLive(n);
    }
  };

  const grow = (d: FreeDoc, maxY: number) => (maxY > d.h - 30 ? { ...d, h: Math.ceil((maxY + 200) / 100) * 100 } : d);

  const onUp = () => {
    const p = press.current;
    press.current = null;
    if (!p) return;
    const base = curRef.current;
    if (p.mode === "draw" || p.mode === "shape") {
      const it = liveRef.current;
      liveRef.current = null;
      setLive(null);
      if (!it) return;
      if (it.t !== "stroke" && Math.hypot(it.b[0] - it.a[0], it.b[1] - it.a[1]) < 3) return;
      commit(grow({ ...base, items: [...base.items, it] }, itemBox(it)[3]));
    } else if (p.mode === "erase") {
      const removed = p.removed!;
      if (!removed.size) return;
      commit({ ...base, items: base.items.filter((i) => !removed.has(i.id)) });
    } else if (p.mode === "lasso") {
      const poly = lasso ?? [];
      setLasso(null);
      if (poly.length < 6) return;
      const ids = base.items.filter((it) => {
        const pts = itemPoints(it);
        const inside = pts.filter(([x, y]) => inPoly(x, y, poly)).length;
        return inside >= Math.max(1, pts.length * 0.6);
      }).map((i) => i.id);
      setSel(ids);
    } else if (p.mode === "move") {
      const [dx, dy] = drag ?? [0, 0];
      setDrag(null);
      if (Math.hypot(dx, dy) < 1) return;
      const items = base.items.map((i) => (sel.includes(i.id) ? moveItem(i, dx, dy) : i));
      commit(grow({ ...base, items }, Math.max(...items.filter((i) => sel.includes(i.id)).map((i) => itemBox(i)[3]))));
    }
  };

  // beim Radieren zeigt cur schon den Stand ohne die getroffenen Striche, curRef bleibt bis zum Loslassen
  const shown = cur;
  const bg = useMemo(() => bgSvg(shown.bg, shown.h), [shown.bg, shown.h]);
  const annSvg = useMemo(() => annLayerSvg({ v: 1, h: 0, bg: "leer", items: [], a: shown.a }), [shown.a]);
  const touchAction = editable && finger ? "none" : "pan-y";
  const box = selBox && drag ? ([selBox[0] + drag[0], selBox[1] + drag[1], selBox[2] + drag[0], selBox[3] + drag[1]] as Box) : selBox;

  return (
    <div className={"relative " + (className ?? "")}>
      <svg
        ref={svg}
        viewBox={`0 0 ${FREE_W} ${shown.h}`}
        className={"block w-full select-none rounded-lg bg-white " + (editable ? "cursor-crosshair" : "")}
        style={{ touchAction, aspectRatio: `${FREE_W} / ${shown.h}` }}
        data-testid="free-surface"
        data-editable={editable}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <g dangerouslySetInnerHTML={{ __html: bg }} />
        {shown.a?.length ? <g data-testid="free-ann-layer" dangerouslySetInnerHTML={{ __html: annSvg }} /> : null}
        {shown.items.map((it) => {
          const moving = drag && sel.includes(it.id);
          const tr = moving ? `translate(${drag[0]} ${drag[1]})` : undefined;
          if (it.t === "stroke") return <path key={it.id} data-item={it.id} d={strokePath(it)} fill={it.color} fillOpacity={it.tool === "marker" ? 0.35 : 1} transform={tr} />;
          return <g key={it.id} data-item={it.id} transform={tr} dangerouslySetInnerHTML={{ __html: shapeSvg(it) }} />;
        })}
        {live && live.t === "stroke" && <path d={strokePath(live, true)} fill={live.color} fillOpacity={live.tool === "marker" ? 0.35 : 1} />}
        {live && live.t !== "stroke" && <g dangerouslySetInnerHTML={{ __html: shapeSvg(live) }} />}
        {lasso && lasso.length >= 4 && <polygon points={lasso.join(" ")} fill="rgba(124,58,237,.08)" stroke="#7c3aed" strokeDasharray="6 4" strokeWidth={1.2} />}
        {box && <rect x={box[0] - 4} y={box[1] - 4} width={box[2] - box[0] + 8} height={box[3] - box[1] + 8} fill="rgba(124,58,237,.05)" stroke="#7c3aed" strokeDasharray="6 4" strokeWidth={1.2} data-testid="free-selection" />}
      </svg>
      {editable && box && !drag && (
        <div className="absolute z-10 flex gap-1 rounded-lg border border-line bg-surface p-1 shadow-[var(--shadow)]" style={{ left: `${(box[0] / FREE_W) * 100}%`, top: `calc(${(box[1] / shown.h) * 100}% - 44px)` }}>
          <button type="button" className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs hover:bg-surface2 [@media(pointer:coarse)]:h-10" onClick={dupSel}>
            <Copy size={14} /> Duplizieren
          </button>
          <button type="button" data-testid="free-del-sel" className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs text-danger hover:bg-surface2 [@media(pointer:coarse)]:h-10" onClick={delSel}>
            <Trash2 size={14} /> Löschen
          </button>
        </div>
      )}
    </div>
  );
}
