"use client";

import { flushSync } from "react-dom";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { add, angN, angOf, dist, keyPoints, mirror as mirrorEnt, polar, rotate as rotateEnt, sub, translate } from "@/lib/draw/geom";
import { cachedPrims, boxSelect, hitTest, lassoSelect } from "@/lib/draw/ops";
import { applyMove, attachments, partOf, pointName, type Attach } from "@/lib/draw/part";
import { primPath } from "@/lib/draw/export";
import { fastLabelPoint, fromPaper, frameLines, hatchLabelGrips, titleFields, type TitleField, sheetSize, sheetXf, toPaper, type Prim, type Xf } from "@/lib/draw/render";
import { SNAP_LABEL, anchorPoints, snap, type SnapResult, type SnapSettings } from "@/lib/draw/snap";
import { composePage, isGeo, layerOf, layerShown, rootOf, scaleTextOf, shareSheet, type DrawingDoc, type Ent, type P, type SheetDoc } from "@/lib/draw/types";
import { fieldBox, fieldLayout, type FieldItem } from "@/lib/draw/field";
import { watchAttachmentUrl } from "@/lib/attachments";
import { fastFrom, fastOneClick, makeDim, surfFrom, NEEDS_SEL, nextPos, rowDims, useDraw, useDrawCanvas, type DrawState, type ToolState } from "@/components/draw/store";

const ACC = "var(--color-accent)";

const PrimPaths = memo(function PrimPaths({ prims, color, minW }: { prims: Prim[]; color: string; minW: number }) {
  return (
    <>
      {prims.map((p, i) =>
        p.fill ? (
          <path key={i} d={primPath(p)} fill={color} stroke={color} strokeWidth={Math.max(p.w, minW * 0.5)} />
        ) : (
          <path key={i} d={primPath(p)} fill="none" stroke={color} strokeWidth={Math.max(p.w, minW)} strokeDasharray={p.dash?.join(" ")} />
        ),
      )}
    </>
  );
});

const EntView = memo(function EntView({ e, xf, doc, color, minW }: { e: Ent; xf: Xf; doc: DrawingDoc; color: string; minW: number }) {
  const all = cachedPrims(e, xf, doc);
  // Teile auf ausgeblendeten Ebenen weglassen (Hinweise, Furnier, Kanten einer Schraffur)
  const main = doc.layers[layerOf(e)]?.visible !== false;
  const prims = all.some((q) => q.role) || !main ? all.filter((q) => (q.role ? doc.layers[q.role]?.visible !== false : main)) : all;
  return (
    <g data-ent={e.id}>
      <PrimPaths prims={prims} color={e.t === "xline" || (isGeo(e) && e.lt === "hilfs") ? (color === "#111" ? "#3b82f6" : color) : color} minW={minW} />
    </g>
  );
});

const Scene = memo(function Scene({ doc, sel, hover, minW, hidden, scaleTxt, dx = 0, dy = 0 }: { doc: DrawingDoc; sel: string[]; hover: string | null; minW: number; hidden: Set<string>; scaleTxt?: string; dx?: number; dy?: number }) {
  const xf = sheetXf(doc.sheet);
  const frame = useMemo(() => frameLines(doc.sheet, "", scaleTxt), [doc.sheet, scaleTxt]);
  const selSet = new Set(sel);
  return (
    <>
      <PrimPaths prims={frame} color="#111" minW={minW} />
      <g transform={dx || dy ? `translate(${dx} ${dy})` : undefined}>
        {doc.ents.map((e) => {
          if (!layerShown(doc, e) || hidden.has(e.id)) return null;
          const c = selSet.has(e.id) ? ACC : hover === e.id ? "#7c3aed99" : "#111";
          return <EntView key={e.id} e={e} xf={xf} doc={doc} color={c} minW={selSet.has(e.id) ? minW * 1.6 : minW} />;
        })}
      </g>
    </>
  );
});

/** andere Zeichnungen auf demselben Blatt: nur zum Ansehen, blass */
const Others = memo(function Others({ docs, minW, full }: { docs: DrawingDoc[]; minW: number; full: boolean }) {
  return (
    <g opacity={full ? 1 : 0.38} pointerEvents="none" data-testid="other-drawings">
      {docs.map((d, i) => {
        const xf = sheetXf(d.sheet);
        return (
          <g key={i}>
            {d.ents.map((e) => (layerShown(d, e) ? <EntView key={e.id} e={e} xf={xf} doc={d} color="#111" minW={minW} /> : null))}
          </g>
        );
      })}
    </g>
  );
});

const NO_SEL: string[] = [];
const NO_HIDDEN = new Set<string>();

/** Foto auf einem Aufgabenblatt */
function FieldImage({ id, w, h }: { id: string; w: number; h: number }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => watchAttachmentUrl(id, setUrl), [id]);
  return url ? <image href={url} x={6} y={6} width={w - 12} height={h - 12} preserveAspectRatio="xMidYMid meet" /> : null;
}

/** Die anderen Blätter auf dem Feld: nur zum Ansehen. Das Blatt, auf dem gezeichnet wird, steht bei (0, 0). */
const FieldSheets = memo(function FieldSheets({ items, act, docs, minW, z }: { items: FieldItem[]; act: FieldItem | undefined; docs: Map<number, DrawingDoc>; minW: number; z: number }) {
  return (
    <g data-testid="field-sheets" pointerEvents="none">
      {items.map((it) => {
        const mine = it === act;
        const d = it.kind === "sheet" ? docs.get(it.idx!) : undefined;
        return (
          <g key={it.key} data-field={it.kind} transform={`translate(${it.x - (act?.x ?? 0)} ${it.y - (act?.y ?? 0)})`}>
            <text x={0} y={-6 / z} fontSize={11 / z} fill={mine ? "var(--color-accent)" : "#8b93a3"} fontWeight={mine ? 600 : 400} style={{ fontFamily: "system-ui, sans-serif" }}>
              {it.label}
            </text>
            {!mine && (
              <>
                <rect x={0} y={0} width={it.w} height={it.h} fill="#fff" style={{ filter: "drop-shadow(0 1px 3px rgba(0,0,0,.18))" }} />
                {it.kind === "sheet" && d && (
                  <>
                    <Scene doc={d} sel={NO_SEL} hover={null} minW={minW} hidden={NO_HIDDEN} scaleTxt={d.scaleTxt} />
                    {d.with && d.with.length > 0 && <Others docs={d.with as DrawingDoc[]} minW={minW} full />}
                  </>
                )}
                {it.kind === "note" && (
                  <foreignObject x={14} y={16} width={it.w - 28} height={it.h - 32}>
                    <div style={{ font: "6.4px/1.5 system-ui, sans-serif", color: "#111", whiteSpace: "pre-wrap", overflow: "hidden", height: "100%", wordBreak: "break-word" }}>{it.text}</div>
                  </foreignObject>
                )}
                {it.kind === "image" && <FieldImage id={it.img!} w={it.w} h={it.h} />}
              </>
            )}
          </g>
        );
      })}
    </g>
  );
});

/** Auswahl besteht genau aus den gerade duplizierten Objekten */
const soloNow = (s: { sel: string[]; solo: string[] }) => s.solo.length > 0 && s.sel.length === s.solo.length && s.sel.every((id) => s.solo.includes(id));

const layerOfSafe = (e: Ent) => layerOf(e);

type Grip = { id: string; key: string; p: P };

function grips(doc: DrawingDoc, sel: string[]): Grip[] {
  if (sel.length > 25) return [];
  const out: Grip[] = [];
  for (const e of doc.ents) {
    if (!sel.includes(e.id)) continue;
    switch (e.t) {
      case "line":
        out.push({ id: e.id, key: "a", p: e.a }, { id: e.id, key: "b", p: e.b });
        break;
      case "poly":
        e.pts.forEach((p, i) => out.push({ id: e.id, key: String(i), p }));
        break;
      case "circle":
        out.push({ id: e.id, key: "c", p: e.c }, { id: e.id, key: "r", p: polar(e.c, e.r, 0) });
        break;
      case "arc":
        out.push({ id: e.id, key: "c", p: e.c }, { id: e.id, key: "s", p: polar(e.c, e.r, e.a0) }, { id: e.id, key: "e", p: polar(e.c, e.r, e.a1) });
        break;
      case "text":
        out.push({ id: e.id, key: "p", p: e.p });
        break;
      case "dim":
        if (e.k !== "d" && e.k !== "r" && e.k !== "ang") out.push({ id: e.id, key: "a", p: e.a }, { id: e.id, key: "b", p: e.b });
        out.push({ id: e.id, key: "o", p: e.o });
        break;
      case "sect":
        out.push({ id: e.id, key: "a", p: e.a }, { id: e.id, key: "b", p: e.b });
        break;
      case "xline":
        out.push({ id: e.id, key: "p", p: e.p });
        break;
      case "leader":
        out.push({ id: e.id, key: "a", p: e.a }, { id: e.id, key: "b", p: e.b });
        break;
      case "bom":
        out.push({ id: e.id, key: "p", p: e.p });
        break;
      case "hatch":
        for (const g of hatchLabelGrips(e, doc.sheet)) out.push({ id: e.id, key: g.key, p: g.p });
        break;
      case "pos":
        out.push({ id: e.id, key: "a", p: e.a }, { id: e.id, key: "b", p: e.b });
        break;
      case "fast": {
        out.push({ id: e.id, key: "a", p: e.a });
        if (e.view !== "bohrung" || (e.n ?? 1) > 1) out.push({ id: e.id, key: "b", p: e.b });
        out.push({ id: e.id, key: "lp", p: fastLabelPoint(e, doc.sheet) });
        break;
      }
      case "grain":
        out.push({ id: e.id, key: "a", p: e.a }, { id: e.id, key: "b", p: e.b });
        break;
      case "surf":
        out.push({ id: e.id, key: "p", p: e.p });
        break;
      case "glue":
        if (e.kind === "teil") out.push({ id: e.id, key: "a", p: e.a }, { id: e.id, key: "b", p: e.b });
        else out.push({ id: e.id, key: "at", p: e.at });
        if (e.s) out.push({ id: e.id, key: "lp", p: e.lp ?? glueLabelPoint(e, doc) });
        break;
      case "hw":
        out.push({ id: e.id, key: "p", p: e.p });
        break;
      case "detail":
        out.push({ id: e.id, key: "c", p: e.c }, { id: e.id, key: "r", p: [e.c[0] + e.r, e.c[1]] });
        break;
    }
  }
  return out;
}

