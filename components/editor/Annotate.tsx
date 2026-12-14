"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import {
  Bold, Check, Circle, Copy, Eraser, Highlighter, Maximize, Minus, MousePointer2, MoveUpRight, Pen, Redo2, Square, Trash2, Type, Undo2, X, ZoomIn, ZoomOut,
} from "lucide-react";
import { useBack } from "@/lib/back";
import { watchAttachmentUrl } from "@/lib/attachments";
import { ANN_W, annSvgInner, arrowHead, hitItem, itemBox, moveItem, normBox, parseAnn, recolor, scaleItem, strokePath, type Ann, type AnnItem } from "@/lib/annot";
import { useEditorStore } from "@/store/editor";

export type Edit = { pos: number; att: string; ann: string | null };

type Tool = "select" | "pen" | "marker" | "text" | "line" | "arrow" | "rect" | "ellipse" | "check" | "cross" | "erase";
type Pt = [number, number];
type Icon = ComponentType<{ size?: number }>;

const COLORS = ["#1f2937", "#2563eb", "#dc2626", "#16a34a", "#ea580c", "#9333ea"];
const WIDTHS = [2, 3, 6, 10];
const TOOLS: { id: Tool; icon: Icon; label: string }[] = [
  { id: "select", icon: MousePointer2, label: "Auswählen" },
  { id: "pen", icon: Pen, label: "Stift" },
  { id: "marker", icon: Highlighter, label: "Marker" },
  { id: "text", icon: Type, label: "Text" },
  { id: "line", icon: Minus, label: "Linie" },
  { id: "arrow", icon: MoveUpRight, label: "Pfeil" },
  { id: "rect", icon: Square, label: "Rechteck" },
  { id: "ellipse", icon: Circle, label: "Kreis" },
  { id: "check", icon: Check, label: "Haken" },
  { id: "cross", icon: X, label: "Kreuz" },
  { id: "erase", icon: Eraser, label: "Löschen" },
];

type Typing = { x: number; y: number; s: string; i: number; c: string; h: number; b: boolean };
type Drag =
  | { kind: "move"; i: number; start: Pt; base: AnnItem[]; moved: boolean }
  | { kind: "resize"; i: number; start: Pt; base: AnnItem[] }
  | { kind: "end"; i: number; which: "a" | "b"; base: AnnItem[] }
  | { kind: "erase"; list: AnnItem[]; changed: boolean }
  | { kind: "pen"; pts: Pt[] }
  | { kind: "shape"; a: Pt; b: Pt };
