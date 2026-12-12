"use client";

import { Select } from "@/components/ui/Select";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronsDownUp, Expand, Link2, Maximize2, Minimize2, Palette, Plus, Scan, Trash2, Unlink, X, CornerDownRight, Type } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { useBack } from "@/lib/back";
import { useUi } from "@/store/ui";
import { layout, MIND_COLORS, mid, NODE_H, subtree, type MindDoc, type MindLayout, type MindNode, type Placed } from "@/lib/mind/types";

// Mindmap: Knoten antippen, Kind (Tab) oder Geschwister (Enter) anlegen, Text doppelt antippen, Knoten mit Seiten verlinken.
// Ziehen am Hintergrund verschiebt, Mausrad oder zwei Finger zoomen, Knoten ziehen schaltet auf freies Layout.

type View = { x: number; y: number; k: number };

/** Zwischenablage für Mindmap-Zweige */
let mindClip: { root: string; nodes: MindNode[] } | null = null;

export function MindMap({ id, doc, onChange, height, title }: { id: string; doc: MindDoc; onChange: (d: MindDoc) => void; height?: number; title?: string }) {
  const [cur, setCur] = useState(doc);
  const curRef = useRef(doc);
  const past = useRef<MindDoc[]>([]);
  const future = useRef<MindDoc[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const [full, setFull] = useState(false);
  const [linkFor, setLinkFor] = useState<string | null>(null);
  const [colorFor, setColorFor] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<[number, number]>([600, height ?? 420]);
  const pointers = useRef(new Map<number, [number, number]>());
  const press = useRef<{ kind: "pan" | "node" | "pinch"; id?: string; sx: number; sy: number; vx: number; vy: number; moved: boolean; d0?: number; k0?: number; cx?: number; cy?: number } | null>(null);
  const lastTap = useRef<{ id: string; t: number } | null>(null);
  const pages = useLiveQuery(() => db.pages.toArray(), []);
  const titleOf = useCallback((pid?: string) => (pid ? (pages?.find((p) => p.id === pid)?.title ?? "") : ""), [pages]);

  useEffect(() => {
    if (doc !== curRef.current && JSON.stringify(doc) !== JSON.stringify(curRef.current)) {
      curRef.current = doc;
      setCur(doc);
    }
  }, [doc]);

  const commit = useCallback(
    (d: MindDoc) => {
      past.current = [...past.current.slice(-99), curRef.current];
      future.current = [];
      curRef.current = d;
      setCur(d);
      onChange(d);
    },
    [onChange],
  );
  const undo = () => {
    const p = past.current.pop();
    if (!p) return;
    future.current.push(curRef.current);
    curRef.current = p;
    setCur(p);
    onChange(p);
  };
  const redo = () => {
    const n = future.current.pop();
    if (!n) return;
    past.current.push(curRef.current);
    curRef.current = n;
    setCur(n);
    onChange(n);
  };

  const pos = useMemo(() => layout(cur, titleOf), [cur, titleOf]);
  const root = cur.nodes.find((n) => n.parent === null)!;
  const byId = useMemo(() => new Map(cur.nodes.map((n) => [n.id, n])), [cur]);
  // Farbe eines Astes: Knotenfarbe oder Farbe des Hauptasts
  const branchColor = useCallback(
    (n: MindNode): string => {
      if (n.color) return n.color;
      if (!n.parent) return "#6d28d9";
      const p = byId.get(n.parent);
      if (p && p.parent === null) {
        const i = cur.nodes.filter((x) => x.parent === root.id).findIndex((x) => x.id === n.id);
        return MIND_COLORS[(i + 1) % MIND_COLORS.length]!;
      }
      return p ? branchColor(p) : "#6d28d9";
    },
    [byId, cur.nodes, root.id],
  );

  // Größe des Bereichs
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize([el.clientWidth, el.clientHeight]));
    ro.observe(el);
    setSize([el.clientWidth, el.clientHeight]);
    return () => ro.disconnect();
  }, [full]);

  const fit = useCallback(() => {
    const ps = [...pos.values()];
    if (!ps.length) return;
    const x0 = Math.min(...ps.map((p) => p.x - p.w / 2)) - 24;
    const x1 = Math.max(...ps.map((p) => p.x + p.w / 2)) + 24;
    const y0 = Math.min(...ps.map((p) => p.y - p.h / 2)) - 24;
    const y1 = Math.max(...ps.map((p) => p.y + p.h / 2)) + 24;
    const k = Math.max(0.3, Math.min(1.4, Math.min(size[0] / (x1 - x0), size[1] / (y1 - y0))));
    setView({ k, x: size[0] / 2 - ((x0 + x1) / 2) * k, y: size[1] / 2 - ((y0 + y1) / 2) * k });
  }, [pos, size]);
  const fitted = useRef(false);
  useEffect(() => {
    if (!fitted.current && size[0] > 50) {
      fitted.current = true;
      fit();
    }
  }, [fit, size]);
  useEffect(() => {
    fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full]);

  // gewählten Knoten im Bild halten (z. B. nach dem Anlegen)
  useEffect(() => {
    const id2 = edit ?? sel;
    if (!id2) return;
    const p = pos.get(id2);
    if (!p) return;
    const m = 16;
    const top = 56;
    setView((v) => {
      const x0 = v.x + (p.x - p.w / 2) * v.k;
      const x1 = v.x + (p.x + p.w / 2) * v.k;
      const y0 = v.y + (p.y - p.h / 2) * v.k;
      const y1 = v.y + (p.y + p.h / 2) * v.k;
      let dx = 0;
      let dy = 0;
      if (x0 < m) dx = m - x0;
      else if (x1 > size[0] - m) dx = size[0] - m - x1;
      if (y0 < top) dy = top - y0;
      else if (y1 > size[1] - m) dy = size[1] - m - y1;
      return dx || dy ? { ...v, x: v.x + dx, y: v.y + dy } : v;
    });
  }, [sel, edit, pos, size]);

  const toLocal = (cx: number, cy: number) => {
    const r = box.current!.getBoundingClientRect();
    return [(cx - r.left - view.x) / view.k, (cy - r.top - view.y) / view.k] as [number, number];
  };

  const addChild = (pid: string) => {
    const n: MindNode = { id: mid(), text: "", parent: pid };
    const p = byId.get(pid);
    const d = { ...curRef.current, nodes: [...curRef.current.nodes.map((x) => (x.id === pid ? { ...x, folded: false } : x)), n] };
    if (d.layout === "frei" && p) {
      const pp = pos.get(pid);
      if (pp) {
        const kids = d.nodes.filter((x) => x.parent === pid).length;
        n.x = pp.x + pp.side * (pp.w / 2 + 160);
        n.y = pp.y + (kids - 1) * (NODE_H + 14);
      }
    }
    commit(d);
    setSel(n.id);
    setEdit(n.id);
  };
  const addSibling = (sid: string) => {
    const s = byId.get(sid);
    if (!s || !s.parent) return addChild(sid);
    addChild(s.parent);
  };
  const remove = (nid: string) => {
    const n = byId.get(nid);
    if (!n || !n.parent) return;
    const gone = subtree(curRef.current, nid);
    commit({ ...curRef.current, nodes: curRef.current.nodes.filter((x) => !gone.has(x.id)) });
    setSel(n.parent);
  };
  const setNode = (nid: string, p: Partial<MindNode>) => commit({ ...curRef.current, nodes: curRef.current.nodes.map((x) => (x.id === nid ? { ...x, ...p } : x)) });
  const setLayout = (l: MindLayout) => {
    if (l === "frei") {
      // aktuelle Lage übernehmen
      commit({ ...curRef.current, layout: "frei", nodes: curRef.current.nodes.map((n) => ({ ...n, x: pos.get(n.id)?.x ?? n.x, y: pos.get(n.id)?.y ?? n.y })) });
    } else commit({ ...curRef.current, layout: l });
  };
  // nach einem Layoutwechsel neu einpassen
  const lastLayout = useRef(cur.layout);
  useEffect(() => {
    if (lastLayout.current !== cur.layout) {
      lastLayout.current = cur.layout;
      fit();
    }
  }, [cur.layout, fit]);

  useBack(full, () => {
    setFull(false);
    return true;
  });
  useBack(!!linkFor || !!colorFor, () => {
    setLinkFor(null);
    setColorFor(null);
    return true;
  });
  useBack(!!sel && !full, () => {
    setSel(null);
    return true;
  });

  const onKey = (e: React.KeyboardEvent) => {
    if (edit) return;
    if (!sel) return;
    const k = e.key;
    if (k === "Tab") {
      e.preventDefault();
      addChild(sel);
    } else if (k === "Enter") {
      e.preventDefault();
      addSibling(sel);
    } else if (k === "F2" || k === " ") {
      e.preventDefault();
      setEdit(sel);
    } else if (k === "Delete" || k === "Backspace") {
      e.preventDefault();
      remove(sel);
    } else if ((e.ctrlKey || e.metaKey) && (k.toLowerCase() === "c" || k.toLowerCase() === "x")) {
      e.preventDefault();
      // Knoten mit allem darunter in die Zwischenablage
      const ids = subtree(curRef.current, sel);
      mindClip = { root: sel, nodes: curRef.current.nodes.filter((x) => ids.has(x.id)).map((x) => ({ ...x })) };
      if (k.toLowerCase() === "x") remove(sel);
    } else if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === "v") {
      e.preventDefault();
      if (!mindClip) return;
      const map = new Map(mindClip.nodes.map((x) => [x.id, mid()]));
      const added = mindClip.nodes.map((x) => ({ ...x, id: map.get(x.id)!, parent: x.id === mindClip!.root ? sel : map.get(x.parent ?? "") ?? sel, x: undefined, y: undefined }));
      commit({ ...curRef.current, nodes: [...curRef.current.nodes.map((x) => (x.id === sel ? { ...x, folded: false } : x)), ...added] });
      setSel(map.get(mindClip.root) ?? sel);
    } else if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    } else if (k === "Escape") setSel(null);
    else return;
    e.stopPropagation();
  };

  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("[data-mind-ui]")) return;
    box.current?.focus({ preventScroll: true });
    box.current?.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()] as [[number, number], [number, number]];
      const r = box.current!.getBoundingClientRect();
      press.current = { kind: "pinch", sx: 0, sy: 0, vx: view.x, vy: view.y, moved: true, d0: Math.hypot(a[0] - b[0], a[1] - b[1]), k0: view.k, cx: (a[0] + b[0]) / 2 - r.left, cy: (a[1] + b[1]) / 2 - r.top };
      setDrag(null);
      return;
    }
    const nodeId = (e.target as Element).closest("[data-node]")?.getAttribute("data-node") ?? undefined;
    press.current = { kind: nodeId ? "node" : "pan", id: nodeId, sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p) return;
    pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (p.kind === "pinch" && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()] as [[number, number], [number, number]];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const k = Math.max(0.25, Math.min(2.5, p.k0! * (d / p.d0!)));
      const wx = (p.cx! - p.vx) / p.k0!;
      const wy = (p.cy! - p.vy) / p.k0!;
      setView({ k, x: p.cx! - wx * k, y: p.cy! - wy * k });
      return;
    }
    const dx = e.clientX - p.sx;
    const dy = e.clientY - p.sy;
    if (!p.moved && Math.hypot(dx, dy) < 5) return;
    p.moved = true;
    if (p.kind === "pan") setView((v) => ({ ...v, x: p.vx + dx, y: p.vy + dy }));
    else if (p.kind === "node" && p.id && byId.get(p.id)?.parent) setDrag({ id: p.id, dx: dx / view.k, dy: dy / view.k });
  };
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    const p = press.current;
    if (pointers.current.size > 0) return;
    press.current = null;
    if (!p) return;
    if (p.kind === "node" && p.id) {
      if (!p.moved) {
        const now = performance.now();
        if (lastTap.current && lastTap.current.id === p.id && now - lastTap.current.t < 400) setEdit(p.id);
        lastTap.current = { id: p.id, t: now };
        setSel(p.id);
        return;
      }
      if (drag) {
        const moved = subtree(curRef.current, drag.id);
        const base = curRef.current.layout === "frei" ? curRef.current : { ...curRef.current, layout: "frei" as const, nodes: curRef.current.nodes.map((n) => ({ ...n, x: pos.get(n.id)?.x ?? n.x, y: pos.get(n.id)?.y ?? n.y })) };
        commit({ ...base, nodes: base.nodes.map((n) => (moved.has(n.id) ? { ...n, x: (n.x ?? 0) + drag.dx, y: (n.y ?? 0) + drag.dy } : n)) });
        setDrag(null);
      }
    } else if (p.kind === "pan" && !p.moved) {
      setSel(null);
      setColorFor(null);
    }
  };
  const onWheel = (e: React.WheelEvent) => {
    if (!full && !e.ctrlKey) return;
    e.preventDefault();
    const r = box.current!.getBoundingClientRect();
    const cx = e.clientX - r.left;
    const cy = e.clientY - r.top;
    const k = Math.max(0.25, Math.min(2.5, view.k * Math.exp(-e.deltaY * 0.0015)));
    setView({ k, x: cx - ((cx - view.x) / view.k) * k, y: cy - ((cy - view.y) / view.k) * k });
  };

  const dragSet = drag ? subtree(cur, drag.id) : null;
  const at = (id: string): Placed | undefined => {
    const p = pos.get(id);
    if (!p || !dragSet?.has(id)) return p;
    return { ...p, x: p.x + drag!.dx, y: p.y + drag!.dy };
  };

  const selNode = sel ? byId.get(sel) : undefined;
  const selPos = sel ? at(sel) : undefined;
  const hasKids = (nid: string) => cur.nodes.some((x) => x.parent === nid);
  const btn = "inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs text-text hover:bg-surface2 disabled:opacity-40 [@media(pointer:coarse)]:h-10";

  const editNode = edit ? byId.get(edit) : undefined;
  const editPos = edit ? at(edit) : undefined;

  const body = (
    <div
      ref={box}
      tabIndex={0}
      role="application"
      aria-label="Mindmap"
      data-testid="mindmap"
      data-mind-id={id}
      className={"relative overflow-hidden bg-surface outline-none " + (full ? "h-full w-full" : "rounded-lg border border-line")}
      style={full ? undefined : { height: height ?? cur.h, touchAction: "none" }}
      onKeyDown={onKey}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onWheel={onWheel}
    >
      <svg width={size[0]} height={size[1]} className="absolute inset-0 select-none" style={{ touchAction: "none" }}>
        <defs>
          <pattern id={"mdots-" + id} width={24 * view.k} height={24 * view.k} patternUnits="userSpaceOnUse" x={view.x} y={view.y}>
            <circle cx={1} cy={1} r={1} fill="var(--color-line)" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#mdots-${id})`} />
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          {cur.nodes.map((n) => {
            if (!n.parent) return null;
            const a = at(n.parent);
            const b = at(n.id);
            if (!a || !b) return null;
            const side = b.x >= a.x ? 1 : -1;
            const x0 = a.x + (side * a.w) / 2;
            const x1 = b.x - (side * b.w) / 2;
            const mx = (x0 + x1) / 2;
            return <path key={"e" + n.id} d={`M${x0} ${a.y} C${mx} ${a.y} ${mx} ${b.y} ${x1} ${b.y}`} fill="none" stroke={branchColor(n)} strokeWidth={a.depth === 0 ? 3 : 2} strokeLinecap="round" opacity={0.75} />;
          })}
          {cur.nodes.map((n) => {
            const p = at(n.id);
            if (!p) return null;
            const c = branchColor(n);
            const isRoot = !n.parent;
            const label = n.text || titleOf(n.page) || (isRoot ? title || "Thema" : "");
            const on = sel === n.id;
            return (
              <g key={n.id} data-node={n.id} transform={`translate(${p.x - p.w / 2} ${p.y - p.h / 2})`} style={{ cursor: "pointer" }}>
                <rect width={p.w} height={p.h} rx={isRoot ? 12 : 9} fill={isRoot ? c : "var(--color-surface)"} stroke={c} strokeWidth={on ? 3 : 1.5} />
                {on && <rect x={-4} y={-4} width={p.w + 8} height={p.h + 8} rx={13} fill="none" stroke={c} strokeOpacity={0.35} strokeWidth={4} />}
                <text x={p.w / 2 + (n.page ? 7 : 0)} y={p.h / 2 + 4.5} textAnchor="middle" fontSize={isRoot ? 14.5 : 13} fontWeight={isRoot ? 650 : 500} fill={isRoot ? "#fff" : label ? "var(--color-text)" : "var(--color-muted)"}>
                  {(label || "…").length > 34 ? (label || "…").slice(0, 33) + "…" : label || "…"}
                </text>
                {n.page && (
                  <g data-mind-link={n.page} transform={`translate(10 ${p.h / 2 - 7})`}>
                    <rect x={-3} y={-3} width={20} height={20} fill="transparent" />
                    <path d="M6 9.5 9.5 6M5 7.5 3.6 8.9a2.3 2.3 0 0 0 3.3 3.3L8.3 10.8M10.8 8.3l1.4-1.4a2.3 2.3 0 0 0-3.3-3.3L7.5 5" fill="none" stroke={isRoot ? "#fff" : c} strokeWidth={1.6} strokeLinecap="round" />
                  </g>
                )}
                {n.folded && hasKids(n.id) && <circle cx={p.side > 0 ? p.w + 6 : -6} cy={p.h / 2} r={5} fill={c} />}
              </g>
            );
          })}
        </g>
      </svg>
      {editNode && editPos && (
        <input
          data-mind-ui
          autoFocus
          aria-label="Knotentext"
          defaultValue={editNode.text}
          className="absolute z-10 rounded-md border-2 border-accent bg-surface px-2 text-center text-sm text-text outline-none"
          style={{ left: view.x + (editPos.x - Math.max(editPos.w, 140) / 2) * view.k, top: view.y + (editPos.y - editPos.h / 2) * view.k, width: Math.max(editPos.w, 140) * view.k, height: editPos.h * view.k }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") {
              const v = (e.target as HTMLInputElement).value;
              if (v !== editNode.text) setNode(editNode.id, { text: v });
              setEdit(null);
              box.current?.focus();
            }
            if (e.key === "Escape") {
              setEdit(null);
              box.current?.focus();
            }
            if (e.key === "Tab") {
              e.preventDefault();
              const v = (e.target as HTMLInputElement).value;
              if (v !== editNode.text) setNode(editNode.id, { text: v });
              setEdit(null);
              setTimeout(() => addChild(editNode.id), 0);
            }
          }}
          onBlur={(e) => {
            const v = e.target.value;
            if (v !== editNode.text) setNode(editNode.id, { text: v });
            setEdit(null);
          }}
        />
      )}
      {/* Leiste */}
      <div data-mind-ui className="absolute left-2 top-2 z-10 flex max-w-[calc(100%-16px)] flex-wrap items-center gap-0.5 rounded-lg border border-line bg-surface/95 p-1 shadow-sm">
        {selNode ? (
          <>
            <button type="button" className={btn} data-testid="mind-child" onClick={() => addChild(selNode.id)} title="Kind (Tab)">
              <Plus size={14} /> Kind
            </button>
            {selNode.parent && (
              <button type="button" className={btn} data-testid="mind-sibling" onClick={() => addSibling(selNode.id)} title="Geschwister (Enter)">
                <CornerDownRight size={14} /> Daneben
              </button>
            )}
            <button type="button" className={btn} onClick={() => setEdit(selNode.id)} title="Text (F2)">
              <Type size={14} /> Text
            </button>
            {selNode.page ? (
              <>
                <button type="button" className={btn} data-testid="mind-open" onClick={() => { const pg = pages?.find((x) => x.id === selNode.page); if (pg) useUi.getState().openPage(pg.id, pg.kind); }}>
                  <Link2 size={14} /> Öffnen
                </button>
                <button type="button" className={btn} onClick={() => setNode(selNode.id, { page: undefined })} title="Link entfernen">
                  <Unlink size={14} />
                </button>
              </>
            ) : (
              <button type="button" className={btn} data-testid="mind-link" onClick={() => setLinkFor(selNode.id)}>
                <Link2 size={14} /> Seite
              </button>
            )}
            <button type="button" className={btn} onClick={() => setColorFor(colorFor ? null : selNode.id)} aria-label="Farbe">
              <Palette size={14} />
            </button>
            {hasKids(selNode.id) && selNode.parent && (
              <button type="button" className={btn} onClick={() => setNode(selNode.id, { folded: !selNode.folded })} title={selNode.folded ? "Aufklappen" : "Zuklappen"}>
                {selNode.folded ? <Expand size={14} /> : <ChevronsDownUp size={14} />}
              </button>
            )}
            {selNode.parent && (
              <button type="button" className={btn + " text-danger"} data-testid="mind-delete" onClick={() => remove(selNode.id)} aria-label="Knoten löschen">
                <Trash2 size={14} />
              </button>
            )}
          </>
        ) : (
          <>
            <Select aria-label="Layout" data-testid="mind-layout" className="h-8 rounded-md border border-line bg-surface px-1 text-xs [@media(pointer:coarse)]:h-10" value={cur.layout} onChange={(e) => setLayout(e.target.value as MindLayout)}>
              <option value="beidseitig">Beidseitig</option>
              <option value="rechts">Nach rechts</option>
              <option value="frei">Frei</option>
            </Select>
            <span className="px-1 text-[11px] text-muted">Knoten antippen zum Bearbeiten</span>
          </>
        )}
        <span className="mx-0.5 h-5 w-px bg-line" />
        <button type="button" className={btn} onClick={undo} disabled={!past.current.length} aria-label="Rückgängig">
          ↶
        </button>
        <button type="button" className={btn} onClick={redo} disabled={!future.current.length} aria-label="Wiederholen">
          ↷
        </button>
        <button type="button" className={btn} onClick={fit} aria-label="Einpassen">
          <Scan size={14} />
        </button>
        <button type="button" className={btn} data-testid="mind-full" onClick={() => setFull(!full)} aria-label={full ? "Vollbild beenden" : "Vollbild"}>
          {full ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
        </button>
      </div>
      {colorFor && selPos && (
        <div data-mind-ui className="absolute z-20 flex gap-1 rounded-lg border border-line bg-surface p-1.5 shadow-[var(--shadow)]" style={{ left: 8, top: 52 }}>
          {MIND_COLORS.map((c) => (
            <button key={c} type="button" aria-label={"Farbe " + c} className="h-7 w-7 rounded-full border border-line [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:w-9" style={{ background: c }} onClick={() => { setNode(colorFor, { color: c }); setColorFor(null); }} />
          ))}
          <button type="button" className={btn} onClick={() => { setNode(colorFor, { color: undefined }); setColorFor(null); }}>
            Auto
          </button>
        </div>
      )}
      {linkFor && <PagePicker onPick={(pid) => { setNode(linkFor, { page: pid }); setLinkFor(null); }} onClose={() => setLinkFor(null)} />}
    </div>
  );
  if (full) return <div className="fixed inset-0 z-[80] flex flex-col bg-surface pt-[var(--top-gap)] pb-[var(--sab)]">{body}</div>;
  return body;
}

