"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRightToLine, Check, CircleHelp, TableProperties, CornerDownRight, MoveUpRight, Ruler, ChevronDown, Circle, Columns2, Copy, Crosshair, Diameter, DraftingCompass, Eye, EyeOff, FileDown, FlipHorizontal2, Grid3x3,
  Layers, Magnet, Maximize, Minus, MousePointer2, Move, PaintBucket, Printer, Radius, Redo2, RotateCw, RulerDimensionLine, Scissors, Settings2, Slice, Spline,
  Square, SquareRoundCorner, Trash2, TriangleRight, Type, Undo2, Ungroup, Waypoints, X, Eraser, Combine, Rows3,
  type LucideIcon,
} from "lucide-react";
import { Canvas } from "@/components/draw/Canvas";
import { NEEDS_SEL, prompt, TOOL_FIELDS, useDraw, useDrawUi, type ToolId } from "@/components/draw/store";
import { download, safeName, toPdf, toPng, toSvg } from "@/lib/draw/export";
import { entBox, fmtNum, parseNum, rotate as rotateEnt, translate } from "@/lib/draw/geom";
import { explode } from "@/lib/draw/ops";
import { dimText, FRAME, sheetSize, sheetXf, TB } from "@/lib/draw/render";
import { SNAP_LABEL } from "@/lib/draw/snap";
import {
  BOM_COLS, BOM_HEAD, eid, FORMATS, isGeo, layerOf as layerName, LAYERS, type BomEnt, LINE_TYPES, PATTERNS, SCALES, type DrawingDoc, type Ent, type Format, type HatchPattern, type LineType, type Sheet,
} from "@/lib/draw/types";

const btnBase =
  "inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-md px-2 text-sm transition-colors disabled:opacity-40 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:min-w-11";
const ghost = btnBase + " text-muted hover:bg-surface2 hover:text-text";
const on = btnBase + " bg-accent-soft text-accent";
const chipCls = (active: boolean) =>
  "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors [@media(pointer:coarse)]:h-10 " +
  (active ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-muted hover:text-text");
const inputCls = "h-9 rounded-md border border-line bg-surface px-2 text-sm text-text outline-none focus:border-accent [@media(pointer:coarse)]:h-11";

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-col items-center gap-0.5 border-r border-line pr-2 last:border-r-0">
      <div className="flex items-center gap-0.5">{children}</div>
      <span className="text-[10px] font-medium uppercase tracking-wider text-muted">{label}</span>
    </div>
  );
}

function ToolBtn({ id, icon: Icon, label }: { id: ToolId; icon: LucideIcon; label: string }) {
  const tool = useDraw((s) => s.tool);
  const setTool = useDraw((s) => s.setTool);
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={tool === id} data-tool={id} className={tool === id ? on : ghost} onClick={() => setTool(tool === id && id !== "select" ? "select" : id)}>
      <Icon size={18} />
    </button>
  );
}

function Toggle({ active, icon: Icon, label, onClick, text }: { active: boolean; icon: LucideIcon; label: string; onClick: () => void; text?: string }) {
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={active} className={active ? on : ghost} onClick={onClick}>
      <Icon size={17} />
      {text && <span className="text-xs font-medium">{text}</span>}
    </button>
  );
}

function Pop({ label, trigger, children, className, width = 260, testid }: { label: string; trigger: ReactNode; children: (close: () => void) => ReactNode; className?: string; width?: number; testid?: string }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    const h = panel.current?.offsetHeight ?? 300;
    let top = r.bottom + 6;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
    const left = Math.min(Math.max(8, r.left), window.innerWidth - width - 8);
    setPos({ top, left });
  }, [open, width]);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (panel.current?.contains(t) || btn.current?.contains(t)) return;
      setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", down);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <>
      <button ref={btn} type="button" aria-label={label} title={label} aria-haspopup="dialog" aria-expanded={open} className={className ?? ghost} onClick={() => setOpen((o) => !o)}>
        {trigger}
      </button>
      {open &&
        createPortal(
          <div
            ref={panel}
            role="dialog"
            aria-label={label}
            data-testid={testid}
            style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, width }}
            className="pop fixed z-[90] max-h-[80dvh] overflow-y-auto rounded-xl border border-line bg-surface p-2 shadow-[var(--shadow)]"
          >
            {children(() => setOpen(false))}
          </div>,
          document.body,
        )}
    </>
  );
}

function LtIcon({ lt }: { lt: LineType }) {
  const dash = lt === "verdeckt" ? "5 1.5" : lt === "mittel" ? "9 1.5 1.5 1.5" : lt === "zweipunkt" ? "8 1.5 1.5 1.5 1.5 1.5" : undefined;
  const w = lt === "breit" ? 2.2 : lt === "sehrbreit" ? 3.4 : 1.1;
  const color = lt === "hilfs" ? "#3b82f6" : "currentColor";
  return (
    <svg width="30" height="10" viewBox="0 0 30 10" aria-hidden="true">
      {lt === "freihand" ? (
        <path d="M1 5 C5 2 8 8 12 5 S19 2 22 5 S27 7 29 5" fill="none" stroke={color} strokeWidth={w} />
      ) : (
        <line x1="1" y1="5" x2="29" y2="5" stroke={color} strokeWidth={w} strokeDasharray={dash} />
      )}
    </svg>
  );
}

function LineTypePicker() {
  const lt = useDraw((s) => s.opts.lt);
  const setOpts = useDraw((s) => s.setOpts);
  const sel = useDraw((s) => s.sel);
  const doc = useDraw((s) => s.doc);
  const update = useDraw((s) => s.update);
  const cur = LINE_TYPES.find((l) => l.id === lt)!;
  return (
    <Pop label="Linienart" testid="lt-menu" width={280} className={ghost + " gap-1"} trigger={<><LtIcon lt={lt} /><ChevronDown size={14} /></>}>
      {(close) => (
        <div className="flex flex-col">
          {LINE_TYPES.map((l) => (
            <button
              key={l.id}
              type="button"
              data-lt={l.id}
              className="flex items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-surface2 [@media(pointer:coarse)]:py-3"
              onClick={() => {
                setOpts({ lt: l.id });
                const geos = doc.ents.filter((e) => sel.includes(e.id) && isGeo(e));
                if (geos.length) update(geos.map((e) => ({ ...e, lt: l.id }) as Ent));
                close();
              }}
            >
              <span className="text-text">
                <LtIcon lt={l.id} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-text">{l.label}</span>
                <span className="block text-xs text-muted">{l.hint}</span>
              </span>
              {l.id === cur.id && <Check size={15} className="text-accent" />}
            </button>
          ))}
        </div>
      )}
    </Pop>
  );
}