/** Ende der Hinweislinie einer Verklebung (Modell), wie beim Zeichnen ohne eigene Lage */
function glueLabelPoint(e: Extract<Ent, { t: "glue" }>, doc: DrawingDoc): P {
  const s = doc.sheet.scale[0] / doc.sheet.scale[1];
  const c = e.kind === "teil" ? ([(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2] as P) : e.at;
  return [c[0] + 6 / s, c[1] + 7 / s];
}

function applyGrip(e: Ent, key: string, p: P): Ent {
  switch (e.t) {
    case "line":
      return key === "a" ? { ...e, a: p } : { ...e, b: p };
    case "poly": {
      const i = Number(key);
      return { ...e, pts: e.pts.map((q, j) => (j === i ? p : q)) };
    }
    case "circle":
      return key === "c" ? { ...e, c: p } : { ...e, r: Math.max(1e-6, dist(p, e.c)) };
    case "arc":
      if (key === "c") return { ...e, c: p };
      return key === "s" ? { ...e, a0: angN(angOf(sub(p, e.c))) } : { ...e, a1: angN(angOf(sub(p, e.c))) };
    case "text":
      return { ...e, p };
    case "dim":
      return key === "a" ? { ...e, a: p } : key === "b" ? { ...e, b: p } : { ...e, o: p };
    case "sect":
      return key === "a" ? { ...e, a: p } : { ...e, b: p };
    case "xline":
      return { ...e, p };
    case "leader":
      return key === "a" ? { ...e, a: p } : { ...e, b: p };
    case "bom":
      return { ...e, p };
    case "hatch": {
      if (!key.startsWith("lp:") || !e.mat) return e;
      const k = key.slice(3) as "main" | "coat" | "e1" | "e2";
      return { ...e, mat: { ...e.mat, lp: { ...e.mat.lp, [k]: p } } };
    }
    case "pos":
      return key === "a" ? { ...e, a: p } : { ...e, b: p };
    case "fast": {
      if (key === "lp") return { ...e, lp: p };
      if (key === "a") {
        const d: P = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
        return { ...e, a: p, b: [p[0] + d[0], p[1] + d[1]], ...(e.lp ? { lp: [e.lp[0] + p[0] - e.a[0], e.lp[1] + p[1] - e.a[1]] as P } : {}) };
      }
      const dx = p[0] - e.a[0];
      const dy = p[1] - e.a[1];
      const l = Math.hypot(dx, dy);
      const len = e.view === "bohrung" ? (e.sp ?? 32) * Math.max(0, (e.n ?? 1) - 1) : e.L;
      return l < 1e-9 ? e : { ...e, b: [e.a[0] + (dx / l) * len, e.a[1] + (dy / l) * len] };
    }
    case "grain":
      return key === "a" ? { ...e, a: p } : { ...e, b: p };
    case "surf":
      return { ...e, p };
    case "glue":
      if (key === "lp") return { ...e, lp: p };
      if (key === "at") return { ...e, at: p };
      return key === "a" ? { ...e, a: p, at: [(p[0] + e.b[0]) / 2, (p[1] + e.b[1]) / 2] } : { ...e, b: p, at: [(e.a[0] + p[0]) / 2, (e.a[1] + p[1]) / 2] };
    case "hw":
      return { ...e, p };
    case "detail":
      return key === "c" ? { ...e, c: p } : { ...e, r: Math.max(1e-6, dist(p, e.c)) };
    default:
      return e;
  }
}

function preview(s: ToolState, cur: P): Ent[] {
  const o = s.opts;
  const pts = s.pts;
  const lt = o.lt;
  const sel = () => s.doc.ents.filter((e) => s.sel.includes(e.id));
  switch (s.tool) {
    case "line":
      return pts.length ? [{ id: "pv", t: "line", a: pts[0]!, b: cur, lt }] : [];
    case "poly":
      return pts.length ? [{ id: "pv", t: "poly", pts: [...pts, cur], closed: false, lt }] : [];
    case "rect": {
      const c = pts[0];
      if (!c) return [];
      const a: P = o.rectCenter ? [2 * c[0] - cur[0], 2 * c[1] - cur[1]] : c;
      return [{ id: "pv", t: "poly", pts: [a, [cur[0], a[1]], cur, [a[0], cur[1]]], closed: true, lt }];
    }
    case "circle":
      return pts.length ? [{ id: "pv", t: "circle", c: pts[0]!, r: Math.max(1e-6, dist(cur, pts[0]!)), lt }] : [];
    case "arc":
      if (pts.length === 1) return [{ id: "pv", t: "line", a: pts[0]!, b: cur, lt: "hilfs" }];
      if (pts.length === 2) {
        const c = pts[0]!;
        let a0 = angOf(sub(pts[1]!, c));
        let a1 = angOf(sub(cur, c));
        if (o.arcFlip) [a0, a1] = [a1, a0];
        return [{ id: "pv", t: "arc", c, r: dist(pts[1]!, c), a0, a1, lt }];
      }
      return [];
    case "leader":
      return pts.length ? [{ id: "pv", t: "leader", a: pts[0]!, b: cur, s: "Hinweis", end: o.leaderEnd }] : [];
    case "measure":
      return pts.length ? [{ id: "pv", t: "line", a: pts[0]!, b: cur, lt: "hilfs" }] : [];
    case "dim":
      if (pts.length === 1 && s.chain) return [{ id: "pv", t: "dim", k: s.chain.k, a: pts[0]!, b: cur, o: s.chain.o }];
      if (pts.length === 1) return [{ id: "pv", t: "line", a: pts[0]!, b: cur, lt: "hilfs" }];
      if (pts.length === 2) {
        const d = makeDim(s, cur);
        return d ? [{ ...d, id: "pv" }] : [];
      }
      return [];
    case "dimd":
    case "dimr":
    case "dima": {
      const d = makeDim(s, cur);
      return d ? [{ ...d, id: "pv" }] : [];
    }
    case "move":
    case "copy":
      return s.phase === "run" && pts.length ? sel().map((e) => ({ ...translate(e, sub(cur, pts[0]!)), id: "pv" + e.id })) : [];
    case "rotate":
      return s.phase === "run" && pts.length && dist(cur, pts[0]!) > 1e-9 ? sel().map((e) => ({ ...rotateEnt(e, pts[0]!, angOf(sub(cur, pts[0]!))), id: "pv" + e.id })) : [];
    case "mirror":
      return s.phase === "run" && pts.length && dist(cur, pts[0]!) > 1e-9
        ? [{ id: "pvaxis", t: "line", a: pts[0]!, b: cur, lt: "mittel" }, ...sel().map((e) => ({ ...mirrorEnt(e, pts[0]!, cur), id: "pv" + e.id }))]
        : [];
    case "sect":
      if (pts.length === 1) return [{ id: "pv", t: "line", a: pts[0]!, b: cur, lt: "mittel" }];
      if (pts.length === 2) {
        const [a, b] = pts as [P, P];
        const side = (b[0] - a[0]) * (cur[1] - a[1]) - (b[1] - a[1]) * (cur[0] - a[0]) >= 0 ? 1 : -1;
        return [{ id: "pv", t: "sect", a, b, lab: "?", side }];
      }
      return [];
    case "pos":
      return pts.length ? [{ id: "pv", t: "pos", a: pts[0]!, b: cur, n: nextPos(s.doc) }] : [];
    case "fast": {
      if (!pts.length) {
        const e0 = fastOneClick(s) ? fastFrom(s, cur, null) : null;
        return e0 ? [{ ...e0, id: "pv" }] : [];
      }
      const e = fastFrom(s, pts[0]!, cur);
      return e ? [{ ...e, id: "pv" }] : [];
    }
    case "grain":
      return pts.length && dist(cur, pts[0]!) > 1e-6 ? [{ id: "pv", t: "grain", a: pts[0]!, b: cur, face: o.grainFace, style: o.grainStyle }] : [];
    case "surf": {
      if (!pts.length) return [];
      const e = surfFrom(s, pts[0]!, cur);
      return e ? [{ ...e, id: "pv" }] : [];
    }
    case "glue":
      return o.glueKind === "teil" && pts.length ? [{ id: "pv", t: "glue", kind: "teil", a: pts[0]!, b: cur, at: cur }] : [];
    case "hw":
      return [{ id: "pv", t: "hw", kind: o.hwKind, p: cur, ang: 0, s: "" }];
    case "detail": {
      if (!pts.length) return [];
      const r = pts.length === 1 ? dist(cur, pts[0]!) : dist(pts[1]!, pts[0]!);
      const out: Ent[] = [{ id: "pv", t: "detail", c: pts[0]!, r, lab: "" }];
      if (pts.length === 2) out.push({ id: "pv2", t: "circle", c: cur, r: r * o.detailK, lt: "hilfs" });
      return out;
    }
    case "dimrow":
      if (s.place) return rowDims(s, pts, cur).map((e, i) => ({ ...e, id: "pv" + i }));
      return pts.length ? [{ id: "pv", t: "poly", pts: [...pts, cur], closed: false, lt: "hilfs" }] : [];
    case "xline": {
      const ang = o.xmode === "h" ? 0 : o.xmode === "v" ? Math.PI / 2 : o.xmode === "45" ? Math.PI / 4 : (3 * Math.PI) / 4;
      return [{ id: "pv", t: "xline", p: cur, ang }];
    }
    default:
      return [];
  }
}

/** Linienzug durch die Punkte, mit den Mitten als Stützpunkten geglättet (fließender Strich wie beim Freihandstift) */
function smoothPath(pts: number[]): string {
  const n = pts.length / 2;
  if (n < 2) return pts.length >= 2 ? `M${pts[0]} ${pts[1]}` : "";
  const f = (v: number) => Math.round(v * 10) / 10;
  let d = `M${f(pts[0]!)} ${f(pts[1]!)}`;
  for (let i = 1; i < n - 1; i++) {
    const x = pts[2 * i]!;
    const y = pts[2 * i + 1]!;
    d += `Q${f(x)} ${f(y)} ${f((x + pts[2 * i + 2]!) / 2)} ${f((y + pts[2 * i + 3]!) / 2)}`;
  }
  d += `L${f(pts[2 * n - 2]!)} ${f(pts[2 * n - 1]!)}`;
  return d;
}

const HOVER_TOOLS = new Set(["trim", "erase", "extend", "cmark", "dimd", "dimr", "dima", "offset", "fillet", "chamfer", "select", "text"]);
const hoverFilter = (tool: string, picks: number) => (e: Ent) => {
  switch (tool) {
    case "trim":
      return isGeo(e);
    case "extend":
      return e.t === "line";
    case "cmark":
    case "dimd":
    case "dimr":
      return picks === 0 && (e.t === "circle" || e.t === "arc");
    case "dima":
      return picks < 2 && (e.t === "line" || e.t === "poly");
    case "offset":
      return picks === 0 && (e.t === "line" || e.t === "poly" || e.t === "circle" || e.t === "arc");
    case "fillet":
    case "chamfer":
      return e.t === "line" || e.t === "poly";
    case "text":
      return e.t === "text";
    default:
      return true;
  }
};

type Press = {
  id: number;
  type: string;
  sx: number;
  sy: number;
  moved: boolean;
  mode: "tool" | "box" | "grip" | "drag" | "pan" | "tap" | "dmove";
  ids?: Set<string>;
  att?: Attach;
  grip?: Grip;
  hitId?: string;
  base?: P;
  view0?: { x: number; y: number };
  additive?: boolean;
  lasso?: number[];
  /** Knopf „Verschieben“: Ziehen irgendwo verschiebt die Auswahl ohne Basispunkt */
  grab?: boolean;
  /** letzte Zeigerposition, wird höchstens einmal pro Bild verrechnet */
  next?: [number, number, string];
  raf?: number;
};

export function Canvas({ onEditText, viewOnly }: { onEditText: (id: string) => void; viewOnly?: boolean }) {
  const st = useDrawCanvas();
  const { doc, view, tool, sel, snap: snapSet, grid } = st;
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [cur, setCur] = useState<{ snap: SnapResult; sx: number; sy: number; type: string } | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [boxSel, setBoxSel] = useState<{ x0: number; y0: number; x1: number; y1: number; lasso?: number[] } | null>(null);
  const beh = useDraw((s) => s.beh);
  const s0 = { beh };
  const boxTouch = (b: { x0: number; x1: number }) => (beh.box === "touch" ? true : beh.box === "inside" ? false : b.x1 < b.x0);
  const [live, setLive] = useState<{ ents: Ent[]; hide: Set<string> } | null>(null);
  const liveNow = useRef<Ent[] | null>(null);
  const [touchActive, setTouchActive] = useState(false);
  /** laufendes Verschieben der ganzen Zeichnung (Blatt-mm) */
  const [dOff, setDOff] = useState<{ x: number; y: number } | null>(null);
  const [tbEdit, setTbEdit] = useState<TitleField | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number; type: string }>());
  const press = useRef<Press | null>(null);
  const pinch = useRef<{ d0: number; z0: number; mx: number; my: number; x0: number; y0: number } | null>(null);
  const space = useRef(false);
  const fitted = useRef(false);
  const lastTap = useRef<{ t: number; id: string } | null>(null);

  const xf = useMemo(() => sheetXf(doc.sheet), [doc.sheet]);
  const [W, H] = sheetSize(doc.sheet);
  const gridMm = grid > 0 ? grid : Math.max(0.1, 5 / xf.s);

  const lastFit = useRef<{ z: number; x: number; y: number } | null>(null);
  const fit = useCallback(() => {
    const el = box.current;
    if (!el) return;
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    if (!cw || !ch) return;
    const m = cw < 600 ? 12 : 32;
    // aktuelle Blattgröße aus dem Store, nicht aus dem letzten Render (Format kann gerade gewechselt sein)
    const [w, h] = sheetSize(useDraw.getState().doc.sheet);
    const z = Math.min((cw - 2 * m) / w, (ch - 2 * m) / h);
    const v = { z, x: (cw - w * z) / 2, y: (ch - h * z) / 2 };
    lastFit.current = v;
    useDraw.getState().set({ view: v });
  }, []);
  const sized = useRef(`${W}x${H}`);
  useEffect(() => {
    if (sized.current === `${W}x${H}`) return;
    sized.current = `${W}x${H}`;
    fit();
  }, [W, H, fit]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    let prev = { w: el.clientWidth, h: el.clientHeight };
    const ro = new ResizeObserver(() => {
      const cur = { w: el.clientWidth, h: el.clientHeight };
      setSize(cur);
      if (!fitted.current && cur.w > 0) {
        fitted.current = true;
        fit();
      } else if (cur.w > 0 && cur.h > 0 && (cur.w !== prev.w || cur.h !== prev.h)) {
        // Größe geändert (Drehen, Vollbild, Leiste ein/aus): unverändert eingepasst → neu einpassen, sonst Mitte halten
        const v = useDraw.getState().view;
        const lf = lastFit.current;
        if (lf && Math.abs(v.z - lf.z) < 1e-9 && Math.abs(v.x - lf.x) < 0.5 && Math.abs(v.y - lf.y) < 0.5) fit();
        else useDraw.getState().set({ view: { ...v, x: v.x + (cur.w - prev.w) / 2, y: v.y + (cur.h - prev.h) / 2 } });
      }
      prev = cur;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit]);

  useEffect(() => {
    const onFit = () => fit();
    window.addEventListener("nodra-draw-fit", onFit);
    return () => window.removeEventListener("nodra-draw-fit", onFit);
  }, [fit]);

  // Alle Blätter auf dem Feld in die Ansicht holen
  useEffect(() => {
    const onFitField = () => {
      const el = box.current;
      const fd = fieldRef.current;
      if (!el || !fd || !fd.act || !el.clientWidth) return;
      const [x0, y0, x1, y1] = fieldBox(fd.items);
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      const m = cw < 600 ? 12 : 32;
      const bw = x1 - x0;
      const bh = y1 - y0;
      const z = Math.min((cw - 2 * m) / bw, (ch - 2 * m) / bh);
      useDraw.getState().set({ view: { z, x: (cw - bw * z) / 2 - (x0 - fd.act.x) * z, y: (ch - bh * z) / 2 - (y0 - fd.act.y) * z } });
    };
    window.addEventListener("nodra-draw-fit-field", onFitField);
    return () => window.removeEventListener("nodra-draw-fit-field", onFitField);
  }, []);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.code === "Space" && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) space.current = true;
    };
    const ku = (e: KeyboardEvent) => {
      if (e.code === "Space") space.current = false;
    };
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    return () => {
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
    };
  }, []);

  const toModel = (sx: number, sy: number): P => fromPaper(xf, [(sx - view.x) / view.z, (sy - view.y) / view.z]);
  const toScreen = (p: P): P => {
    const q = toPaper(xf, p);
    return [view.x + q[0] * view.z, view.y + q[1] * view.z];
  };
  const tolPx = (type: string) => (type === "touch" ? 22 : type === "pen" ? 12 : 9);
  const tolModel = (type: string) => tolPx(type) / (view.z * xf.s);
  const RAD = { s: 0.6, m: 1, l: 1.5 } as const;
  const snapPx = (type: string) => (type === "touch" ? 13 : type === "pen" ? 8 : 7) * RAD[useDraw.getState().snap.radius];
  const alignPx = (type: string) => (type === "touch" ? 8 : 5) * RAD[useDraw.getState().snap.radius];

  const local = (e: React.PointerEvent | PointerEvent | WheelEvent): [number, number] => {
    const r = box.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  const fromPoint = (s: DrawState): P | null => {
    if (s.tool === "rotate" || s.tool === "mirror" || s.tool === "move" || s.tool === "copy") return s.phase === "run" ? (s.pts[0] ?? null) : null;
    if (s.tool === "dim" && s.pts.length === 2) return null;
    if (s.tool === "arc" && s.pts.length >= 1) return s.pts[0]!;
    if (s.tool === "circle" && s.pts.length) return s.pts[0]!;
    return s.pts[s.pts.length - 1] ?? null;
  };

  const doSnap = (sx: number, sy: number, type: string, exclude?: Set<string>): SnapResult => {
    const s = useDraw.getState();
    const raw = toModel(sx, sy);
    const usesObj = s.tool !== "select" || press.current?.mode === "grip" || press.current?.mode === "drag";
    if (!usesObj) return { p: raw, kind: "free", guides: [] };
    const sheetPick = ["trim", "erase", "extend", "cmark", "hatch", "mat", "vlabel", "dimpart"].includes(s.tool) || (["dimd", "dimr"].includes(s.tool) && !s.picks.length) || (s.tool === "dima" && s.picks.length < 2) || (["offset", "fillet", "chamfer"].includes(s.tool));
    if (sheetPick || (NEEDS_SEL.includes(s.tool) && s.phase === "pick")) return { p: raw, kind: "free", guides: [] };
    const dir = ["line", "poly", "move", "copy", "mirror", "sect", "rotate", "leader", "measure"].includes(s.tool) || (s.tool === "dim" && s.pts.length === 1 && !s.chain);
    const k = view.z * xf.s;
    const settings = alt.current ? { ...s.snap, on: false } : s.snap;
    const from = press.current?.mode === "grip" ? null : fromPoint(s);
    const r = snap(s.doc, raw, snapPx(type) / k, settings, { from, grid: gridMm, exclude, dir, acq: from ? [...acq.current, from] : acq.current, alignTol: alignPx(type) / k });
    dwell(r);
    return r;
  };

  const acq = useRef<P[]>([]);
  const alt = useRef(false);
  const dwellRef = useRef<{ p: P; timer: ReturnType<typeof setTimeout> } | null>(null);
  const [, bump] = useState(0);
  const POINT_KINDS = new Set(["end", "mid", "cen", "int", "quad"]);
  const dwell = (r: SnapResult) => {
    const cur0 = dwellRef.current;
    if (!POINT_KINDS.has(r.kind) || !useDraw.getState().snap.track) {
      if (cur0) {
        clearTimeout(cur0.timer);
        dwellRef.current = null;
      }
      return;
    }
    if (cur0 && dist(cur0.p, r.p) < 1e-9) return;
    if (cur0) clearTimeout(cur0.timer);
    const p = r.p;
    dwellRef.current = {
      p,
      timer: setTimeout(() => {
        const b = useDraw.getState().beh;
        // nochmal auf einem gemerkten Punkt verweilen entfernt ihn
        if (acq.current.some((q) => dist(q, p) < 1e-9)) acq.current = acq.current.filter((q) => dist(q, p) >= 1e-9);
        else acq.current = [...acq.current, p].slice(-Math.max(1, b.trackMax));
        bump((x) => x + 1);
      }, useDraw.getState().beh.trackMs),
    };
  };
  useEffect(() => {
    acq.current = [];
    bump((x) => x + 1);
  }, [tool]);
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.key === "Alt") alt.current = true;
      if (e.key === "Escape" && acq.current.length) {
        acq.current = [];
        bump((x) => x + 1);
      }
    };
    const ku = (e: KeyboardEvent) => {
      if (e.key === "Alt") alt.current = false;
    };
    const blur = () => (alt.current = false);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("blur", blur);
    };
  }, []);

  const updateHover = (sx: number, sy: number, type: string) => {
    const s = useDraw.getState();
    if (!HOVER_TOOLS.has(s.tool) || (s.tool === "select" && type !== "mouse")) {
      if (hover) setHover(null);
      return;
    }
    const e = hitTest(s.doc, toModel(sx, sy), tolModel(type), hoverFilter(s.tool, s.picks.length));
    const id = e?.id ?? null;
    if (id !== hover) setHover(id);
  };

  const lastPen = useRef(0);
  const palm = (e: React.PointerEvent) => {
    if (e.pointerType === "pen") lastPen.current = Date.now();
    return e.pointerType === "touch" && ([...pointers.current.values()].some((q) => q.type === "pen") || Date.now() - lastPen.current < 700);
  };

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = box.current;
    if (!el || palm(e)) return;
    el.setPointerCapture(e.pointerId);
    const [sx, sy] = local(e);
    pointers.current.set(e.pointerId, { x: sx, y: sy, type: e.pointerType });
    if (e.pointerType === "touch") setTouchActive(true);
    const pts = [...pointers.current.values()].filter((p) => p.type === "touch");
    if (pts.length >= 2) {
      press.current = null;
      setLive(null);
      setBoxSel(null);
      const a = pts[0]!;
      const b = pts[1]!;
      pinch.current = { d0: Math.hypot(a.x - b.x, a.y - b.y), z0: view.z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, x0: view.x, y0: view.y };
      setCur(null);
      return;
    }
    if (viewOnly) {
      // nur ansehen: ein Finger verschiebt, zwei zoomen; nichts wird getroffen, markiert oder gezeichnet
      e.preventDefault();
      press.current = { id: e.pointerId, type: e.pointerType, sx, sy, moved: false, mode: "pan", view0: { x: view.x, y: view.y } };
      return;
    }
    if (e.button === 1 || (e.button === 0 && space.current) || e.button === 2) {
      press.current = { id: e.pointerId, type: e.pointerType, sx, sy, moved: false, mode: "pan", view0: { x: view.x, y: view.y } };
      return;
    }
    if (e.button !== 0) return;
    e.preventDefault();
    // Feld: ein Tipp auf ein anderes Blatt macht es zum aktiven Blatt, ein Tipp auf ein Aufgabenblatt öffnet die Aufgabe
    const fd = fieldRef.current;
    if (fd && fd.act && fd.items.length > 1) {
      const fx = (sx - view.x) / view.z + fd.act.x;
      const fy = (sy - view.y) / view.z + fd.act.y;
      const ac = fd.act;
      if (!(fx >= ac.x && fx <= ac.x + ac.w && fy >= ac.y && fy <= ac.y + ac.h)) {
        const it = fd.items.find((q) => fx >= q.x && fx <= q.x + q.w && fy >= q.y && fy <= q.y + q.h);
        if (it) {
          if (it.kind === "sheet") {
            // Blatt wechseln und den Tipp oder Strich gleich dort ausführen (mit der neuen Ansicht)
            flushSync(() => useDraw.getState().switchSheet(it.idx!, [it.x - ac.x, it.y - ac.y]));
            setCur(null);
            onDownRef.current?.(e);
            return;
          }
          window.dispatchEvent(new Event("nodra-draw-task"));
          setCur(null);
          return;
        }
      }
    }
    const s = useDraw.getState();
    if (s.moveDraw) {
      press.current = { id: e.pointerId, type: e.pointerType, sx, sy, moved: false, mode: "dmove" };
      setCur(null);
      return;
    }
    const p: Press = { id: e.pointerId, type: e.pointerType, sx, sy, moved: false, mode: "tool", additive: e.shiftKey || e.ctrlKey || e.metaKey || s.multi };
    if (s.tool === "select") {
      const tolS = tolPx(e.pointerType);
      const g = grips(s.doc, s.sel).find((gr) => {
        const q = toScreen(gr.p);
        return Math.hypot(q[0] - sx, q[1] - sy) <= tolS;
      });
      if (g) {
        p.mode = "grip";
        p.grip = g;
      } else if (s.grab && s.sel.length) {
        // Verschieben-Knopf: überall anfassen, die Auswahl geht mit dem Zeiger
        const hit = hitTest(s.doc, toModel(sx, sy), tolModel(e.pointerType));
        p.hitId = hit?.id;
        const ids = new Set(s.sel);
        if (s.beh.joined && !soloNow(s)) for (const id of s.sel) if (isGeo(s.doc.ents.find((x) => x.id === id)!)) for (const x of partOf(s.doc, id)) ids.add(x);
        p.mode = "drag";
        p.grab = true;
        p.ids = ids;
        p.base = toModel(sx, sy);
      } else {
        const hit = hitTest(s.doc, toModel(sx, sy), tolModel(e.pointerType));
        p.hitId = hit?.id;
        p.mode = hit && s.sel.includes(hit.id) ? "drag" : "tap";
        if (p.mode === "drag" && hit) {
          // Ziehen an einer Kante: ganzes Teil mit allem, was daran hängt
          const ids = new Set(s.sel);
          if (s.beh.joined && !soloNow(s)) for (const id of s.sel) if (isGeo(s.doc.ents.find((x) => x.id === id)!)) for (const x of partOf(s.doc, id)) ids.add(x);
          p.ids = ids;
          const raw = toModel(sx, sy);
          const t = tolModel(e.pointerType);
          let base = raw;
          let bd = t;
          for (const kp of keyPoints(hit)) {
            const d = dist(kp, raw);
            if (d <= bd) {
              bd = d;
              base = kp;
            }
          }
          p.base = base;
        }
      }
    }
    press.current = p;
    if (e.pointerType !== "mouse") {
      const sn = doSnap(sx, sy, e.pointerType, p.mode === "grip" && p.grip ? new Set([p.grip.id]) : undefined);
      setCur({ snap: sn, sx, sy, type: e.pointerType });
      useDraw.getState().set({ cursor: sn.p });
      updateHover(sx, sy, e.pointerType);
    }
  };

  const runDrag = (p: Press) => {
    if (!p.next || !p.base) return;
    const [sx, sy, type] = p.next;
    p.next = undefined;
    const s = useDraw.getState();
    const ids = p.ids ?? new Set(s.sel);
    // frisch duplizierte Kopie: bringt ihre Anhänge selbst mit, nichts vom Original (das darunter liegt) mitnehmen
    p.att ??= soloNow(s) ? { full: new Set<string>(), stretch: new Map() } : attachments(s.doc, ids, s.doc.sheet.scale[0] / s.doc.sheet.scale[1]);
    // beim Greifen geht die Auswahl genau um den Weg des Zeigers, ohne an Punkte zu springen
    const sn = p.grab ? null : doSnap(sx, sy, type, new Set([...ids, ...p.att.full]));
    const d = sub(sn ? sn.p : toModel(sx, sy), p.base);
    const ents = applyMove(s.doc, ids, p.att, d);
    liveNow.current = ents;
    setLive({ ents, hide: new Set(ents.map((x) => x.id)) });
    if (sn) setCur({ snap: sn, sx, sy, type });
  };

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (palm(e) && !pointers.current.has(e.pointerId)) return;
    const [sx, sy] = local(e);
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: sx, y: sy, type: e.pointerType });
    const pc = pinch.current;
    if (pc) {
      const pts = [...pointers.current.values()].filter((p) => p.type === "touch");
      if (pts.length >= 2) {
        const a = pts[0]!;
      const b = pts[1]!;
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const z = Math.min(80, Math.max(0.08, (pc.z0 * d) / Math.max(1, pc.d0)));
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        useDraw.getState().set({ view: { z, x: mx - ((pc.mx - pc.x0) * z) / pc.z0, y: my - ((pc.my - pc.y0) * z) / pc.z0 } });
      }
      return;
    }
    const p = press.current;
    if (p && p.id === e.pointerId) {
      const moved = Math.hypot(sx - p.sx, sy - p.sy) > (p.type === "touch" ? 10 : 5);
      if (moved) p.moved = true;
      if (p.mode === "pan" && p.view0) {
        useDraw.getState().set({ view: { ...view, x: p.view0.x + sx - p.sx, y: p.view0.y + sy - p.sy } });
        return;
      }
      if (p.mode === "dmove") {
        if (p.moved) setDOff({ x: (sx - p.sx) / view.z, y: (sy - p.sy) / view.z });
        return;
      }
      if (p.mode === "tap" && p.moved) p.mode = "box";
      if (p.mode === "box") {
        if (useDraw.getState().beh.shape === "lasso") {
          // wie Freihandzeichnen: alle Zwischenpunkte des Fingers/Stifts mitnehmen, dicht und fließend
          const pts = (p.lasso ??= [p.sx, p.sy]);
          const el = box.current?.getBoundingClientRect();
          const evs = typeof e.nativeEvent.getCoalescedEvents === "function" ? e.nativeEvent.getCoalescedEvents() : [];
          const list = evs.length && el ? evs.map((c) => [c.clientX - el.left, c.clientY - el.top] as const) : [[sx, sy] as const];
          for (const [qx, qy] of list) if (Math.hypot(qx - pts[pts.length - 2]!, qy - pts[pts.length - 1]!) > 1.5) pts.push(qx, qy);
          setBoxSel({ x0: p.sx, y0: p.sy, x1: sx, y1: sy, lasso: pts.slice() });
        } else setBoxSel({ x0: p.sx, y0: p.sy, x1: sx, y1: sy });
        return;
      }
      if (p.mode === "grip" && p.grip && p.moved) {
        const s = useDraw.getState();
        const sn = doSnap(sx, sy, e.pointerType, new Set([p.grip.id]));
        const ent = s.doc.ents.find((x) => x.id === p.grip!.id);
        if (ent) setLive({ ents: [applyGrip(ent, p.grip.key, sn.p)], hide: new Set([ent.id]) });
        setCur({ snap: sn, sx, sy, type: e.pointerType });
        return;
      }
      if (p.mode === "drag" && p.moved && p.base) {
        // schwache Geräte: pro Bild nur einmal rechnen, auch wenn mehr Zeigerereignisse kommen
        p.next = [sx, sy, e.pointerType];
        if (!p.raf) p.raf = requestAnimationFrame(() => { p.raf = 0; runDrag(p); });
        return;
      }
    }
    if (viewOnly) return;
    if (e.pointerType === "touch" && !p) return;
    const sn = doSnap(sx, sy, e.pointerType);
    setCur({ snap: sn, sx, sy, type: e.pointerType });
    useDraw.getState().set({ cursor: sn.p });
    updateHover(sx, sy, e.pointerType);
  };

  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const [sx, sy] = local(e);
    pointers.current.delete(e.pointerId);
    if (![...pointers.current.values()].some((p) => p.type === "touch")) setTouchActive(false);
    if (pinch.current) {
      if (![...pointers.current.values()].some((p) => p.type === "touch")) pinch.current = null;
      return;
    }
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    press.current = null;
    const s = useDraw.getState();
    if (p.mode === "pan") return;
    if (p.mode === "dmove") {
      setDOff(null);
      if (p.moved) {
        const o = s.doc.sheet.off ?? [0, 0];
        const r = (v: number) => Math.round(v * 2) / 2;
        s.setDrawOff([r(o[0] + (sx - p.sx) / view.z), r(o[1] - (sy - p.sy) / view.z)]);
      }
      return;
    }
    if (p.mode === "box") {
      setBoxSel(null);
      const bm = s.beh.box;
      let ids: string[];
      if (p.lasso && p.lasso.length >= 6) {
        const poly: number[] = [];
        for (let i = 0; i + 1 < p.lasso.length; i += 2) poly.push(...toPaperS(p.lasso[i]!, p.lasso[i + 1]!));
        ids = lassoSelect(s.doc, poly, bm !== "inside");
      } else {
        const a = toPaperS(p.sx, p.sy);
        const b = toPaperS(sx, sy);
        const r: [number, number, number, number] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
        ids = boxSelect(s.doc, r, bm === "touch" ? true : bm === "inside" ? false : sx < p.sx);
      }
      s.set({ sel: p.additive ? [...new Set([...s.sel, ...ids])] : ids });
      return;
    }
    if (p.mode === "grip" && p.grip) {
      if (p.moved && live) s.update(live.ents);
      setLive(null);
      return;
    }
    if (p.mode === "drag") {
      if (p.raf) {
        cancelAnimationFrame(p.raf);
        p.raf = 0;
        p.next = [sx, sy, e.pointerType];
        runDrag(p);
      }
      const ents = liveNow.current;
      liveNow.current = null;
      if (p.moved && ents) s.update(ents);
      else tapSelect(p, s);
      setLive(null);
      return;
    }
    if (p.mode === "tap") {
      tapSelect(p, s);
      return;
    }
    const sn = doSnap(sx, sy, e.pointerType);
    s.click(sn.p, toModel(sx, sy), tolModel(e.pointerType));
    if (e.pointerType === "touch") {
      setCur(null);
      setHover(null);
    } else updateHover(sx, sy, e.pointerType);
  };

  const tapSelect = (p: Press, s: DrawState & { set: (x: Partial<DrawState>) => void }) => {
    const id = p.hitId;
    const now = Date.now();
    if (id && lastTap.current && lastTap.current.id === id && now - lastTap.current.t < 400) {
      const ent = s.doc.ents.find((x) => x.id === id);
      if (ent?.t === "text") onEditText(id);
      else if (ent && isGeo(ent)) useDraw.getState().selectPart(id);
      lastTap.current = null;
      return;
    }
    lastTap.current = id ? { t: now, id } : null;
    if (!id) {
      // Schriftfeld direkt bearbeiten
      const q = toPaperS(p.sx, p.sy);
      const fld = titleFields(s.doc.sheet).find((f) => q[0] >= f.r[0] && q[0] <= f.r[2] && q[1] >= f.r[1] && q[1] <= f.r[3]);
      if (fld && !p.additive) {
        s.set({ sel: [] });
        if (fld.key === "scale") window.dispatchEvent(new Event("nodra-sheet-dialog"));
        else setTbEdit(fld);
        return;
      }
      return s.set({ sel: p.additive ? s.sel : [] });
    }
    if (p.additive) s.set({ sel: s.sel.includes(id) ? s.sel.filter((x) => x !== id) : [...s.sel, id] });
    else s.set({ sel: [id] });
  };

  const toPaperS = (sx: number, sy: number): P => [(sx - view.x) / view.z, (sy - view.y) / view.z];

  const onCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    if (![...pointers.current.values()].some((p) => p.type === "touch")) {
      pinch.current = null;
      setTouchActive(false);
    }
    press.current = null;
    setBoxSel(null);
    setLive(null);
    setDOff(null);
  };

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const [sx, sy] = local(e);
      const v = useDraw.getState().view;
      const zoomish = e.ctrlKey || e.deltaMode === 1 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 40);
      if (!zoomish) {
        useDraw.getState().set({ view: { ...v, x: v.x - e.deltaX, y: v.y - e.deltaY } });
        return;
      }
      const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      const z = Math.min(80, Math.max(0.08, v.z * k));
      useDraw.getState().set({ view: { z, x: sx - ((sx - v.x) * z) / v.z, y: sy - ((sy - v.y) * z) / v.z } });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const minW = 0.7 / view.z;
  const { others, scaleTxt } = useMemo(() => {
    const cur = st.sheets.map((x, i) => (i === st.active ? ({ ...x, sheet: doc.sheet } as SheetDoc) : x));
    const shared = shareSheet(cur, st.active);
    const rid = st.sheets[st.active] ? rootOf(st.sheets[st.active]!) : "";
    const grp = shared.filter((x) => rootOf(x) === rid);
    return { others: shared.filter((x, i) => i !== st.active && rootOf(x) === rid) as DrawingDoc[], scaleTxt: grp.length > 1 ? scaleTextOf(grp) : undefined };
  }, [st.sheets, st.active, doc.sheet]);
  const fieldOn = st.field && !!st.sheets.length;
  const fieldData = useMemo(() => {
    if (!fieldOn) return null;
    const curSheets = st.sheets.map((x, i) => (i === st.active ? ({ ...x, sheet: doc.sheet } as SheetDoc) : x));
    const rid = curSheets[st.active] ? rootOf(curSheets[st.active]!) : "";
    const items = fieldLayout(curSheets, st.task);
    const act = items.find((it) => it.kind === "sheet" && curSheets[it.idx!]?.id === rid);
    const docs = new Map<number, DrawingDoc>();
    for (const it of items) if (it.kind === "sheet" && it !== act) docs.set(it.idx!, composePage(curSheets, it.idx!));
    return { items, act, docs };
  }, [fieldOn, st.sheets, st.active, doc.sheet, st.task]);
  const fieldRef = useRef(fieldData);
  fieldRef.current = fieldData;
  const onDownRef = useRef<((e: React.PointerEvent<HTMLDivElement>) => void) | null>(null);
  onDownRef.current = onDown;
  const cursorP = cur?.snap.p ?? null;
  const typedCur = st.typed ? typedPoint(st, cursorP) : null;
  const pv = (typedCur ?? cursorP) && tool !== "select" ? preview(st, (typedCur ?? cursorP)!) : [];
  const gl = tool === "select" ? grips(doc, sel) : [];
  const showGrid = snapSet.grid && gridMm * xf.s * view.z >= 6;
  const hiddenSet = live?.hide ?? EMPTY;
  const scr = cursorP ? toScreen(cursorP) : null;
  const marker = cur && cur.snap.kind !== "free" && scr ? cur.snap.kind : null;
  const showLoupe = beh.loupe && touchActive && cur && cur.type === "touch" && (tool !== "select" || press.current?.mode === "grip" || press.current?.mode === "drag");
  const info = cursorP && tool !== "select" ? liveInfo(st, cursorP) : null;

  return (
    <div
      ref={box}
      data-testid="draw-canvas"
      className="relative h-full w-full touch-none select-none overflow-hidden bg-[#e9e9ef] dark:bg-[#0a0a0b]"
      style={{ cursor: viewOnly || space.current ? "grab" : tool === "select" ? "default" : cur && cur.type !== "touch" ? "none" : "crosshair" }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onCancel}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse" && !press.current) {
          setCur(null);
          setHover(null);
        }
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg ref={svg} width={size.w} height={size.h} className="absolute inset-0 block" style={{ strokeLinecap: "round", strokeLinejoin: "round" }}>
        <defs>
          {showGrid && (
            <pattern id="nodra-grid" patternUnits="userSpaceOnUse" width={gridMm * xf.s} height={gridMm * xf.s} x={xf.ox} y={xf.H - xf.oy}>
              <circle cx={0} cy={0} r={Math.min(0.35, 1.1 / view.z)} fill="#9aa3b5" />
            </pattern>
          )}
        </defs>
        <g transform={`translate(${view.x} ${view.y}) scale(${view.z})`}>
          {fieldData && fieldData.items.length > 1 && <FieldSheets items={fieldData.items} act={fieldData.act} docs={fieldData.docs} minW={minW} z={view.z} />}
          <rect x={0} y={0} width={W} height={H} fill="#fff" style={{ filter: "drop-shadow(0 1px 3px rgba(0,0,0,.18))" }} />
          {fieldData && fieldData.items.length > 1 && <rect x={0} y={0} width={W} height={H} fill="none" stroke={ACC} strokeOpacity={0.55} strokeWidth={2 / view.z} pointerEvents="none" data-testid="field-active" />}
          {showGrid && <rect x={xf.ox} y={0} width={W - xf.ox} height={xf.H - xf.oy} fill="url(#nodra-grid)" />}
          <g id="nodra-scene">
            {others.length > 0 && <Others docs={others} minW={minW} full={st.showAll} />}
            <Scene doc={doc} sel={sel} hover={hover} minW={minW} hidden={hiddenSet} scaleTxt={scaleTxt} dx={dOff?.x} dy={dOff?.y} />
            {live?.ents.map((e) => <EntView key={"lv" + e.id} e={e} xf={xf} doc={doc} color={ACC} minW={minW * 1.4} />)}
          </g>
          {pv.map((e) => (
            <EntView key={e.id} e={e} xf={xf} doc={doc} color={ACC} minW={minW * 1.2} />
          ))}
          {st.hl && (
            <g data-testid="highlight" pointerEvents="none">
              {st.hl.segs.map(([a, b], i) => {
                const pa = toPaper(xf, a);
                const pb = toPaper(xf, b);
                return <line key={"hs" + i} x1={pa[0]} y1={pa[1]} x2={pb[0]} y2={pb[1]} stroke="#f59e0b" strokeOpacity={0.75} strokeWidth={6 / view.z} strokeLinecap="round" />;
              })}
              {st.hl.circles?.map((c, i) => {
                const pc = toPaper(xf, c.c);
                return <circle key={"hc" + i} cx={pc[0]} cy={pc[1]} r={c.r * xf.s} fill="none" stroke="#f59e0b" strokeOpacity={0.75} strokeWidth={6 / view.z} />;
              })}
              {st.hl.pts?.map((q, i) => {
                const pq = toPaper(xf, q);
                return <circle key={"hp" + i} cx={pq[0]} cy={pq[1]} r={5 / view.z} fill="#f59e0b" stroke="#fff" strokeWidth={1.5 / view.z} />;
              })}
              {st.hl.ghost && (
                <g data-testid="ghost">
                  {st.hl.ghost.segs.map(([a, b], i) => {
                    const pa = toPaper(xf, a);
                    const pb = toPaper(xf, b);
                    return <line key={"gs" + i} x1={pa[0]} y1={pa[1]} x2={pb[0]} y2={pb[1]} stroke="#16a34a" strokeWidth={2.5 / view.z} strokeDasharray={`${6 / view.z} ${4 / view.z}`} strokeLinecap="round" />;
                  })}
                  {st.hl.ghost.circles?.map((c, i) => {
                    const pc = toPaper(xf, c.c);
                    return <circle key={"gc" + i} cx={pc[0]} cy={pc[1]} r={c.r * xf.s} fill="none" stroke="#16a34a" strokeWidth={2.5 / view.z} strokeDasharray={`${6 / view.z} ${4 / view.z}`} />;
                  })}
                  {st.hl.ghost.pts?.map((q, i) => {
                    const pq = toPaper(xf, q);
                    return <circle key={"gp" + i} cx={pq[0]} cy={pq[1]} r={5 / view.z} fill="#16a34a" stroke="#fff" strokeWidth={1.5 / view.z} />;
                  })}
                </g>
              )}
            </g>
          )}
          {tool !== "select" &&
            acq.current.map((q, i) => {
              const pq = toPaper(xf, q);
              const r = 4 / view.z;
              return (
                <g key={"acq" + i} data-acq="" stroke="#16a34a" strokeWidth={1.4 / view.z}>
                  <line x1={pq[0] - r} y1={pq[1]} x2={pq[0] + r} y2={pq[1]} />
                  <line x1={pq[0]} y1={pq[1] - r} x2={pq[0]} y2={pq[1] + r} />
                </g>
              );
            })}
          {cur?.snap.hints?.map((h, i) => {
            const pa = toPaper(xf, h.a);
            const pb = toPaper(xf, h.b);
            const d = dist(pa, pb);
            const u = d > 1e-9 ? [(pb[0] - pa[0]) / d, (pb[1] - pa[1]) / d] : [0, 0];
            const far = add(pb, [u[0]! * (40 / view.z), u[1]! * (40 / view.z)]);
            return <line key={"h" + i} x1={pa[0]} y1={pa[1]} x2={far[0]} y2={far[1]} stroke="#16a34a" strokeWidth={0.9 / view.z} strokeDasharray={`${5 / view.z} ${3 / view.z}`} />;
          })}
          {cur?.snap.guides.map(([a, b], i) => {
            const pa = toPaper(xf, a);
            const pb = toPaper(xf, b);
            const d = dist(pa, pb);
            const u = d > 1e-9 ? [(pb[0] - pa[0]) / d, (pb[1] - pa[1]) / d] : [0, 0];
            const far = add(pb, [u[0]! * 3000, u[1]! * 3000]);
            return <line key={i} x1={pa[0]} y1={pa[1]} x2={far[0]} y2={far[1]} stroke="#16a34a" strokeWidth={0.8 / view.z} strokeDasharray={`${4 / view.z} ${3 / view.z}`} />;
          })}
        </g>
        {gl.map((g) => {
          const q = toScreen(g.p);
          return <rect key={g.id + g.key} data-grip={g.key} x={q[0] - 5} y={q[1] - 5} width={10} height={10} fill="#fff" stroke={ACC} strokeWidth={1.5} rx={1.5} />;
        })}
        {tool === "select" && sel.length === 1 && <PointNames e={doc.ents.find((x) => x.id === sel[0])} toScreen={toScreen} />}
        {tool === "select" && <MidMarks ents={[...new Set([...(sel.length <= 6 ? sel : []), ...(hover ? [hover] : [])])].map((id) => doc.ents.find((x) => x.id === id)).filter((x): x is Ent => !!x)} toScreen={toScreen} />}
        {st.refP && (() => {
          const q = toScreen(st.refP);
          return (
            <g data-testid="ref-mark" pointerEvents="none">
              <circle cx={q[0]} cy={q[1]} r={9} fill="none" stroke="#16a34a" strokeWidth={2} />
              <circle cx={q[0]} cy={q[1]} r={2.5} fill="#16a34a" />
            </g>
          );
        })()}
        {boxSel?.lasso && (
          <g data-testid="lasso" pointerEvents="none">
            {/* Fläche, die beim Loslassen ausgewählt wird */}
            <path d={smoothPath(boxSel.lasso)} fill={s0.beh.box === "inside" ? "rgba(124,58,237,.10)" : "rgba(22,163,74,.10)"} stroke="none" />
            {/* der Strich selbst wie ein Stift, ohne Rand zurück zum Anfang */}
            <path d={smoothPath(boxSel.lasso)} fill="none" stroke={s0.beh.box === "inside" ? "#7c3aed" : "#16a34a"} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}
        {boxSel && !boxSel.lasso && (
          <rect
            x={Math.min(boxSel.x0, boxSel.x1)}
            y={Math.min(boxSel.y0, boxSel.y1)}
            width={Math.abs(boxSel.x1 - boxSel.x0)}
            height={Math.abs(boxSel.y1 - boxSel.y0)}
            fill={boxTouch(boxSel) ? "rgba(22,163,74,.08)" : "rgba(124,58,237,.08)"}
            stroke={boxTouch(boxSel) ? "#16a34a" : "#7c3aed"}
            strokeDasharray={boxTouch(boxSel) ? "5 3" : undefined}
          />
        )}
        {scr && cur && cur.type !== "touch" && tool !== "select" && (
          <g data-testid="crosshair" stroke="#7c3aed" strokeWidth={1} shapeRendering="crispEdges" pointerEvents="none">
            <line x1={Math.round(scr[0]) - 18} y1={Math.round(scr[1]) + 0.5} x2={Math.round(scr[0]) - 3} y2={Math.round(scr[1]) + 0.5} />
            <line x1={Math.round(scr[0]) + 3} y1={Math.round(scr[1]) + 0.5} x2={Math.round(scr[0]) + 18} y2={Math.round(scr[1]) + 0.5} />
            <line x1={Math.round(scr[0]) + 0.5} y1={Math.round(scr[1]) - 18} x2={Math.round(scr[0]) + 0.5} y2={Math.round(scr[1]) - 3} />
            <line x1={Math.round(scr[0]) + 0.5} y1={Math.round(scr[1]) + 3} x2={Math.round(scr[0]) + 0.5} y2={Math.round(scr[1]) + 18} />
            <rect x={Math.round(scr[0]) - 0.5} y={Math.round(scr[1]) - 0.5} width={2} height={2} fill="#7c3aed" stroke="none" />
          </g>
        )}
        {marker && scr && <SnapMarker kind={marker} x={scr[0]} y={scr[1]} />}
      </svg>
      {tool !== "select" && acq.current.length > 0 && (
        <button
          type="button"
          data-testid="track-badge"
          className="absolute left-2 top-2 inline-flex h-7 items-center gap-1.5 rounded-full border border-[#16a34a]/40 bg-surface/95 px-2.5 text-xs font-medium text-[#16a34a] shadow-sm [@media(pointer:coarse)]:h-9"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            acq.current = [];
            bump((x) => x + 1);
          }}
        >
          Spuren {acq.current.length}/{beh.trackMax} <X size={13} />
        </button>
      )}
      {st.moveDraw && (
        <button
          type="button"
          data-testid="move-draw-badge"
          className="absolute left-2 top-2 inline-flex h-8 items-center gap-1.5 rounded-full border border-accent/40 bg-surface/95 px-3 text-xs font-medium text-accent shadow-sm [@media(pointer:coarse)]:h-10"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => useDraw.getState().set({ moveDraw: false })}
        >
          Ziehen verschiebt die ganze Zeichnung · Fertig
        </button>
      )}
      {tbEdit && <TitleInput f={tbEdit} view={view} onDone={() => setTbEdit(null)} />}
      {cur?.type === "touch" && scr && ((marker && (cur.snap.label || SNAP_LABEL[marker])) || info) ? (
        // Finger verdeckt, was daneben steht: Hinweise mittig an den Rand, auf die Seite, die der Finger nicht berührt
        <div data-testid="touch-hints" className="pointer-events-none absolute left-0 right-0 z-10 grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-2" style={scr[1] < size.h / 2 ? { bottom: 10 } : { top: 10 }}>
          {/* Zahlen in fester Breite mittig, der Fanghinweis steht links daneben: nichts springt hin und her */}
          <span className="flex justify-end">
            {marker && (cur.snap.label || SNAP_LABEL[marker]) && (
              <span data-testid="snap-label" className="whitespace-nowrap rounded-md bg-[#16a34a] px-2.5 py-1 text-[13px] font-medium text-white shadow">
                {cur.snap.label || SNAP_LABEL[marker]}
              </span>
            )}
          </span>
          <span data-testid="live-info" className="inline-block w-[21ch] whitespace-nowrap rounded-md bg-[#111]/85 px-2 py-1 text-center font-mono text-[13px] tabular-nums text-white shadow" style={{ visibility: info ? "visible" : "hidden" }}>
            {info ?? "\u00a0"}
          </span>
          <span />
        </div>
      ) : (
        <>
          {marker && scr && (cur?.snap.label || SNAP_LABEL[marker]) && (
            <div data-testid="snap-label" className="pointer-events-none absolute rounded bg-[#16a34a] px-1.5 py-0.5 text-[10px] font-medium text-white" style={{ left: scr[0] + 10, top: scr[1] + 10 }}>
              {cur?.snap.label || SNAP_LABEL[marker]}
            </div>
          )}
          {info && scr && (
            <div data-testid="live-info" className="pointer-events-none absolute rounded-md bg-[#111]/80 px-2 py-0.5 font-mono text-[11px] text-white" style={{ left: scr[0] + 14, top: scr[1] - 30 }}>
              {info}
            </div>
          )}
        </>
      )}
      {showLoupe && scr && cursorP && (
        <Loupe x={cur!.sx} y={cur!.sy} paper={toPaper(xf, cursorP)} z={view.z} marker={marker} w={size.w} h={size.h} D={beh.loupeSize} mag={beh.loupeMag} pos={beh.loupePos} gap={beh.loupeDist}>
          <rect x={0} y={0} width={W} height={H} fill="#fff" />
          {others.length > 0 && <Others docs={others} minW={minW} full={st.showAll} />}
          <Scene doc={doc} sel={sel} hover={hover} minW={minW} hidden={hiddenSet} scaleTxt={scaleTxt} />
          {live?.ents.map((e) => <EntView key={"ll" + e.id} e={e} xf={xf} doc={doc} color={ACC} minW={minW * 1.4} />)}
          {pv.map((e) => <EntView key={"lp" + e.id} e={e} xf={xf} doc={doc} color={ACC} minW={minW * 1.2} />)}
          <LoupeAnchors doc={doc} xf={xf} center={cursorP} px={1 / (view.z * beh.loupeMag)} snapSet={snapSet} />
        </Loupe>
      )}
    </div>
  );
}