type View = { s: number; tx: number; ty: number };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Bild ausfüllen: Stift, Marker, Formen, Text; Auswählen und Ändern; Zoomen und Bewegen außerhalb des Blatts */
export function Annotate({ e, onClose }: { e: Edit; onClose: () => void }) {
  const editor = useEditorStore((s) => s.editor);
  const [url, setUrl] = useState<string | null>(null);
  const [size, setSize] = useState<[number, number]>([1000, 750]);
  const [hist, setHist] = useState<{ stack: AnnItem[][]; i: number }>(() => ({ stack: [parseAnn(e.ann)?.items ?? []], i: 0 }));
  const items = hist.stack[hist.i]!;
  const [draft, setDraft] = useState<AnnItem[] | null>(null);
  const [tool, setTool] = useState<Tool>("select");
  const [color, setColor] = useState(COLORS[0]!);
  const [w, setW] = useState(3);
  const [textH, setTextH] = useState(28);
  const [bold, setBold] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [typing, setTyping] = useState<Typing | null>(null);
  const [view, setView] = useState<View>({ s: 1, tx: 0, ty: 0 });
  const [vp, setVp] = useState<[number, number]>([800, 600]);
  const [hintOn, setHintOn] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setHintOn(false), 7000);
    return () => clearTimeout(t);
  }, []);

  const vpRef = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const ptrs = useRef(new Map<number, Pt>());
  const mode = useRef<"none" | "pan" | "pinch" | "tool">("none");
  const g0 = useRef<{ view: View; dist: number; c: Pt; start: Pt } | null>(null);
  const lastTap = useRef<{ t: number; i: number }>({ t: 0, i: -1 });
  const dragRef = useRef<Drag | null>(null);
  dragRef.current = drag;
  const setDragNow = (d: Drag | null) => {
    dragRef.current = d;
    setDrag(d);
  };

  useEffect(() => watchAttachmentUrl(e.att, setUrl), [e.att]);
  useEffect(() => {
    if (!url) return;
    const im = new Image();
    im.onload = () => setSize([im.naturalWidth, im.naturalHeight]);
    im.src = url;
  }, [url]);
  useEffect(() => {
    const el = vpRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setVp([el.clientWidth, el.clientHeight]));
    ro.observe(el);
    setVp([el.clientWidth, el.clientHeight]);
    return () => ro.disconnect();
  }, []);

  const ratio = size[0] / size[1];
  const H = ANN_W / ratio;
  const fitW = Math.max(120, Math.min(vp[0] - 24, (vp[1] - 24) * ratio));
  const fitH = fitW / ratio;
  const baseL = (vp[0] - fitW) / 2;
  const baseT = (vp[1] - fitH) / 2;
  const unit = (fitW * view.s) / ANN_W; // Bildschirm-Pixel je Einheit
  const work = draft ?? items;

  const commit = useCallback((next: AnnItem[]) => {
    setHist((h) => ({ stack: [...h.stack.slice(0, h.i + 1), next].slice(-60), i: Math.min(h.i + 1, 59) }));
    setDraft(null);
  }, []);
  const undo = () => {
    setTyping(null);
    setSel(null);
    setHist((h) => ({ ...h, i: Math.max(0, h.i - 1) }));
  };
  const redo = () => {
    setSel(null);
    setHist((h) => ({ ...h, i: Math.min(h.stack.length - 1, h.i + 1) }));
  };

  const finish = () => onClose();
  useEsc(finish);

  const toLocal = (ev: { clientX: number; clientY: number }): Pt => {
    const r = sheet.current!.getBoundingClientRect();
    return [((ev.clientX - r.left) / r.width) * ANN_W, ((ev.clientY - r.top) / r.height) * H];
  };
  const inSheet = (ev: { clientX: number; clientY: number }) => {
    const r = sheet.current!.getBoundingClientRect();
    return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
  };
  const tol = (touch: boolean) => (touch ? 20 : 11) / Math.max(0.05, unit);
  const hitTop = (list: AnnItem[], p: Pt, t: number) => {
    for (let i = list.length - 1; i >= 0; i--) if (hitItem(list[i]!, p, t)) return i;
    return -1;
  };

  const clampView = (v: View): View => {
    const sw = fitW * v.s;
    const sh = fitH * v.s;
    return { s: v.s, tx: clamp(v.tx, -sw + 80 - baseL, vp[0] - 80 - baseL), ty: clamp(v.ty, -sh + 80 - baseT, vp[1] - 80 - baseT) };
  };
  const zoomAt = (v: View, ns: number, px: number, py: number): View => {
    const s = clamp(ns, 0.5, 8);
    const cx = (px - (baseL + v.tx)) / v.s;
    const cy = (py - (baseT + v.ty)) / v.s;
    return clampView({ s, tx: px - cx * s - baseL, ty: py - cy * s - baseT });
  };
  const zoomBy = (f: number) => setView((v) => zoomAt(v, v.s * f, vp[0] / 2, vp[1] / 2));
  const fit = () => setView({ s: 1, tx: 0, ty: 0 });

  // Auswahl und Rahmen der Auswahl
  const selItem = sel !== null ? work[sel] : undefined;

  const handleAt = (p: Pt, t: number): { kind: "resize" } | { kind: "end"; which: "a" | "b" } | null => {
    if (sel === null) return null;
    const it = work[sel];
    if (!it) return null;
    if (it.t === "l") {
      if (Math.hypot(p[0] - it.a[0], p[1] - it.a[1]) < t * 1.4) return { kind: "end", which: "a" };
      if (Math.hypot(p[0] - it.b[0], p[1] - it.b[1]) < t * 1.4) return { kind: "end", which: "b" };
      return null;
    }
    const b = itemBox(it);
    return Math.hypot(p[0] - (b.x + b.w), p[1] - (b.y + b.h)) < t * 1.6 ? { kind: "resize" } : null;
  };

  const typingAt = useRef(0);
  const startTyping = (t: Typing) => {
    typingAt.current = Date.now();
    setSel(null);
    setTyping(t);
  };
  const commitText = () => {
    if (!typing) return;
    const t = typing;
    setTyping(null);
    const next = items.slice();
    if (!t.s.trim()) {
      if (t.i >= 0) {
        next.splice(t.i, 1);
        commit(next);
        setSel(null);
      }
      return;
    }
    const ent: AnnItem = { t: "x", x: t.x, y: t.y, s: t.s, c: t.c, h: t.h, ...(t.b ? { b: true } : {}) };
    if (t.i >= 0) next[t.i] = ent;
    else next.push(ent);
    commit(next);
    setSel(t.i >= 0 ? t.i : next.length - 1);
  };

  const toolDown = (ev: React.PointerEvent) => {
    const p = toLocal(ev);
    const t = tol(ev.pointerType === "touch");
    if (typing) commitText();
    // Text-Eingabe hat gerade geschlossen: gleiche Liste weiterverwenden
    const list = items;
    if (tool === "erase") {
      const i = hitTop(list, p, t);
      const next = i >= 0 ? list.filter((_, j) => j !== i) : list;
      setDraft(next);
      setDragNow({ kind: "erase", list: next, changed: i >= 0 });
      setSel(null);
      return;
    }
    if (tool === "select") {
      const h = handleAt(p, t);
      if (h && sel !== null) {
        setDragNow(h.kind === "resize" ? { kind: "resize", i: sel, start: p, base: list } : { kind: "end", i: sel, which: h.which, base: list });
        return;
      }
      const i = hitTop(list, p, t);
      if (i < 0) {
        setSel(null);
        lastTap.current = { t: 0, i: -1 };
        return;
      }
      const now = Date.now();
      const it = list[i]!;
      if (it.t === "x" && lastTap.current.i === i && now - lastTap.current.t < 380) {
        startTyping({ x: it.x, y: it.y, s: it.s, i, c: it.c, h: it.h, b: !!it.b });
        setDragNow(null);
        return;
      }
      lastTap.current = { t: now, i };
      setSel(i);
      setDragNow({ kind: "move", i, start: p, base: list, moved: false });
      return;
    }
    if (tool === "text") {
      const i = hitTop(list, p, t);
      const hit = i >= 0 ? list[i] : undefined;
      if (hit && hit.t === "x") startTyping({ x: hit.x, y: hit.y, s: hit.s, i, c: hit.c, h: hit.h, b: !!hit.b });
      else startTyping({ x: p[0], y: p[1], s: "", i: -1, c: color, h: textH, b: bold });
      return;
    }
    if (tool === "check" || tool === "cross") {
      const h = textH * 1.5;
      const next: AnnItem[] = [...list, { t: "x", x: p[0] - h * 0.32, y: p[1] - h * 0.6, s: tool === "check" ? "✓" : "✗", c: color, h, b: true }];
      commit(next);
      setSel(next.length - 1);
      return;
    }
    setSel(null);
    if (tool === "pen" || tool === "marker") setDragNow({ kind: "pen", pts: [p] });
    else setDragNow({ kind: "shape", a: p, b: p });
  };

  const toolMove = (ev: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const p = toLocal(ev);
    if (d.kind === "pen") {
      const l = d.pts[d.pts.length - 1]!;
      if (Math.hypot(p[0] - l[0], p[1] - l[1]) < 1.5) return;
      setDragNow({ kind: "pen", pts: [...d.pts, p] });
    } else if (d.kind === "shape") setDragNow({ kind: "shape", a: d.a, b: p });
    else if (d.kind === "move") {
      const dx = p[0] - d.start[0];
      const dy = p[1] - d.start[1];
      if (!d.moved && Math.hypot(dx, dy) * unit < 4) return;
      if (!d.moved) setDragNow({ ...d, moved: true });
      setDraft(d.base.map((it, j) => (j === d.i ? moveItem(it, dx, dy) : it)));
    } else if (d.kind === "resize") {
      const base = d.base[d.i]!;
      if (base.t === "r" || base.t === "e") {
        const bx = normBox(base.x, base.y, base.bw, base.bh);
        setDraft(d.base.map((it, j) => (j === d.i ? { ...base, x: bx.x, y: bx.y, bw: Math.max(6, p[0] - bx.x), bh: Math.max(6, p[1] - bx.y) } : it)));
      } else {
        const b = itemBox(base);
        const vx = d.start[0] - b.x;
        const vy = d.start[1] - b.y;
        const l2 = vx * vx + vy * vy || 1;
        const k = clamp(((p[0] - b.x) * vx + (p[1] - b.y) * vy) / l2, 0.15, 12);
        setDraft(d.base.map((it, j) => (j === d.i ? scaleItem(base, k) : it)));
      }
    } else if (d.kind === "end") {
      const base = d.base[d.i]!;
      if (base.t === "l") setDraft(d.base.map((it, j) => (j === d.i ? { ...base, [d.which]: p } : it)));
    } else if (d.kind === "erase") {
      const i = hitTop(d.list, p, tol(ev.pointerType === "touch"));
      if (i >= 0) {
        const next = d.list.filter((_, j) => j !== i);
        setDraft(next);
        setDragNow({ kind: "erase", list: next, changed: true });
      }
    }
  };

  const toolUp = () => {
    const d = dragRef.current;
    setDragNow(null);
    if (!d) return;
    if (d.kind === "pen") {
      const it: AnnItem = tool === "marker" ? { t: "s", c: color, w: Math.max(w * 4, 14), pts: d.pts, o: 0.35 } : { t: "s", c: color, w, pts: d.pts };
      commit([...items, it]);
    } else if (d.kind === "shape") {
      const dx = d.b[0] - d.a[0];
      const dy = d.b[1] - d.a[1];
      if (Math.hypot(dx, dy) < 6) return;
      const it: AnnItem =
        tool === "line" || tool === "arrow"
          ? { t: "l", c: color, w, a: d.a, b: d.b, ...(tool === "arrow" ? { ar: true } : {}) }
          : { t: tool === "ellipse" ? "e" : "r", c: color, w, x: d.a[0], y: d.a[1], bw: dx, bh: dy };
      const next = [...items, it];
      commit(next);
    } else if (d.kind === "move" || d.kind === "resize" || d.kind === "end") {
      if (draft) commit(draft);
      else setDraft(null);
    } else if (d.kind === "erase") {
      if (d.changed) commit(d.list);
      else setDraft(null);
    }
  };

  // Zeiger auf der ganzen Fläche: auf dem Blatt arbeitet das Werkzeug, daneben und mit zwei Fingern bewegt und zoomt man
  const onDown = (ev: React.PointerEvent) => {
    if ((ev.target as HTMLElement).closest("textarea")) return;
    const vpEl = vpRef.current!;
    vpEl.setPointerCapture(ev.pointerId);
    ptrs.current.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (ptrs.current.size >= 2) {
      // zweiter Finger: Werkzeug abbrechen, zoomen
      setDragNow(null);
      setDraft(null);
      const [a, b] = [...ptrs.current.values()];
      mode.current = "pinch";
      g0.current = { view, dist: Math.hypot(a![0] - b![0], a![1] - b![1]) || 1, c: [(a![0] + b![0]) / 2, (a![1] + b![1]) / 2], start: [0, 0] };
      return;
    }
    if (ev.button === 1 || (ev.button === 0 && !inSheet(ev))) {
      mode.current = "pan";
      g0.current = { view, dist: 0, c: [0, 0], start: [ev.clientX, ev.clientY] };
      return;
    }
    if (ev.button > 0) return;
    mode.current = "tool";
    toolDown(ev);
  };
  const onMove = (ev: React.PointerEvent) => {
    if (!ptrs.current.has(ev.pointerId)) return;
    ptrs.current.set(ev.pointerId, [ev.clientX, ev.clientY]);
    const g = g0.current;
    const box = vpRef.current!.getBoundingClientRect();
    if (mode.current === "pinch" && g && ptrs.current.size >= 2) {
      const [a, b] = [...ptrs.current.values()];
      const d = Math.hypot(a![0] - b![0], a![1] - b![1]) || 1;
      const c: Pt = [(a![0] + b![0]) / 2, (a![1] + b![1]) / 2];
      const z = zoomAt(g.view, g.view.s * (d / g.dist), g.c[0] - box.left, g.c[1] - box.top);
      setView(clampView({ s: z.s, tx: z.tx + (c[0] - g.c[0]), ty: z.ty + (c[1] - g.c[1]) }));
    } else if (mode.current === "pan" && g) {
      setView(clampView({ s: g.view.s, tx: g.view.tx + (ev.clientX - g.start[0]), ty: g.view.ty + (ev.clientY - g.start[1]) }));
    } else if (mode.current === "tool") toolMove(ev);
  };
  const onUp = (ev: React.PointerEvent) => {
    if (!ptrs.current.has(ev.pointerId)) return;
    ptrs.current.delete(ev.pointerId);
    if (mode.current === "tool") toolUp();
    if (ptrs.current.size === 0) mode.current = "none";
    else if (mode.current === "pinch" && ptrs.current.size === 1) mode.current = "none"; // nach dem Zoomen nicht mit dem Rest-Finger weiterzeichnen
  };
  const onWheel = (ev: React.WheelEvent) => {
    const box = vpRef.current!.getBoundingClientRect();
    if (ev.ctrlKey || ev.metaKey) {
      setView((v) => zoomAt(v, v.s * Math.exp(-ev.deltaY * 0.0025), ev.clientX - box.left, ev.clientY - box.top));
    } else setView((v) => clampView({ s: v.s, tx: v.tx - ev.deltaX, ty: v.ty - ev.deltaY }));
  };

  // Tastatur (Rechner): Entf löscht die Auswahl, Strg+Z macht rückgängig
  useEffect(() => {
    const k = (ev: KeyboardEvent) => {
      if ((ev.target as HTMLElement | null)?.closest("textarea,input")) return;
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z") {
        ev.preventDefault();
        if (ev.shiftKey) redo();
        else undo();
      } else if ((ev.key === "Delete" || ev.key === "Backspace") && sel !== null) {
        ev.preventDefault();
        removeSel();
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  // Auswahl ändern
  const edit = (f: (it: AnnItem) => AnnItem) => {
    if (sel === null || !items[sel]) return;
    commit(items.map((it, j) => (j === sel ? f(it) : it)));
  };
  const removeSel = () => {
    if (sel === null) return;
    commit(items.filter((_, j) => j !== sel));
    setSel(null);
  };
  const duplicate = () => {
    if (sel === null || !items[sel]) return;
    const next = [...items, moveItem(items[sel]!, 24, 24)];
    commit(next);
    setSel(next.length - 1);
  };
  const pickColor = (c: string) => {
    setColor(c);
    if (typing) setTyping({ ...typing, c });
    else if (sel !== null) edit((it) => recolor(it, c));
  };
  const pickWidth = (v: number) => {
    setW(v);
    if (sel !== null) edit((it) => (it.t === "s" ? { ...it, w: it.o ? Math.max(v * 4, 14) : v } : it.t === "x" ? it : { ...it, w: v }));
  };
  const textSize = (f: (h: number) => number) => {
    if (typing) return setTyping({ ...typing, h: clamp(Math.round(f(typing.h)), 8, 240) });
    if (selItem?.t === "x") return edit((it) => (it.t === "x" ? { ...it, h: clamp(Math.round(f(it.h)), 8, 240) } : it));
    setTextH((h) => clamp(Math.round(f(h)), 8, 240));
  };
  const toggleBold = () => {
    if (typing) return setTyping({ ...typing, b: !typing.b });
    if (selItem?.t === "x") return edit((it) => (it.t === "x" ? { ...it, b: !it.b } : it));
    setBold((b) => !b);
  };
  const toolPick = (t: Tool) => {
    if (typing) commitText();
    setTool(t);
    if (t !== "select") setSel(null);
  };

  const save = () => {
    let finalItems = items;
    if (typing && typing.s.trim()) {
      const ent: AnnItem = { t: "x", x: typing.x, y: typing.y, s: typing.s, c: typing.c, h: typing.h, ...(typing.b ? { b: true } : {}) };
      finalItems = typing.i >= 0 ? items.map((it, i) => (i === typing.i ? ent : it)) : [...items, ent];
    }
    if (editor) {
      const node = editor.state.doc.nodeAt(e.pos);
      if (node?.type.name === "image" && node.attrs.att === e.att) {
        const ann: Ann | null = finalItems.length ? { v: 1, items: finalItems } : null;
        editor.view.dispatch(editor.state.tr.setNodeMarkup(e.pos, undefined, { ...node.attrs, ann: ann ? JSON.stringify(ann) : null }));
      }
    }
    onClose();
  };

  // Was gerade gezeigt wird
  const shownItems = useMemo(() => (typing && typing.i >= 0 ? work.filter((_, i) => i !== typing.i) : work), [work, typing]);
  const shown: Ann = { v: 1, items: shownItems };
  const liveSvg = (() => {
    if (!drag) return "";
    if (drag.kind === "pen") return tool === "marker" ? `<path d="${strokePath(drag.pts)}" fill="none" stroke="${color}" stroke-opacity="0.35" stroke-width="${Math.max(w * 4, 14)}" stroke-linecap="round" stroke-linejoin="round"/>` : `<path d="${strokePath(drag.pts)}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (drag.kind !== "shape") return "";
    const dx = drag.b[0] - drag.a[0];
    const dy = drag.b[1] - drag.a[1];
    const b = normBox(drag.a[0], drag.a[1], dx, dy);
    const st = `fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
    if (tool === "line" || tool === "arrow") return `<path d="M${drag.a[0]} ${drag.a[1]}L${drag.b[0]} ${drag.b[1]}${tool === "arrow" ? arrowHead(drag.a, drag.b, w) : ""}" ${st}/>`;
    if (tool === "ellipse") return `<ellipse cx="${b.x + b.bw / 2}" cy="${b.y + b.bh / 2}" rx="${b.bw / 2}" ry="${b.bh / 2}" ${st}/>`;
    return `<rect x="${b.x}" y="${b.y}" width="${b.bw}" height="${b.bh}" rx="2" ${st}/>`;
  })();

  const handleR = 9 / Math.max(0.05, unit);
  const selBox = selItem && !typing ? itemBox(selItem) : null;
  const selIsText = selItem?.t === "x";
  const showText = tool === "text" || !!typing || selIsText;
  const showWidth = !showText && (["pen", "marker", "line", "arrow", "rect", "ellipse"].includes(tool) || (!!selItem && !selIsText));
  const curH = typing ? typing.h : selItem?.t === "x" ? selItem.h : textH;
  const curBold = typing ? typing.b : selItem?.t === "x" ? !!selItem.b : bold;
  const curColor = typing ? typing.c : selItem ? selItem.c : color;
  const cursor = tool === "select" ? "default" : tool === "text" ? "text" : tool === "erase" ? "pointer" : "crosshair";

  const btn = "inline-flex h-10 items-center justify-center rounded-lg text-sm text-text hover:bg-surface2 disabled:opacity-40 [@media(pointer:coarse)]:h-11";

  return (
    <div role="dialog" aria-modal="true" aria-label="Bild ausfüllen" data-testid="img-annotate" className="fixed inset-0 z-[96] flex flex-col bg-bg pt-[var(--top-gap)]">
      <div className="flex flex-wrap items-center gap-1 border-b border-line bg-surface px-2 pt-2">
        <button type="button" aria-label="Rückgängig" disabled={hist.i === 0} onClick={undo} className={btn + " w-10 [@media(pointer:coarse)]:w-11"}>
          <Undo2 size={17} />
        </button>
        <button type="button" aria-label="Wiederholen" disabled={hist.i >= hist.stack.length - 1} onClick={redo} className={btn + " w-10 [@media(pointer:coarse)]:w-11"}>
          <Redo2 size={17} />
        </button>
        <span className="mx-1 h-6 w-px bg-line" />
        <button type="button" aria-label="Verkleinern" onClick={() => zoomBy(1 / 1.4)} className={btn + " w-10 [@media(pointer:coarse)]:w-11"}>
          <ZoomOut size={17} />
        </button>
        <button type="button" aria-label="Zoom zurücksetzen" data-testid="ann-zoom" onClick={fit} className={btn + " min-w-12 px-2 tabular-nums"}>
          {Math.round(view.s * 100)} %
        </button>
        <button type="button" aria-label="Vergrößern" onClick={() => zoomBy(1.4)} className={btn + " w-10 [@media(pointer:coarse)]:w-11"}>
          <ZoomIn size={17} />
        </button>
        <button type="button" aria-label="Ganzes Blatt zeigen" onClick={fit} className={btn + " w-10 [@media(pointer:coarse)]:w-11"}>
          <Maximize size={17} />
        </button>
        <span className="flex-1" />
        <button type="button" onClick={onClose} className="h-10 rounded-lg px-3 text-sm text-muted hover:bg-surface2 [@media(pointer:coarse)]:h-11">
          Abbrechen
        </button>
        <button type="button" data-testid="ann-save" onClick={save} className="h-10 rounded-lg bg-accent px-4 text-sm font-medium text-white [@media(pointer:coarse)]:h-11">
          Übernehmen
        </button>
        <div className="flex w-full items-center gap-0.5 overflow-x-auto py-1.5" role="toolbar" aria-label="Werkzeuge">
          {TOOLS.map(({ id, icon: I, label }) => (
            <button
              key={id}
              type="button"
              aria-label={label}
              aria-pressed={tool === id}
              data-ann-tool={id}
              onClick={() => toolPick(id)}
              className={"inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm [@media(pointer:coarse)]:h-11 " + (tool === id ? "bg-accent text-white" : "text-text hover:bg-surface2")}
            >
              <I size={16} /> <span className="hidden lg:inline">{label}</span>
            </button>
          ))}
        </div>
        <div className="flex w-full flex-wrap items-center gap-1 border-t border-line/70 py-1.5" data-testid="ann-context">
          {COLORS.map((c) => (
            <button key={c} type="button" aria-label={`Farbe ${c}`} aria-pressed={curColor === c} onClick={() => pickColor(c)} className={"h-8 w-8 rounded-full border-2 " + (curColor === c ? "border-accent" : "border-transparent")}>
              <span className="mx-auto block h-5 w-5 rounded-full" style={{ background: c }} />
            </button>
          ))}
          <label aria-label="Eigene Farbe" className="relative inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-dashed border-line">
            <input type="color" value={/^#[0-9a-f]{6}$/i.test(curColor) ? curColor : "#1f2937"} onChange={(ev) => pickColor(ev.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
            <span className="h-4 w-4 rounded-full" style={{ background: "conic-gradient(#dc2626,#ea580c,#16a34a,#2563eb,#9333ea,#dc2626)" }} />
          </label>
          {showWidth && (
            <>
              <span className="mx-1 h-6 w-px bg-line" />
              {WIDTHS.map((s) => (
                <button key={s} type="button" aria-label={`Stärke ${s}`} aria-pressed={w === s} onClick={() => pickWidth(s)} className={"inline-flex h-8 w-8 items-center justify-center rounded-lg " + (w === s ? "bg-surface2" : "")}>
                  <span className="rounded-full bg-text" style={{ width: Math.min(18, s * 2 + 2), height: Math.min(18, s * 2 + 2) }} />
                </button>
              ))}
            </>
          )}
          {showText && (
            <>
              <span className="mx-1 h-6 w-px bg-line" />
              <button type="button" aria-label="Text kleiner" data-testid="ann-smaller" onClick={() => textSize((h) => h / 1.15)} className={btn + " w-10 text-xs font-medium [@media(pointer:coarse)]:w-11"}>
                A−
              </button>
              <span className="min-w-8 text-center text-xs tabular-nums text-muted" data-testid="ann-size">{Math.round(curH)}</span>
              <button type="button" aria-label="Text größer" data-testid="ann-bigger" onClick={() => textSize((h) => h * 1.15)} className={btn + " w-10 text-base font-medium [@media(pointer:coarse)]:w-11"}>
                A+
              </button>
              <button type="button" aria-label="Fett" aria-pressed={curBold} onClick={toggleBold} className={btn + " w-10 [@media(pointer:coarse)]:w-11 " + (curBold ? "bg-surface2" : "")}>
                <Bold size={16} />
              </button>
            </>
          )}
          {selItem && !typing && (
            <>
              <span className="mx-1 h-6 w-px bg-line" />
              {selItem.t === "x" && (
                <button type="button" onClick={() => startTyping({ x: selItem.x, y: selItem.y, s: selItem.s, i: sel!, c: selItem.c, h: selItem.h, b: !!selItem.b })} className={btn + " gap-1.5 px-2.5"}>
                  <Type size={15} /> Text ändern
                </button>
              )}
              <button type="button" aria-label="Doppeln" onClick={duplicate} className={btn + " gap-1.5 px-2.5"}>
                <Copy size={15} /> <span className="hidden md:inline">Doppeln</span>
              </button>
              <button type="button" aria-label="Auswahl entfernen" data-testid="ann-remove" onClick={removeSel} className={btn + " gap-1.5 px-2.5 text-danger"}>
                <Trash2 size={15} /> <span className="hidden md:inline">Entfernen</span>
              </button>
            </>
          )}
        </div>
      </div>
      <div
        ref={vpRef}
        data-testid="ann-viewport"
        className="relative min-h-0 flex-1 touch-none select-none overflow-hidden bg-surface2/40"
        style={{ cursor: mode.current === "pan" ? "grabbing" : cursor }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={onWheel}
      >
        <div
          ref={sheet}
          data-testid="ann-sheet"
          className="absolute shadow-[0_2px_18px_rgba(0,0,0,.35)]"
          style={{ left: baseL, top: baseT, width: fitW, height: fitH, transformOrigin: "0 0", transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.s})` }}
        >
          {url && <img src={url} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full select-none" />}
          <svg data-testid="ann-svg" viewBox={`0 0 ${ANN_W} ${H}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
            <g dangerouslySetInnerHTML={{ __html: annSvgInner(shown) }} />
            <g dangerouslySetInnerHTML={{ __html: liveSvg }} />
            {selBox && selItem && (
              <g data-testid="ann-selection">
                <rect x={selBox.x - 4} y={selBox.y - 4} width={selBox.w + 8} height={selBox.h + 8} fill="none" stroke="#2563eb" strokeWidth={1.6 / Math.max(0.05, unit) * 1.2} strokeDasharray={`${6 / unit} ${4 / unit}`} rx={3} />
                {selItem.t === "l" ? (
                  <>
                    <circle cx={selItem.a[0]} cy={selItem.a[1]} r={handleR} fill="#fff" stroke="#2563eb" strokeWidth={2 / unit} />
                    <circle cx={selItem.b[0]} cy={selItem.b[1]} r={handleR} fill="#fff" stroke="#2563eb" strokeWidth={2 / unit} />
                  </>
                ) : (
                  <circle cx={selBox.x + selBox.w + 4} cy={selBox.y + selBox.h + 4} r={handleR} fill="#2563eb" stroke="#fff" strokeWidth={2 / unit} />
                )}
              </g>
            )}
          </svg>
          {typing && (
            <textarea
              autoFocus
              data-testid="ann-text"
              value={typing.s}
              onChange={(ev) => setTyping({ ...typing, s: ev.target.value })}
              onBlur={(ev) => {
                // Klick auf Größe, Farbe oder Fett in der Leiste soll die Eingabe nicht schließen
                const to = ev.relatedTarget as HTMLElement | null;
                if (to?.closest("[data-testid=ann-context]")) return;
                // Gleich nach dem Antippen nimmt der Browser den Fokus noch einmal weg: zurückholen
                if (Date.now() - typingAt.current < 350) {
                  const el = ev.currentTarget;
                  setTimeout(() => el.focus(), 0);
                  return;
                }
                commitText();
              }}
              onKeyDown={(ev) => {
                if (ev.key === "Enter" && !ev.shiftKey) {
                  ev.preventDefault();
                  commitText();
                }
              }}
              className="absolute min-w-[6rem] resize-none overflow-hidden rounded border border-accent bg-white/85 p-0.5 leading-tight outline-none"
              style={{
                left: `${(typing.x / ANN_W) * 100}%`,
                top: `${(typing.y / H) * 100}%`,
                color: typing.c,
                fontWeight: typing.b ? 700 : 400,
                fontSize: `${(typing.h / ANN_W) * fitW}px`,
                lineHeight: 1.25,
                width: `${Math.max(typing.s.split("\n").reduce((m, l) => Math.max(m, l.length), 4) * 0.62, 6)}em`,
              }}
              rows={Math.max(1, typing.s.split("\n").length)}
            />
          )}
        </div>
        {hintOn && <p className="pointer-events-none absolute inset-x-0 bottom-2 mx-auto w-fit max-w-[92%] rounded-full bg-black/55 px-3 py-1 text-center text-[11px] text-white/85">
          Auf dem Blatt arbeitet das Werkzeug. Daneben bewegst du mit einem Finger, mit zwei Fingern zoomst du.
        </p>}
      </div>
    </div>
  );
}

function useEsc(on: () => void) {
  useBack(true, () => {
    on();
    return true;
  });
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      on();
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [on]);
}