function SnapMenu() {
  const snap = useDraw((s) => s.snap);
  const setSnap = useDraw((s) => s.setSnap);
  const grid = useDraw((s) => s.grid);
  const set = useDraw((s) => s.set);
  const kinds = ["end", "mid", "cen", "int", "quad", "perp", "near"] as const;
  return (
    <Pop label="Fang-Einstellungen" testid="snap-menu" trigger={<><Magnet size={17} /><ChevronDown size={13} /></>}>
      {() => (
        <div className="flex flex-col gap-1 text-sm">
          <p className="px-1 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">Objektfang</p>
          {kinds.map((k) => (
            <label key={k} className="flex items-center gap-2.5 rounded-md px-1 py-1.5 hover:bg-surface2">
              <input type="checkbox" className="h-4 w-4 accent-[var(--color-accent)]" checked={snap[k]} onChange={(e) => setSnap({ [k]: e.target.checked })} />
              {SNAP_LABEL[k]}
            </label>
          ))}
          <p className="px-1 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Raster</p>
          <select aria-label="Rastermaß" className={inputCls} value={grid} onChange={(e) => set({ grid: Number(e.target.value) })}>
            <option value={0}>Automatisch (5 mm auf dem Blatt)</option>
            {[1, 2, 5, 10, 20, 25, 50, 100].map((g) => (
              <option key={g} value={g}>
                {g} mm
              </option>
            ))}
          </select>
        </div>
      )}
    </Pop>
  );
}

function LayerMenu() {
  const doc = useDraw((s) => s.doc);
  const commit = useDraw((s) => s.commit);
  return (
    <Pop label="Layer" testid="layer-menu" width={290} trigger={<><Layers size={17} /><ChevronDown size={13} /></>}>
      {() => (
        <div className="flex flex-col">
          {LAYERS.map((l) => {
            const st = doc.layers[l.id];
            const n = doc.ents.filter((e) => layerName(e) === l.id).length;
            return (
              <div key={l.id} className="flex items-center gap-1 rounded-md px-1 py-1 hover:bg-surface2">
                <span className="min-w-0 flex-1 truncate text-sm text-text">
                  {l.label} <span className="text-xs text-muted">({n})</span>
                </span>
                <button
                  type="button"
                  data-layer={l.id}
                  aria-label={(st.visible ? "Ausblenden: " : "Einblenden: ") + l.label}
                  className={st.visible ? ghost : on}
                  onClick={() => commit({ ...doc, layers: { ...doc.layers, [l.id]: { ...st, visible: !st.visible } } })}
                >
                  {st.visible ? <Eye size={16} /> : <EyeOff size={16} />}
                </button>
                <button
                  type="button"
                  aria-label={(st.print ? "Nicht drucken: " : "Drucken: ") + l.label}
                  className={st.print ? ghost : ghost + " opacity-40"}
                  onClick={() => commit({ ...doc, layers: { ...doc.layers, [l.id]: { ...st, print: !st.print } } })}
                >
                  <Printer size={16} />
                </button>
              </div>
            );
          })}
          <p className="px-1 pt-2 text-xs text-muted">Auge: auf dem Bildschirm zeigen. Drucker: im PDF, PNG und SVG ausgeben.</p>
        </div>
      )}
    </Pop>
  );
}


function ExportMenu({ title }: { title: string }) {
  const doc = useDraw((s) => s.doc);
  const flash = useDraw((s) => s.flash);
  const name = safeName(doc.sheet.fields.title || title);
  const run = async (kind: "pdf" | "svg" | "png") => {
    try {
      if (kind === "pdf") download(await toPdf(doc, doc.sheet.fields.title || title), name + ".pdf");
      if (kind === "svg") download(new Blob([toSvg(doc)], { type: "image/svg+xml" }), name + ".svg");
      if (kind === "png") download(await toPng(doc, 200), name + ".png");
    } catch (e) {
      flash(e instanceof Error ? e.message : "Export fehlgeschlagen.");
    }
  };
  return (
    <Pop label="Exportieren" testid="export-menu" width={300} trigger={<><FileDown size={17} /><span className="hidden text-sm sm:inline">Export</span></>}>
      {(close) => (
        <div className="flex flex-col">
          {[
            ["pdf", "PDF, maßstabsgetreu", "Vektor, Blattgröße 1:1 zum Drucken"],
            ["svg", "SVG", "Vektorgrafik in Millimetern"],
            ["png", "PNG", "Bild mit 200 dpi"],
          ].map(([k, l, h]) => (
            <button
              key={k}
              type="button"
              data-export={k}
              className="flex flex-col items-start rounded-md px-2 py-2 text-left hover:bg-surface2 [@media(pointer:coarse)]:py-3"
              onClick={() => {
                close();
                void run(k as "pdf" | "svg" | "png");
              }}
            >
              <span className="text-sm font-medium text-text">{l}</span>
              <span className="text-xs text-muted">{h}</span>
            </button>
          ))}
          <p className="px-2 pt-2 text-xs text-muted">Zum Drucken das PDF öffnen und mit „Tatsächliche Größe“ bzw. 100 % drucken, sonst stimmt der Maßstab nicht.</p>
        </div>
      )}
    </Pop>
  );
}