const EMPTY = new Set<string>();

/** Mittelpunkte der Kanten einer gewählten oder überfahrenen Linie, Polylinie oder eines Rechtecks als Raute */
function MidMarks({ ents, toScreen }: { ents: Ent[]; toScreen: (p: P) => P }) {
  const marks: P[] = [];
  for (const e of ents) {
    if (e.t === "line") marks.push([(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]);
    else if (e.t === "poly" && e.pts.length <= 13) {
      const n = e.pts.length;
      for (let i = 0; i < n; i++) {
        const j = i + 1 < n ? i + 1 : e.closed ? 0 : -1;
        if (j >= 0) marks.push([(e.pts[i]![0] + e.pts[j]![0]) / 2, (e.pts[i]![1] + e.pts[j]![1]) / 2]);
      }
      // Rechteck: auch seine Mitte
      if (e.closed && n === 4) marks.push([(e.pts[0]![0] + e.pts[2]![0]) / 2, (e.pts[0]![1] + e.pts[2]![1]) / 2]);
    }
  }
  if (!marks.length) return null;
  return (
    <g data-testid="mid-marks" pointerEvents="none">
      {marks.map((m, i) => {
        const q = toScreen(m);
        return <path key={i} d={`M${q[0]} ${q[1] - 6}L${q[0] + 6} ${q[1]}L${q[0]} ${q[1] + 6}L${q[0] - 6} ${q[1]}Z`} fill="#fff" stroke="#16a34a" strokeWidth={2} />;
      })}
    </g>
  );
}

/** Namen der Punkte einer gewählten Linie (A, B) oder Polylinie (A, B, C …) direkt am Punkt */
function PointNames({ e, toScreen }: { e: Ent | undefined; toScreen: (p: P) => P }) {
  if (!e || (e.t !== "line" && e.t !== "poly")) return null;
  const pts = e.t === "line" ? [e.a, e.b] : e.pts;
  if (pts.length > 26) return null;
  return (
    <g data-testid="point-names" pointerEvents="none">
      {pts.map((p, i) => {
        const q = toScreen(p);
        const name = pointName(i);
        return (
          <g key={i} transform={`translate(${q[0] + 9} ${q[1] - 9})`}>
            <rect x={-7} y={-8} width={name.length > 1 ? 20 : 14} height={15} rx={4} fill="#7c3aed" />
            <text x={name.length > 1 ? 3 : 0} y={3.5} textAnchor="middle" fontSize={10.5} fontWeight={600} fill="#fff" style={{ fontFamily: "Inter Variable, system-ui, sans-serif" }}>
              {name}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function liveInfo(s: ToolState, cur: P): string | null {
  const f = (n: number) => (Math.round(n * 10) / 10).toString().replace(".", ",");
  const last = s.pts[s.pts.length - 1];
  if ((s.tool === "line" || s.tool === "poly" || s.tool === "move" || s.tool === "copy" || s.tool === "measure") && last) {
    const d = dist(last, cur);
    let a = (angOf(sub(cur, last)) * 180) / Math.PI;
    if (a < 0) a += 360;
    return `${f(d)} mm · ${f(a)}°`;
  }
  if (s.tool === "rect" && last) {
    const k = s.opts.rectCenter ? 2 : 1;
    return `${f(Math.abs(cur[0] - last[0]) * k)} × ${f(Math.abs(cur[1] - last[1]) * k)} mm`;
  }
  if ((s.tool === "circle" || (s.tool === "arc" && s.pts.length === 1)) && last) return `R ${f(dist(s.pts[0]!, cur))} mm`;
  if (s.tool === "rotate" && s.phase === "run" && last) {
    let a = (angOf(sub(cur, last)) * 180) / Math.PI;
    if (a < 0) a += 360;
    return `${f(a)}°`;
  }
  return `${f(cur[0])} / ${f(cur[1])}`;
}

/** In der Lupe: Enden, Mitten, Kreismitten und Quadranten als kleine Zeichen, damit man sieht, wo es einrastet */
function LoupeAnchors({ doc, xf, center, px, snapSet }: { doc: DrawingDoc; xf: ReturnType<typeof sheetXf>; center: P; px: number; snapSet: SnapSettings }) {
  // px: Blatt-mm je Bildschirmpunkt in der Lupe; das Fenster ist so groß wie der sichtbare Ausschnitt
  const half = (px * 140) / xf.s;
  const pts = anchorPoints(doc, [center[0] - half, center[1] - half, center[0] + half, center[1] + half], snapSet);
  if (!pts.length) return null;
  return (
    <g data-testid="loupe-anchors" pointerEvents="none" opacity={0.9}>
      {pts.map((a, i) => {
        const q = toPaper(xf, a.p);
        return (
          <g key={i} transform={`translate(${q[0]} ${q[1]}) scale(${px * 0.8})`}>
            <SnapMarker kind={a.kind} x={0} y={0} />
          </g>
        );
      })}
    </g>
  );
}

function SnapMarker({ kind, x, y }: { kind: string; x: number; y: number }) {
  const c = "#16a34a";
  const s = 6;
  const common = { fill: "none", stroke: c, strokeWidth: 2 };
  switch (kind) {
    case "end":
      return <rect x={x - s} y={y - s} width={2 * s} height={2 * s} {...common} />;
    case "mid":
      return <polygon points={`${x},${y - s - 1} ${x + s + 1},${y + s} ${x - s - 1},${y + s}`} {...common} />;
    case "cen":
      return <circle cx={x} cy={y} r={s} {...common} />;
    case "int":
      return (
        <g {...common}>
          <line x1={x - s} y1={y - s} x2={x + s} y2={y + s} />
          <line x1={x + s} y1={y - s} x2={x - s} y2={y + s} />
        </g>
      );
    case "quad":
      return <polygon points={`${x},${y - s - 1} ${x + s + 1},${y} ${x},${y + s + 1} ${x - s - 1},${y}`} {...common} />;
    case "perp":
      return (
        <g {...common}>
          <line x1={x - s} y1={y + s} x2={x + s} y2={y + s} />
          <line x1={x} y1={y + s} x2={x} y2={y - s} />
        </g>
      );
    case "tan":
      return (
        <g {...common}>
          <circle cx={x} cy={y} r={s - 1} />
          <line x1={x - s - 2} y1={y - s + 1} x2={x + s + 2} y2={y - s + 1} />
        </g>
      );
    case "near":
      return <path d={`M${x - s} ${y - s}L${x + s} ${y - s}L${x - s} ${y + s}L${x + s} ${y + s}Z`} {...common} />;
    default:
      return (
        <g stroke={c} strokeWidth={1.5}>
          <line x1={x - 4} y1={y} x2={x + 4} y2={y} />
          <line x1={x} y1={y - 4} x2={x} y2={y + 4} />
        </g>
      );
  }
}

// Lupe zeichnet die Szene selbst (kein <use>), damit sie auch beim Verschieben sicher etwas zeigt
function Loupe({ x, y, paper, z, marker, w, h, D, mag, pos, gap, children }: { x: number; y: number; paper: P; z: number; marker: string | null; w: number; h: number; D: number; mag: number; pos: "oben" | "links" | "rechts" | "unten"; gap: number; children: ReactNode }) {
  const span = D / (z * mag);
  // gewünschte Lage neben dem Finger; passt sie nicht aufs Blatt, auf die Gegenseite
  let left = x - D / 2;
  let top = y - D / 2;
  if (pos === "oben") top = y - D - gap < 4 ? y + gap : y - D - gap;
  else if (pos === "unten") top = y + gap + D > h - 4 ? y - D - gap : y + gap;
  else if (pos === "links") left = x - D - gap < 4 ? x + gap : x - D - gap;
  else left = x + gap + D > w - 4 ? x - D - gap : x + gap;
  left = Math.min(Math.max(4, left), w - D - 4);
  top = Math.min(Math.max(4, top), h - D - 4);
  return (
    <div data-testid="loupe" className="pointer-events-none absolute overflow-hidden rounded-full border-2 border-[#7c3aed] bg-white shadow-lg" style={{ left, top, width: D, height: D }}>
      <svg width={D} height={D} viewBox={`${paper[0] - span / 2} ${paper[1] - span / 2} ${span} ${span}`} style={{ strokeLinecap: "round" }}>
        {children}
        <g stroke="#7c3aed" strokeWidth={span / 120}>
          <line x1={paper[0] - span / 8} y1={paper[1]} x2={paper[0] + span / 8} y2={paper[1]} />
          <line x1={paper[0]} y1={paper[1] - span / 8} x2={paper[0]} y2={paper[1] + span / 8} />
        </g>
        {marker && <circle cx={paper[0]} cy={paper[1]} r={span / 22} fill="none" stroke="#16a34a" strokeWidth={span / 80} />}
      </svg>
    </div>
  );
}


/** Punkt aus den getippten Zahlen der unteren Leiste, damit die Vorschau zeigt, was entsteht */
function typedPoint(s: ToolState, cur: P | null): P | null {
  const t = s.typed;
  if (!t) return null;
  const last = s.pts[s.pts.length - 1];
  if (!last) return null;
  const dirTo = (from: P): P => {
    if (t.W !== undefined) return [Math.cos((t.W * Math.PI) / 180), Math.sin((t.W * Math.PI) / 180)];
    if (cur && dist(cur, from) > 1e-9) {
      const d = sub(cur, from);
      const l = Math.hypot(d[0], d[1]);
      return [d[0] / l, d[1] / l];
    }
    return [1, 0];
  };
  switch (s.tool) {
    case "line":
    case "poly":
    case "leader":
    case "measure":
      if (t.L !== undefined) return add(last, [dirTo(last)[0] * t.L, dirTo(last)[1] * t.L]);
      if (t.W !== undefined) return add(last, [dirTo(last)[0] * (cur ? dist(cur, last) : 50), dirTo(last)[1] * (cur ? dist(cur, last) : 50)]);
      return null;
    case "rect": {
      const sx = cur && cur[0] < last[0] ? -1 : 1;
      const sy = cur && cur[1] < last[1] ? -1 : 1;
      const w = t.B ?? (cur ? Math.abs(cur[0] - last[0]) : undefined);
      const h = t.H ?? (cur ? Math.abs(cur[1] - last[1]) : undefined);
      if (w === undefined || h === undefined) return null;
      const k = s.opts.rectCenter ? 0.5 : 1;
      return [last[0] + sx * w * k, last[1] + sy * h * k];
    }
    case "circle": {
      const r = t.R ?? (t.D !== undefined ? t.D / 2 : undefined);
      if (r === undefined) return null;
      const d = dirTo(last);
      return add(last, [d[0] * r, d[1] * r]);
    }
    default:
      return null;
  }
}

/** Randloses Eingabefeld direkt im Schriftfeld */
function TitleInput({ f, view, onDone }: { f: TitleField; view: { x: number; y: number; z: number }; onDone: () => void }) {
  const doc = useDraw((s) => s.doc);
  const key = f.key as Exclude<TitleField["key"], "scale">;
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (el) {
      el.focus();
      el.select();
    }
  }, []);
  const commit = (v: string) => {
    if (done.current) return;
    done.current = true;
    const st = useDraw.getState();
    if (v !== st.doc.sheet.fields[key]) st.commit({ ...st.doc, sheet: { ...st.doc.sheet, fields: { ...st.doc.sheet.fields, [key]: v } } });
    onDone();
  };
  const [x0, y0, x1, y1] = f.r;
  const pad = 0.35 * view.z;
  const fs = Math.max(11, f.h * view.z * 1.35);
  return (
    <input
      ref={ref}
      data-testid="tb-input"
      data-field={key}
      aria-label={f.label}
      defaultValue={doc.sheet.fields[key] || (key === "date" ? new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) : "")}
      placeholder={key === "date" ? new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) : f.label}
      className="absolute m-0 rounded-none border-0 bg-white p-0 text-black outline-none placeholder:text-neutral-400"
      style={{ left: view.x + x0 * view.z + pad, top: view.y + y0 * view.z + pad, width: (x1 - x0) * view.z - 2 * pad, height: (y1 - y0) * view.z - 2 * pad, fontSize: fs, paddingLeft: 1.2 * view.z, paddingTop: Math.max(0, (y1 - y0) * view.z * 0.25) }}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") commit((e.target as HTMLInputElement).value);
        if (e.key === "Escape") {
          done.current = true;
          onDone();
        }
      }}
      onBlur={(e) => commit(e.target.value)}
    />
  );
}