function PagePicker({ onPick, onClose }: { onPick: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const pageId = useUi((s) => s.pageId);
  const pages = useLiveQuery(async () => (await db.pages.toArray()).filter((p) => !p.deleted_at && p.id !== pageId).sort((a, b) => b.updated_at - a.updated_at), [pageId]);
  const list = (pages ?? []).filter((p) => p.title.toLowerCase().includes(q.toLowerCase())).slice(0, 30);
  return (
    <div data-mind-ui className="absolute inset-0 z-30 flex items-start justify-center bg-black/20 p-3" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-label="Seite verlinken" className="flex max-h-full w-full max-w-sm flex-col rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
        <div className="flex items-center gap-2 border-b border-line p-2">
          <input autoFocus aria-label="Seite suchen" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} placeholder="Seite suchen …" className="h-9 min-w-0 flex-1 rounded-md border border-line bg-bg px-2 text-sm outline-none focus:border-accent" />
          <button type="button" aria-label="Schließen" onClick={onClose} className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-surface2">
            <X size={16} />
          </button>
        </div>
        <ul className="scroll-thin min-h-0 overflow-y-auto p-1">
          {list.map((p) => (
            <li key={p.id}>
              <button type="button" data-pick-page={p.title} className="w-full rounded-md px-2.5 py-2 text-left text-sm hover:bg-surface2" onClick={() => onPick(p.id)}>
                {p.title || "Ohne Titel"}
              </button>
            </li>
          ))}
          {!list.length && <li className="px-2.5 py-3 text-sm text-muted">Keine Seite gefunden.</li>}
        </ul>
      </div>
    </div>
  );
}