function SheetDialog({ onClose }: { onClose: () => void }) {
  const doc = useDraw((s) => s.doc);
  const commit = useDraw((s) => s.commit);
  const [sh, setSh] = useState<Sheet>(doc.sheet);
  const custom = !SCALES.some(([a, b]) => a === sh.scale[0] && b === sh.scale[1]);
  const [cs, setCs] = useState(`${fmtNum(sh.scale[0], 3)}:${fmtNum(sh.scale[1], 3)}`);
  const f = sh.fields;
  const setF = (k: keyof Sheet["fields"], v: string) => setSh({ ...sh, fields: { ...f, [k]: v } });
  const apply = () => {
    let next = sh;
    const m = /^\s*([\d.,]+)\s*:\s*([\d.,]+)\s*$/.exec(cs);
    if (custom && m) {
      const a = parseNum(m[1]!);
      const b = parseNum(m[2]!);
      if (a && b && a > 0 && b > 0) next = { ...sh, scale: [a, b] };
    }
    let ents = doc.ents;
    const s0 = doc.sheet.scale[0] / doc.sheet.scale[1];
    const s1 = next.scale[0] / next.scale[1];
    if (ents.length && Math.abs(s0 - s1) > 1e-12) {
      const b = ents.map(entBox).reduce((a, x) => [Math.min(a[0], x[0]), Math.min(a[1], x[1]), Math.max(a[2], x[2]), Math.max(a[3], x[3])]);
      const cx = (b[0] + b[2]) / 2;
      const cy = (b[1] + b[3]) / 2;
      const d: [number, number] = [(cx * s0) / s1 - cx, (cy * s0) / s1 - cy];
      ents = ents.map((e) => translate(e, d));
    }
    commit({ ...doc, sheet: next, ents });
    onClose();
    window.dispatchEvent(new Event("nodra-draw-fit"));
  };
  const field = (k: keyof Sheet["fields"], label: string, extra?: ReactNode) => (
    <label className="flex flex-col gap-1 text-xs text-muted">
      {label}
      <div className="flex gap-1.5">
        <input className={inputCls + " min-w-0 flex-1"} value={f[k]} onChange={(e) => setF(k, e.target.value)} aria-label={label} />
        {extra}
      </div>
    </label>
  );
  return (
    <Modal title="Blatt und Schriftfeld" onClose={onClose}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs text-muted">
          Format
          <select aria-label="Format" className={inputCls} value={sh.format} onChange={(e) => setSh({ ...sh, format: e.target.value as Format })}>
            {(Object.keys(FORMATS) as Format[]).map((k) => (
              <option key={k} value={k}>
                {k} ({FORMATS[k][0]} × {FORMATS[k][1]} mm)
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-col gap-1 text-xs text-muted">
          Ausrichtung
          <div className="flex gap-1.5">
            {(["quer", "hoch"] as const).map((o) => (
              <button key={o} type="button" className={chipCls(sh.orient === o)} onClick={() => setSh({ ...sh, orient: o })}>
                {o === "quer" ? "Querformat" : "Hochformat"}
              </button>
            ))}
          </div>
        </div>
        <label className="flex flex-col gap-1 text-xs text-muted">
          Maßstab
          <select
            aria-label="Maßstab"
            className={inputCls}
            value={custom ? "custom" : `${sh.scale[0]}:${sh.scale[1]}`}
            onChange={(e) => {
              if (e.target.value === "custom") return setSh({ ...sh, scale: [1, 3] });
              const [a, b] = e.target.value.split(":").map(Number) as [number, number];
              setSh({ ...sh, scale: [a, b] });
            }}
          >
            {SCALES.map(([a, b]) => (
              <option key={`${a}:${b}`} value={`${a}:${b}`}>
                {a}:{b}
              </option>
            ))}
            <option value="custom">Eigener …</option>
          </select>
          {custom && <input aria-label="Eigener Maßstab" className={inputCls} value={cs} onChange={(e) => setCs(e.target.value)} placeholder="1:3" />}
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">
          Liniengruppe
          <select aria-label="Liniengruppe" className={inputCls} value={sh.group} onChange={(e) => setSh({ ...sh, group: Number(e.target.value) as Sheet["group"] })}>
            <option value={0.35}>0,35 (breit 0,35 / schmal 0,18)</option>
            <option value={0.5}>0,5 (breit 0,5 / schmal 0,25)</option>
            <option value={0.7}>0,7 (breit 0,7 / schmal 0,35)</option>
          </select>
        </label>
        <div className="flex flex-col gap-1 text-xs text-muted sm:col-span-2">
          Norm für Bemaßung und Schraffur
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={chipCls(sh.norm === "din919")} onClick={() => setSh({ ...sh, norm: "din919" })}>
              DIN 919 Holz (Schrägstriche)
            </button>
            <button type="button" className={chipCls(sh.norm === "din406")} onClick={() => setSh({ ...sh, norm: "din406" })}>
              DIN 406 allgemein (Pfeile)
            </button>
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm text-text sm:col-span-2">
          <input type="checkbox" className="h-4 w-4 accent-[var(--color-accent)]" checked={sh.titleBlock} onChange={(e) => setSh({ ...sh, titleBlock: e.target.checked })} />
          Schriftfeld anzeigen
        </label>
        {sh.titleBlock && (
          <>
            <div className="sm:col-span-2">{field("title", "Benennung")}</div>
            {field("number", "Zeichnungsnummer")}
            {field("material", "Werkstoff")}
            {field("name", "Name")}
            {field("org", "Klasse / Firma")}
            {field(
              "date",
              "Datum",
              <button type="button" className={chipCls(false)} onClick={() => setF("date", new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }))}>
                Heute
              </button>,
            )}
            {field("sheet", "Blatt")}
          </>
        )}
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={ghost + " border border-line px-3"} onClick={onClose}>
          Abbrechen
        </button>
        <button type="button" className="inline-flex h-9 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-contrast [@media(pointer:coarse)]:h-11" onClick={apply}>
          Übernehmen
        </button>
      </div>
    </Modal>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className="pop max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-line bg-surface p-4 shadow-[var(--shadow)] sm:rounded-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-text">{title}</h2>
          <button type="button" aria-label="Schließen" className={ghost} onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

const PRESETS = ["Vorderansicht", "Draufsicht", "Seitenansicht von links", "Schnitt A–A", "Einzelheit Z", "Alle Maße in mm"];
const LEADER_PRESETS = ["Kiefer massiv", "Buche massiv", "Spanplatte 19", "MDF 19", "Multiplex 18", "Dübel Ø8×40", "Lamello Nr. 20", "geleimt"];

function TextDialog() {
  const draft = useDraw((s) => s.textDraft);
  const opts = useDraw((s) => s.opts);
  const set = useDraw((s) => s.set);
  const setOpts = useDraw((s) => s.setOpts);
  const change = useDraw((s) => s.change);
  const update = useDraw((s) => s.update);
  const doc = useDraw((s) => s.doc);
  const editing = draft?.id ? doc.ents.find((e) => e.id === draft.id) : undefined;
  const [txt, setTxt] = useState(draft?.s ?? "");
  const [h, setH] = useState(editing?.t === "text" ? editing.h : opts.textH);
  const [r, setR] = useState(editing?.t === "text" ? editing.rot : opts.textRot);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setTimeout(() => input.current?.focus(), 30);
  }, []);
  if (!draft) return null;
  const close = () => set({ textDraft: null });
  const ok = () => {
    const s = txt.trim();
    if (editing?.t === "text") {
      if (!s) change([], [editing.id]);
      else update([{ ...editing, s, h, rot: r }]);
    } else if (s && draft.leader) change([{ id: eid(), t: "leader", a: draft.leader.a, b: draft.p, s, end: draft.leader.end }]);
    else if (s) change([{ id: eid(), t: "text", p: draft.p, s, h, rot: r, al: "l" }]);
    setOpts({ textH: h, textRot: r });
    close();
  };
  return (
    <Modal title={editing ? "Text ändern" : draft.leader ? "Hinweistext" : "Text"} onClose={close}>
      <input
        ref={input}
        aria-label="Text"
        className={inputCls + " w-full"}
        value={txt}
        onChange={(e) => setTxt(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") ok();
        }}
        placeholder="Text eingeben"
      />
      <div className="mt-2 flex flex-wrap gap-1.5">
        {(draft.leader ? LEADER_PRESETS : PRESETS).map((p) => (
          <button key={p} type="button" className={chipCls(false)} onClick={() => setTxt(p)}>
            {p}
          </button>
        ))}
      </div>
      {!draft.leader && (<>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted">
        <span>Schrifthöhe</span>
        {[2.5, 3.5, 5, 7, 10].map((x) => (
          <button key={x} type="button" className={chipCls(h === x)} onClick={() => setH(x)}>
            {fmtNum(x)} mm
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted">
        <span>Richtung</span>
        {[0, 90].map((x) => (
          <button key={x} type="button" className={chipCls(r === x)} onClick={() => setR(x)}>
            {x === 0 ? "Waagrecht" : "Senkrecht"}
          </button>
        ))}
      </div>
      </>)}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={ghost + " border border-line px-3"} onClick={close}>
          Abbrechen
        </button>
        <button type="button" className="inline-flex h-9 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-contrast [@media(pointer:coarse)]:h-11" onClick={ok}>
          {editing && !txt.trim() ? "Löschen" : "Fertig"}
        </button>
      </div>
    </Modal>
  );
}

function NumField({ k, label, unit, def, onEnter }: { k: string; label: string; unit: string; def?: number; onEnter: () => void }) {
  return (
    <label className="flex items-center gap-1.5 text-xs text-muted">
      {label}
      <input
        data-num={k}
        aria-label={label}
        inputMode="decimal"
        enterKeyHint="done"
        defaultValue={def !== undefined ? fmtNum(def, 3) : ""}
        className={inputCls + " w-20 text-right font-mono"}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onEnter();
          }
          if (e.key === "Escape") (e.target as HTMLInputElement).blur();
          e.stopPropagation();
        }}
      />
      {unit && <span>{unit}</span>}
    </label>
  );
}

function ContextBar() {
  const s = useDrawUi();
  const fields = TOOL_FIELDS[s.tool]?.(s) ?? [];
  const bar = useRef<HTMLDivElement>(null);
  const submit = () => {
    const vals: Record<string, number> = {};
    bar.current?.querySelectorAll<HTMLInputElement>("input[data-num]").forEach((i) => {
      const v = parseNum(i.value);
      if (v !== null) vals[i.dataset.num!] = v;
    });
    s.numeric(vals);
    bar.current?.querySelectorAll<HTMLInputElement>("input[data-num]").forEach((i) => {
      if (!["offset", "fillet", "chamfer", "array"].includes(s.tool)) i.value = "";
    });
  };
  const o = s.opts;
  const pick = NEEDS_SEL.includes(s.tool) && s.phase === "pick";
  const fieldKey = `${s.tool}-${s.pts.length}-${s.phase}`;
  return (
    <div ref={bar} data-testid="context-bar" className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line bg-surface px-3 py-1.5">
      <span data-testid="prompt" className="min-w-0 text-sm font-medium text-text">
        {prompt(s)}
      </span>
      <div key={fieldKey} className="flex flex-wrap items-center gap-2">
        {fields.map((f) => (
          <NumField key={f.key} k={f.key} label={f.label} unit={f.unit} def={f.def} onEnter={submit} />
        ))}
        {fields.length > 0 && (
          <button type="button" className={chipCls(true)} onClick={submit}>
            {s.tool === "array" ? "Ausführen" : ["offset", "fillet", "chamfer"].includes(s.tool) ? "Übernehmen" : "OK"}
          </button>
        )}
      </div>
      {s.tool === "poly" && s.pts.length > 0 && (
        <>
          <button type="button" className={chipCls(false)} onClick={() => s.finish(false)}>
            Fertig
          </button>
          <button type="button" className={chipCls(false)} disabled={s.pts.length < 3} onClick={() => s.finish(true)}>
            Schließen
          </button>
        </>
      )}
      {s.tool === "line" && s.pts.length > 0 && (
        <button type="button" className={chipCls(false)} onClick={() => s.finish(true)}>
          Fertig
        </button>
      )}
      {s.tool === "arc" && (
        <button type="button" className={chipCls(o.arcFlip)} onClick={() => s.setOpts({ arcFlip: !o.arcFlip })}>
          Im Uhrzeigersinn
        </button>
      )}
      {s.tool === "dim" && (
        <div className="flex flex-wrap gap-1">
          {(
            [
              ["auto", "Automatisch"],
              ["h", "Waagrecht"],
              ["v", "Senkrecht"],
              ["al", "Parallel"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" className={chipCls(o.dimKind === k)} onClick={() => s.setOpts({ dimKind: k })}>
              {l}
            </button>
          ))}
        </div>
      )}
      {s.tool === "dim" && (
        <button type="button" className={chipCls(o.dimChain)} onClick={() => s.setOpts({ dimChain: !o.dimChain })}>
          Kettenmaß
        </button>
      )}
      {s.tool === "leader" && (
        <div className="flex flex-wrap gap-1">
          {(["arrow", "dot"] as const).map((k) => (
            <button key={k} type="button" className={chipCls(o.leaderEnd === k)} onClick={() => s.setOpts({ leaderEnd: k })}>
              {k === "arrow" ? "Pfeil (an Kante)" : "Punkt (in Fläche)"}
            </button>
          ))}
        </div>
      )}
      {s.tool === "xline" && (
        <div className="flex flex-wrap gap-1">
          {(
            [
              ["h", "Waagrecht"],
              ["v", "Senkrecht"],
              ["45", "45°"],
              ["135", "135°"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" className={chipCls(o.xmode === k)} onClick={() => s.setOpts({ xmode: k })}>
              {l}
            </button>
          ))}
        </div>
      )}
      {s.tool === "hatch" && (
        <div className="flex flex-wrap items-center gap-1">
          <select aria-label="Schraffur-Muster" className={inputCls} value={o.pat} onChange={(e) => s.setOpts({ pat: e.target.value as HatchPattern })}>
            {PATTERNS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <button type="button" className={chipCls(o.hatchFlip)} onClick={() => s.setOpts({ hatchFlip: !o.hatchFlip })}>
            Richtung wechseln
          </button>
          <select aria-label="Schraffur-Abstand" className={inputCls} value={o.hatchSp ?? 0} onChange={(e) => s.setOpts({ hatchSp: Number(e.target.value) || null })}>
            <option value={0}>Abstand automatisch</option>
            {[1.5, 2, 2.5, 3, 4, 5].map((x) => (
              <option key={x} value={x}>
                {fmtNum(x)} mm
              </option>
            ))}
          </select>
        </div>
      )}
      {s.tool === "mirror" && (
        <button type="button" className={chipCls(o.keep)} onClick={() => s.setOpts({ keep: !o.keep })}>
          Original behalten
        </button>
      )}
      {s.tool === "rotate" && s.phase === "run" && s.pts.length > 0 && (
        <div className="flex gap-1">
          {[90, -90, 180].map((a) => (
            <button key={a} type="button" className={chipCls(false)} onClick={() => s.numeric({ W: a })}>
              {a > 0 ? "+" : ""}
              {a}°
            </button>
          ))}
        </div>
      )}
      {pick && (
        <button type="button" className={chipCls(true)} disabled={!s.sel.length} onClick={() => s.finish()}>
          Weiter
        </button>
      )}
      {(s.pts.length > 0 || s.picks.length > 0 || !!s.chain) && (
        <button type="button" className={chipCls(false)} onClick={() => s.cancel()}>
          Abbrechen
        </button>
      )}
    </div>
  );
}

function Props() {
  const s = useDrawUi();
  const ents = s.doc.ents.filter((e) => s.sel.includes(e.id));
  if (s.tool !== "select" || !ents.length) return null;
  const one = ents.length === 1 ? ents[0]! : null;
  const names: Record<Ent["t"], string> = { line: "Linie", poly: "Polylinie", circle: "Kreis", arc: "Bogen", text: "Text", dim: "Maß", hatch: "Schraffur", sect: "Schnittverlauf", xline: "Hilfslinie", leader: "Hinweislinie", bom: "Stückliste" };
  const rot90 = () => {
    const b = ents.map(entBox).reduce((a, x) => [Math.min(a[0], x[0]), Math.min(a[1], x[1]), Math.max(a[2], x[2]), Math.max(a[3], x[3])]);
    const c: [number, number] = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    s.update(ents.map((e) => rotateEnt(e, c, Math.PI / 2)));
  };
  const dup = () => {
    const d = 10 / (s.doc.sheet.scale[0] / s.doc.sheet.scale[1]);
    const copies = ents.map((e) => ({ ...translate(e, [d, -d]), id: eid() }));
    s.change(copies, [], copies.map((e) => e.id));
  };
  const small = "inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted hover:bg-surface2 hover:text-text [@media(pointer:coarse)]:h-10";
  return (
    <div data-testid="props" className="pop absolute right-2 top-2 z-10 w-[min(300px,calc(100%-16px))] rounded-xl border border-line bg-surface/95 p-2.5 shadow-[var(--shadow)] backdrop-blur">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-sm font-semibold text-text">{one ? names[one.t] : `${ents.length} Objekte`}</span>
        <button type="button" aria-label="Auswahl aufheben" className={ghost} onClick={() => s.set({ sel: [] })}>
          <X size={16} />
        </button>
      </div>
      {one?.t === "text" && (
        <input
          aria-label="Text"
          className={inputCls + " mb-1.5 w-full"}
          defaultValue={one.s}
          key={one.id}
          onBlur={(e) => e.target.value.trim() && e.target.value !== one.s && s.update([{ ...one, s: e.target.value }])}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          }}
        />
      )}
      {one?.t === "leader" && (
        <div className="mb-1.5 flex flex-col gap-1.5">
          <input
            aria-label="Hinweistext"
            className={inputCls + " w-full"}
            defaultValue={one.s}
            key={one.id}
            onBlur={(e) => e.target.value.trim() && e.target.value !== one.s && s.update([{ ...one, s: e.target.value }])}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            }}
          />
          <div className="flex gap-1">
            {(["arrow", "dot"] as const).map((k) => (
              <button key={k} type="button" className={chipCls(one.end === k)} onClick={() => s.update([{ ...one, end: k }])}>
                {k === "arrow" ? "Pfeil (an Kante)" : "Punkt (in Fläche)"}
              </button>
            ))}
          </div>
        </div>
      )}
      {(one?.t === "line" || one?.t === "circle" || one?.t === "arc") && <GeoFields e={one} />}
      {one?.t === "bom" && <p className="mb-1.5 text-xs text-muted">Inhalt über den Knopf „Stückliste“ in der Werkzeugleiste ändern.</p>}
      {one?.t === "dim" && (
        <label className="mb-1.5 flex flex-col gap-1 text-xs text-muted">
          Maßtext (leer = gemessen: {dimText({ ...one, txt: undefined })}, &lt;&gt; = Messwert)
          <input
            aria-label="Maßtext"
            className={inputCls}
            defaultValue={one.txt ?? ""}
            key={one.id}
            placeholder={dimText({ ...one, txt: undefined })}
            onBlur={(e) => e.target.value !== (one.txt ?? "") && s.update([{ ...one, txt: e.target.value || undefined }])}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            }}
          />
        </label>
      )}
      {one?.t === "hatch" && (
        <div className="mb-1.5 grid grid-cols-2 gap-1.5">
          <select aria-label="Muster" className={inputCls + " col-span-2"} value={one.pat} onChange={(e) => s.update([{ ...one, pat: e.target.value as HatchPattern, free: e.target.value !== "metall" }])}>
            {PATTERNS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1 text-xs text-muted">
            Winkel
            <input key={one.id + "a"} aria-label="Winkel" inputMode="decimal" className={inputCls + " w-full"} defaultValue={fmtNum(one.ang)} onBlur={(e) => { const v = parseNum(e.target.value); if (v !== null) s.update([{ ...one, ang: v }]); }} onKeyDown={(e) => e.stopPropagation()} />
          </label>
          <label className="flex items-center gap-1 text-xs text-muted">
            Abstand
            <input key={one.id + "s"} aria-label="Abstand" inputMode="decimal" className={inputCls + " w-full"} defaultValue={fmtNum(one.sp)} onBlur={(e) => { const v = parseNum(e.target.value); if (v && v >= 0.5) s.update([{ ...one, sp: v }]); }} onKeyDown={(e) => e.stopPropagation()} />
          </label>
        </div>
      )}
      {one?.t === "sect" && (
        <div className="mb-1.5 flex gap-1.5">
          <input key={one.id} aria-label="Buchstabe" maxLength={2} className={inputCls + " w-16"} defaultValue={one.lab} onBlur={(e) => e.target.value.trim() && s.update([{ ...one, lab: e.target.value.trim().toUpperCase() }])} onKeyDown={(e) => e.stopPropagation()} />
          <button type="button" className={small} onClick={() => s.update([{ ...one, side: (-one.side) as 1 | -1 }])}>
            Blickrichtung drehen
          </button>
        </div>
      )}
      <div className="flex flex-wrap gap-0.5">
        <button type="button" className={small} onClick={() => s.setTool("move")}>
          <Move size={14} /> Verschieben
        </button>
        <button type="button" className={small} onClick={dup}>
          <Copy size={14} /> Duplizieren
        </button>
        <button type="button" className={small} onClick={rot90}>
          <RotateCw size={14} /> 90°
        </button>
        <button type="button" className={small} onClick={() => s.setTool("mirror")}>
          <FlipHorizontal2 size={14} /> Spiegeln
        </button>
        {ents.some((e) => e.t === "poly") && (
          <button
            type="button"
            className={small}
            onClick={() => {
              const polys = ents.filter((e) => e.t === "poly");
              const parts = polys.flatMap((p) => explode(p as never));
              s.change(parts, polys.map((p) => p.id), parts.map((p) => p.id));
            }}
          >
            <Ungroup size={14} /> Auflösen
          </button>
        )}
        <button type="button" className={small + " !text-danger"} onClick={() => s.deleteSel()}>
          <Trash2 size={14} /> Löschen
        </button>
      </div>
    </div>
  );
}

