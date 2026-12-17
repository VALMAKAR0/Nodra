"use client";

import { flushSync } from "react-dom";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import {
  AlignCenter, AlignLeft, AlignRight, Bold, BringToFront, Check, ChevronDown, Circle, Copy, Eraser, Highlighter, Italic, Maximize, Minus, MousePointer2, MoveUpRight, Pen, PenTool, Redo2, SendToBack, Spline, Square, Trash2, Type, Underline, Undo2, X, ZoomIn, ZoomOut,
} from "lucide-react";
import { arrowAt } from "@/lib/arrows";
import { useBack } from "@/lib/back";
import { watchAttachmentUrl } from "@/lib/attachments";
import {
  ANN_W, FONTS, LH, PEN_KINDS, textGeom, textWidth, annSvgInner, cleanVia, eraseAt, fitLine, hitItem, insertVia, isMarker, itemBox, itemSvg, lineMid, moveItem, moveVia, normBox, parseAnn, recolor, rotOf, rotateItem, scaleItem, snapAngle, straighten, unrotate,
  type Ann, type AnnItem, type AnnLine, type AnnText, type Dash, type FontKey, type PenKind, type Pt,
} from "@/lib/annot";
import { bgSvg } from "@/lib/free/render";
import { FREE_K } from "@/lib/free/toAnn";
import type { FreeBg, FreeDoc } from "@/lib/free/types";
import { useEditorStore } from "@/store/editor";

export type Edit = { pos: number; att: string; ann: string | null };

type Tool = "select" | "pen" | "marker" | "text" | "line" | "arrow" | "rect" | "ellipse" | "check" | "cross" | "rubber" | "erase";
type Icon = ComponentType<{ size?: number }>;

const COLORS = ["#1f2937", "#2563eb", "#dc2626", "#16a34a", "#ea580c", "#9333ea"];
const MARKER_COLORS = ["#fde047", "#86efac", "#f9a8d4", "#93c5fd", "#fdba74", "#c4b5fd"];
const WIDTHS = [1.5, 2, 3, 5, 8, 12];
const MARKER_W = [14, 22, 34];
const ERASE_R = [2, 4, 8, 16, 30, 50];
const TEXT_BG: [string | undefined, string][] = [[undefined, "Ohne"], ["#ffffff", "Weiß"], ["#fef08a", "Gelb"], ["#bfdbfe", "Blau"], ["#fecaca", "Rot"]];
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
  { id: "rubber", icon: Eraser, label: "Radierer" },
  { id: "erase", icon: Trash2, label: "Löschen" },
];

type TS = { h: number; b: boolean; i: boolean; u: boolean; ff: FontKey; al: "l" | "c" | "r"; bg?: string; bd: boolean; lh: number };
const TS0: TS = { h: 28, b: false, i: false, u: false, ff: "sans", al: "l", bd: false, lh: LH };
type Typing = TS & { x: number; y: number; s: string; i0: number; c: string; rot?: number };
/** Hilfslinie am linken Rand der Textfelder */
type Guide = { x: number; y1: number; y2: number };

type Drag =
  | { kind: "move"; i: number; start: Pt; base: AnnItem[]; moved: boolean; tapEdit?: boolean }
  | { kind: "place"; i: number; start: Pt; base: AnnItem[] }
  | { kind: "resize"; i: number; start: Pt; base: AnnItem[] }
  | { kind: "rotate"; i: number; base: AnnItem[]; c: Pt; a0: number }
  | { kind: "end"; i: number; which: "a" | "b"; base: AnnItem[] }
  | { kind: "via"; i: number; idx: number; base: AnnItem[] }
  | { kind: "tap"; cx: number; cy: number; p: Pt; i: number }
  | { kind: "tmove"; start: Pt; x0: number; y0: number }
  | { kind: "trot"; c: Pt; a0: number; rot0: number }
  | { kind: "erase"; list: AnnItem[]; changed: boolean }
  | { kind: "rub"; list: AnnItem[]; changed: boolean; last: Pt }
  | { kind: "pen"; pts: Pt[]; pr?: number[]; straight?: boolean; end?: Pt }
  | { kind: "shape"; a: Pt; b: Pt; pts: Pt[]; straight?: boolean };
type View = { s: number; tx: number; ty: number };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const r2 = (v: number) => Math.round(v * 100) / 100;
// Halten = gerade: erst nach ruhigem Liegen, und nur bei einem Strich, der schon ein Stück lang ist; Wackeln beim Stillhalten zählt nicht
const HOLD_MS = 650;
const HOLD_MOVE = 2.5;
const HOLD_MIN_PX = 28;

