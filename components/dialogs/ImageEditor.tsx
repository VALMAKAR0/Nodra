"use client";

import { detectQuad } from "@/lib/docDetect";
import { useDeferredValue, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { Crop, FlipHorizontal2, FlipVertical2, LoaderCircle, RotateCcw, RotateCw, Scan, SlidersHorizontal, WandSparkles, X } from "lucide-react";
import { db, type Attachment } from "@/lib/db";
import {
  HQ_SIDE, applyAdjust, autoAdjust, baseDims, defaultEdit, defaultQuad, fullCrop, geometry, inscribed, isConvex, isIdentity, loadCanvas, makeCanvas,
  noAdjust, render, toBlob, type Adjust, type Crop as CropT, type ImageEdit, type Quad,
} from "@/lib/imageEdit";
import { ghostBtn, primaryBtn } from "@/components/ui/styles";
import { useEditorStore } from "@/store/editor";
import { useUi } from "@/store/ui";

type Tab = "crop" | "rotate" | "persp" | "color";
type Drag = { kind: string; c0: CropT; s: [number, number] };

const PREVIEW = 1100;
const MIN = 0.06;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const ratios: { id: string; label: string; r: number | null }[] = [
  { id: "free", label: "Frei", r: null },
  { id: "orig", label: "Original", r: -1 },
  { id: "1:1", label: "1:1", r: 1 },
  { id: "4:3", label: "4:3", r: 4 / 3 },
  { id: "3:4", label: "3:4", r: 3 / 4 },
  { id: "16:9", label: "16:9", r: 16 / 9 },
  { id: "9:16", label: "9:16", r: 9 / 16 },
];

const tabs: { id: Tab; label: string; icon: typeof Crop }[] = [
  { id: "crop", label: "Zuschneiden", icon: Crop },
  { id: "rotate", label: "Drehen", icon: RotateCw },
  { id: "persp", label: "Perspektive", icon: Scan },
  { id: "color", label: "Farbe", icon: SlidersHorizontal },
];

const chipCls = (on?: boolean) =>
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors [@media(pointer:coarse)]:h-11 " +
  (on ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-text hover:bg-surface2");

function Slider({ label, value, min, max, step = 1, unit = "", onChange }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="flex items-center justify-between text-sm">
        <span>{label}</span>
        <span className="tabular-nums text-muted">{value > 0 && min < 0 ? "+" : ""}{Number.isInteger(value) ? value : value.toFixed(1)}{unit}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 h-8 w-full accent-[var(--accent)] [@media(pointer:coarse)]:h-10"
      />
    </label>
  );
}

export function ImageEditor() {
  const editor = useEditorStore((s) => s.editor);
  const target = useEditorStore((s) => s.imageEdit);
  const setImageEdit = useEditorStore((s) => s.setImageEdit);
  const showNotice = useEditorStore((s) => s.showNotice);
  const setDialog = useUi((s) => s.setDialog);

  const [att, setAtt] = useState<Attachment | null>(null);
  const [src, setSrc] = useState<HTMLCanvasElement | null>(null);
  const [edit, setEdit] = useState<ImageEdit>(defaultEdit());
  const [tab, setTab] = useState<Tab>("crop");
  const [quad, setQuad] = useState<Quad>(defaultQuad());
  const [perspDirty, setPerspDirty] = useState(false);
  const [ratio, setRatio] = useState("free");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [area, setArea] = useState({ w: 0, h: 0 });
  const areaRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<Drag | null>(null);
  const qdrag = useRef<number | null>(null);

  const close = () => {
    const ext = !!useEditorStore.getState().imageEdit?.onDone;
    setImageEdit(null);
    setDialog(null);
    if (!ext) editor?.commands.focus();
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const a = target ? await db.attachments.get(target.att) : undefined;
      if (!a) {
        if (alive) closeRef.current();
        return;
      }
      const c = await loadCanvas(a.original ?? a.blob, PREVIEW);
      if (!alive) return;
      const e = a.edit ?? defaultEdit();
      setAtt(a);
      setSrc(c);
      setEdit(e);
      setQuad(e.persp ?? defaultQuad());
      // direkt mit automatischer Blatterkennung öffnen
      if (useEditorStore.getState().imageEdit?.auto) {
        setTab("persp");
        const q = detectQuad(c);
        if (q) {
          setQuad(q);
          setPerspDirty(true);
        } else setError("Kein Blatt erkannt. Bitte die Ecken von Hand ziehen.");
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const measure = () => setArea({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const geo = useMemo(
    () => (src ? geometry(src, { ...edit, crop: fullCrop(), adjust: noAdjust() }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [src, edit.persp, edit.rot, edit.flipH, edit.flipV, edit.angle],
  );
  const adjust = useDeferredValue(edit.adjust);
  const view = useMemo(() => {
    const base = tab === "persp" ? src : geo;
    if (!base) return null;
    if (tab === "persp") return base;
    const c = makeCanvas(base.width, base.height);
    c.getContext("2d")!.drawImage(base, 0, 0);
    applyAdjust(c, adjust);
    return c;
  }, [src, geo, adjust, tab]);

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv || !view) return;
    cv.width = view.width;
    cv.height = view.height;
    cv.getContext("2d")!.drawImage(view, 0, 0);
  }, [view]);

  const disp = useMemo(() => {
    if (!view || !area.w) return { w: 0, h: 0 };
    const pad = 16;
    const s = Math.min((area.w - pad * 2) / view.width, (area.h - pad * 2) / view.height);
    return { w: Math.max(40, Math.floor(view.width * s)), h: Math.max(40, Math.floor(view.height * s)) };
  }, [view, area]);

  const reframe = (n: ImageEdit): ImageEdit => {
    if (!src) return n;
    const [bw, bh] = baseDims(src.width, src.height, n);
    return { ...n, crop: inscribed(bw, bh, n.angle) };
  };
  const change = (patch: Partial<ImageEdit>) => setEdit((e) => reframe({ ...e, ...patch }));
  const setAdj = (patch: Partial<Adjust>) => setEdit((e) => ({ ...e, adjust: { ...e.adjust, ...patch } }));

  const commitPersp = (): ImageEdit => {
    if (!perspDirty) return edit;
    if (!isConvex(quad)) {
      setError("Die Ecken überschneiden sich, bitte neu setzen.");
      return edit;
    }
    const n = reframe({ ...edit, persp: quad });
    setEdit(n);
    setPerspDirty(false);
    setError("");
    return n;
  };

  const go = (t: Tab) => {
    if (t === tab) return;
    if (tab === "persp") commitPersp();
    setTab(t);
  };

  const norm = (e: RPointerEvent): [number, number] => {
    const r = wrapRef.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };

  const arValue = () => {
    const r = ratios.find((x) => x.id === ratio)?.r ?? null;
    if (r === null) return null;
    if (r > 0) return r;
    if (!src) return null;
    const [bw, bh] = baseDims(src.width, src.height, edit);
    return bw / bh;
  };

  const dragCrop = (d: Drag, px: number, py: number): CropT => {
    const { kind, c0, s } = d;
    const dx = px - s[0];
    const dy = py - s[1];
    if (kind === "move") return { ...c0, x: clamp(c0.x + dx, 0, 1 - c0.w), y: clamp(c0.y + dy, 0, 1 - c0.h) };
    let l = c0.x;
    let t = c0.y;
    let r = c0.x + c0.w;
    let b = c0.y + c0.h;
    const ar = arValue();
    if (!ar || kind.length === 1) {
      if (kind.includes("w")) l = clamp(c0.x + dx, 0, r - MIN);
      if (kind.includes("e")) r = clamp(c0.x + c0.w + dx, l + MIN, 1);
      if (kind.includes("n")) t = clamp(c0.y + dy, 0, b - MIN);
      if (kind.includes("s")) b = clamp(c0.y + c0.h + dy, t + MIN, 1);
      return { x: l, y: t, w: r - l, h: b - t };
    }
    const west = kind.includes("w");
    const north = kind.includes("n");
    const ax = west ? r : l;
    const ay = north ? b : t;
    const cx = (west ? l : r) + dx;
    const maxW = west ? ax : 1 - ax;
    const maxH = north ? ay : 1 - ay;
    const k = disp.w / (ar * disp.h);
    let w = clamp(west ? ax - cx : cx - ax, MIN, maxW);
    let h = w * k;
    if (h > maxH) {
      h = maxH;
      w = h / k;
    }
    return { x: west ? ax - w : ax, y: north ? ay - h : ay, w, h };
  };

  const down = (kind: string) => (e: RPointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { kind, c0: edit.crop, s: norm(e) };
  };
  const move = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const [px, py] = norm(e);
    const crop = dragCrop(d, px, py);
    setEdit((x) => ({ ...x, crop }));
  };
  const up = () => {
    drag.current = null;
  };

  const pickRatio = (id: string) => {
    setRatio(id);
    const r = ratios.find((x) => x.id === id)?.r ?? null;
    if (r === null || !src) return;
    const ar = r > 0 ? r : (() => {
      const [bw, bh] = baseDims(src.width, src.height, edit);
      return bw / bh;
    })();
    const c = edit.crop;
    const k = disp.w / (ar * disp.h);
    let w = c.w;
    let h = w * k;
    if (h > c.h) {
      h = c.h;
      w = h / k;
    }
    const crop = { x: clamp(c.x + c.w / 2 - w / 2, 0, 1 - w), y: clamp(c.y + c.h / 2 - h / 2, 0, 1 - h), w, h };
    setEdit((x) => ({ ...x, crop }));
  };

  const qdown = (i: number) => (e: RPointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    qdrag.current = i;
  };
  const qmove = (e: RPointerEvent) => {
    const i = qdrag.current;
    if (i === null) return;
    const [px, py] = norm(e);
    setQuad((q) => q.map((p, j) => (j === i ? [clamp(px, 0, 1), clamp(py, 0, 1)] : p)) as Quad);
    setPerspDirty(true);
  };
  const qup = () => {
    qdrag.current = null;
  };

  const resetAll = () => {
    setEdit(defaultEdit());
    setQuad(defaultQuad());
    setPerspDirty(false);
    setRatio("free");
    setError("");
  };

  const save = async () => {
    if (!att || !target || (!editor && !target.onDone)) return;
    setBusy(true);
    setError("");
    try {
      const ed = tab === "persp" ? commitPersp() : edit;
      if (tab === "persp" && perspDirty && !isConvex(quad)) {
        setBusy(false);
        return;
      }
      const identity = isIdentity(ed);
      if (identity && !att.original) return close();
      const orig = att.original ?? att.blob;
      let blob: Blob = orig;
      let mime = att.mime;
      if (!identity) {
        const out = render(await loadCanvas(orig, HQ_SIDE), ed, HQ_SIDE);
        mime = att.mime === "image/png" && out.width * out.height <= 1_500_000 ? "image/png" : "image/jpeg";
        blob = await toBlob(out, mime, 0.94);
      }
      const t = Date.now();
      const id = crypto.randomUUID();
      await db.attachments.add({
        id,
        name: att.name,
        mime,
        size: blob.size,
        blob,
        ...(identity ? {} : { original: orig, edit: ed }),
        created_at: t,
        updated_at: t,
        deleted_at: null,
      });
      if (target.onDone) {
        target.onDone(id);
        close();
        return;
      }
      const v = editor!.view;
      const node = v.state.doc.nodeAt(target.pos);
      if (!node || node.type.name !== "image" || node.attrs.att !== target.att) {
        showNotice("Das Bild hat sich verschoben. Bitte öffne die Bearbeitung noch einmal.");
      } else {
        v.dispatch(v.state.tr.setNodeAttribute(target.pos, "att", id));
      }
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Speichern hat nicht geklappt.");
      setBusy(false);
    }
  };

  const crop = edit.crop;
  const pct = (v: number) => `${v * 100}%`;
  const hit = "absolute h-11 w-11 -translate-x-1/2 -translate-y-1/2 touch-none";
  const handles: { dir: string; x: number; y: number }[] = [
    { dir: "nw", x: crop.x, y: crop.y },
    { dir: "ne", x: crop.x + crop.w, y: crop.y },
    { dir: "se", x: crop.x + crop.w, y: crop.y + crop.h },
    { dir: "sw", x: crop.x, y: crop.y + crop.h },
    ...(ratio === "free"
      ? [
          { dir: "n", x: crop.x + crop.w / 2, y: crop.y },
          { dir: "e", x: crop.x + crop.w, y: crop.y + crop.h / 2 },
          { dir: "s", x: crop.x + crop.w / 2, y: crop.y + crop.h },
          { dir: "w", x: crop.x, y: crop.y + crop.h / 2 },
        ]
      : []),
  ];
  const cursors: Record<string, string> = { nw: "nwse-resize", se: "nwse-resize", ne: "nesw-resize", sw: "nesw-resize", n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize" };
  const showCrop = tab === "crop" || tab === "rotate";

  return (
    <div role="dialog" aria-modal="true" aria-label="Bild bearbeiten" className="fixed inset-0 z-[97] flex h-dvh flex-col bg-bg pt-[var(--top-gap)] text-text">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-3">
        <button type="button" aria-label="Abbrechen" onClick={close} className="inline-flex h-10 w-10 items-center justify-center rounded-md text-muted hover:bg-surface2 hover:text-text">
          <X size={20} />
        </button>
        <h2 className="flex-1 text-sm font-semibold">Bild bearbeiten</h2>
        <button type="button" className={ghostBtn + " [@media(pointer:coarse)]:h-11"} onClick={resetAll} disabled={!src || busy}>
          Zurücksetzen
        </button>
        <button type="button" className={primaryBtn + " min-w-24 [@media(pointer:coarse)]:h-11"} onClick={() => void save()} disabled={!src || busy}>
          {busy ? <LoaderCircle size={16} className="animate-spin" /> : "Fertig"}
        </button>
      </header>

      <div ref={areaRef} className="relative min-h-0 flex-1 overflow-hidden bg-surface2">
        {!view && (
          <div className="absolute inset-0 flex items-center justify-center text-muted" aria-busy="true">
            <LoaderCircle className="animate-spin" />
          </div>
        )}
        {view && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div ref={wrapRef} className="relative select-none" style={{ width: disp.w, height: disp.h }}>
              <canvas ref={cvRef} aria-label="Vorschau" className="block h-full w-full" />
              {showCrop && (
                <div
                  data-testid="crop"
                  className="absolute"
                  style={{
                    left: pct(crop.x), top: pct(crop.y), width: pct(crop.w), height: pct(crop.h),
                    boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)",
                    outline: "1.5px solid #fff",
                    backgroundImage:
                      "linear-gradient(to right, transparent 33.2%, rgba(255,255,255,.35) 33.3%, transparent 33.5%, transparent 66.5%, rgba(255,255,255,.35) 66.6%, transparent 66.8%), linear-gradient(to bottom, transparent 33.2%, rgba(255,255,255,.35) 33.3%, transparent 33.5%, transparent 66.5%, rgba(255,255,255,.35) 66.6%, transparent 66.8%)",
                    pointerEvents: tab === "crop" ? "auto" : "none",
                    touchAction: "none",
                    cursor: "move",
                  }}
                  onPointerDown={tab === "crop" ? down("move") : undefined}
                  onPointerMove={move}
                  onPointerUp={up}
                  onPointerCancel={up}
                />
              )}
              {tab === "crop" &&
                handles.map((h) => (
                  <div
                    key={h.dir}
                    data-handle={h.dir}
                    className={hit}
                    style={{ left: pct(h.x), top: pct(h.y), cursor: cursors[h.dir] }}
                    onPointerDown={down(h.dir)}
                    onPointerMove={move}
                    onPointerUp={up}
                    onPointerCancel={up}
                  >
                    <span className={"absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 border-2 border-white bg-accent shadow " + (h.dir.length === 2 ? "h-4 w-4 rounded-sm" : "h-3 w-3 rounded-full")} />
                  </div>
                ))}
              {tab === "persp" && (
                <>
                  <svg viewBox="0 0 1 1" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
                    <polygon
                      points={quad.map((p) => p.join(",")).join(" ")}
                      fill="rgba(109,40,217,0.18)"
                      stroke={isConvex(quad) ? "#fff" : "#f87171"}
                      strokeWidth={2}
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                  {quad.map((p, i) => (
                    <div
                      key={i}
                      data-corner={i}
                      className={hit + " cursor-move"}
                      style={{ left: pct(p[0]), top: pct(p[1]) }}
                      onPointerDown={qdown(i)}
                      onPointerMove={qmove}
                      onPointerUp={qup}
                      onPointerCancel={qup}
                    >
                      <span className="absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-accent shadow" />
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-line bg-surface pb-[var(--sab)]">
        <div role="tablist" aria-label="Werkzeug" className="flex border-b border-line">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              aria-label={label}
              onClick={() => go(id)}
              className={
                "flex h-12 flex-1 items-center justify-center gap-1.5 border-b-2 text-sm font-medium transition-colors [@media(pointer:coarse)]:h-14 " +
                (tab === id ? "border-accent text-accent" : "border-transparent text-muted hover:text-text")
              }
            >
              <Icon size={16} /> <span className="hidden min-[420px]:inline">{label}</span>
            </button>
          ))}
        </div>
        <div className="max-h-[38vh] overflow-y-auto px-4 py-3">
          {error && (
            <p role="alert" className="mb-2 text-sm text-danger">
              {error}
            </p>
          )}
          {tab === "crop" && (
            <div className="flex flex-wrap gap-2" aria-label="Seitenverhältnis">
              {ratios.map((r) => (
                <button key={r.id} type="button" className={chipCls(ratio === r.id)} aria-pressed={ratio === r.id} onClick={() => pickRatio(r.id)}>
                  {r.label}
                </button>
              ))}
              <button type="button" className={chipCls()} onClick={() => setEdit((e) => reframe(e))}>
                Auswahl zurücksetzen
              </button>
            </div>
          )}
          {tab === "rotate" && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <button type="button" className={chipCls()} onClick={() => change({ rot: ((edit.rot + 270) % 360) as ImageEdit["rot"] })}>
                  <RotateCcw size={16} /> 90° links
                </button>
                <button type="button" className={chipCls()} onClick={() => change({ rot: ((edit.rot + 90) % 360) as ImageEdit["rot"] })}>
                  <RotateCw size={16} /> 90° rechts
                </button>
                <button type="button" className={chipCls(edit.flipH)} aria-pressed={edit.flipH} onClick={() => change({ flipH: !edit.flipH })}>
                  <FlipHorizontal2 size={16} /> Spiegeln
                </button>
                <button type="button" className={chipCls(edit.flipV)} aria-pressed={edit.flipV} onClick={() => change({ flipV: !edit.flipV })}>
                  <FlipVertical2 size={16} /> Kippen
                </button>
              </div>
              <Slider label="Gerade ausrichten" value={edit.angle} min={-45} max={45} step={0.5} unit="°" onChange={(angle) => change({ angle })} />
            </div>
          )}
          {tab === "persp" && (
            <div className="space-y-2">
              <p className="text-sm text-muted">„Automatisch“ sucht das Blatt im Foto. Sonst die vier Punkte auf die Ecken ziehen und auf Entzerren tippen.</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="persp-auto"
                  className={ghostBtn + " [@media(pointer:coarse)]:h-11"}
                  onClick={() => {
                    if (!src) return;
                    const q = detectQuad(src);
                    if (!q) {
                      setError("Kein Blatt erkannt. Bitte die Ecken von Hand ziehen.");
                      return;
                    }
                    setError("");
                    setQuad(q);
                    setPerspDirty(true);
                  }}
                >
                  Automatisch
                </button>
                <button
                  type="button"
                  className={primaryBtn + " [@media(pointer:coarse)]:h-11"}
                  onClick={() => {
                    const n = commitPersp();
                    if (n !== edit || !perspDirty) setTab("crop");
                  }}
                >
                  Entzerren
                </button>
                <button
                  type="button"
                  className={ghostBtn + " [@media(pointer:coarse)]:h-11"}
                  onClick={() => {
                    setQuad(defaultQuad());
                    setPerspDirty(false);
                    setEdit((e) => reframe({ ...e, persp: null }));
                    setError("");
                  }}
                >
                  Zurücksetzen
                </button>
              </div>
            </div>
          )}
          {tab === "color" && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={chipCls()}
                  onClick={() => {
                    if (!geo) return;
                    const r = autoAdjust(geo);
                    setAdj({ b: r.b, c: r.c });
                  }}
                >
                  <WandSparkles size={16} /> Automatisch
                </button>
                {([["none", "Original"], ["bw", "Schwarzweiß"], ["doc", "Dokument"]] as const).map(([m, l]) => (
                  <button key={m} type="button" className={chipCls(edit.adjust.mode === m)} aria-pressed={edit.adjust.mode === m} onClick={() => setAdj({ mode: m })}>
                    {l}
                  </button>
                ))}
                <button type="button" className={chipCls()} onClick={() => setEdit((e) => ({ ...e, adjust: noAdjust() }))}>
                  Zurücksetzen
                </button>
              </div>
              <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                <Slider label="Helligkeit" value={edit.adjust.b} min={-100} max={100} onChange={(b) => setAdj({ b })} />
                <Slider label="Kontrast" value={edit.adjust.c} min={-100} max={100} onChange={(c) => setAdj({ c })} />
                <Slider label="Sättigung" value={edit.adjust.s} min={-100} max={100} onChange={(s) => setAdj({ s })} />
                <Slider label="Wärme" value={edit.adjust.w} min={-100} max={100} onChange={(w) => setAdj({ w })} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