function GeoField({ label, value, onSet }: { label: string; value: number; onSet: (v: number) => void }) {
  return (
    <label className="flex items-center gap-1.5 text-xs text-muted">
      {label}
      <input
        key={value}
        aria-label={label}
        inputMode="decimal"
        className={inputCls + " w-20 text-right font-mono"}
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

function GeoFields({ e }: { e: Ent }) {
  const update = useDraw((s) => s.update);
  if (e.t === "line") {
    const L = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
    let A = (Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]) * 180) / Math.PI;
    if (A < 0) A += 360;
    const setLA = (l: number, a: number) => {
      if (l <= 0) return;
      const r = (a * Math.PI) / 180;
      update([{ ...e, b: [e.a[0] + l * Math.cos(r), e.a[1] + l * Math.sin(r)] }]);
    };
    return (
      <div className="mb-1.5 flex flex-wrap gap-2">
        <GeoField label="Länge" value={L} onSet={(v) => setLA(v, A)} />
        <GeoField label="Winkel" value={A} onSet={(v) => setLA(L, v)} />
      </div>
    );
  }
  if (e.t === "circle" || e.t === "arc") {
    return (
      <div className="mb-1.5 flex flex-wrap gap-2">
        <GeoField label="Radius" value={e.r} onSet={(v) => v > 0 && update([{ ...e, r: v }])} />
        {e.t === "circle" && <GeoField label="Ø" value={e.r * 2} onSet={(v) => v > 0 && update([{ ...e, r: v / 2 }])} />}
      </div>
    );
  }
  return null;
}