/** Bild ausfüllen: Stift, Marker, Formen, Haken, Text; Auswählen, Drehen und Ändern; Zoomen und Bewegen außerhalb des Blatts */
export function Annotate({ e, onClose, free }: { e: Edit; onClose: () => void; /** Papier-Modus: Freihand-Fläche statt Bild */ free?: { doc: FreeDoc; onSave: (d: FreeDoc) => void } }) {
  const editor = useEditorStore((s) => s.editor);
  const [url, setUrl] = useState<string | null>(null);
  const [size, setSize] = useState<[number, number]>(free ? [ANN_W, free.doc.h * FREE_K] : [1000, 750]);
  const [fbg, setFbg] = useState<FreeBg>(free?.doc.bg ?? "kariert");
  const [hist, setHist] = useState<{ stack: AnnItem[][]; i: number }>(() => ({ stack: [parseAnn(e.ann)?.items ?? []], i: 0 }));
  const items = hist.stack[hist.i]!;
  const [draft, setDraft] = useState<AnnItem[] | null>(null);
  const [tool, setTool] = useState<Tool>(free ? "pen" : "select");
  const [color, setColor] = useState(COLORS[0]!);
  const [w, setW] = useState(3);
  const [mw, setMw] = useState(22);
  const [tx, setTx] = useState<TS>(TS0);
  const [markH, setMarkH] = useState(46);
  const [markBadge, setMarkBadge] = useState(false);
  const [dash, setDash] = useState<Dash | undefined>(undefined);
  const [fillShape, setFillShape] = useState(false);
  const [solidHead, setSolidHead] = useState(true);
  const [doubleHead, setDoubleHead] = useState(false);
  const [curvy, setCurvy] = useState(false);
  const [eraseR, setEraseR] = useState(8);
  const [penKind, setPenKind] = useState<PenKind>("ball");
  const [penOnly, setPenOnly] = useState(() => {
    try {
      return localStorage.getItem("nodra-ann-pen") === "1";
    } catch {
      return false;
    }
  });
  const [toast, setToast] = useState<string | null>(null);
  const [hover, setHover] = useState<Pt | null>(null);
  const [guide, setGuide] = useState<Guide | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [typing, setTyping] = useState<Typing | null>(null);
  const [caret, setCaret] = useState(0);
  const [view, setView] = useState<View>({ s: 1, tx: 0, ty: 0 });
  const [vp, setVp] = useState<[number, number]>([800, 600]);
  const [hintOn, setHintOn] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setHintOn(false), 7000);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const vpRef = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const ptrs = useRef(new Map<number, Pt>());
  const ptrTypes = useRef(new Map<number, string>());
  const mode = useRef<"none" | "pan" | "pinch" | "tool">("none");
  const g0 = useRef<{ view: View; dist: number; c: Pt; start: Pt } | null>(null);
  const lastTap = useRef<{ t: number; i: number }>({ t: 0, i: -1 });
  const dragRef = useRef<Drag | null>(null);
  dragRef.current = drag;
  const setDragNow = (d: Drag | null) => {
    dragRef.current = d;
    setDrag(d);
  };
  const lastColors = useRef<Record<string, string>>({ pen: COLORS[0]!, marker: MARKER_COLORS[0]!, check: "#16a34a", cross: "#dc2626" });
  const colorGroup = (t: Tool) => (t === "marker" ? "marker" : t === "check" ? "check" : t === "cross" ? "cross" : "pen");
  const hold = useRef<{ timer: number; x: number; y: number }>({ timer: 0, x: 0, y: 0 });
  const unitRef = useRef(1);
  /** Antippen neben dem Blatt (ohne Ziehen) wählt ab */
  const panTap = useRef(false);

  useEffect(() => (free ? undefined : watchAttachmentUrl(e.att, setUrl)), [e.att, free]);
  useEffect(() => {
    if (!url || free) return;
    const im = new Image();
    im.onload = () => setSize([im.naturalWidth, im.naturalHeight]);
    im.src = url;
  }, [url, free]);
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
  // Freihand-Blatt: an der Breite ausgerichtet, nach unten verschiebbar; Bild: ganz im Fenster
  const fitW = free ? Math.max(120, Math.min(vp[0] - 24, 1100)) : Math.max(120, Math.min(vp[0] - 24, (vp[1] - 24) * ratio));
  const fitH = fitW / ratio;
  const baseL = (vp[0] - fitW) / 2;
  const baseT = free && fitH > vp[1] - 24 ? 12 : (vp[1] - fitH) / 2;
  const unit = (fitW * view.s) / ANN_W; // Bildschirm-Pixel je Einheit
  unitRef.current = unit;
  const work = draft ?? items;

  const commit = useCallback((next: AnnItem[]) => {
    if (free) {
      // Blatt wächst mit, wenn nahe am unteren Rand gezeichnet wird
      let m = 0;
      for (const it of next) {
        const b = itemBox(it);
        m = Math.max(m, b.y + b.h);
      }
      setSize(([w0, h0]) => (m > h0 - 40 ? [w0, Math.ceil((m + 250) / 100) * 100] : [w0, h0]));
    }
    setHist((h) => ({ stack: [...h.stack.slice(0, h.i + 1), next].slice(-60), i: Math.min(h.i + 1, 59) }));
    setDraft(null);
  }, [free]);
  const undo = () => {
    setTyping(null);
    setGuide(null);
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
  const fit = () => {
    if (free && fitH > vp[1] - 24) {
      const k = (vp[1] - 24) / fitH;
      setView({ s: k, tx: (fitW - fitW * k) / 2, ty: 0 });
    } else setView({ s: 1, tx: 0, ty: 0 });
  };

  // Auswahl, Rahmen und Griffe
  const selItem = sel !== null ? work[sel] : undefined;
  const pad = 5 / Math.max(0.05, unit);
  const handleR = 9 / Math.max(0.05, unit);
  /** Punkt aus dem Rahmen des Elements auf das Blatt (mit Drehung) */
  const toWorld = (it: AnnItem, p: Pt): Pt => {
    const r = rotOf(it);
    if (!r) return p;
    const a = (r.rot * Math.PI) / 180;
    const dx = p[0] - r.cx;
    const dy = p[1] - r.cy;
    return [r.cx + dx * Math.cos(a) - dy * Math.sin(a), r.cy + dx * Math.sin(a) + dy * Math.cos(a)];
  };
  const frame = (it: AnnItem) => {
    const b = itemBox(it);
    return { b, resize: [b.x + b.w + pad, b.y + b.h + pad] as Pt, rotate: [b.x + b.w / 2, b.y - pad - 24 / Math.max(0.05, unit)] as Pt, c: [b.x + b.w / 2, b.y + b.h / 2] as Pt };
  };

  const handleAt = (p: Pt, t: number): { kind: "resize" } | { kind: "rotate" } | { kind: "end"; which: "a" | "b" } | { kind: "via"; idx: number } | { kind: "mid" } | null => {
    if (sel === null) return null;
    const it = work[sel];
    if (!it) return null;
    if (it.t === "l") {
      if (Math.hypot(p[0] - it.a[0], p[1] - it.a[1]) < t * 1.4) return { kind: "end", which: "a" };
      if (Math.hypot(p[0] - it.b[0], p[1] - it.b[1]) < t * 1.4) return { kind: "end", which: "b" };
      const vi = (it.v ?? []).findIndex((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < t * 1.3);
      if (vi >= 0) return { kind: "via", idx: vi };
      const m = lineMid(it);
      if (Math.hypot(p[0] - m[0], p[1] - m[1]) < t * 1.3) return { kind: "mid" };
      return null;
    }
    const f = frame(it);
    const rp = toWorld(it, f.rotate);
    if (Math.hypot(p[0] - rp[0], p[1] - rp[1]) < t * 1.5) return { kind: "rotate" };
    const sp = toWorld(it, f.resize);
    return Math.hypot(p[0] - sp[0], p[1] - sp[1]) < t * 1.6 ? { kind: "resize" } : null;
  };

  /** Textfelder rasten nur an der Hilfslinie am linken Rand anderer Textfelder ein, nicht aneinander: nur die x-Position wird gezogen */
  const snapText = (list: AnnItem[], skip: number, nx: number, ny: number, it: AnnText): { dx: number; guide: Guide | null } => {
    if (it.rot) return { dx: 0, guide: null };
    const thr = 9 / Math.max(0.05, unit);
    let best: number | null = null;
    let bd = thr;
    list.forEach((o, j) => {
      if (j === skip || o.t !== "x" || o.rot) return;
      const d = Math.abs(o.x - nx);
      if (d < bd) {
        bd = d;
        best = o.x;
      }
    });
    if (best === null) return { dx: 0, guide: null };
    const bx: number = best;
    const mb = itemBox({ ...it, x: bx, y: ny });
    let y1 = mb.y;
    let y2 = mb.y + mb.h;
    list.forEach((o, j) => {
      if (j === skip || o.t !== "x" || o.rot || Math.abs(o.x - bx) > 0.6) return;
      const b = itemBox(o);
      y1 = Math.min(y1, b.y);
      y2 = Math.max(y2, b.y + b.h);
    });
    return { dx: bx - nx, guide: { x: bx, y1, y2 } };
  };

  // ——— Text ———
  const typingAt = useRef(0);
  const startTyping = (t: Typing) => {
    typingAt.current = Date.now();
    setSel(null);
    setCaret(t.s.length);
    setTyping(t);
  };
  const textOf = (t: Typing): AnnText => ({
    t: "x", x: t.x, y: t.y, s: t.s, c: t.c, h: t.h,
    ...(t.b ? { b: true } : {}), ...(t.i ? { i: true } : {}), ...(t.u ? { u: true } : {}),
    ...(t.ff !== "sans" ? { ff: t.ff } : {}), ...(t.al !== "l" ? { al: t.al } : {}), ...(t.bg ? { bg: t.bg } : {}), ...(t.bd ? { bd: true } : {}),
    ...(Math.abs(t.lh - LH) > 0.004 ? { lh: r2(t.lh) } : {}),
    ...(t.rot ? { rot: t.rot } : {}),
  });
  const typingFrom = (it: AnnText, i0: number): Typing => ({ x: it.x, y: it.y, s: it.s, i0, c: it.c, h: it.h, b: !!it.b, i: !!it.i, u: !!it.u, ff: it.ff ?? "sans", al: it.al ?? "l", bg: it.bg, bd: !!it.bd, lh: it.lh ?? LH, ...(it.rot ? { rot: it.rot } : {}) });
  // Griffe am Textfeld, während man darin schreibt: Verschieben (links oben) und Drehen (oben)
  const typingObj = typing ? textOf(typing) : null;
  const typingHandles = typingObj
    ? (() => {
        const b = itemBox(typingObj);
        const g = 22 / Math.max(0.05, unit);
        return { b, move: toWorld(typingObj, [b.x - g * 0.7, b.y - g * 0.7]), rotate: toWorld(typingObj, [b.x + b.w / 2, b.y - g * 1.6]), c: [b.x + b.w / 2, b.y + b.h / 2] as Pt };
      })()
    : null;
  const typingHandleAt = (p: Pt, t: number): "move" | "rotate" | null => {
    if (!typingHandles) return null;
    if (Math.hypot(p[0] - typingHandles.rotate[0], p[1] - typingHandles.rotate[1]) < t * 1.5) return "rotate";
    if (Math.hypot(p[0] - typingHandles.move[0], p[1] - typingHandles.move[1]) < t * 1.5) return "move";
    return null;
  };

  // Lage des Textfelds im Blatt. Das Feld wird in Blatteinheiten gesetzt (1 Einheit = 1 Pixel) und dann auf die Blattgröße verkleinert:
  // So bricht die Schrift genauso um und ist genauso breit wie im fertigen Text, auch bei kleiner Schrift.
  const sc = fitW / ANN_W;
  const taOuter = typing ? { left: `${(typing.x / ANN_W) * 100}%`, top: `${(typing.y / H) * 100}%`, width: 0, height: 0, transform: `scale(${sc})`, transformOrigin: "0 0" } : null;
  const taInner =
    typing && typingHandles
      ? {
          // der erste Zeilenabstand sitzt in der Zeile, daher nach oben ausgleichen
          marginTop: `${-((typing.lh - LH) / 2) * typing.h}px`,
          ...(typing.rot ? { transform: `rotate(${typing.rot}deg)`, transformOrigin: `${typingHandles.c[0] - typing.x}px ${typingHandles.c[1] - typing.y}px` } : {}),
        }
      : null;
  const taWidth = typingObj ? Math.max(textGeom(typingObj).w, typing!.h * 2) + typing!.h * 0.7 : 0;
  /** Wo der Cursor steht (in Blattpixeln im Feld): damit man ihn auch auf unruhigem Hintergrund sieht */
  const caretPos = (() => {
    if (!typing) return null;
    const c = Math.min(caret, typing.s.length);
    const before = typing.s.slice(0, c).split("\n");
    const li = before.length - 1;
    const wOf = (t: string) => textWidth(t, typing.h, typing.b, typing.i, typing.ff);
    const lw = wOf(typing.s.split("\n")[li] ?? "");
    const off = typing.al === "c" ? (taWidth - lw) / 2 : typing.al === "r" ? taWidth - lw : 0;
    const step = typing.h * typing.lh;
    const hh = typing.h * 1.15;
    return { x: off + wOf(before[li]!), y: li * step + (step - hh) / 2, h: hh, line: li + 1, col: before[li]!.length + 1 };
  })();

  const commitText = () => {
    if (!typing) return;
    const t = typing;
    setTyping(null);
    setGuide(null);
    const next = items.slice();
    if (!t.s.trim()) {
      if (t.i0 >= 0) {
        next.splice(t.i0, 1);
        commit(next);
        setSel(null);
      }
      return;
    }
    const ent = textOf(t);
    if (t.i0 >= 0) next[t.i0] = ent;
    else next.push(ent);
    commit(next);
    setSel(t.i0 >= 0 ? t.i0 : next.length - 1);
  };

  // ——— Halten = gerade Linie ———
  const clearHold = () => {
    if (hold.current.timer) clearTimeout(hold.current.timer);
    hold.current.timer = 0;
  };
  const armHold = (ev: { clientX: number; clientY: number }) => {
    clearHold();
    hold.current.x = ev.clientX;
    hold.current.y = ev.clientY;
    hold.current.timer = window.setTimeout(() => {
      hold.current.timer = 0;
      const d = dragRef.current;
      if (!d || (d.kind !== "pen" && d.kind !== "shape") || d.straight) return;
      let len = 0;
      if (d.kind === "pen") for (let i = 1; i < d.pts.length; i++) len += Math.hypot(d.pts[i]![0] - d.pts[i - 1]![0], d.pts[i]![1] - d.pts[i - 1]![1]);
      else len = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]);
      // zu kurz: noch kein Strich, den man gerade ziehen wollte
      if (len * unitRef.current < HOLD_MIN_PX) return;
      setDragNow({ ...d, straight: true });
    }, HOLD_MS);
  };

  // ——— Neue Elemente aus den Einstellungen ———
  const makeItem = (d: Drag & { kind: "pen" | "shape" }): AnnItem | null => {
    if (d.kind === "pen") {
      const pts = d.straight ? [d.pts[0]!, d.end ?? d.pts[d.pts.length - 1]!] : d.pts;
      if (tool === "marker") return { t: "s", c: color, w: mw, pts, o: 0.5, m: true };
      // Druck zählt nur beim Pinsel; sonst bleibt der Strich gleichmäßig dick (Strichlinien bleiben gestrichelt)
      const pr = penKind === "brush" && !d.straight && d.pr && d.pr.length === pts.length ? d.pr : undefined;
      return { t: "s", c: color, w, pts, ...(penKind !== "ball" ? { pk: penKind } : {}), ...(dash && penKind === "ball" ? { d: dash } : {}), ...(pr ? { pr } : {}) };
    }
    const dx = d.b[0] - d.a[0];
    const dy = d.b[1] - d.a[1];
    if (tool === "line" || tool === "arrow") {
      if (Math.hypot(dx, dy) < 6) return null;
      let a = d.a;
      let b = d.b;
      let v: Pt[] | undefined;
      if (d.straight) b = snapAngle(a, b);
      else if (curvy && d.pts.length > 3) {
        const f = fitLine(d.pts);
        a = f.a;
        b = f.b;
        v = f.v;
      }
      const it: AnnLine = { t: "l", c: color, w, a, b, ...(v ? { v } : {}), ...(dash ? { d: dash } : {}) };
      if (tool === "arrow") {
        it.ar = true;
        if (solidHead) it.ah = "solid";
        if (doubleHead) it.a2 = true;
      }
      return it;
    }
    if (Math.hypot(dx, dy) < 6) return null;
    return { t: tool === "ellipse" ? "e" : "r", c: color, w, x: d.a[0], y: d.a[1], bw: dx, bh: dy, ...(fillShape ? { f: true } : {}), ...(dash ? { d: dash } : {}) };
  };

  const placeMark = (list: AnnItem[], p: Pt): AnnItem[] => [...list, { t: "k", mk: tool === "check" ? "check" : "cross", x: p[0], y: p[1], s: markH, c: color, ...(markBadge ? { bg: true } : {}) }];

  const beginText = (p: Pt) => {
    // neues Textfeld: am linken Rand der anderen einrasten
    const proto: AnnText = { t: "x", x: p[0], y: p[1], s: "", c: color, h: tx.h, ...(tx.ff !== "sans" ? { ff: tx.ff } : {}) };
    const sn = snapText(items, -1, p[0], p[1], proto);
    setGuide(sn.guide);
    startTyping({ ...tx, x: p[0] + sn.dx, y: p[1], s: "", i0: -1, c: color });
  };

  const toolDown = (ev: React.PointerEvent) => {
    const p = toLocal(ev);
    const touch = ev.pointerType === "touch";
    const t = tol(touch);
    // Beim Schreiben: Griffe am Textfeld zum Verschieben und Drehen, ohne die Eingabe zu beenden
    if (typing && typingHandles) {
      const th = typingHandleAt(p, t);
      if (th === "move") {
        setDragNow({ kind: "tmove", start: p, x0: typing.x, y0: typing.y });
        return;
      }
      if (th === "rotate") {
        setDragNow({ kind: "trot", c: typingHandles.c, a0: Math.atan2(p[1] - typingHandles.c[1], p[0] - typingHandles.c[0]), rot0: typing.rot ?? 0 });
        return;
      }
    }
    if (typing) commitText();
    const list = items;

    // Das gewählte Element lässt sich mit jedem Werkzeug ändern (Griffe, Verschieben), ohne erst „Auswählen“ zu nehmen
    if (sel !== null && list[sel] && (tool === "select" || tool === "text" || tool === "check" || tool === "cross")) {
      const h = handleAt(p, t);
      if (h) {
        if (h.kind === "resize") setDragNow({ kind: "resize", i: sel, start: p, base: list });
        else if (h.kind === "rotate") {
          const c = frame(list[sel]!).c;
          setDragNow({ kind: "rotate", i: sel, base: list, c, a0: Math.atan2(p[1] - c[1], p[0] - c[0]) });
        } else if (h.kind === "end") setDragNow({ kind: "end", i: sel, which: h.which, base: list });
        else if (h.kind === "via") setDragNow({ kind: "via", i: sel, idx: h.idx, base: list });
        else {
          // Mitte einer Linie anfassen: neuer Zwischenpunkt, der sich ziehen lässt
          const li = list[sel]!;
          if (li.t === "l") {
            const ins = insertVia(li);
            const base = list.map((it, j) => (j === sel ? ins.it : it));
            setDraft(base);
            setDragNow({ kind: "via", i: sel, idx: ins.idx, base });
          }
        }
        return;
      }
      // auch der Rand um das gewählte Element zählt, damit es sich gut greifen lässt
      const selB = itemBox(list[sel]!);
      const sq = unrotate(list[sel]!, p);
      const inFrame = list[sel]!.t !== "l" && sq[0] >= selB.x - pad * 2 && sq[0] <= selB.x + selB.w + pad * 2 && sq[1] >= selB.y - pad * 2 && sq[1] <= selB.y + selB.h + pad * 2;
      if (tool !== "select" && (hitTop(list, p, t) === sel || inFrame)) {
        const it = list[sel]!;
        setDragNow({ kind: "move", i: sel, start: p, base: list, moved: false, tapEdit: tool === "text" && it.t === "x" });
        return;
      }
    }

    if (tool === "rubber") {
      setHover(p);
      const next = eraseAt(list, p, eraseR);
      setDraft(next ?? list);
      setDragNow({ kind: "rub", list: next ?? list, changed: !!next, last: p });
      setSel(null);
      return;
    }
    if (tool === "erase") {
      const i = hitTop(list, p, t);
      const next = i >= 0 ? list.filter((_, j) => j !== i) : list;
      setDraft(next);
      setDragNow({ kind: "erase", list: next, changed: i >= 0 });
      setSel(null);
      return;
    }
    if (tool === "select") {
      const i = hitTop(list, p, t);
      if (i < 0) {
        setSel(null);
        lastTap.current = { t: 0, i: -1 };
        // Ziehen auf leerer Fläche bewegt das Blatt
        mode.current = "pan";
        g0.current = { view, dist: 0, c: [0, 0], start: [ev.clientX, ev.clientY] };
        return;
      }
      const now = Date.now();
      const it = list[i]!;
      if (it.t === "x" && lastTap.current.i === i && now - lastTap.current.t < 380) {
        startTyping(typingFrom(it, i));
        setDragNow(null);
        return;
      }
      lastTap.current = { t: now, i };
      setSel(i);
      setDragNow({ kind: "move", i, start: p, base: list, moved: false });
      return;
    }
    if (tool === "text") {
      // Erst beim Loslassen schreiben: ein Ziehen bewegt nur das Blatt und setzt nichts
      const i = hitTop(list, p, t);
      setDragNow({ kind: "tap", cx: ev.clientX, cy: ev.clientY, p, i: i >= 0 && list[i]!.t === "x" ? i : -1 });
      return;
    }
    if (tool === "check" || tool === "cross") {
      const i = hitTop(list, p, t);
      if (i >= 0 && list[i]!.t === "k") {
        // vorhandenen Haken oder vorhandenes Kreuz antippen: auswählen und verschieben, nicht noch einen daneben setzen
        setSel(i);
        setDragNow({ kind: "move", i, start: p, base: list, moved: false });
        return;
      }
      const next = placeMark(list, p);
      setDraft(next);
      setSel(next.length - 1);
      setDragNow({ kind: "place", i: next.length - 1, start: p, base: next });
      return;
    }
    setSel(null);
    if (tool === "pen" || tool === "marker") {
      setDragNow({ kind: "pen", pts: [p], ...(ev.pointerType === "pen" ? { pr: [ev.pressure || 0.5] } : {}) });
      armHold(ev);
    } else {
      setDragNow({ kind: "shape", a: p, b: p, pts: [p] });
      if (tool === "line" || tool === "arrow") armHold(ev);
    }
  };

  const toolMove = (ev: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    if (d.kind === "tap") {
      if (Math.hypot(ev.clientX - d.cx, ev.clientY - d.cy) > 8) {
        mode.current = "pan";
        g0.current = { view, dist: 0, c: [0, 0], start: [d.cx, d.cy] };
        setDragNow(null);
        setView(clampView({ s: view.s, tx: view.tx + (ev.clientX - d.cx), ty: view.ty + (ev.clientY - d.cy) }));
      }
      return;
    }
    const p = toLocal(ev);
    if (d.kind === "pen") {
      if (d.straight) return setDragNow({ ...d, end: snapAngle(d.pts[0]!, p) });
      // alle Zwischenpunkte des Stifts mitnehmen: feiner und genauer; je näher herangezoomt, desto dichter
      const native = ev.nativeEvent as PointerEvent;
      const list = typeof native.getCoalescedEvents === "function" ? native.getCoalescedEvents() : [];
      const evs = list.length ? list : [native];
      const minD = Math.max(0.12, 0.7 / Math.max(0.05, unit));
      const pts = d.pts.slice();
      const pr = d.pr ? d.pr.slice() : undefined;
      for (const ce of evs) {
        const q = toLocal(ce);
        const l = pts[pts.length - 1]!;
        if (Math.hypot(q[0] - l[0], q[1] - l[1]) < minD) continue;
        pts.push(q);
        if (pr) pr.push(ce.pressure || 0.5);
      }
      if (pts.length === d.pts.length) return;
      if (Math.hypot(ev.clientX - hold.current.x, ev.clientY - hold.current.y) > HOLD_MOVE) armHold(ev);
      setDragNow({ kind: "pen", pts, ...(pr ? { pr } : {}) });
    } else if (d.kind === "shape") {
      if (d.straight) return setDragNow({ ...d, b: p });
      if (Math.hypot(ev.clientX - hold.current.x, ev.clientY - hold.current.y) > HOLD_MOVE && (tool === "line" || tool === "arrow")) armHold(ev);
      setDragNow({ kind: "shape", a: d.a, b: p, pts: curvy ? [...d.pts, p] : d.pts });
    } else if (d.kind === "move" || d.kind === "place") {
      let dx = p[0] - d.start[0];
      const dy = p[1] - d.start[1];
      if (d.kind === "move") {
        if (!d.moved && Math.hypot(dx, dy) * unit < 4) return;
        if (!d.moved) setDragNow({ ...d, moved: true });
      }
      const base = d.base[d.i]!;
      if (base.t === "x") {
        const sn = snapText(d.base, d.i, base.x + dx, base.y + dy, base);
        dx += sn.dx;
        setGuide(sn.guide);
      }
      setDraft(d.base.map((it, j) => (j === d.i ? moveItem(it, dx, dy) : it)));
    } else if (d.kind === "resize") {
      const base = d.base[d.i]!;
      if (base.t === "r" || base.t === "e") {
        const bx = normBox(base.x, base.y, base.bw, base.bh);
        setDraft(d.base.map((it, j) => (j === d.i ? { ...base, x: bx.x, y: bx.y, bw: Math.max(6, p[0] - bx.x), bh: Math.max(6, p[1] - bx.y) } : it)));
      } else {
        const b = itemBox(base);
        const q = unrotate(base, p);
        const s0 = unrotate(base, d.start);
        const vx = s0[0] - b.x;
        const vy = s0[1] - b.y;
        const l2 = vx * vx + vy * vy || 1;
        const k = clamp(((q[0] - b.x) * vx + (q[1] - b.y) * vy) / l2, 0.15, 12);
        setDraft(d.base.map((it, j) => (j === d.i ? scaleItem(base, k) : it)));
      }
    } else if (d.kind === "rotate") {
      let ang = Math.atan2(p[1] - d.c[1], p[0] - d.c[0]) - d.a0;
      const step = Math.PI / 12;
      const near = Math.round(ang / step) * step;
      if (Math.abs(near - ang) < 0.07) ang = near;
      const base = d.base[d.i]!;
      setDraft(d.base.map((it, j) => (j === d.i ? rotateItem(base, ang) : it)));
    } else if (d.kind === "end") {
      const base = d.base[d.i]!;
      if (base.t !== "l") return;
      setDraft(d.base.map((it, j) => (j === d.i ? { ...base, [d.which]: p } : it)));
    } else if (d.kind === "via") {
      const base = d.base[d.i]!;
      if (base.t !== "l") return;
      setDraft(d.base.map((it, j) => (j === d.i ? moveVia(base, d.idx, p) : it)));
    } else if (d.kind === "tmove" && typing) {
      const dx = p[0] - d.start[0];
      const dy = p[1] - d.start[1];
      let nx = d.x0 + dx;
      const ny = d.y0 + dy;
      const sn = snapText(items, typing.i0, nx, ny, textOf(typing));
      nx += sn.dx;
      setGuide(sn.guide);
      setTyping({ ...typing, x: nx, y: ny });
    } else if (d.kind === "trot" && typing) {
      let deg = d.rot0 + ((Math.atan2(p[1] - d.c[1], p[0] - d.c[0]) - d.a0) * 180) / Math.PI;
      deg = ((deg % 360) + 360) % 360;
      if (deg > 180) deg -= 360;
      const near = Math.round(deg / 15) * 15;
      if (Math.abs(near - deg) < 4) deg = near;
      setTyping({ ...typing, rot: Math.abs(deg) < 0.05 ? undefined : deg });
    } else if (d.kind === "erase") {
      const i = hitTop(d.list, p, tol(ev.pointerType === "touch"));
      if (i >= 0) {
        const next = d.list.filter((_, j) => j !== i);
        setDraft(next);
        setDragNow({ kind: "erase", list: next, changed: true });
      }
    } else if (d.kind === "rub") {
      setHover(p);
      // auch zwischen zwei Messpunkten radieren, damit schnelle Züge keine Lücken lassen
      const native = ev.nativeEvent as PointerEvent;
      const list = typeof native.getCoalescedEvents === "function" ? native.getCoalescedEvents() : [];
      let cur = d.list;
      let changed = d.changed;
      let last = d.last;
      for (const ce of list.length ? list : [native]) {
        const q = toLocal(ce);
        // von der letzten Stelle bis hierher, damit schnelle Züge keine Lücken und Stufen lassen
        const next = eraseAt(cur, q, eraseR, last);
        last = q;
        if (next) {
          cur = next;
          changed = true;
        }
      }
      setDragNow({ kind: "rub", list: cur, changed, last });
      if (cur !== d.list) setDraft(cur);
    }
  };

  const toolUp = () => {
    clearHold();
    const d = dragRef.current;
    setDragNow(null);
    setHover(null);
    if (!d) return;
    if (d.kind !== "pen" && d.kind !== "shape") setGuide(null);
    if (d.kind === "tmove" || d.kind === "trot") return;
    if (d.kind === "tap") {
      const it = d.i >= 0 ? items[d.i] : undefined;
      if (it?.t === "x") startTyping(typingFrom(it, d.i));
      else beginText(d.p);
      return;
    }
    if (d.kind === "via") {
      const cur = draft?.[d.i];
      const cleaned = cur?.t === "l" ? cleanVia(cur) : null;
      if (draft && cleaned && JSON.stringify(cleaned) !== JSON.stringify(items[d.i])) commit(draft.map((it, j) => (j === d.i ? cleaned : it)));
      else setDraft(null);
      return;
    }
    if (d.kind === "pen" || d.kind === "shape") {
      const it = makeItem(d);
      if (it) commit([...items, it]);
      else setDraft(null);
    } else if (d.kind === "move" && !d.moved && d.tapEdit) {
      const it = items[d.i];
      if (it?.t === "x") startTyping(typingFrom(it, d.i));
      setDraft(null);
    } else if (d.kind === "move" || d.kind === "place" || d.kind === "resize" || d.kind === "end" || d.kind === "rotate") {
      if (draft) commit(draft);
      else setDraft(null);
    } else if (d.kind === "erase" || d.kind === "rub") {
      if (d.changed) commit(d.list);
      else setDraft(null);
    }
  };

  // Zeiger auf der ganzen Fläche: auf dem Blatt arbeitet das Werkzeug, daneben und mit zwei Fingern bewegt und zoomt man
  const onDown = (ev: React.PointerEvent) => {
    if ((ev.target as HTMLElement).closest("textarea")) return;
    const ty = ev.pointerType;
    ptrTypes.current.set(ev.pointerId, ty);
    // Handfläche beim Schreiben mit dem Stift: Finger werden ignoriert, solange der Stift auf dem Blatt ist
    if (ty === "touch" && [...ptrTypes.current.values()].includes("pen")) return;
    if (ty === "pen") {
      // Hand lag schon auf dem Display: deren Berührungen verwerfen, der Stift zeichnet sofort
      let dropped = false;
      for (const [id, k] of [...ptrTypes.current]) {
        if (k !== "touch") continue;
        ptrTypes.current.delete(id);
        ptrs.current.delete(id);
        dropped = true;
      }
      if (dropped) {
        clearHold();
        setDragNow(null);
        setDraft(null);
        mode.current = "none";
      }
      try {
        if (localStorage.getItem("nodra-ann-pen") === null) {
          localStorage.setItem("nodra-ann-pen", "1");
          setPenOnly(true);
          setToast("Stift erkannt: „Nur Stift“ ist an, der Finger bewegt das Blatt. Oben lässt sich das umschalten.");
        }
      } catch {}
    }
    const vpEl = vpRef.current!;
    vpEl.setPointerCapture(ev.pointerId);
    ptrs.current.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (ptrs.current.size >= 2) {
      // zweiter Finger: Werkzeug abbrechen, zoomen
      clearHold();
      setDragNow(null);
      setDraft(null);
      setGuide(null);
      const [a, b] = [...ptrs.current.values()];
      mode.current = "pinch";
      g0.current = { view, dist: Math.hypot(a![0] - b![0], a![1] - b![1]) || 1, c: [(a![0] + b![0]) / 2, (a![1] + b![1]) / 2], start: [0, 0] };
      return;
    }
    const fingerPan = ty === "touch" && penOnly && tool !== "select";
    if (ev.button === 1 || (ev.button === 0 && (!inSheet(ev) || fingerPan))) {
      mode.current = "pan";
      panTap.current = true;
      g0.current = { view, dist: 0, c: [0, 0], start: [ev.clientX, ev.clientY] };
      return;
    }
    if (ev.button > 0) return;
    mode.current = "tool";
    toolDown(ev);
  };
  const onMove = (ev: React.PointerEvent) => {
    if (tool === "rubber" && ev.pointerType === "mouse" && sheet.current && inSheet(ev)) setHover(toLocal(ev));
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
      if (Math.hypot(ev.clientX - g.start[0], ev.clientY - g.start[1]) > 6) panTap.current = false;
      setView(clampView({ s: g.view.s, tx: g.view.tx + (ev.clientX - g.start[0]), ty: g.view.ty + (ev.clientY - g.start[1]) }));
    } else if (mode.current === "tool") toolMove(ev);
  };
  const onUp = (ev: React.PointerEvent) => {
    ptrTypes.current.delete(ev.pointerId);
    if (!ptrs.current.has(ev.pointerId)) return;
    ptrs.current.delete(ev.pointerId);
    if (mode.current === "tool") toolUp();
    if (mode.current === "pan" && panTap.current && ptrs.current.size === 0) {
      // nur angetippt, nicht gezogen: Auswahl aufheben, Eingabe beenden
      panTap.current = false;
      if (typing) commitText();
      setSel(null);
      setGuide(null);
    }
    if (ptrs.current.size === 0) mode.current = "none";
    else if (mode.current === "pinch" && ptrs.current.size === 1) mode.current = "none"; // nach dem Zoomen nicht mit dem Rest-Finger weiterzeichnen
  };
  const onWheel = (ev: React.WheelEvent) => {
    const box = vpRef.current!.getBoundingClientRect();
    if (ev.ctrlKey || ev.metaKey) {
      setView((v) => zoomAt(v, v.s * Math.exp(-ev.deltaY * 0.0025), ev.clientX - box.left, ev.clientY - box.top));
    } else setView((v) => clampView({ s: v.s, tx: v.tx - ev.deltaX, ty: v.ty - ev.deltaY }));
  };

  // Tastatur (Rechner): Entf löscht die Auswahl, Strg+Z macht rückgängig, Pfeile schieben
  useEffect(() => {
    const k = (ev: KeyboardEvent) => {
      if ((ev.target as HTMLElement | null)?.closest("textarea,input,select")) return;
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z") {
        ev.preventDefault();
        if (ev.shiftKey) redo();
        else undo();
      } else if ((ev.key === "Delete" || ev.key === "Backspace") && sel !== null) {
        ev.preventDefault();
        removeSel();
      } else if (sel !== null && items[sel] && ev.key.startsWith("Arrow")) {
        ev.preventDefault();
        const s = ev.shiftKey ? 10 : 1;
        const dx = ev.key === "ArrowLeft" ? -s : ev.key === "ArrowRight" ? s : 0;
        const dy = ev.key === "ArrowUp" ? -s : ev.key === "ArrowDown" ? s : 0;
        edit((it) => moveItem(it, dx, dy));
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  // ——— Auswahl ändern ———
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
  const reorder = (front: boolean) => {
    if (sel === null || !items[sel]) return;
    const it = items[sel]!;
    const rest = items.filter((_, j) => j !== sel);
    const next = front ? [...rest, it] : [it, ...rest];
    commit(next);
    setSel(front ? next.length - 1 : 0);
  };
  const marker = selItem ? isMarker(selItem) : tool === "marker";
  const pickColor = (c: string) => {
    setColor(c);
    lastColors.current[selItem ? (isMarker(selItem) ? "marker" : selItem.t === "k" ? selItem.mk : "pen") : colorGroup(tool)] = c;
    if (typing) setTyping({ ...typing, c });
    else if (sel !== null) edit((it) => recolor(it, c));
  };
  const pickWidth = (v: number) => {
    if (marker) setMw(v);
    else setW(v);
    if (sel !== null) edit((it) => (it.t === "s" || it.t === "l" || it.t === "r" || it.t === "e" ? { ...it, w: v } : it));
  };
  const pickKind = (k: PenKind) => {
    setPenKind(k);
    if (selItem?.t === "s" && !isMarker(selItem))
      edit((it) => {
        if (it.t !== "s") return it;
        const { pk: _pk, d: _d, ...rest } = it;
        void _pk;
        void _d;
        return { ...rest, ...(k !== "ball" ? { pk: k } : {}), ...(k === "ball" && it.d ? { d: it.d } : {}) };
      });
  };
  const pickDash = (d: Dash | undefined) => {
    setDash(d);
    if (sel !== null) edit((it) => (it.t === "s" || it.t === "l" || it.t === "r" || it.t === "e" ? { ...it, d } : it));
  };
  const toggleFill = () => {
    const on = selItem && (selItem.t === "r" || selItem.t === "e") ? !selItem.f : !fillShape;
    setFillShape(on);
    if (selItem && (selItem.t === "r" || selItem.t === "e")) edit((it) => (it.t === "r" || it.t === "e" ? { ...it, f: on || undefined } : it));
  };
  const setHead = (patch: { solid?: boolean; double?: boolean }) => {
    if (patch.solid !== undefined) setSolidHead(patch.solid);
    if (patch.double !== undefined) setDoubleHead(patch.double);
    if (selItem?.t === "l" && selItem.ar)
      edit((it) => {
        if (it.t !== "l") return it;
        const { ah: _ah, a2: _a2, ...rest } = it;
        void _ah;
        void _a2;
        const solid = patch.solid ?? it.ah === "solid";
        const dbl = patch.double ?? !!it.a2;
        return { ...rest, ...(solid ? { ah: "solid" as const } : {}), ...(dbl ? { a2: true } : {}) };
      });
  };
  const straightenSel = () => edit((it) => (it.t === "l" ? straighten(it) : it));

  const curTx: TS = typing ?? (selItem?.t === "x" ? { h: selItem.h, b: !!selItem.b, i: !!selItem.i, u: !!selItem.u, ff: selItem.ff ?? "sans", al: selItem.al ?? "l", bg: selItem.bg, bd: !!selItem.bd, lh: selItem.lh ?? LH } : tx);
  const cleanText = (it: AnnText): AnnText => {
    const o = { ...it } as AnnText & Record<string, unknown>;
    for (const k of ["b", "i", "u", "bd"] as const) if (!o[k]) delete o[k];
    if (o.ff === "sans") delete o.ff;
    if (o.al === "l") delete o.al;
    if (!o.bg) delete o.bg;
    if (o.lh === undefined || Math.abs(o.lh - LH) < 0.004) delete o.lh;
    else o.lh = r2(o.lh);
    return o;
  };
  const setStyle = (patch: Partial<TS>) => {
    const p = { ...patch };
    if (p.h !== undefined) p.h = clamp(Math.round(p.h), 8, 240);
    if (p.lh !== undefined) p.lh = clamp(r2(p.lh), 0.7, 3);
    setTx((t) => ({ ...t, ...p }));
    if (typing) setTyping({ ...typing, ...p });
    else if (selItem?.t === "x") edit((it) => (it.t === "x" ? cleanText({ ...it, ...p } as AnnText) : it));
  };
  const textSize = (f: (h: number) => number) => setStyle({ h: f(curTx.h) });
  const fns = useRef<Record<string, () => void>>({});
  const repeat = useRef({ t: 0, i: 0 });
  const stopRepeat = () => {
    clearTimeout(repeat.current.t);
    clearInterval(repeat.current.i);
    repeat.current = { t: 0, i: 0 };
  };
  useEffect(() => stopRepeat, []);
  /** Knopf mit Wiederholung beim Halten: jeder Tipp genau ein Schritt */
  const press = (id: string, fn: () => void) => {
    fns.current[id] = fn;
    return {
      onPointerDown: (ev: React.PointerEvent) => {
        if (ev.button > 0) return;
        stopRepeat();
        fns.current[id]!();
        repeat.current.t = window.setTimeout(() => {
          repeat.current.i = window.setInterval(() => fns.current[id]!(), 70);
        }, 420);
      },
      onPointerUp: stopRepeat,
      onPointerLeave: stopRepeat,
      onPointerCancel: stopRepeat,
      onClick: (ev: React.MouseEvent) => {
        if (ev.detail === 0) fns.current[id]!();
      },
    };
  };
  const applyAllText = () => {
    commit(items.map((it) => (it.t === "x" ? cleanText({ ...it, h: curTx.h, b: curTx.b, i: curTx.i, u: curTx.u, ff: curTx.ff, al: curTx.al, bg: curTx.bg, bd: curTx.bd, lh: curTx.lh }) : it)));
    setToast("Stil auf alle Textfelder angewendet.");
  };
  const setMarkS = (v: number) => {
    const n = clamp(Math.round(v), 14, 400);
    setMarkH(n);
    if (selItem?.t === "k") edit((it) => (it.t === "k" ? { ...it, s: n } : it));
  };
  const toggleBadge = () => {
    const on = selItem?.t === "k" ? !selItem.bg : !markBadge;
    setMarkBadge(on);
    if (selItem?.t === "k") edit((it) => (it.t === "k" ? { ...it, bg: on || undefined } : it));
  };

  const toolPick = (t: Tool) => {
    if (typing) commitText();
    lastColors.current[colorGroup(tool)] = color;
    setTool(t);
    setColor(lastColors.current[colorGroup(t)]!);
    setGuide(null);
    if (!["select", "text", "check", "cross"].includes(t)) setSel(null);
  };
  const togglePenOnly = () => {
    const on = !penOnly;
    setPenOnly(on);
    try {
      localStorage.setItem("nodra-ann-pen", on ? "1" : "0");
    } catch {}
    setToast(on ? "Nur Stift: Der Finger bewegt und zoomt das Blatt, gezeichnet wird mit dem Stift." : "Stift und Finger zeichnen.");
  };

  const save = () => {
    let finalItems = items;
    if (typing && typing.s.trim()) {
      const ent = textOf(typing);
      finalItems = typing.i0 >= 0 ? items.map((it, i) => (i === typing.i0 ? ent : it)) : [...items, ent];
    }
    if (free) {
      free.onSave({ v: 1, h: Math.round(size[1] / FREE_K), bg: fbg, items: [], ...(finalItems.length ? { a: finalItems } : {}) });
      onClose();
      return;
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
  const shownItems = useMemo(() => (typing && typing.i0 >= 0 ? work.filter((_, i) => i !== typing.i0) : work), [work, typing]);
  const shown: Ann = { v: 1, items: shownItems };
  const liveSvg = (() => {
    if (!drag || (drag.kind !== "pen" && drag.kind !== "shape")) return "";
    const it = makeItem(drag);
    return it ? itemSvg(it) : "";
  })();

  const ctxSubject: "s" | "m" | "x" | "l" | "b" | "k" | null = typing
    ? "x"
    : selItem
      ? selItem.t === "s"
        ? isMarker(selItem)
          ? "m"
          : "s"
        : selItem.t === "r" || selItem.t === "e"
          ? "b"
          : selItem.t
      : tool === "pen"
        ? "s"
        : tool === "marker"
          ? "m"
          : tool === "text"
            ? "x"
            : tool === "line" || tool === "arrow"
              ? "l"
              : tool === "rect" || tool === "ellipse"
                ? "b"
                : tool === "check" || tool === "cross"
                  ? "k"
                  : null;
  const isArrow = selItem?.t === "l" ? !!selItem.ar : tool === "arrow";
  const strokeSel = selItem && !typing && (selItem.t === "s" || selItem.t === "l" || selItem.t === "r" || selItem.t === "e") ? selItem : null;
  const curW = strokeSel ? strokeSel.w : marker ? mw : w;
  const curDash = strokeSel ? strokeSel.d : dash;
  const curKind: PenKind = selItem?.t === "s" ? (selItem.pk ?? "ball") : penKind;
  const curFill = selItem && (selItem.t === "r" || selItem.t === "e") ? !!selItem.f : fillShape;
  const curSolid = selItem?.t === "l" ? selItem.ah === "solid" : solidHead;
  const curDouble = selItem?.t === "l" ? !!selItem.a2 : doubleHead;
  const curMarkS = selItem?.t === "k" ? selItem.s : markH;
  const curBadge = selItem?.t === "k" ? !!selItem.bg : markBadge;
  const curColor = typing ? typing.c : selItem ? selItem.c : color;
  const palette = marker ? MARKER_COLORS : COLORS;
  const widths = marker ? MARKER_W : WIDTHS;
  const cursor = tool === "select" ? "default" : tool === "text" ? "text" : tool === "erase" ? "pointer" : tool === "rubber" ? "none" : "crosshair";

  const selFrame = selItem && !typing ? frame(selItem) : null;
  const selRot = selItem ? rotOf(selItem) : null;

  const btn = "inline-flex h-10 items-center justify-center rounded-lg text-sm text-text hover:bg-surface2 disabled:opacity-40 [@media(pointer:coarse)]:h-11";
  const chip = (on: boolean) => "inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-sm [@media(pointer:coarse)]:h-10 " + (on ? "bg-accent-soft text-accent" : "text-text hover:bg-surface2");
  const sep = <span className="mx-1 h-6 w-px shrink-0 bg-line" />;

  return (
    <div role="dialog" aria-modal="true" aria-label={free ? "Freihand-Fläche" : "Bild ausfüllen"} data-testid={free ? "free-full" : "img-annotate"} className="fixed inset-0 z-[96] flex flex-col bg-bg pt-[var(--top-gap)]">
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
        <span className="mx-1 h-6 w-px bg-line" />
        <button
          type="button"
          aria-label="Nur Stift"
          aria-pressed={penOnly}
          data-testid="ann-penonly"
          title="Nur mit dem Stift zeichnen, der Finger bewegt und zoomt das Blatt"
          onClick={togglePenOnly}
          className={btn + " gap-1.5 px-2.5 " + (penOnly ? "bg-accent-soft text-accent" : "")}
        >
          <PenTool size={16} /> <span className="hidden md:inline">Nur Stift</span>
        </button>
        {free && (
          <>
            <span className="mx-1 h-6 w-px bg-line" />
            {(["leer", "kariert", "liniert", "punkte"] as FreeBg[]).map((b) => (
              <button key={b} type="button" aria-pressed={fbg === b} data-testid={`ann-bg-${b}`} onClick={() => setFbg(b)} className={btn + " px-2.5 text-xs capitalize " + (fbg === b ? "bg-accent-soft text-accent" : "")}>
                {b}
              </button>
            ))}
            <button type="button" data-testid="ann-grow" onClick={() => setSize(([w0, h0]) => [w0, h0 + 500])} className={btn + " px-2.5 text-xs"}>
              Blatt verlängern
            </button>
          </>
        )}
        <span className="flex-1" />
        <button type="button" onClick={onClose} className="h-10 rounded-lg px-3 text-sm text-muted hover:bg-surface2 [@media(pointer:coarse)]:h-11">
          Abbrechen
        </button>
        <button type="button" data-testid="ann-save" onClick={save} className="h-10 rounded-lg bg-accent px-4 text-sm font-medium text-accent-contrast [@media(pointer:coarse)]:h-11">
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
              className={"inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm [@media(pointer:coarse)]:h-11 " + (tool === id ? "bg-accent text-accent-contrast" : "text-text hover:bg-surface2")}
            >
              <I size={16} /> <span className="hidden lg:inline">{label}</span>
            </button>
          ))}
        </div>
        <div
          className="scroll-thin flex w-full items-center gap-1 overflow-x-auto border-t border-line/70 py-1.5"
          data-testid="ann-context"
          onMouseDown={(ev) => {
            // Beim Schreiben soll ein Klick auf Fett, Größe oder Farbe den Cursor im Textfeld lassen
            if (typing && (ev.target as HTMLElement).closest("button")) ev.preventDefault();
          }}
        >
          {tool !== "rubber" && tool !== "erase" && (
            <>
              {palette.map((c) => (
                <button key={c} type="button" aria-label={`Farbe ${c}`} aria-pressed={curColor === c} onClick={() => pickColor(c)} className={"h-8 w-8 shrink-0 rounded-full border-2 " + (curColor === c ? "border-accent" : "border-transparent")}>
                  <span className="mx-auto block h-5 w-5 rounded-full" style={{ background: c }} />
                </button>
              ))}
              <label aria-label="Eigene Farbe" className="relative inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-dashed border-line">
                <input type="color" value={/^#[0-9a-f]{6}$/i.test(curColor) ? curColor : "#1f2937"} onChange={(ev) => pickColor(ev.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                <span className="h-4 w-4 rounded-full" style={{ background: "conic-gradient(#dc2626,#ea580c,#16a34a,#2563eb,#9333ea,#dc2626)" }} />
              </label>
            </>
          )}
          {tool === "rubber" && (
            <>
              <span className="px-1 text-xs text-muted">Radiergummi</span>
              {ERASE_R.map((r) => (
                <button key={r} type="button" aria-label={`Radiergröße ${r}`} aria-pressed={eraseR === r} data-testid={`ann-erase-${r}`} onClick={() => setEraseR(r)} className={chip(eraseR === r) + " w-10"}>
                  <span className="rounded-full border-2 border-current" style={{ width: 4 + Math.sqrt(r) * 2.6, height: 4 + Math.sqrt(r) * 2.6 }} />
                </button>
              ))}
            </>
          )}
          {(ctxSubject === "s" || ctxSubject === "m" || ctxSubject === "l" || ctxSubject === "b") && (
            <>
              {sep}
              {widths.map((s) => (
                <button key={s} type="button" aria-label={`Stärke ${s}`} aria-pressed={curW === s} onClick={() => pickWidth(s)} className={chip(curW === s) + " w-9"}>
                  <span className={ctxSubject === "m" ? "rounded-[2px] bg-current" : "rounded-full bg-current"} style={ctxSubject === "m" ? { width: 18, height: Math.max(4, s / 2.4) } : { width: Math.min(18, s * 1.6 + 2), height: Math.min(18, s * 1.6 + 2) }} />
                </button>
              ))}
            </>
          )}
          {ctxSubject === "s" && (
            <>
              {sep}
              {PEN_KINDS.map(({ id, label }) => (
                <button key={id} type="button" aria-pressed={curKind === id} data-testid={`ann-pen-${id}`} onClick={() => pickKind(id)} className={chip(curKind === id)}>
                  <PenSample kind={id} />
                  <span>{label}</span>
                </button>
              ))}
            </>
          )}
          {((ctxSubject === "s" && curKind === "ball") || ctxSubject === "l" || ctxSubject === "b") && (
            <>
              {sep}
              {([[undefined, "Durchgezogen", ""], ["dash", "Gestrichelt", "6 4"], ["dot", "Gepunktet", "0.5 4"]] as [Dash | undefined, string, string][]).map(([d, l, da]) => (
                <button key={l} type="button" aria-label={l} aria-pressed={curDash === d} data-testid={`ann-dash-${d ?? "solid"}`} onClick={() => pickDash(d)} className={chip(curDash === d) + " w-11"}>
                  <svg width="26" height="8" viewBox="0 0 26 8">
                    <line x1="2" y1="4" x2="24" y2="4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeDasharray={da || undefined} />
                  </svg>
                </button>
              ))}
            </>
          )}
          {ctxSubject === "b" && (
            <button type="button" aria-pressed={curFill} data-testid="ann-fill" onClick={toggleFill} className={chip(curFill)}>
              Füllen
            </button>
          )}
          {isArrow && (
            <>
              {sep}
              <button type="button" aria-pressed={curSolid} data-testid="ann-head-solid" onClick={() => setHead({ solid: !curSolid })} className={chip(curSolid)}>
                Spitze gefüllt
              </button>
              <button type="button" aria-pressed={curDouble} data-testid="ann-head-double" onClick={() => setHead({ double: !curDouble })} className={chip(curDouble)}>
                Beidseitig
              </button>
            </>
          )}
          {!selItem && (tool === "line" || tool === "arrow") && (
            <button type="button" aria-pressed={curvy} data-testid="ann-curvy" onClick={() => setCurvy((c) => !c)} className={chip(curvy)} title="Freihand ziehen, daraus wird eine weiche Kurve">
              <Spline size={15} /> Kurve
            </button>
          )}
          {selItem?.t === "l" && (
            <button type="button" data-testid="ann-straighten" onClick={straightenSel} disabled={!selItem.v?.length} className={chip(false) + " disabled:opacity-40"}>
              Gerade
            </button>
          )}
          {ctxSubject === "x" && (
            <>
              {sep}
              <button type="button" aria-label="Text kleiner" data-testid="ann-smaller" {...press("ts-", () => textSize((h) => h - 1))} className={btn + " w-10 shrink-0 text-xs font-medium [@media(pointer:coarse)]:w-11"}>
                A−
              </button>
              <NumField value={curTx.h} min={8} max={240} label="Textgröße" testid="ann-size" onCommit={(v) => setStyle({ h: v })} />
              <button type="button" aria-label="Text größer" data-testid="ann-bigger" {...press("ts+", () => textSize((h) => h + 1))} className={btn + " w-10 shrink-0 text-base font-medium [@media(pointer:coarse)]:w-11"}>
                A+
              </button>
              <button type="button" aria-label="Fett" aria-pressed={curTx.b} onClick={() => setStyle({ b: !curTx.b })} className={chip(curTx.b) + " w-9"}>
                <Bold size={16} />
              </button>
              <button type="button" aria-label="Kursiv" aria-pressed={curTx.i} data-testid="ann-italic" onClick={() => setStyle({ i: !curTx.i })} className={chip(curTx.i) + " w-9"}>
                <Italic size={16} />
              </button>
              <button type="button" aria-label="Unterstrichen" aria-pressed={curTx.u} onClick={() => setStyle({ u: !curTx.u })} className={chip(curTx.u) + " w-9"}>
                <Underline size={16} />
              </button>
              {sep}
              <FontMenu value={curTx.ff} onPick={(k) => setStyle({ ff: k })} />
              {(["l", "c", "r"] as const).map((a) => {
                const I = a === "l" ? AlignLeft : a === "c" ? AlignCenter : AlignRight;
                return (
                  <button key={a} type="button" aria-label={a === "l" ? "Linksbündig" : a === "c" ? "Zentriert" : "Rechtsbündig"} aria-pressed={curTx.al === a} onClick={() => setStyle({ al: a })} className={chip(curTx.al === a) + " w-9"}>
                    <I size={16} />
                  </button>
                );
              })}
              {sep}
              {/* Zeilenabstand: fein in Hundertstel einstellbar */}
              <span className="shrink-0 pl-1 text-xs text-muted">Zeilenabstand</span>
              <button type="button" aria-label="Zeilenabstand enger" data-testid="ann-lh-minus" {...press("lh-", () => setStyle({ lh: curTx.lh - 0.01 }))} className={btn + " w-8 shrink-0 text-base [@media(pointer:coarse)]:w-9"}>
                −
              </button>
              <input
                type="range"
                aria-label="Zeilenabstand"
                data-testid="ann-lh"
                min={0.7}
                max={3}
                step={0.01}
                value={curTx.lh}
                onChange={(ev) => setStyle({ lh: Number(ev.target.value) })}
                className="h-9 w-28 shrink-0 accent-[var(--accent,#2563eb)] [@media(pointer:coarse)]:h-10"
              />
              <button type="button" aria-label="Zeilenabstand weiter" data-testid="ann-lh-plus" {...press("lh+", () => setStyle({ lh: curTx.lh + 0.01 }))} className={btn + " w-8 shrink-0 text-base [@media(pointer:coarse)]:w-9"}>
                +
              </button>
              <span className="min-w-10 shrink-0 text-center text-xs tabular-nums text-muted" data-testid="ann-lh-val">{curTx.lh.toFixed(2).replace(".", ",")}</span>
              {sep}
              {TEXT_BG.map(([c, l]) => (
                <button key={l} type="button" aria-label={`Hinterlegt: ${l}`} aria-pressed={curTx.bg === c} onClick={() => setStyle({ bg: c })} className={"h-8 w-8 shrink-0 rounded-md border-2 " + (curTx.bg === c ? "border-accent" : "border-line")} style={{ background: c ?? "transparent" }}>
                  {!c && <span className="block text-[10px] leading-none text-muted">Ø</span>}
                </button>
              ))}
              <button type="button" aria-label="Rahmen" aria-pressed={curTx.bd} data-testid="ann-frame" onClick={() => setStyle({ bd: !curTx.bd })} className={chip(curTx.bd)}>
                Rahmen
              </button>
              {items.some((it) => it.t === "x") && (
                <button type="button" data-testid="ann-all-text" onClick={applyAllText} className={chip(false)} title="Größe, Schrift, Zeilenabstand und Stil auf alle Textfelder übertragen">
                  Für alle Textfelder
                </button>
              )}
            </>
          )}
          {ctxSubject === "k" && (
            <>
              {sep}
              <button type="button" aria-label="Kleiner" data-testid="ann-mark-smaller" {...press("ms-", () => setMarkS(curMarkS - 2))} className={btn + " w-10 shrink-0 text-xs font-medium [@media(pointer:coarse)]:w-11"}>
                A−
              </button>
              <NumField value={curMarkS} min={14} max={400} label="Größe" testid="ann-mark-size" onCommit={setMarkS} />
              <button type="button" aria-label="Größer" data-testid="ann-mark-bigger" {...press("ms+", () => setMarkS(curMarkS + 2))} className={btn + " w-10 shrink-0 text-base font-medium [@media(pointer:coarse)]:w-11"}>
                A+
              </button>
              <button type="button" aria-pressed={curBadge} data-testid="ann-badge" onClick={toggleBadge} className={chip(curBadge)}>
                Im Kreis
              </button>
            </>
          )}
          {selItem && !typing && (
            <>
              {sep}
              {selItem.t === "x" && (
                <button type="button" onClick={() => startTyping(typingFrom(selItem, sel!))} className={btn + " shrink-0 gap-1.5 px-2.5"}>
                  <Type size={15} /> Text ändern
                </button>
              )}
              <button type="button" aria-label="Nach vorn" onClick={() => reorder(true)} className={btn + " w-10 shrink-0 [@media(pointer:coarse)]:w-11"}>
                <BringToFront size={16} />
              </button>
              <button type="button" aria-label="Nach hinten" onClick={() => reorder(false)} className={btn + " w-10 shrink-0 [@media(pointer:coarse)]:w-11"}>
                <SendToBack size={16} />
              </button>
              <button type="button" aria-label="Doppeln" onClick={duplicate} className={btn + " shrink-0 gap-1.5 px-2.5"}>
                <Copy size={15} /> <span className="hidden md:inline">Doppeln</span>
              </button>
              <button type="button" aria-label="Auswahl entfernen" data-testid="ann-remove" onClick={removeSel} className={btn + " shrink-0 gap-1.5 px-2.5 text-danger"}>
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
        onPointerLeave={() => tool === "rubber" && !dragRef.current && setHover(null)}
        onWheel={onWheel}
        onScroll={(ev) => {
          // Der Container scrollt nie von selbst (Fokus im Textfeld kann ihn verschieben): sofort zurück
          ev.currentTarget.scrollTop = 0;
          ev.currentTarget.scrollLeft = 0;
        }}
      >
        <div
          ref={sheet}
          data-testid="ann-sheet"
          className="absolute shadow-[0_2px_18px_rgba(0,0,0,.35)]"
          style={{ left: baseL, top: baseT, width: fitW, height: fitH, transformOrigin: "0 0", transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.s})` }}
        >
          {free && <div className="pointer-events-none absolute inset-0 bg-white" />}
          {url && <img src={url} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full select-none" />}
          <svg data-testid="ann-svg" viewBox={`0 0 ${ANN_W} ${H}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
            {free && <g data-testid="ann-paper" transform={`scale(${FREE_K})`} dangerouslySetInnerHTML={{ __html: bgSvg(fbg, H / FREE_K) }} />}
            <g dangerouslySetInnerHTML={{ __html: annSvgInner(shown) }} />
            <g dangerouslySetInnerHTML={{ __html: liveSvg }} />
            {guide && (
              <line data-testid="ann-guide" x1={guide.x} x2={guide.x} y1={guide.y1 - 14 / unit} y2={guide.y2 + 14 / unit} stroke="#ec4899" strokeWidth={1.5 / unit} strokeDasharray={`${5 / unit} ${4 / unit}`} />
            )}
            {selFrame && selItem && (
              <g data-testid="ann-selection">
                {selItem.t === "l" ? (
                  <>
                    <circle cx={selItem.a[0]} cy={selItem.a[1]} r={handleR} fill="#fff" stroke="#2563eb" strokeWidth={2 / unit} />
                    <circle cx={selItem.b[0]} cy={selItem.b[1]} r={handleR} fill="#fff" stroke="#2563eb" strokeWidth={2 / unit} />
                    {/* Punkte auf der Kurve: ziehen formt sie, Griff in der Mitte fügt einen neuen Punkt hinzu */}
                    {(selItem.v ?? []).map((q, i) => (
                      <circle key={i} cx={q[0]} cy={q[1]} r={handleR * 0.8} fill="#2563eb" stroke="#fff" strokeWidth={2 / unit} data-testid="ann-via" />
                    ))}
                    <circle cx={lineMid(selItem)[0]} cy={lineMid(selItem)[1]} r={handleR * 0.85} fill="#2563eb" fillOpacity={0.55} stroke="#fff" strokeWidth={2 / unit} data-testid="ann-bend" />
                  </>
                ) : (
                  <g transform={selRot ? `rotate(${selRot.rot} ${selRot.cx} ${selRot.cy})` : undefined}>
                    <rect x={selFrame.b.x - pad} y={selFrame.b.y - pad} width={selFrame.b.w + pad * 2} height={selFrame.b.h + pad * 2} fill="none" stroke="#2563eb" strokeWidth={2 / unit} strokeDasharray={`${6 / unit} ${4 / unit}`} rx={3 / unit} />
                    <line x1={selFrame.rotate[0]} y1={selFrame.rotate[1]} x2={selFrame.rotate[0]} y2={selFrame.b.y - pad} stroke="#2563eb" strokeWidth={2 / unit} />
                    <circle cx={selFrame.rotate[0]} cy={selFrame.rotate[1]} r={handleR} fill="#fff" stroke="#2563eb" strokeWidth={2 / unit} data-testid="ann-rotate" />
                    <circle cx={selFrame.resize[0]} cy={selFrame.resize[1]} r={handleR} fill="#2563eb" stroke="#fff" strokeWidth={2 / unit} data-testid="ann-resize" />
                  </g>
                )}
              </g>
            )}
            {typingObj && typingHandles && (
              <g data-testid="ann-typing-frame">
                {(() => {
                  const r = rotOf(typingObj);
                  const b = typingHandles.b;
                  return (
                    <g transform={r ? `rotate(${r.rot} ${r.cx} ${r.cy})` : undefined}>
                      <rect x={b.x - pad} y={b.y - pad} width={b.w + pad * 2} height={b.h + pad * 2} fill="none" stroke="#2563eb" strokeWidth={2 / unit} strokeDasharray={`${6 / unit} ${4 / unit}`} rx={3 / unit} />
                    </g>
                  );
                })()}
                <line x1={typingHandles.rotate[0]} y1={typingHandles.rotate[1]} x2={toWorld(typingObj, [typingHandles.b.x + typingHandles.b.w / 2, typingHandles.b.y - pad])[0]} y2={toWorld(typingObj, [typingHandles.b.x + typingHandles.b.w / 2, typingHandles.b.y - pad])[1]} stroke="#2563eb" strokeWidth={2 / unit} />
                <circle cx={typingHandles.rotate[0]} cy={typingHandles.rotate[1]} r={handleR} fill="#fff" stroke="#2563eb" strokeWidth={2 / unit} data-testid="ann-typing-rotate" />
                <circle cx={typingHandles.move[0]} cy={typingHandles.move[1]} r={handleR} fill="#2563eb" stroke="#fff" strokeWidth={2 / unit} data-testid="ann-typing-move" />
              </g>
            )}
            {tool === "rubber" && hover && <circle data-testid="ann-eraser" cx={hover[0]} cy={hover[1]} r={eraseR} fill="rgba(255,255,255,.25)" stroke="#475569" strokeWidth={1.5 / unit} strokeDasharray={`${4 / unit} ${3 / unit}`} />}
          </svg>
          {typing && taOuter && taInner && caretPos && (
            <div className="absolute" style={taOuter}>
            <textarea
              ref={(el) => {
                // Fokus ohne den Browser scrollen zu lassen, sonst springt die Ansicht weg
                if (el && document.activeElement !== el) el.focus({ preventScroll: true });
              }}
              data-testid="ann-text"
              value={typing.s}
              onChange={(ev) => {
                const el = ev.currentTarget;
                let v = el.value;
                let c = el.selectionStart;
                // -> und <- werden direkt zu Pfeilen
                const m = arrowAt(v.slice(0, c));
                if (m) {
                  v = v.slice(0, c - m.len) + m.ch + v.slice(c);
                  c = c - m.len + 1;
                  flushSync(() => setTyping({ ...typing, s: v }));
                  el.setSelectionRange(c, c);
                } else setTyping({ ...typing, s: v });
                setCaret(c);
              }}
              onSelect={(ev) => setCaret(ev.currentTarget.selectionStart)}
              onKeyUp={(ev) => setCaret(ev.currentTarget.selectionStart)}
              onBlur={(ev) => {
                // Klick auf Größe, Farbe oder Fett in der Leiste soll die Eingabe nicht schließen
                const to = ev.relatedTarget as HTMLElement | null;
                if (to?.closest("[data-testid=ann-context]")) return;
                // Textfeld wird gerade am Griff verschoben oder gedreht: Eingabe bleibt offen
                const dk = dragRef.current?.kind;
                if (dk === "tmove" || dk === "trot") {
                  const el = ev.currentTarget;
                  setTimeout(() => el.focus({ preventScroll: true }), 0);
                  return;
                }
                // Gleich nach dem Antippen nimmt der Browser den Fokus noch einmal weg: zurückholen
                if (Date.now() - typingAt.current < 350) {
                  const el = ev.currentTarget;
                  setTimeout(() => el.focus({ preventScroll: true }), 0);
                  return;
                }
                commitText();
              }}
              onKeyDown={(ev) => {
                if (ev.key === "Enter" && !ev.shiftKey) {
                  ev.preventDefault();
                  commitText();
                } else if (ev.key === "Enter" && ev.shiftKey) {
                  // Neue Zeile unter einem Listenpunkt: nächster Punkt gleich dabei, eine leere Zeile beendet die Liste
                  const el = ev.currentTarget;
                  const before = el.value.slice(0, el.selectionStart);
                  const ln = before.slice(before.lastIndexOf("\n") + 1);
                  if (/^[-–] /.test(ln)) {
                    ev.preventDefault();
                    const rest = el.value.slice(el.selectionEnd);
                    const empty = /^[-–] $/.test(ln);
                    const head = empty ? before.slice(0, before.length - ln.length) : before + "\n- ";
                    // sofort schreiben, damit der Cursor an der richtigen Stelle steht, bevor die nächste Taste kommt
                    flushSync(() => setTyping({ ...typing, s: head + rest }));
                    el.setSelectionRange(head.length, head.length);
                  }
                }
              }}
              wrap="off"
              spellCheck={false}
              className="absolute left-0 top-0 resize-none overflow-hidden whitespace-pre rounded-sm p-0"
              style={{
                ...taInner,
                caretColor: "transparent",
                color: typing.c,
                background: typing.bg ?? "transparent",
                // Rahmen mit Luft um den Text, immer gleich dünn auf dem Bildschirm
                outline: `${1.5 / unit}px solid #2563eb`,
                outlineOffset: `${6 / unit}px`,
                fontWeight: typing.b ? 700 : 400,
                fontStyle: typing.i ? "italic" : "normal",
                textDecoration: typing.u ? "underline" : "none",
                textAlign: typing.al === "c" ? "center" : typing.al === "r" ? "right" : "left",
                fontFamily: FONTS[typing.ff].css,
                fontSize: `${typing.h}px`,
                lineHeight: typing.lh,
                // Breite aus dem gemessenen Text: kein Umbruch, nur wenig Platz für den Cursor
                width: `${taWidth}px`,
              }}
              rows={Math.max(1, typing.s.split("\n").length)}
            />
              <div aria-hidden="true" data-testid="ann-caret-box" className="pointer-events-none absolute left-0 top-0" style={{ width: 0, height: 0, ...taInner }}>
                <span data-testid="ann-caret" className="ann-caret absolute block" style={{ left: caretPos.x - 0.75 / unit, top: caretPos.y, width: 1.5 / unit, height: caretPos.h, background: "#2563eb" }} />
                <span className="absolute block rounded-full" style={{ left: caretPos.x - 2.2 / unit, top: caretPos.y - 4 / unit, width: 4.4 / unit, height: 4.4 / unit, background: "#2563eb" }} />
              </div>
            </div>
          )}
        </div>
        {hintOn && (
          <p className="pointer-events-none absolute inset-x-0 bottom-2 mx-auto w-fit max-w-[92%] rounded-full bg-black/55 px-3 py-1 text-center text-[11px] text-white/85">
            Auf dem Blatt arbeitet das Werkzeug. Daneben bewegst du mit einem Finger, mit zwei Fingern zoomst du. Beim Zeichnen kurz halten macht die Linie gerade.
          </p>
        )}
        {toast && (
          <p role="status" data-testid="ann-toast" className="pointer-events-none absolute inset-x-0 top-2 mx-auto w-fit max-w-[92%] rounded-full bg-black/70 px-3.5 py-1.5 text-center text-xs text-white">
            {toast}
          </p>
        )}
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

/** Kleine Vorschau einer Stiftart (gleiche Zeichenroutine wie im Blatt) */
function PenSample({ kind }: { kind: PenKind }) {
  const it: AnnItem = { t: "s", c: "currentColor", w: 4, pts: [[2, 12], [9, 5], [16, 10], [23, 4], [30, 9]], ...(kind !== "ball" ? { pk: kind } : {}) };
  return (
    <svg width="32" height="16" viewBox="0 0 32 16" aria-hidden="true">
      <g dangerouslySetInnerHTML={{ __html: itemSvg(it) }} />
    </svg>
  );
}

/** Schrift wählen: aufklappbare Liste mit Vorschau jeder Schrift; hält den Cursor im Textfeld */
function FontMenu({ value, onPick }: { value: FontKey; onPick: (k: FontKey) => void }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (ev: Event) => {
      if (!(ev.target as HTMLElement).closest("[data-font-menu]")) setOpen(false);
    };
    window.addEventListener("pointerdown", close, true);
    return () => window.removeEventListener("pointerdown", close, true);
  }, [open]);
  const cur = FONTS[value];
  return (
    <>
      <button
        ref={btn}
        type="button"
        data-font-menu
        data-testid="ann-font"
        aria-label="Schrift"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          const r = btn.current!.getBoundingClientRect();
          setPos({ x: Math.max(8, Math.min(r.left, window.innerWidth - 276)), y: r.bottom + 6 });
          setOpen((o) => !o);
        }}
        className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-line bg-surface px-2.5 text-sm text-text hover:bg-surface2 [@media(pointer:coarse)]:h-10"
      >
        <span className="text-base leading-none" style={{ fontFamily: cur.css }}>Aa</span>
        <span>{cur.label}</span>
        <ChevronDown size={14} className={"text-muted transition-transform " + (open ? "rotate-180" : "")} />
      </button>
      {open && (
        <div data-font-menu role="listbox" aria-label="Schriften" className="fixed z-[120] w-[268px] rounded-xl border border-line bg-surface p-1.5 shadow-[0_12px_32px_rgba(0,0,0,.35)]" style={{ left: pos.x, top: pos.y }}>
          {(Object.keys(FONTS) as FontKey[]).map((k) => (
            <button
              key={k}
              type="button"
              role="option"
              aria-selected={k === value}
              data-testid={`ann-font-${k}`}
              onMouseDown={(ev) => ev.preventDefault()}
              onClick={() => {
                onPick(k);
                setOpen(false);
              }}
              className={"flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left " + (k === value ? "bg-accent-soft" : "hover:bg-surface2")}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface2 text-xl text-text" style={{ fontFamily: FONTS[k].css }}>
                Aa
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-text">{FONTS[k].label}</span>
                <span className="block truncate text-[13px] text-muted" style={{ fontFamily: FONTS[k].css }}>Aufgabe 1: Holzarten</span>
              </span>
              {k === value && <Check size={16} className="shrink-0 text-accent" />}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/** Zahl, die man antippen und selbst eintippen kann (gilt sofort, sobald sie im erlaubten Bereich liegt) */
function NumField({ value, min, max, label, testid, onCommit }: { value: number; min: number; max: number; label: string; testid: string; onCommit: (v: number) => void }) {
  const [txt, setTxt] = useState<string | null>(null);
  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      aria-label={label}
      data-testid={testid}
      value={txt ?? String(Math.round(value))}
      onFocus={(ev) => ev.currentTarget.select()}
      onChange={(ev) => {
        const t = ev.target.value.replace(/[^0-9]/g, "").slice(0, 3);
        setTxt(t);
        const n = Number(t);
        if (t !== "" && n >= min) onCommit(Math.min(max, n));
      }}
      onBlur={() => setTxt(null)}
      onKeyDown={(ev) => {
        if (ev.key !== "Enter") return;
        ev.preventDefault();
        ev.currentTarget.blur();
        // beim Schreiben zurück ins Textfeld
        document.querySelector<HTMLTextAreaElement>("[data-testid=ann-text]")?.focus({ preventScroll: true });
      }}
      className="h-9 w-12 shrink-0 rounded-lg border border-line bg-surface text-center text-sm tabular-nums text-text outline-none focus:border-accent [@media(pointer:coarse)]:h-10"
    />
  );
}
