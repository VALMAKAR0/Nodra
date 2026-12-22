"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { Maximize, Minus, Network, Plus, Tag } from "lucide-react";
import { chip } from "@/components/ui/styles";
import { isOwnArea, pageTags, usePages } from "@/lib/hooks";
import { boundsOf, buildGraph, settle, stepGraph, type GKind, type Graph } from "@/lib/graph";
import { useUi } from "@/store/ui";

// Wissens-Karte: wie hängen deine Seiten zusammen? Verweise [[Seite]] und gemeinsame Tags.

const COLOR: Record<GKind, string> = {
  text: "var(--accent)",
  freehand: "#22c55e",
  drawing: "#f59e0b",
  mindmap: "#a855f7",
  report: "#ec4899",
  tag: "var(--muted)",
};
const NAME: Record<GKind, string> = { text: "Seite", freehand: "Freihand", drawing: "Zeichnung", mindmap: "Mindmap", report: "Berichtsheft", tag: "Tag" };

type Cam = { k: number; x: number; y: number };

export function GraphView() {
  const pagesRaw = usePages();
  const openPage = useUi((s) => s.openPage);
  const [withTags, setWithTags] = useState(false);
  const pages = useMemo(
    () =>
      (pagesRaw ?? [])
        .filter((p) => !isOwnArea(p) && !p.daily)
        .map((p) => ({ id: p.id, title: p.title, kind: p.kind as Exclude<GKind, "tag">, links: p.links, tags: pageTags(p) })),
    [pagesRaw],
  );
  const graph = useMemo<Graph>(() => {
    const g = buildGraph(pages, withTags);
    settle(g);
    return g;
  }, [pages, withTags]);
  const [, bump] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 560 });
  const [cam, setCam] = useState<Cam>({ k: 1, x: 0, y: 0 });
  const [hover, setHover] = useState<number | null>(null);
  const alpha = useRef(0);
  const raf = useRef(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth || 800, h: el.clientHeight || 560 }));
    ro.observe(el);
    setSize({ w: el.clientWidth || 800, h: el.clientHeight || 560 });
    return () => ro.disconnect();
  }, []);

  const fit = (g: Graph = graph, s = size) => {
    let [x0, y0, x1, y1] = boundsOf(g);
    const zoom = () => Math.min(2.2, Math.min((s.w - 40) / Math.max(80, x1 - x0), (s.h - 60) / Math.max(80, y1 - y0)));
    let k = zoom();
    // die Namen unter den Punkten sollen mit ins Bild: ihre Breite hängt vom Zoom ab, also ein paar Mal nachrechnen
    for (let i = 0; i < 4 && g.nodes.length; i++) {
      const half = (n: Graph["nodes"][number]) => Math.max(n.r, (Math.min(24, n.title.length) * 3.4) / Math.sqrt(k));
      [x0, y0, x1, y1] = [Math.min(...g.nodes.map((n) => n.x - half(n))), Math.min(...g.nodes.map((n) => n.y - n.r)), Math.max(...g.nodes.map((n) => n.x + half(n))), Math.max(...g.nodes.map((n) => n.y + n.r + 16 / Math.sqrt(k)))];
      k = zoom();
    }
    setCam({ k, x: s.w / 2 - ((x0 + x1) / 2) * k, y: s.h / 2 - ((y0 + y1) / 2) * k });
  };
  useEffect(() => {
    fit(graph, size);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph, size.w, size.h]);

  // nach dem Ziehen eines Knotens wieder zur Ruhe kommen lassen
  const wake = () => {
    alpha.current = 0.5;
    if (raf.current) return;
    const loop = () => {
      alpha.current *= 0.94;
      stepGraph(graph, alpha.current);
      bump((n) => n + 1);
      raf.current = alpha.current > 0.02 ? requestAnimationFrame(loop) : 0;
    };
    raf.current = requestAnimationFrame(loop);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const pts = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ kind: "pan" | "node" | "pinch"; node?: number; sx: number; sy: number; moved: boolean; cam: Cam; dist?: number } | null>(null);
  const local = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const toGraph = (p: { x: number; y: number }, c = cam) => ({ x: (p.x - c.x) / c.k, y: (p.y - c.y) / c.k });
  const zoomAt = (p: { x: number; y: number }, f: number) =>
    setCam((c) => {
      const k = Math.max(0.15, Math.min(5, c.k * f));
      return { k, x: p.x - ((p.x - c.x) / c.k) * k, y: p.y - ((p.y - c.y) / c.k) * k };
    });

  const down = (e: RPointerEvent, node?: number) => {
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    const p = local(e);
    pts.current.set(e.pointerId, p);
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()];
      gesture.current = { kind: "pinch", sx: 0, sy: 0, moved: true, cam, dist: Math.hypot(a!.x - b!.x, a!.y - b!.y) };
      return;
    }
    gesture.current = { kind: node !== undefined ? "node" : "pan", node, sx: p.x, sy: p.y, moved: false, cam };
    if (node !== undefined) graph.nodes[node]!.fixed = true;
  };
  const move = (e: RPointerEvent) => {
    const g = gesture.current;
    if (!g) return;
    const p = local(e);
    pts.current.set(e.pointerId, p);
    if (g.kind === "pinch" && pts.current.size >= 2) {
      const [a, b] = [...pts.current.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      if (g.dist && d > 0) zoomAt({ x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 }, d / g.dist);
      g.dist = d;
      return;
    }
    if (Math.hypot(p.x - g.sx, p.y - g.sy) > 4) g.moved = true;
    if (!g.moved) return;
    if (g.kind === "pan") setCam({ ...g.cam, x: g.cam.x + (p.x - g.sx), y: g.cam.y + (p.y - g.sy) });
    else if (g.kind === "node" && g.node !== undefined) {
      const q = toGraph(p);
      const n = graph.nodes[g.node]!;
      n.x = q.x;
      n.y = q.y;
      wake();
    }
  };
  const up = (e: RPointerEvent) => {
    pts.current.delete(e.pointerId);
    const g = gesture.current;
    if (!g) return;
    if (g.kind === "pinch") {
      if (pts.current.size < 2) gesture.current = null;
      return;
    }
    gesture.current = null;
    if (g.kind === "node" && g.node !== undefined) {
      const n = graph.nodes[g.node]!;
      n.fixed = false;
      if (!g.moved && n.page) openPage(n.page, pagesRaw?.find((p) => p.id === n.page)?.kind ?? "text");
      else wake();
    }
  };

  const nb = useMemo(() => {
    const m = new Map<number, Set<number>>();
    graph.edges.forEach((e) => {
      (m.get(e.a) ?? m.set(e.a, new Set()).get(e.a)!).add(e.b);
      (m.get(e.b) ?? m.set(e.b, new Set()).get(e.b)!).add(e.a);
    });
    return m;
  }, [graph]);
  const lit = (i: number) => hover === null || hover === i || nb.get(hover)?.has(i);
  const linked = graph.edges.length;
  const kinds = [...new Set(graph.nodes.map((n) => n.kind))];

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="graph-view">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-3 px-4 pb-3 pt-6 sm:px-8 sm:pt-8">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
          <Network size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">Karte</h1>
          <p className="text-sm text-muted">
            {graph.nodes.filter((n) => n.kind !== "tag").length} Seiten, {linked} Verbindungen. Antippen öffnet, Ziehen verschiebt.
          </p>
        </div>
        <button type="button" aria-pressed={withTags} data-testid="graph-tags" onClick={() => setWithTags((v) => !v)} className={chip + " !py-1.5" + (withTags ? " !border-accent !bg-accent-soft !text-accent" : "")}>
          <Tag size={13} /> Tags zeigen
        </button>
      </div>
      <div ref={box} className="relative mx-auto min-h-0 w-full max-w-6xl flex-1 overflow-hidden border-y border-line bg-surface/40 sm:mx-8 sm:mb-6 sm:w-auto sm:max-w-none sm:self-stretch sm:rounded-xl sm:border" style={{ touchAction: "none" }}>
        <svg
          width={size.w}
          height={size.h}
          className="block select-none"
          data-testid="graph-svg"
          role="img"
          aria-label="Karte deiner Seiten und ihrer Verbindungen"
          onPointerDown={(e) => down(e)}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onWheel={(e) => zoomAt(local(e), e.deltaY < 0 ? 1.12 : 1 / 1.12)}
        >
          <g transform={`translate(${cam.x} ${cam.y}) scale(${cam.k})`}>
            {graph.edges.map((e, i) => {
              const a = graph.nodes[e.a]!;
              const b = graph.nodes[e.b]!;
              const on = hover === null || hover === e.a || hover === e.b;
              return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="currentColor" className="text-muted" strokeOpacity={on ? (e.tag ? 0.25 : 0.55) : 0.08} strokeWidth={(e.tag ? 1 : 1.6) / Math.sqrt(cam.k)} strokeDasharray={e.tag ? "3 3" : undefined} />;
            })}
            {graph.nodes.map((n, i) => {
              const showLabel = cam.k > 0.7 || n.deg >= 2 || hover === i || nb.get(hover ?? -1)?.has(i);
              return (
                <g
                  key={n.id}
                  data-node={n.title}
                  role={n.page ? "button" : undefined}
                  tabIndex={n.page ? 0 : undefined}
                  aria-label={n.page ? `${NAME[n.kind]} ${n.title} öffnen` : undefined}
                  transform={`translate(${n.x} ${n.y})`}
                  opacity={lit(i) ? 1 : 0.18}
                  style={{ cursor: n.page ? "pointer" : "default", transition: "opacity 0.15s" }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    down(e, i);
                  }}
                  onPointerEnter={() => setHover(i)}
                  onPointerLeave={() => setHover(null)}
                  onKeyDown={(e) => e.key === "Enter" && n.page && openPage(n.page, pagesRaw?.find((p) => p.id === n.page)?.kind ?? "text")}
                >
                  {/* unsichtbare, fingergroße Trefferfläche: die Punkte selbst sind winzig */}
                  <circle r={Math.max(n.r, 22 / cam.k)} fill="transparent" />
                  <circle r={n.r + (hover === i ? 2 : 0)} fill={COLOR[n.kind]} stroke="var(--bg)" strokeWidth={2 / Math.sqrt(cam.k)} />
                  {showLabel && (
                    <text y={n.r + 12 / Math.sqrt(cam.k)} textAnchor="middle" fontSize={12 / Math.sqrt(cam.k)} fill="currentColor" className="pointer-events-none select-none text-text" style={{ paintOrder: "stroke", stroke: "var(--bg)", strokeWidth: 3 / Math.sqrt(cam.k) }}>
                      {n.title.length > 24 ? n.title.slice(0, 23) + "…" : n.title}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
        {graph.nodes.length === 0 && <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-muted">Noch keine Seiten. Lege welche an und verlinke sie mit [[ im Text.</p>}
        {graph.nodes.length > 0 && linked === 0 && (
          <p className="pointer-events-none absolute inset-x-0 bottom-3 px-6 text-center text-xs text-muted">Noch keine Verbindungen: Tippe in einer Seite „[[“ und wähle eine andere Seite, oder schalte „Tags zeigen“ ein.</p>
        )}
        <div className="absolute right-2 top-2 flex flex-col gap-1 rounded-lg border border-line bg-surface/90 p-0.5 backdrop-blur">
          {[
            [<Plus key="p" size={16} />, "Vergrößern", () => zoomAt({ x: size.w / 2, y: size.h / 2 }, 1.3)],
            [<Minus key="m" size={16} />, "Verkleinern", () => zoomAt({ x: size.w / 2, y: size.h / 2 }, 1 / 1.3)],
            [<Maximize key="f" size={15} />, "Alles zeigen", () => fit()],
          ].map(([icon, label, fn]) => (
            <button key={label as string} type="button" aria-label={label as string} title={label as string} onClick={fn as () => void} className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-surface2 hover:text-text">
              {icon as React.ReactNode}
            </button>
          ))}
        </div>
        <ul className="pointer-events-none absolute bottom-2 left-2 flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-surface/80 px-2.5 py-1.5 text-[11px] text-muted backdrop-blur">
          {kinds.map((k) => (
            <li key={k} className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: COLOR[k] }} /> {NAME[k]}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