function StatusBar() {
  const cursor = useDraw((s) => s.cursor);
  const sh = useDraw((s) => s.doc.sheet);
  const z = useDraw((s) => s.view.z);
  const notice = useDraw((s) => s.notice);
  const info = useDraw((s) => s.noticeInfo);
  const f = (n: number) => fmtNum(n, 1);
  return (
    <div className="flex h-8 shrink-0 items-center gap-3 border-t border-line bg-surface px-3 font-mono text-[11px] text-muted pb-[env(safe-area-inset-bottom)]">
      <span data-testid="coords">{cursor ? `X ${f(cursor[0])} · Y ${f(cursor[1])} mm` : "X – · Y –"}</span>
      <span>
        {fmtNum(sh.scale[0], 2)}:{fmtNum(sh.scale[1], 2)} · {sh.format} {sh.orient}
      </span>
      {notice && (
        <span role="status" data-testid="draw-notice" className={"truncate font-sans font-medium " + (info ? "text-accent" : "text-danger")}>
          {notice}
        </span>
      )}
      <div className="flex-1" />
      <span className="hidden sm:inline">{Math.round((z / 3.7795) * 100)} %</span>
      <button type="button" aria-label="Blatt einpassen" className="inline-flex h-7 items-center gap-1 rounded px-1.5 font-sans hover:bg-surface2 hover:text-text" onClick={() => window.dispatchEvent(new Event("nodra-draw-fit"))}>
        <Maximize size={13} /> Einpassen
      </button>
    </div>
  );
}

function BomDialog({ onClose }: { onClose: () => void }) {
  const doc = useDraw((s) => s.doc);
  const change = useDraw((s) => s.change);
  const update = useDraw((s) => s.update);
  const existing = doc.ents.find((e) => e.t === "bom") as BomEnt | undefined;
  const [rows, setRows] = useState<string[][]>(() => existing?.rows.map((r) => [...r]) ?? [["1", "", "", "", ""], ["2", "", "", "", ""], ["3", "", "", "", ""]]);
  const setCell = (r: number, c: number, v: string) => setRows(rows.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row)));
  const save = () => {
    const clean = rows.filter((r) => r.slice(1).some((x) => x.trim()));
    if (existing) {
      if (!clean.length) change([], [existing.id]);
      else update([{ ...existing, rows: clean }]);
    } else if (clean.length) {
      const xf = sheetXf(doc.sheet);
      const [W] = sheetSize(doc.sheet);
      const px = W - FRAME.other - BOM_COLS.reduce((a, b) => a + b, 0);
      const py = FRAME.other + (doc.sheet.titleBlock ? TB.h : 0);
      change([{ id: eid(), t: "bom", p: [(px - xf.ox) / xf.s, (py - xf.oy) / xf.s], rows: clean }]);
    }
    onClose();
  };
  return (
    <Modal title="Stückliste" onClose={onClose}>
      <p className="mb-2 text-xs text-muted">Steht über dem Schriftfeld und lässt sich wie jedes Objekt verschieben. Leere Zeilen werden weggelassen.</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-sm">
          <thead>
            <tr>
              {BOM_HEAD.map((h) => (
                <th key={h} className="px-1 pb-1 text-left text-xs font-medium text-muted">
                  {h}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r}>
                {row.map((v, c) => (
                  <td key={c} className="p-0.5">
                    <input aria-label={`${BOM_HEAD[c]} Zeile ${r + 1}`} className={inputCls + " w-full " + (c < 2 ? "min-w-12" : "min-w-24")} value={v} onChange={(e) => setCell(r, c, e.target.value)} />
                  </td>
                ))}
                <td className="p-0.5">
                  <button type="button" aria-label={`Zeile ${r + 1} entfernen`} className={ghost} onClick={() => setRows(rows.filter((_, i) => i !== r))}>
                    <X size={15} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap justify-between gap-2">
        <button type="button" className={chipCls(false)} onClick={() => setRows([...rows, [String(rows.length + 1), "", "", "", ""]])}>
          Zeile hinzufügen
        </button>
        <div className="flex gap-2">
          {existing && (
            <button type="button" className={ghost + " border border-line px-3 !text-danger"} onClick={() => { change([], [existing.id]); onClose(); }}>
              Entfernen
            </button>
          )}
          <button type="button" className="inline-flex h-9 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-contrast [@media(pointer:coarse)]:h-11" onClick={save}>
            Übernehmen
          </button>
        </div>
      </div>
    </Modal>
  );
}

function HelpDialog({ onClose }: { onClose: () => void }) {
  const row = (k: string, v: string) => (
    <div className="flex gap-3 py-1 text-sm">
      <span className="w-40 shrink-0 font-medium text-text">{k}</span>
      <span className="text-muted">{v}</span>
    </div>
  );
  return (
    <Modal title="Kurzanleitung Zeichnen" onClose={onClose}>
      <div className="divide-y divide-line">
        <div className="pb-2">
          {row("Maßstab und Blatt", "Oben „Blatt“: Format, Maßstab, Schriftfeld, Norm. Gezeichnet wird immer in echten Millimetern.")}
          {row("Punkte setzen", "Tippen oder klicken. Am Finger zeigt eine Lupe die Stelle, gesetzt wird beim Loslassen.")}
          {row("Genaue Maße", "Nach dem ersten Punkt Länge, Winkel, Breite oder Radius unten eintippen und Enter.")}
          {row("Fang", "Grüne Marken zeigen Endpunkt, Mitte, Schnittpunkt usw. Raster, Ortho und Spur oben unter „Hilfen“.")}
        </div>
        <div className="py-2">
          {row("Ansichten", "Spurlinien richten Draufsicht und Seitenansicht an der Vorderansicht aus, Projektionslinien helfen dabei.")}
          {row("Schnitt", "Schnittverlauf setzen, Fläche mit „Schraffur“ antippen, Muster wählen (Holz quer, längs, Holzwerkstoff).")}
          {row("Bemaßen", "Zwei Punkte, dann die Lage. Rastet bei 10 mm und weiter alle 8 mm ein. „Kettenmaß“ bemaßt in Folge.")}
        </div>
        <div className="py-2">
          {row("Verschieben, Zoomen", "Zwei Finger oder Mausrad. Mittlere Maustaste oder Leertaste + Ziehen verschiebt.")}
          {row("Auswählen", "Antippen, Rahmen ziehen. Griffe an den Punkten verändern die Form.")}
          {row("Drucken", "Export → PDF, dann mit 100 % bzw. „Tatsächliche Größe“ drucken.")}
        </div>
        <div className="pt-2">
          {row("Tasten", "L Linie · P Polylinie · R Rechteck · C Kreis · A Bogen · T Text · D Maß · M Verschieben · K Kopieren · E Löschen · H Schraffur · S Auswahl · F Einpassen · F8 Ortho · Esc Abbrechen · Strg+Z")}
        </div>
      </div>
    </Modal>
  );
}

export function DrawingEditor({ initial, title, onChange, onClose, embedded }: { initial: DrawingDoc; title: string; onChange: (d: DrawingDoc) => void; onClose?: () => void; embedded?: boolean }) {
  const [ready, setReady] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [bomOpen, setBomOpen] = useState(false);
  const s = useDrawUi();
  const cb = useRef(onChange);
  cb.current = onChange;

  useLayoutEffect(() => {
    useDraw.getState().load(initial);
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let rev = useDraw.getState().rev;
    return useDraw.subscribe((st) => {
      if (st.rev !== rev) {
        rev = st.rev;
        cb.current(st.doc);
      }
    });
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || t.isContentEditable;
      if (document.querySelector('[aria-modal="true"]')) return;
      const st = useDraw.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) st.redo();
        else st.undo();
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        st.redo();
        return;
      }
      if (typing) return;
      if (e.key === "Escape") {
        e.preventDefault();
        st.cancel();
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        st.finish(false);
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && st.tool === "select") {
        e.preventDefault();
        st.deleteSel();
        return;
      }
      if (e.key === "F8") {
        e.preventDefault();
        st.setSnap({ ortho: !st.snap.ortho });
        return;
      }
      if (mod || e.altKey) return;
      if (/^[0-9.,-]$/.test(e.key)) {
        const inp = document.querySelector<HTMLInputElement>('[data-testid="context-bar"] input[data-num]');
        if (inp) {
          e.preventDefault();
          inp.focus();
          inp.value = e.key;
        }
        return;
      }
      const map: Record<string, ToolId> = { l: "line", p: "poly", r: "rect", c: "circle", a: "arc", t: "text", d: "dim", m: "move", k: "copy", e: "erase", h: "hatch", s: "select" };
      const tl = map[e.key.toLowerCase()];
      if (tl) {
        e.preventDefault();
        st.setTool(tl);
      }
      if (e.key.toLowerCase() === "f") window.dispatchEvent(new Event("nodra-draw-fit"));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  if (!ready || !s.doc.sheet) return <div className="h-full" aria-busy="true" />;

  return (
    <div data-testid="drawing-editor" className="flex h-full min-h-0 flex-col bg-bg text-text">
      <div className="flex h-12 shrink-0 items-center gap-1 border-b border-line bg-surface px-2">
        {!embedded && onClose && (
          <button type="button" aria-label="Zeichnung schließen" className={ghost} onClick={onClose}>
            <X size={19} />
          </button>
        )}
        <span className="min-w-0 flex-1 truncate px-1 text-sm font-semibold">{s.doc.sheet.fields.title || title}</span>
        <button type="button" aria-label="Rückgängig" className={ghost} disabled={!s.past.length} onClick={s.undo}>
          <Undo2 size={18} />
        </button>
        <button type="button" aria-label="Wiederholen" className={ghost} disabled={!s.future.length} onClick={s.redo}>
          <Redo2 size={18} />
        </button>
        <button type="button" aria-label="Blatt und Schriftfeld" className={ghost} onClick={() => setSheetOpen(true)}>
          <Settings2 size={18} />
          <span className="hidden text-sm sm:inline">Blatt</span>
        </button>
        <ExportMenu title={title} />
        <button type="button" aria-label="Kurzanleitung" className={ghost} onClick={() => setHelpOpen(true)}>
          <CircleHelp size={18} />
        </button>
        {!embedded && onClose && (
          <button type="button" className="ml-1 inline-flex h-9 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-contrast [@media(pointer:coarse)]:h-11" onClick={onClose}>
            Fertig
          </button>
        )}
      </div>
      <div role="toolbar" aria-label="Zeichenwerkzeuge" className="scroll-thin flex shrink-0 gap-2 gap-y-1.5 overflow-x-auto border-b border-line bg-surface px-2 py-1.5 md:flex-wrap md:overflow-visible">
        <Group label="Auswahl">
          <ToolBtn id="select" icon={MousePointer2} label="Auswählen" />
          <ToolBtn id="erase" icon={Eraser} label="Löschen" />
        </Group>
        <Group label="Zeichnen">
          <ToolBtn id="line" icon={Minus} label="Linie" />
          <ToolBtn id="poly" icon={Waypoints} label="Polylinie" />
          <ToolBtn id="rect" icon={Square} label="Rechteck" />
          <ToolBtn id="circle" icon={Circle} label="Kreis" />
          <ToolBtn id="arc" icon={Spline} label="Bogen" />
          <ToolBtn id="text" icon={Type} label="Text" />
        </Group>
        <Group label="Linienart">
          <LineTypePicker />
        </Group>
        <Group label="Bemaßung">
          <ToolBtn id="dim" icon={RulerDimensionLine} label="Längenmaß" />
          <ToolBtn id="dimd" icon={Diameter} label="Durchmesser" />
          <ToolBtn id="dimr" icon={Radius} label="Radius" />
          <ToolBtn id="dima" icon={TriangleRight} label="Winkel" />
          <ToolBtn id="leader" icon={MoveUpRight} label="Hinweislinie" />
          <ToolBtn id="measure" icon={Ruler} label="Messen" />
        </Group>
        <Group label="Ändern">
          <ToolBtn id="move" icon={Move} label="Verschieben" />
          <ToolBtn id="copy" icon={Copy} label="Kopieren" />
          <ToolBtn id="rotate" icon={RotateCw} label="Drehen" />
          <ToolBtn id="mirror" icon={FlipHorizontal2} label="Spiegeln" />
          <ToolBtn id="trim" icon={Scissors} label="Trimmen" />
          <ToolBtn id="extend" icon={ArrowRightToLine} label="Verlängern" />
          <ToolBtn id="offset" icon={Columns2} label="Parallele" />
          <ToolBtn id="fillet" icon={SquareRoundCorner} label="Abrunden" />
          <ToolBtn id="chamfer" icon={Combine} label="Fase" />
          <ToolBtn id="array" icon={Rows3} label="Reihe" />
        </Group>
        <Group label="Ansichten und Schnitte">
          <ToolBtn id="xline" icon={DraftingCompass} label="Projektionslinie" />
          <ToolBtn id="cmark" icon={Crosshair} label="Mittellinienkreuz" />
          <ToolBtn id="sect" icon={Slice} label="Schnittverlauf" />
          <ToolBtn id="hatch" icon={PaintBucket} label="Schraffur" />
          <button type="button" aria-label="Stückliste" title="Stückliste" className={ghost} onClick={() => setBomOpen(true)}>
            <TableProperties size={18} />
          </button>
        </Group>
        <Group label="Hilfen">
          <Toggle active={s.snap.grid} icon={Grid3x3} label="Raster" onClick={() => s.setSnap({ grid: !s.snap.grid })} />
          <Toggle active={s.snap.ortho} icon={CornerDownRight} label="Ortho (F8)" text="Ortho" onClick={() => s.setSnap({ ortho: !s.snap.ortho })} />
          <Toggle active={s.snap.track} icon={Crosshair} label="Spurlinien" text="Spur" onClick={() => s.setSnap({ track: !s.snap.track })} />
          <SnapMenu />
        </Group>
        <Group label="Layer">
          <LayerMenu />
        </Group>
      </div>
      <div className="relative min-h-0 flex-1">
        <Canvas onEditText={(id) => {
          const e = useDraw.getState().doc.ents.find((x) => x.id === id);
          if (e?.t === "text") useDraw.getState().set({ textDraft: { p: e.p, s: e.s, id } });
        }} />
        <Props />
      </div>
      <ContextBar />
      <StatusBar />
      {s.textDraft && <TextDialog key={s.textDraft.id ?? `${s.textDraft.p[0]},${s.textDraft.p[1]}`} />}
      {sheetOpen && <SheetDialog onClose={() => setSheetOpen(false)} />}
      {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}
      {bomOpen && <BomDialog onClose={() => setBomOpen(false)} />}
    </div>
  );
}
