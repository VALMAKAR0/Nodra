"use client";

import { busy } from "@/store/busy";
import { Select } from "@/components/ui/Select";
import { MovablePanel, PartTools, Placement } from "@/components/draw/Placement";
import { attachments, pointName } from "@/lib/draw/part";
import { useEffect, useLayoutEffect, useRef, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRightToLine, Check, CircleHelp, TableProperties, CornerDownRight, MoveUpRight, Ruler, ChevronDown, Circle, Columns2, Copy, Crosshair, Diameter, Divide, DraftingCompass, ListChecks, Eye, EyeOff, FileDown, FlipHorizontal2, FlipVertical2, Grid3x3,
  Layers, Magnet, Maximize, Minus, MousePointer2, Move, PaintBucket, Printer, Radius, Redo2, RotateCw, RulerDimensionLine, Scissors, Settings2, Unlink, BetweenHorizontalStart, ZoomIn, Droplets, DoorOpen, Slice, Spline,
  Square, SquareRoundCorner, Trash2, TriangleRight, Type, Undo2, Ungroup, Waypoints, X, Eraser, Lasso, SquareDashed, LayoutDashboard, Combine, Rows3,
  PenTool, Wrench, SwatchBook, Heading, Scan, ArrowLeftRight, Hash, Hammer, MoveHorizontal, Maximize2, Minimize2, ClipboardCopy, ClipboardList, ClipboardPaste, Scaling, Plus, Frame, ScissorsLineDashed, BoxSelect,
  type LucideIcon,
  Sparkles,
  Lock,
  LockOpen,
  Link2,
} from "lucide-react";
import { LayoutGrid, PanelLeft, PanelRight, PanelTop } from "lucide-react";
import { Menu } from "@/components/ui/Menu";
import { useBack } from "@/lib/back";
import { EdgesView, MaterialView, PdfButton, PlatesView, sections as listSections, useCtx, type Ctx as ListCtx } from "@/components/draw/ListViews";
import { faserText } from "@/lib/draw/lists";
import type { PdfSection } from "@/lib/export/listPdf";
import { Canvas } from "@/components/draw/Canvas";
import { fastIcon } from "@/components/draw/fastIcons";
import { isPhoneNow, usePhoneView } from "@/lib/phoneView";
import { NEEDS_SEL, nextPos, prompt, TOOL_FIELDS, useDraw, useDrawUi, type ToolId } from "@/components/draw/store";
import { download, safeName, toPdf, toPng, toSvg } from "@/lib/draw/export";
import { toDxf } from "@/lib/draw/dxf";
import { add, entBox, fmtNum, mirror as mirrorEnt, mul, norm, parseNum, rotate as rotateEnt, sub, translate } from "@/lib/draw/geom";
import { dimDrive, divideLine, explode, filletNeighbours, followConnected, joinedSegs, refillet } from "@/lib/draw/ops";
import { dimText, dimValue, FRAME, sheetSize, sheetXf, tbKind, tbSize } from "@/lib/draw/render";
import { SNAP_LABEL } from "@/lib/draw/snap";
import { TaskPanel } from "@/components/draw/TaskPanel";
import { NormOverview } from "@/components/draw/NormOverview";
import { CheckView, useFindings } from "@/components/draw/CheckView";
import { Timelapse } from "@/components/draw/Timelapse";
import { Tour, tourDone, type TourStep } from "@/components/ui/Tour";
import { arrangeDims, autoPlace, autoPlaceAll, duplicateDims } from "@/lib/draw/place";
import { coatLabel, edgeLabel, DOWEL_KINDS, EDGES, FAST_DEFAULT, isUmriss, FAST_KINDS, FAST_MATS, FAST_SIZES, fastLabel, fullLabel, HOLZARTEN, mainLabel, matHatch, NAIL_NORMS, SCREW_NORMS, panelFrame, PLATTEN, roundThick, SONST, type Coat, type Edge, type Frame as PFrame, type Mat, type MatKind, type Side } from "@/lib/draw/material";
import {
  BOM_COLS, BOM_HEAD, eid, FORMATS, rootOf, pages, fmtScale, isGeo, layerOf as layerName, layerOpen, LAYERS, type BomEnt, type HatchEnt, LINE_TYPES, PATTERNS, SCALES, type Book, type DrawingDoc, type Ent, type FastEnt, type FastKind, type HwKind, type P, type Format, GROUPS, type HatchPattern, type LineType, type Sheet, type SheetDoc, type Style, styleFor,
} from "@/lib/draw/types";

const btnBase =
  "inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-md px-2 text-sm transition-colors disabled:opacity-40 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:min-w-11";
const ghost = btnBase + " text-muted hover:bg-surface2 hover:text-text";
const on = btnBase + " bg-accent-soft text-accent";
const chipCls = (active: boolean) =>
  "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors [@media(pointer:coarse)]:h-10 " +
  (active ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-muted hover:text-text");
const inputCls = "h-9 rounded-md border border-line bg-surface px-2 text-sm text-text outline-none focus:border-accent [@media(pointer:coarse)]:h-11";

function ToolBtn({ id, icon: Icon, label }: { id: ToolId; icon: LucideIcon; label: string }) {
  const tool = useDraw((s) => s.tool);
  const setTool = useDraw((s) => s.setTool);
  const active = tool === id;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      data-tool={id}
      className={
        "flex h-11 min-w-13 shrink-0 flex-col items-center justify-center gap-[3px] rounded-lg px-1.5 text-[10px] font-medium leading-none transition-colors [@media(pointer:coarse)]:h-12 [@media(pointer:coarse)]:min-w-14 " +
        (active ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface2 hover:text-text")
      }
      onClick={() => setTool(id)}
    >
      <Icon size={18} />
      <span className="max-w-20 truncate">{label}</span>
    </button>
  );
}

function StripBtn({ icon: Icon, label, onClick, active, testid }: { icon: LucideIcon | ((p: { size?: number }) => ReactNode); label: string; onClick: () => void; active?: boolean; testid?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      data-testid={testid}
      className={
        "flex h-11 min-w-13 shrink-0 flex-col items-center justify-center gap-[3px] rounded-lg px-1.5 text-[10px] font-medium leading-none transition-colors [@media(pointer:coarse)]:h-12 [@media(pointer:coarse)]:min-w-14 " +
        (active ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface2 hover:text-text")
      }
      onClick={onClick}
    >
      <Icon size={18} />
      <span className="max-w-20 truncate">{label}</span>
    </button>
  );
}

const Sep = () => <div className="nodra-sep mx-1 h-7 w-px shrink-0 self-center bg-line" />;

function Pop({ label, trigger, children, className, width = 260, testid }: { label: string; trigger: ReactNode; children: (close: () => void) => ReactNode; className?: string; width?: number; testid?: string }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  useBack(open, () => {
    setOpen(false);
    return true;
  });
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
      // Auswahlliste eines Feldes in diesem Fenster liegt außerhalb (Portal)
      if ((t as HTMLElement).closest?.('[role="listbox"]')) return;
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
  const dash = lt === "verdeckt" ? "4 2.2" : lt === "mittel" ? "8.5 2.2 0.01 2.2" : lt === "zweipunkt" ? "7 2 0.01 2 0.01 2" : undefined;
  const w = lt === "breit" ? 2.2 : lt === "sehrbreit" ? 3.4 : 1.1;
  const color = lt === "hilfs" ? "#3b82f6" : "currentColor";
  return (
    <svg width="30" height="10" viewBox="0 0 30 10" aria-hidden="true">
      {lt === "freihand" ? (
        <path d="M1 5 C5 2 8 8 12 5 S19 2 22 5 S27 7 29 5" fill="none" stroke={color} strokeWidth={w} />
      ) : (
        <line x1="1" y1="5" x2="29" y2="5" stroke={color} strokeWidth={w} strokeDasharray={dash} strokeLinecap="round" />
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
    <Pop
      label="Linienart"
      testid="lt-menu"
      width={280}
      className="inline-flex h-7 items-center gap-1 rounded-md border border-line px-1.5 text-muted hover:bg-surface2 hover:text-text [@media(pointer:coarse)]:h-8"
      trigger={<><LtIcon lt={lt} /><ChevronDown size={14} /></>}
    >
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
  const beh = useDraw((s) => s.beh);
  const setBeh = useDraw((s) => s.setBeh);
  const kinds = ["end", "mid", "cen", "int", "quad", "perp", "tan", "near"] as const;
  return (
    <Pop label="Fang und Verhalten" testid="snap-menu" trigger={<><Magnet size={17} /><ChevronDown size={13} /></>}>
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
          <Select aria-label="Rastermaß" className={inputCls} value={grid} onChange={(e) => set({ grid: Number(e.target.value) })}>
            <option value={0}>Automatisch (5 mm auf dem Blatt)</option>
            {[1, 2, 5, 10, 20, 25, 50, 100].map((g) => (
              <option key={g} value={g}>
                {g} mm
              </option>
            ))}
          </Select>
          <p className="px-1 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Spurpunkte</p>
          <div className="flex gap-2">
            <label className="flex flex-1 flex-col gap-1 text-xs text-muted">
              Höchstens
              <Select aria-label="Spurpunkte höchstens" data-testid="track-max" className={inputCls} value={beh.trackMax} onChange={(e) => setBeh({ trackMax: Number(e.target.value) })}>
                {[1, 2, 3, 4, 5].map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </Select>
            </label>
            <label className="flex flex-1 flex-col gap-1 text-xs text-muted">
              Verweilen
              <Select aria-label="Verweilzeit" className={inputCls} value={beh.trackMs} onChange={(e) => setBeh({ trackMs: Number(e.target.value) })}>
                {[250, 450, 700, 1000].map((v) => (
                  <option key={v} value={v}>
                    {(v / 1000).toString().replace(".", ",")} s
                  </option>
                ))}
              </Select>
            </label>
          </div>
          <p className="px-1 text-xs text-muted">Nochmal auf einem grünen Kreuz verweilen entfernt es. Esc, Werkzeugwechsel oder der Knopf „Spuren“ oben links löschen alle.</p>
          <p className="px-1 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Verhalten</p>
          {(
            [
              ["heal", "Ecke schließen, wenn eine Rundung oder Fase gelöscht wird"],
              ["join", "Linien in einer Flucht zu einer verbinden"],
              ["split", "Linien an Abzweigen teilen"],
              ["cross", "Linien an Kreuzungen teilen (nicht Maß-, Mittel- und Hilfslinien)"],
              ["joined", "Beim Bewegen Verbundenes mitnehmen (ganzes Teil mit Maßen und Angaben), sonst nur das Markierte"],
              ["dimAuto", "Neue Maße (Teil bemaßen, Maßkette) in freie Reihen legen"],
              ["limit", "Außerhalb des Blattes nicht zeichnen (Klicks dort werden ignoriert)"],
              ["warnEdge", "Warnen, wenn Striche über den Zeichenrahmen hinausgehen oder im Schriftfeld liegen"],
            ] as const
          ).map(([k, l]) => (
            <label key={k} className="flex items-start gap-2.5 rounded-md px-1 py-1.5 hover:bg-surface2">
              <input type="checkbox" data-beh={k} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-accent)]" checked={beh[k]} onChange={(e) => setBeh({ [k]: e.target.checked })} />
              {l}
            </label>
          ))}
          <button type="button" data-testid="cross-all" className="mt-1 self-start rounded-md border border-line px-2.5 py-1.5 text-xs font-medium text-text hover:bg-surface2" onClick={() => useDraw.getState().crossAll()}>
            Alle Kreuzungen auf dem Blatt jetzt teilen
          </button>
          <p className="px-1 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Ansicht</p>
          <DockPick />
          <p className="px-1 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Lupe beim Zeichnen mit dem Finger</p>
          <label className="flex items-center gap-2.5 rounded-md px-1 py-1.5 hover:bg-surface2">
            <input type="checkbox" data-beh="loupe" className="h-4 w-4 accent-[var(--color-accent)]" checked={beh.loupe} onChange={(e) => setBeh({ loupe: e.target.checked })} />
            Lupe zeigen (mit Stift oder Maus nie)
          </label>
          {beh.loupe && (
            <div className="flex flex-col gap-2 px-1" data-testid="loupe-opts">
              <div className="flex flex-wrap items-center gap-1 text-xs text-muted">
                Lage
                {(["oben", "links", "rechts", "unten"] as const).map((v) => (
                  <button key={v} type="button" data-loupe-pos={v} className={chipCls(beh.loupePos === v)} onClick={() => setBeh({ loupePos: v })}>
                    {v[0]!.toUpperCase() + v.slice(1)}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="flex flex-col gap-1 text-xs text-muted">
                  Vergrößerung
                  <Select aria-label="Lupe Vergrößerung" data-testid="loupe-mag" className={inputCls} value={beh.loupeMag} onChange={(e) => setBeh({ loupeMag: Number(e.target.value) })}>
                    {[2, 3, 4, 6, 8].map((v) => (
                      <option key={v} value={v}>
                        {v}×
                      </option>
                    ))}
                  </Select>
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted">
                  Größe
                  <Select aria-label="Lupe Größe" className={inputCls} value={beh.loupeSize} onChange={(e) => setBeh({ loupeSize: Number(e.target.value) })}>
                    <option value={96}>Klein</option>
                    <option value={124}>Mittel</option>
                    <option value={160}>Groß</option>
                    <option value={200}>Sehr groß</option>
                  </Select>
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted">
                  Abstand
                  <Select aria-label="Lupe Abstand" className={inputCls} value={beh.loupeDist} onChange={(e) => setBeh({ loupeDist: Number(e.target.value) })}>
                    {[30, 50, 70, 100, 140].map((v) => (
                      <option key={v} value={v}>
                        {v} px
                      </option>
                    ))}
                  </Select>
                </label>
              </div>
            </div>
          )}
        </div>
      )}
    </Pop>
  );
}

/** Lage der Werkzeugleiste: oben (Standard) oder an der Seite für mehr Höhe */
type Dock = "oben" | "links" | "rechts";
const dockListeners = new Set<() => void>();
const readDock = (): Dock => {
  try {
    const v = localStorage.getItem("nodra-draw-dock");
    return v === "links" || v === "rechts" ? v : "oben";
  } catch {
    return "oben";
  }
};
function setDock(d: Dock) {
  try {
    localStorage.setItem("nodra-draw-dock", d);
  } catch {}
  dockListeners.forEach((f) => f());
  setTimeout(() => window.dispatchEvent(new Event("nodra-draw-fit")), 30);
}
function useDock(): Dock {
  const [d, setD] = useState<Dock>("oben");
  useEffect(() => {
    const f = () => setD(readDock());
    f();
    dockListeners.add(f);
    return () => {
      dockListeners.delete(f);
    };
  }, []);
  return d;
}

/** Knopf in der Kopfzeile: Werkzeugleiste oben, links oder rechts festmachen (mehr Platz fürs Blatt) */
function DockMenu({ className }: { className: string }) {
  const d = useDock();
  const Icon = d === "links" ? PanelLeft : d === "rechts" ? PanelRight : PanelTop;
  return (
    <Menu
      label="Werkzeugleiste anheften"
      width={210}
      className={className}
      trigger={<Icon size={18} data-testid="dock-icon" />}
      items={[
        { label: "Oben", icon: PanelTop, checked: d === "oben", onSelect: () => setDock("oben") },
        { label: "Links", icon: PanelLeft, checked: d === "links", onSelect: () => setDock("links") },
        { label: "Rechts", icon: PanelRight, checked: d === "rechts", onSelect: () => setDock("rechts") },
      ]}
    />
  );
}

function DockPick() {
  const d = useDock();
  return (
    <div className="flex flex-wrap items-center gap-1 px-1 text-xs text-muted" data-testid="dock-pick">
      Werkzeugleiste
      {(["oben", "links", "rechts"] as const).map((v) => (
        <button key={v} type="button" data-dock={v} className={chipCls(d === v)} onClick={() => setDock(v)}>
          {v[0]!.toUpperCase() + v.slice(1)}
        </button>
      ))}
    </div>
  );
}

function layerCount(doc: DrawingDoc, id: string) {
  if (id === "werkstoff") return doc.ents.filter((e) => e.t === "hatch" && !!e.mat).length;
  if (id === "furnier") return doc.ents.filter((e) => e.t === "hatch" && !!e.mat?.coat).length;
  if (id === "anleimer") return doc.ents.filter((e) => e.t === "hatch" && !!e.mat?.edge).length;
  return doc.ents.filter((e) => layerName(e) === id).length;
}

function LayerMenu() {
  const doc = useDraw((s) => s.doc);
  const commit = useDraw((s) => s.commit);
  const set = (id: (typeof LAYERS)[number]["id"], patch: Partial<(typeof doc.layers)[typeof id]>) => commit({ ...doc, layers: { ...doc.layers, [id]: { ...doc.layers[id], ...patch } } });
  const groups = [...new Set(LAYERS.map((l) => l.group))];
  const anyOff = LAYERS.some((l) => !doc.layers[l.id].visible || doc.layers[l.id].lock);
  return (
    <Pop label="Layer" testid="layer-menu" width={320} trigger={<><Layers size={17} /><ChevronDown size={13} /></>}>
      {() => (
        <div className="flex max-h-[70vh] flex-col overflow-y-auto">
          {groups.map((g) => (
            <div key={g} className="mb-1">
              <p className="px-1 pb-0.5 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">{g}</p>
              {LAYERS.filter((l) => l.group === g).map((l) => {
                const st = doc.layers[l.id];
                return (
                  <div key={l.id} className="flex items-center gap-0.5 rounded-md px-1 py-0.5 hover:bg-surface2" title={l.hint}>
                    <span className={"min-w-0 flex-1 truncate text-sm " + (st.visible ? "text-text" : "text-muted")}>
                      {l.label} <span className="text-xs text-muted">({layerCount(doc, l.id)})</span>
                    </span>
                    <button type="button" data-layer={l.id} aria-label={(st.visible ? "Ausblenden: " : "Einblenden: ") + l.label} className={st.visible ? ghost : on} onClick={() => set(l.id, { visible: !st.visible })}>
                      {st.visible ? <Eye size={16} /> : <EyeOff size={16} />}
                    </button>
                    <button type="button" data-layer-print={l.id} aria-label={(st.print ? "Nicht drucken: " : "Drucken: ") + l.label} className={st.print ? ghost : ghost + " opacity-40"} onClick={() => set(l.id, { print: !st.print })}>
                      <Printer size={16} />
                    </button>
                    <button type="button" data-layer-lock={l.id} aria-label={(st.lock ? "Entsperren: " : "Sperren: ") + l.label} className={st.lock ? on : ghost + " opacity-40"} onClick={() => set(l.id, { lock: !st.lock })}>
                      {st.lock ? <Lock size={15} /> : <LockOpen size={15} />}
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
          {anyOff && (
            <button type="button" className="mx-1 mt-1 rounded-md px-2 py-1.5 text-left text-sm text-accent hover:bg-accent-soft" onClick={() => commit({ ...doc, layers: Object.fromEntries(LAYERS.map((l) => [l.id, { ...doc.layers[l.id], visible: true, lock: false }])) as typeof doc.layers })}>
              Alle einblenden und entsperren
            </button>
          )}
          <p className="px-1 pt-2 text-xs text-muted">Auge: auf dem Bildschirm zeigen. Drucker: im PDF, PNG, SVG und DXF ausgeben. Schloss: sichtbar, aber nicht wählbar oder änderbar.</p>
        </div>
      )}
    </Pop>
  );
}

function ExportMenu({ title }: { title: string }) {
  const flash = useDraw((s) => s.flash);
  const run = async (kind: "pdf" | "pdfone" | "svg" | "png" | "dxf") => {
    const st = useDraw.getState();
    const book = st.book();
    const doc = st.doc;
    const pgs = pages(book);
    const roots = book.sheets.filter((x) => !x.host);
    const pi = Math.max(0, roots.findIndex((x) => x.id === rootOf(book.sheets[st.active]!)));
    const page = pgs[pi]!;
    const n = pgs.length;
    const label = n > 1 ? `${pi + 1}/${n}` : "1/1";
    const base = safeName(doc.sheet.fields.title || title);
    const name = n > 1 && kind !== "pdf" ? `${base} ${safeName(roots[pi]!.name)}` : base;
    try {
      const out: [Blob, string] | null =
        kind === "pdf"
          ? [await toPdf(pgs, doc.sheet.fields.title || title, book), base + ".pdf"]
          : kind === "pdfone"
            ? [await toPdf([page], doc.sheet.fields.title || title, { ...book, sheets: book.sheets.filter((x) => rootOf(x) === roots[pi]!.id) }), name + ".pdf"]
            : kind === "svg"
              ? [new Blob([toSvg(page, { label })], { type: "image/svg+xml" }), name + ".svg"]
              : kind === "png"
                ? [await toPng(page, 200, label), name + ".png"]
                : [new Blob([toDxf(doc, label)], { type: "application/dxf" }), name + ".dxf"];
      const m = await download(out[0], out[1]);
      if (m) flash(m);
    } catch (e) {
      flash(e instanceof Error ? e.message : "Export fehlgeschlagen.");
    }
  };
  const multi = useDraw((s) => s.sheets.filter((x) => !x.host).length > 1);
  const items: [string, string, string][] = [
    ["pdf", multi ? "PDF, alle Blätter" : "PDF, maßstabsgetreu", "Vektor, Blattgröße 1:1 zum Drucken"],
    ...(multi ? ([["pdfone", "PDF, nur dieses Blatt", "Eine Seite"]] as [string, string, string][]) : []),
    ["svg", "SVG", "Vektorgrafik in Millimetern, dieses Blatt"],
    ["png", "PNG", "Bild mit 200 dpi, dieses Blatt"],
    ["dxf", "DXF", "Für CAD und CNC: echte Maße in mm, Layer und Linientypen, dieses Blatt"],
  ];
  return (
    <Pop label="Exportieren" testid="export-menu" width={300} trigger={<><FileDown size={17} /><span className="hidden text-sm xl:inline">Exportieren</span></>}>
      {(close) => (
        <div className="flex flex-col">
          {items.map(([k, l, h]) => (
            <button
              key={k}
              type="button"
              data-export={k}
              className="flex flex-col items-start rounded-md px-2 py-2 text-left hover:bg-surface2 [@media(pointer:coarse)]:py-3"
              onClick={() => {
                close();
                void run(k as "pdf" | "pdfone" | "svg" | "png" | "dxf");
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

const FORMAT_TILES: [Format, "quer" | "hoch"][] = [["A4", "quer"], ["A4", "hoch"], ["A3", "quer"], ["A3", "hoch"], ["A2", "quer"], ["A2", "hoch"], ["A5", "quer"], ["A5", "hoch"], ["A1", "quer"], ["A0", "quer"]];

function FormatTiles({ sh, onPick }: { sh: Sheet; onPick: (f: Format, o: "quer" | "hoch") => void }) {
  return (
    <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
      {FORMAT_TILES.map(([f, o]) => {
        const [a, b] = FORMATS[f];
        const w = o === "quer" ? b : a;
        const h = o === "quer" ? a : b;
        const k = 30 / Math.max(w, h);
        const active = sh.format === f && sh.orient === o;
        return (
          <button key={f + o} type="button" data-format={`${f}-${o}`} onClick={() => onPick(f, o)} className={"flex flex-col items-center gap-1 rounded-lg border p-2 text-xs " + (active ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-text")}>
            <span className="flex h-8 items-center">
              <span className="block rounded-[2px] border border-current bg-white/60" style={{ width: w * k, height: h * k }} />
            </span>
            {f} {o}
          </button>
        );
      })}
      <button type="button" data-format="frei" onClick={() => onPick("frei", sh.orient)} className={"flex flex-col items-center gap-1 rounded-lg border p-2 text-xs " + (sh.format === "frei" ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-text")}>
        <span className="flex h-8 items-center">
          <Frame size={20} />
        </span>
        Frei
      </button>
    </div>
  );
}

function ScaleSelect({ sh, setSh }: { sh: Sheet; setSh: (s: Sheet) => void }) {
  const custom = !SCALES.some(([a, b]) => a === sh.scale[0] && b === sh.scale[1]);
  return (
    <div className="flex gap-1.5">
      <Select
        aria-label="Maßstab"
        className={inputCls + " flex-1"}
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
      </Select>
      {custom && (
        <input
          aria-label="Eigener Maßstab"
          className={inputCls + " w-24"}
          defaultValue={`${fmtNum(sh.scale[0], 3)}:${fmtNum(sh.scale[1], 3)}`}
          onBlur={(e) => {
            const m = /^\s*([\d.,]+)\s*:\s*([\d.,]+)\s*$/.exec(e.target.value);
            const a = m ? parseNum(m[1]!) : null;
            const b = m ? parseNum(m[2]!) : null;
            if (a && b && a > 0 && b > 0) setSh({ ...sh, scale: [a, b] });
          }}
        />
      )}
    </div>
  );
}

function NumIn({ label, value, onSet, unit = "mm", step }: { label: string; value: number; onSet: (v: number) => void; unit?: string; step?: string }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-muted">
      {label}
      <div className="flex items-center gap-1">
        <input
          key={value}
          aria-label={label}
          inputMode="decimal"
          className={inputCls + " w-full text-right font-mono"}
          defaultValue={fmtNum(value, 2)}
          step={step}
          onBlur={(e) => {
            const v = parseNum(e.target.value);
            if (v !== null && v >= 0) onSet(v);
          }}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        />
        <span className="w-6 shrink-0">{unit}</span>
      </div>
    </label>
  );
}

/** Im falschen Maßstab gezeichnet: alles um einen Faktor umrechnen, auf dem Blatt ändert sich nichts */
function RescaleBox({ onDone }: { onDone: () => void }) {
  const doc = useDraw((s) => s.doc);
  const [k, setK] = useState<number | null>(null);
  const [custom, setCustom] = useState("");
  const sc = doc.sheet.scale;
  const ratio = sc[0] / sc[1];
  const fmtSc = (r: number) => (r >= 1 ? `${fmtNum(r, 3)}:1` : `1:${fmtNum(1 / r, 3)}`);
  const sample = doc.ents.find((e) => e.t === "dim" && e.k !== "ang");
  const sampleVal = sample && sample.t === "dim" ? dimValue(sample) : 100;
  const pick = (v: number) => {
    setK(v);
    setCustom("");
  };
  const factors: [number, string][] = [[10, "× 10"], [100, "× 100"], [2, "× 2"], [0.5, "÷ 2"], [0.1, "÷ 10"], [0.01, "÷ 100"]];
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-line p-2.5" data-testid="rescale">
      <span className="text-xs font-medium text-text">Maßstab umrechnen</span>
      <span className="text-[11px] leading-snug text-muted">Falsch gezeichnet, z. B. 1:1 statt 1:10? Alle Maße werden um den Faktor umgerechnet und der Maßstab passt sich an. Auf dem Blatt bleibt alles, wo es ist.</span>
      <div className="flex flex-wrap gap-1">
        {factors.map(([v, l]) => (
          <button key={v} type="button" data-k={v} className={chipCls(k === v)} onClick={() => pick(v)}>
            {l}
          </button>
        ))}
        <input
          aria-label="Eigener Faktor"
          inputMode="decimal"
          placeholder="Faktor"
          className={inputCls + " !h-8 w-20"}
          value={custom}
          onChange={(e) => {
            setCustom(e.target.value);
            const v = parseNum(e.target.value);
            setK(v && v > 0 ? v : null);
          }}
          onKeyDown={(e) => e.stopPropagation()}
        />
      </div>
      {k && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-text" data-testid="rescale-preview">
            Maßstab {fmtSc(ratio)} → {fmtSc(ratio / k)} · Maß {fmtNum(sampleVal, 1)} → {fmtNum(sampleVal * k, 1)}
          </span>
          <button
            type="button"
            data-testid="rescale-run"
            className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-contrast"
            onClick={() => {
              useDraw.getState().rescale(k);
              onDone();
            }}
          >
            Umrechnen
          </button>
        </div>
      )}
    </div>
  );
}

function SheetDialog({ onClose, initialTab = "blatt" }: { onClose: () => void; initialTab?: "blatt" | "feld" | "stil" }) {
  const doc = useDraw((s) => s.doc);
  const commit = useDraw((s) => s.commit);
  const [sh, setSh] = useState<Sheet>(doc.sheet);
  const [tab, setTab] = useState(initialTab);
  const f = sh.fields;
  const st = sh.style;
  const setF = (k: keyof Sheet["fields"], v: string) => setSh({ ...sh, fields: { ...f, [k]: v } });
  const setSt = (p: Partial<Style>) => setSh({ ...sh, style: { ...st, ...p } });
  const apply = () => {
    let ents = doc.ents;
    const s0 = doc.sheet.scale[0] / doc.sheet.scale[1];
    const s1 = sh.scale[0] / sh.scale[1];
    if (ents.length && Math.abs(s0 - s1) > 1e-12) {
      const b = ents.map(entBox).reduce((a, x) => [Math.min(a[0], x[0]), Math.min(a[1], x[1]), Math.max(a[2], x[2]), Math.max(a[3], x[3])]);
      const cx = (b[0] + b[2]) / 2;
      const cy = (b[1] + b[3]) / 2;
      const d: [number, number] = [(cx * s0) / s1 - cx, (cy * s0) / s1 - cy];
      ents = ents.map((e) => translate(e, d));
    }
    commit({ ...doc, sheet: { ...sh, picked: true }, ents });
    onClose();
    window.dispatchEvent(new Event("nodra-draw-fit"));
  };
  const field = (k: keyof Sheet["fields"], label: string, extra?: ReactNode) => (
    <label className="flex flex-col gap-1 text-xs text-muted">
      {label}
      <div className="flex gap-1.5">
        <input className={inputCls + " min-w-0 flex-1"} value={f[k] ?? ""} onChange={(e) => setF(k, e.target.value)} aria-label={label} />
        {extra}
      </div>
    </label>
  );
  const tabs: [typeof tab, string][] = [["blatt", "Blatt"], ["feld", "Schriftfeld"], ["stil", "Größen und Abstände"]];
  return (
    <Modal title="Blatt einrichten" onClose={onClose}>
      <div role="tablist" className="mb-3 flex gap-1 rounded-lg bg-surface2 p-1">
        {tabs.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={"flex-1 rounded-md px-2 py-1.5 text-xs font-medium " + (tab === k ? "bg-surface text-text shadow-sm" : "text-muted")} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </div>
      {tab === "blatt" && (
        <div className="flex flex-col gap-3">
          <FormatTiles sh={sh} onPick={(fm, o) => setSh({ ...sh, format: fm, orient: o, size: fm === "frei" ? (sh.size ?? [297, 210]) : sh.size })} />
          {sh.format === "frei" && (
            <div className="grid grid-cols-2 gap-2">
              <NumIn label="Breite" value={(sh.size ?? [297, 210])[0]} onSet={(v) => v >= 50 && setSh({ ...sh, size: [v, (sh.size ?? [297, 210])[1]] })} />
              <NumIn label="Höhe" value={(sh.size ?? [297, 210])[1]} onSet={(v) => v >= 50 && setSh({ ...sh, size: [(sh.size ?? [297, 210])[0], v] })} />
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs text-muted">
              Maßstab
              <ScaleSelect sh={sh} setSh={setSh} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted">
              Liniengruppe (breit / schmal)
              <Select aria-label="Liniengruppe" className={inputCls} value={sh.group} onChange={(e) => setSh({ ...sh, group: Number(e.target.value) })}>
                {GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {fmtNum(g, 2)} / {fmtNum(g / 2, 3)} mm
                  </option>
                ))}
              </Select>
            </label>
          </div>
          <RescaleBox onDone={onClose} />
          <div className="flex flex-col gap-1 text-xs text-muted">
            Norm
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className={chipCls(sh.norm === "din919")} onClick={() => setSh({ ...sh, norm: "din919", style: { ...st, term: "slash", extGap: 2 } })}>
                DIN 919 Holz (Schrägstriche)
              </button>
              <button type="button" className={chipCls(sh.norm === "din406")} onClick={() => setSh({ ...sh, norm: "din406", style: { ...st, term: "arrow", extGap: 0 } })}>
                DIN 406 allgemein (Pfeile)
              </button>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-text">
            <input type="checkbox" className="h-4 w-4 accent-[var(--color-accent)]" checked={sh.frame !== false} onChange={(e) => setSh({ ...sh, frame: e.target.checked })} />
            Zeichenrahmen nach DIN EN ISO 5457
          </label>
        </div>
      )}
      {tab === "feld" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-sm text-text sm:col-span-2">
            <input type="checkbox" className="h-4 w-4 accent-[var(--color-accent)]" checked={sh.titleBlock} onChange={(e) => setSh({ ...sh, titleBlock: e.target.checked })} />
            Schriftfeld anzeigen
          </label>
          <div className="flex flex-wrap gap-1.5 sm:col-span-2" data-testid="tb-kind">
            <button type="button" data-tb="schule" className={chipCls(tbKind(sh) === "schule")} onClick={() => setSh({ ...sh, tb: "schule" })}>
              Berufsschule (2 Zeilen)
            </button>
            <button type="button" data-tb="iso" className={chipCls(tbKind(sh) === "iso")} onClick={() => setSh({ ...sh, tb: "iso" })}>
              DIN EN ISO 7200 (3 Zeilen)
            </button>
          </div>
          <div className="sm:col-span-2">{field("title", "Benennung")}</div>
          {field("number", tbKind(sh) === "schule" ? "Nr." : "Zeichnungsnummer")}
          {field("material", tbKind(sh) === "schule" ? "Werkstoff / Bezeichnung" : "Werkstoff")}
          {field("name", tbKind(sh) === "schule" ? "Gezeichnet" : "Name")}
          {field("org", tbKind(sh) === "schule" ? "Klasse" : "Klasse / Firma")}
          {tbKind(sh) === "schule" && field("checked", "Geprüft")}
          {field(
            "date",
            "Datum",
            <button type="button" className={chipCls(false)} onClick={() => setF("date", new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }))}>
              Heute
            </button>,
          )}
          {tbKind(sh) === "iso" && field("sheet", "Blatt (leer = automatisch)")}
        </div>
      )}
      {tab === "stil" && (
        <div className="flex flex-col gap-3" data-testid="style-tab">
          <p className="text-xs text-muted">Alle Werte sind Millimeter auf dem Blatt und gelten für dieses Blatt. Einzelne Objekte bekommen in der Auswahl zusätzlich eine eigene Schrifthöhe.</p>
          <span className={secT}>Schrift (DIN EN ISO 3098, Schriftform B)</span>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={chipCls(!st.slant)} onClick={() => setSt({ slant: false })}>
              Senkrecht
            </button>
            <button type="button" className={chipCls(!!st.slant)} onClick={() => setSt({ slant: true })}>
              Kursiv 15°
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <NumIn label="Maßzahlen" value={st.textH} onSet={(v) => v >= 1 && setSt({ textH: v })} />
            <NumIn label="Texte (neu)" value={st.textDef} onSet={(v) => v >= 1 && setSt({ textDef: v })} />
            <NumIn label="Hinweise" value={st.noteH} onSet={(v) => v >= 1 && setSt({ noteH: v })} />
            <NumIn label="Werkstoff im Schnitt" value={st.matH} onSet={(v) => v >= 1 && setSt({ matH: v })} />
            <NumIn label="Positionsnummern" value={st.posH} onSet={(v) => v >= 1 && setSt({ posH: v })} />
            <NumIn label="Ansichtsnamen" value={st.viewH} onSet={(v) => v >= 1 && setSt({ viewH: v })} />
            <NumIn label="Schriftfeld" value={st.tbH} onSet={(v) => v >= 1 && setSt({ tbH: v })} />
            <NumIn label="Schriftfeld Benennung" value={st.tbTitleH} onSet={(v) => v >= 1 && setSt({ tbTitleH: v })} />
          </div>
          <div className="flex flex-wrap gap-1">
            {[1.8, 2.5, 3.5, 5, 7, 10].map((h) => (
              <button key={h} type="button" className={chipCls(false) + " !h-7"} onClick={() => setSt({ textH: h, textDef: h, noteH: h, matH: h })}>
                Alle {fmtNum(h, 1)}
              </button>
            ))}
          </div>
          <span className={secT}>Bemaßung</span>
          <div className="flex flex-col gap-1 text-xs text-muted">
            Maßbegrenzung
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["slash", "Schrägstrich"],
                  ["arrow", "Pfeil"],
                  ["dot", "Punkt"],
                ] as const
              ).map(([k, l]) => (
                <button key={k} type="button" className={chipCls(st.term === k)} onClick={() => setSt({ term: k })}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <NumIn label="Pfeil / Strich" value={st.termLen} onSet={(v) => v >= 0.5 && setSt({ termLen: v })} />
            <NumIn label="Nachkommastellen" value={st.dec} unit="" onSet={(v) => setSt({ dec: Math.min(3, Math.round(v)) })} />
            <NumIn label="Maßzahl über Linie" value={st.dimGap} onSet={(v) => setSt({ dimGap: v })} />
            <NumIn label="Hilfslinie: Abstand zur Kante" value={st.extGap} onSet={(v) => setSt({ extGap: v })} />
            <NumIn label="Hilfslinie: Überstand" value={st.extOver} onSet={(v) => setSt({ extOver: v })} />
            <NumIn label="1. Maßlinie: Abstand" value={st.dimFirst} onSet={(v) => v >= 2 && setSt({ dimFirst: v })} />
            <NumIn label="Weitere Maßlinien" value={st.dimNext} onSet={(v) => v >= 2 && setSt({ dimNext: v })} />
          </div>
          <span className={secT}>Hinweise, Werkstoff, Verbinder</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <NumIn label="Hinweis: Abstand vom Teil" value={st.noteOff} onSet={(v) => setSt({ noteOff: v })} />
            <NumIn label="Hinweistext über Linie" value={st.noteGap} onSet={(v) => setSt({ noteGap: v })} />
            <NumIn label="Furnierlinie: Länge" value={st.coatLen} onSet={(v) => v >= 5 && setSt({ coatLen: v })} />
            <NumIn label="Furnierlinie: unter Oberfläche" value={st.coatOff} onSet={(v) => setSt({ coatOff: v })} />
            <NumIn label="Verbinder: Vorlauf" value={st.fastPre} onSet={(v) => setSt({ fastPre: v })} />
            <NumIn label="Schraffur-Abstand" value={st.hatchSp} onSet={(v) => v >= 0.5 && setSt({ hatchSp: v })} />
          </div>
          <span className={secT}>Linien</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <NumIn label="Strichlängen ×" value={st.dashScale} unit="" onSet={(v) => v >= 0.2 && setSt({ dashScale: v })} />
            <NumIn label="Mittellinie: Überstand" value={st.cmarkOver} onSet={(v) => setSt({ cmarkOver: v })} />
          </div>
          <button type="button" className={chipCls(false) + " self-start"} onClick={() => setSh({ ...sh, style: styleFor(sh.norm, sh.group) })}>
            Auf Norm zurücksetzen
          </button>
        </div>
      )}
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

const SHEET_DEF_KEY = "nodra-draw-sheet-default";
type SheetDef = Pick<Sheet, "format" | "orient" | "scale" | "group" | "norm" | "tb" | "frame" | "titleBlock" | "size">;
const readSheetDef = (): Partial<SheetDef> | null => {
  try {
    const raw = localStorage.getItem(SHEET_DEF_KEY);
    return raw ? (JSON.parse(raw) as Partial<SheetDef>) : null;
  } catch {
    return null;
  }
};

/** Grundeinstellungen beim Anlegen: Format, Maßstab, Norm, Liniengruppe, Schriftfeld, Raster und Spurpunkte */
function FormatPicker({ onDone }: { onDone: () => void }) {
  const doc = useDraw((s) => s.doc);
  const set = useDraw((s) => s.set);
  const beh = useDraw((s) => s.beh);
  const grid = useDraw((s) => s.grid);
  const [sh, setSh] = useState<Sheet>(() => {
    const def = readSheetDef();
    if (!def) return doc.sheet;
    const norm = def.norm ?? doc.sheet.norm;
    const group = def.group ?? doc.sheet.group;
    return { ...doc.sheet, ...def, style: norm !== doc.sheet.norm || group !== doc.sheet.group ? styleFor(norm, group) : doc.sheet.style };
  });
  const [remember, setRemember] = useState(false);
  const go = () => {
    if (remember) {
      const def: SheetDef = { format: sh.format, orient: sh.orient, scale: sh.scale, group: sh.group, norm: sh.norm, tb: sh.tb ?? "schule", frame: sh.frame, titleBlock: sh.titleBlock, size: sh.size };
      try {
        localStorage.setItem(SHEET_DEF_KEY, JSON.stringify(def));
      } catch {}
    }
    const d = { ...doc, sheet: { ...sh, picked: true } };
    const st = useDraw.getState();
    set({ doc: d, sheets: st.sheets.map((x, i) => (i === st.active ? ({ ...x, ...d } as SheetDoc) : x)), rev: st.rev + 1 });
    onDone();
    setTimeout(() => window.dispatchEvent(new Event("nodra-draw-fit")), 30);
  };
  return (
    <Modal title="Neues Blatt" onClose={go}>
      <div className="flex flex-col gap-3">
        <FormatTiles sh={sh} onPick={(fm, o) => setSh({ ...sh, format: fm, orient: o, size: fm === "frei" ? (sh.size ?? [297, 210]) : sh.size })} />
        {sh.format === "frei" && (
          <div className="grid grid-cols-2 gap-2">
            <NumIn label="Breite" value={(sh.size ?? [297, 210])[0]} onSet={(v) => v >= 50 && setSh({ ...sh, size: [v, (sh.size ?? [297, 210])[1]] })} />
            <NumIn label="Höhe" value={(sh.size ?? [297, 210])[1]} onSet={(v) => v >= 50 && setSh({ ...sh, size: [(sh.size ?? [297, 210])[0], v] })} />
          </div>
        )}
        <label className="flex flex-col gap-1 text-xs text-muted">
          Maßstab
          <ScaleSelect sh={sh} setSh={setSh} />
        </label>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={chipCls(sh.frame !== false && sh.titleBlock)} onClick={() => setSh({ ...sh, frame: true, titleBlock: true })}>
            Rahmen und Schriftfeld
          </button>
          <button type="button" className={chipCls(sh.frame !== false && !sh.titleBlock)} onClick={() => setSh({ ...sh, frame: true, titleBlock: false })}>
            Nur Rahmen
          </button>
          <button type="button" className={chipCls(sh.frame === false)} onClick={() => setSh({ ...sh, frame: false, titleBlock: false })}>
            Leeres Blatt
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1 text-xs text-muted">
            Norm
            <div className="flex flex-wrap gap-1.5" data-testid="pick-norm">
              <button type="button" data-norm="din919" className={chipCls(sh.norm === "din919")} onClick={() => setSh({ ...sh, norm: "din919", style: styleFor("din919", sh.group) })}>
                DIN 919 Holz
              </button>
              <button type="button" data-norm="din406" className={chipCls(sh.norm === "din406")} onClick={() => setSh({ ...sh, norm: "din406", style: styleFor("din406", sh.group) })}>
                DIN 406 allgemein
              </button>
            </div>
          </div>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Liniengruppe (breit / schmal)
            <Select aria-label="Liniengruppe" className={inputCls} value={sh.group} onChange={(e) => setSh({ ...sh, group: Number(e.target.value), style: styleFor(sh.norm, Number(e.target.value)) })}>
              {GROUPS.map((g) => (
                <option key={g} value={g}>
                  {fmtNum(g, 2)} / {fmtNum(g / 2, 3)} mm
                </option>
              ))}
            </Select>
          </label>
        </div>
        {sh.titleBlock && sh.frame !== false && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted" data-testid="pick-tb">
            Schriftfeld
            <button type="button" className={chipCls(tbKind(sh) === "schule")} onClick={() => setSh({ ...sh, tb: "schule" })}>
              Berufsschule (2 Zeilen)
            </button>
            <button type="button" className={chipCls(tbKind(sh) === "iso")} onClick={() => setSh({ ...sh, tb: "iso" })}>
              DIN EN ISO 7200
            </button>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs text-muted">
            Spurpunkte höchstens
            <Select aria-label="Spurpunkte beim Anlegen" className={inputCls} value={beh.trackMax} onChange={(e) => useDraw.getState().setBeh({ trackMax: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5].map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Raster
            <Select aria-label="Raster beim Anlegen" className={inputCls} value={grid} onChange={(e) => set({ grid: Number(e.target.value) })}>
              <option value={0}>Automatisch</option>
              {[1, 2, 5, 10, 20, 50].map((g) => (
                <option key={g} value={g}>
                  {g} mm
                </option>
              ))}
            </Select>
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-xs text-muted">
            <input type="checkbox" data-testid="pick-remember" className="h-4 w-4 accent-[var(--color-accent)]" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            Als Standard für neue Blätter merken
          </label>
          <button type="button" className="inline-flex h-10 items-center rounded-md bg-accent px-5 text-sm font-medium text-accent-contrast [@media(pointer:coarse)]:h-11" onClick={go}>
            Los geht’s
          </button>
        </div>
      </div>
    </Modal>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useBack(true, () => {
    onClose();
    return true;
  });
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

/** Richtung eines Vektors als Wort (Modell, y nach oben) */
const dirWord = (w: P) => (Math.abs(w[0]) >= Math.abs(w[1]) ? (w[0] > 0 ? "rechts" : "links") : w[1] > 0 ? "oben" : "unten");
const sideHas = (s: Side | undefined, k: 1 | 2) => s === 3 || s === k;
const sideToggle = (s: Side | undefined, k: 1 | 2): Side | null => {
  const a = sideHas(s, 1) !== (k === 1);
  const b = sideHas(s, 2) !== (k === 2);
  return a && b ? 3 : a ? 1 : b ? 2 : null;
};

/** Teil als kleine Skizze: lange Seiten (Oberfläche) und Enden (Kanten) einzeln antippen */
function SidePicker({ fr, faces, ends, onFace, onEnd }: { fr: PFrame; faces?: Side; ends?: Side; onFace?: (k: 1 | 2) => void; onEnd?: (k: 1 | 2) => void }) {
  const horiz = Math.abs(fr.u[0]) >= Math.abs(fr.u[1]);
  const W = horiz ? 220 : 90;
  const H = horiz ? 90 : 220;
  const L = horiz ? 170 : 40;
  const T = horiz ? 40 : 170;
  const x0 = (W - L) / 2;
  const y0 = (H - T) / 2;
  // Bildschirm: y nach unten. Seite 1 = +v, Ende 1 = +u
  const vUp = fr.v[1] > Math.abs(fr.v[0]);
  const uRight = fr.u[0] > Math.abs(fr.u[1]) * 0.5 || (!horiz && fr.u[0] >= 0);
  const face = (k: 1 | 2): [number, number, number, number] =>
    horiz ? (k === 1) === vUp ? [x0, y0, x0 + L, y0] : [x0, y0 + T, x0 + L, y0 + T] : (k === 1) === fr.v[0] > 0 ? [x0 + L, y0, x0 + L, y0 + T] : [x0, y0, x0, y0 + T];
  const end = (k: 1 | 2): [number, number, number, number] =>
    horiz ? (k === 1) === uRight ? [x0 + L, y0, x0 + L, y0 + T] : [x0, y0, x0, y0 + T] : (k === 1) === fr.u[1] > 0 ? [x0, y0, x0 + L, y0] : [x0, y0 + T, x0 + L, y0 + T];
  const word = (w: P) => dirWord(w);
  const seg = (ln: [number, number, number, number], on: boolean, key: string, label: string, click?: () => void) => (
    <g key={key} onClick={click} style={{ cursor: click ? "pointer" : undefined }} data-side={key} aria-pressed={on}>
      <line x1={ln[0]} y1={ln[1]} x2={ln[2]} y2={ln[3]} stroke="transparent" strokeWidth={22} />
      <line x1={ln[0]} y1={ln[1]} x2={ln[2]} y2={ln[3]} stroke={on ? "#f97316" : "var(--color-muted)"} strokeWidth={on ? 5 : 1.5} strokeDasharray={on ? undefined : "4 3"} strokeLinecap="round" />
      <title>{label}</title>
    </g>
  );
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="shrink-0 rounded-lg border border-line bg-surface2/40" role="group" aria-label="Seiten wählen">
      <rect x={x0} y={y0} width={L} height={T} fill="var(--color-accent-soft)" stroke="var(--color-line)" />
      {onFace && ([1, 2] as const).map((k) => seg(face(k), sideHas(faces, k), "f" + k, "Oberfläche " + word(k === 1 ? fr.v : [-fr.v[0], -fr.v[1]]), () => onFace(k)))}
      {onEnd && ([1, 2] as const).map((k) => seg(end(k), sideHas(ends, k), "e" + k, "Kante " + word(k === 1 ? fr.u : [-fr.u[0], -fr.u[1]]), () => onEnd(k)))}
    </svg>
  );
}

const SIDE_LABEL: [Side, string][] = [
  [1, "Oben / rechts"],
  [2, "Unten / links"],
  [3, "Beide"],
];

function Chips<T extends string | number>({ value, items, onPick, testid }: { value: T | undefined; items: [T, string][]; onPick: (v: T) => void; testid?: string }) {
  return (
    <div className="flex flex-wrap gap-1.5" data-testid={testid}>
      {items.map(([k, l]) => (
        <button key={String(k)} type="button" data-v={String(k)} className={chipCls(value === k)} onClick={() => onPick(k)}>
          {l}
        </button>
      ))}
    </div>
  );
}

function Num({ label, value, onSet, unit = "mm" }: { label: string; value: number | undefined; onSet: (v: number) => void; unit?: string }) {
  return (
    <label className="flex items-center gap-1.5 text-xs text-muted">
      {label}
      <input
        key={value}
        aria-label={label}
        inputMode="decimal"
        className={inputCls + " w-20 text-right font-mono"}
        defaultValue={value === undefined ? "" : fmtNum(value, 2)}
        onBlur={(e) => {
          const v = parseNum(e.target.value);
          if (v !== null && v > 0) onSet(v);
        }}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      />
      {unit}
    </label>
  );
}

function NumZero({ label, value, onSet, unit = "mm" }: { label: string; value: number; onSet: (v: number) => void; unit?: string }) {
  return (
    <label className="flex items-center gap-1.5 text-xs text-muted">
      {label}
      <input
        key={value}
        aria-label={label}
        inputMode="decimal"
        className={inputCls + " w-16 text-right font-mono"}
        defaultValue={fmtNum(value, 2)}
        onBlur={(e) => {
          const v = parseNum(e.target.value);
          if (v !== null && v >= 0 && v !== value) onSet(v);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
      />
      {unit}
    </label>
  );
}

const sec = "flex flex-col gap-1.5 border-t border-line pt-3";
const secT = "text-[11px] font-semibold uppercase tracking-wider text-muted";

function MaterialDialog() {
  const draft = useDraw((s) => s.matDraft);
  const doc = useDraw((s) => s.doc);
  const last = useDraw((s) => s.opts.lastMat);
  const editing = draft?.id ? doc.ents.find((e) => e.id === draft.id) : undefined;
  const fr = useMemo(() => (draft ? panelFrame(draft.loops) : null), [draft]);
  const detected = fr ? roundThick(fr.thick) : undefined;
  const [m, setM] = useState<Mat>(() => {
    if (editing?.t === "hatch" && editing.mat) return editing.mat;
    const base: Mat = last ?? { kind: "platte", code: "P2" };
    return { ...base, thick: base.kind === "vollholz" ? undefined : detected, ...(base.kind === "platte" ? {} : { coat: undefined, edge: undefined }) };
  });
  if (!draft) return null;
  const close = () => useDraw.getState().set({ matDraft: null });
  const upd = (p: Partial<Mat>) => setM((x) => ({ ...x, ...p }));
  const ok = () => {
    const st = useDraw.getState();
    const scale = st.doc.sheet.scale[0] / st.doc.sheet.scale[1];
    const h = matHatch(m, fr, scale, st.doc.sheet.style.hatchSp);
    const ent0: Ent = { id: editing?.id ?? eid(), t: "hatch", loops: draft.loops, ...h, mat: m, ...(draft.seed ? { seed: draft.seed } : {}) };
    // verschobene Hinweise behalten, sonst frei legen
    const ent = m.lp && Object.keys(m.lp).length ? ent0 : autoPlace(st.doc, ent0);
    if (editing) st.update([ent]);
    else st.change([ent]);
    st.setOpts({ lastMat: { ...m, extra: undefined, lside: undefined, label: undefined } });
    close();
  };
  const kindItems: [MatKind, string][] = [
    ["vollholz", "Vollholz"],
    ["platte", "Plattenwerkstoff"],
    ["sonst", "Glas, Metall, Dämmstoff"],
  ];
  const list = m.kind === "vollholz" ? HOLZARTEN : m.kind === "platte" ? PLATTEN : SONST.map(([a, b]) => [a, b] as [string, string]);
  const coat = m.coat;
  const edge = m.edge;
  const setCoat = (p: Partial<Coat> | null) => upd({ coat: p === null ? undefined : ({ side: 1, ...coat, ...p } as Coat) });
  const setEdge = (p: Partial<Edge> | null) => upd({ edge: p === null ? undefined : ({ ends: 3, ...edge, ...p } as Edge) });
  return (
    <>
    {fr && <SideHighlight fr={fr} coat={coat} edge={edge} />}
    <Modal title={editing ? "Werkstoff ändern" : "Werkstoff"} onClose={close}>
      <div className="flex flex-col gap-3" data-testid="material-dialog">
        <Chips value={m.kind} items={kindItems} testid="mat-kind" onPick={(k) => upd({ kind: k, code: k === "vollholz" ? "KI" : k === "platte" ? "P2" : "Glas", thick: k === "vollholz" ? undefined : detected, coat: k === "platte" ? m.coat : undefined, edge: k === "platte" ? m.edge : undefined, kern: undefined })} />
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-3" data-testid="mat-code">
          {list.map(([c, l]) => (
            <button key={c} type="button" data-code={c} onClick={() => upd({ code: c, kern: c === "ST" || c === "STAE" ? (m.kern ?? "laengs") : undefined })} className={"flex items-baseline gap-1.5 rounded-lg border px-2 py-1.5 text-left " + (m.code === c ? "border-accent bg-accent-soft text-accent" : "border-line text-text hover:bg-surface2")}>
              <span className="font-mono text-xs font-semibold">{c}</span>
              <span className="truncate text-[11px] text-muted">{l}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {m.kind !== "vollholz" && <Num label={m.kind === "platte" ? "Nenndicke" : "Dicke"} value={m.thick} onSet={(v) => upd({ thick: v })} />}
          {m.kind === "platte" && detected !== undefined && m.thick !== detected && (
            <button type="button" className={chipCls(false)} onClick={() => upd({ thick: detected })}>
              Gezeichnet: {fmtNum(detected, 1)}
            </button>
          )}
          {m.kind === "vollholz" && <Chips value={m.faser ?? "quer"} items={[["quer", "Quer zur Faser (Hirnholz)"], ["laengs", "Längs zur Faser"]]} onPick={(v) => upd({ faser: v })} />}
          {(m.code === "ST" || m.code === "STAE") && (
            <div className="flex items-center gap-2 text-xs text-muted">
              Mittellage
              <Chips value={m.kern} items={[["laengs", "Längs (Pfeil)"], ["quer", "Quer (Kreuz)"]]} onPick={(v) => upd({ kern: v })} />
            </div>
          )}
        </div>
        {m.kind === "platte" && (
          <div className={sec}>
            <span className={secT}>Oberfläche</span>
            <Chips
              value={coat?.t ?? "keine"}
              testid="mat-coat"
              items={[["keine", "Keine"], ["furnier", "Furnier"], ["hpl", "HPL"], ["mfb", "Melamin (MFB)"]]}
              onPick={(v) => setCoat(v === "keine" ? null : { t: v as Coat["t"], art: coat?.art ?? "EI", d: v === "hpl" ? 0.8 : v === "furnier" ? 0.5 : undefined })}
            />
            {coat && (
              <div className="flex flex-wrap items-center gap-3">
                {coat.t === "furnier" && (
                  <Select aria-label="Furnier-Holzart" className={inputCls} value={coat.art ?? "EI"} onChange={(e) => setCoat({ art: e.target.value })}>
                    {HOLZARTEN.map(([c, l]) => (
                      <option key={c} value={c}>
                        {c} {l}
                      </option>
                    ))}
                  </Select>
                )}
                {coat.t !== "mfb" && <Num label="Dicke" value={coat.d} onSet={(v) => setCoat({ d: v })} />}
                {fr ? (
                  <div className="flex w-full flex-wrap items-center gap-3" data-testid="coat-sides">
                    <SidePicker fr={fr} faces={coat.side} onFace={(k) => { const n = sideToggle(coat.side, k); setCoat(n ? { side: n } : null); }} />
                    <span className="text-xs text-muted">
                      Beschichtet: {([1, 2] as const).filter((k) => sideHas(coat.side, k)).map((k) => dirWord(k === 1 ? fr.v : [-fr.v[0], -fr.v[1]])).join(" und ")}. Seite antippen zum An- und Abwählen.
                    </span>
                  </div>
                ) : (
                  <Chips value={coat.side} items={SIDE_LABEL} onPick={(v) => setCoat({ side: v })} />
                )}
                {coat.t !== "mfb" && <Chips value={coat.faser ?? "laengs"} testid="coat-faser" items={[["laengs", "Faser längs (Pfeil)"], ["quer", "Faser quer (Kreuz)"]]} onPick={(v) => setCoat({ faser: v })} />}
                {coat.t !== "mfb" && <Chips value={coat.note ?? "parallel"} testid="coat-note" items={[["parallel", "Angabe neben der Linie"], ["hinweis", "Mit Hinweislinie"]]} onPick={(v) => setCoat({ note: v })} />}
                {coat.t === "furnier" && (
                  <button type="button" className={chipCls(!!coat.over)} onClick={() => setCoat({ over: !coat.over })}>
                    Kante überfurniert
                  </button>
                )}
                {coat.t !== "mfb" && <Chips value={coat.len ?? "kurz"} testid="coat-len" items={[["kurz", "Linie ab Kante"], ["ganz", "Ganze Länge"]]} onPick={(v) => setCoat({ len: v })} />}
              </div>
            )}
          </div>
        )}
        {m.kind === "platte" && (
          <div className={sec}>
            <span className={secT}>Kante</span>
            <Chips value={edge?.t ?? "keine"} testid="mat-edge" items={[["keine", "Keine"], ...EDGES]} onPick={(v) => setEdge(v === "keine" ? null : { t: v as Edge["t"], art: edge?.art ?? "BU", d: v === "anleimer" ? 5 : v === "abs" ? 2 : v === "hpl" ? 1 : undefined })} />
            {edge && (
              <div className="flex flex-wrap items-center gap-3">
                {(edge.t === "anleimer" || edge.t === "furnier") && (
                  <Select aria-label="Kanten-Holzart" className={inputCls} value={edge.art ?? "BU"} onChange={(e) => setEdge({ art: e.target.value })}>
                    {HOLZARTEN.map(([c, l]) => (
                      <option key={c} value={c}>
                        {c} {l}
                      </option>
                    ))}
                  </Select>
                )}
                {(edge.t === "anleimer" || edge.t === "abs" || edge.t === "hpl") && <Num label="Dicke" value={edge.d} onSet={(v) => setEdge({ d: v })} />}
                {fr ? (
                  <div className="flex w-full flex-wrap items-center gap-3" data-testid="edge-sides">
                    <SidePicker fr={fr} ends={edge.ends} onEnd={(k) => { const n = sideToggle(edge.ends, k); setEdge(n ? { ends: n } : null); }} />
                    <span className="text-xs text-muted">
                      Kante: {([1, 2] as const).filter((k) => sideHas(edge.ends, k)).map((k) => dirWord(k === 1 ? fr.u : [-fr.u[0], -fr.u[1]])).join(" und ")}. Ende antippen zum An- und Abwählen.
                    </span>
                  </div>
                ) : (
                  <Chips value={edge.ends} items={[[1, "Rechts / oben"], [2, "Links / unten"], [3, "Beide"]]} onPick={(v) => setEdge({ ends: v as Side })} />
                )}
                <Chips value={edge.draw === false ? "aus" : (edge.pos ?? "innen")} testid="edge-pos" items={[["innen", "Im Umriss"], ["aussen", "Angesetzt"], ["aus", "Nur beschriften"]]} onPick={(v) => setEdge(v === "aus" ? { draw: false } : { draw: undefined, pos: v as "innen" | "aussen" })} />
                {edge.draw !== false && (
                  <button type="button" className={chipCls(!!edge.label)} data-testid="edge-label" onClick={() => setEdge({ label: !edge.label })}>
                    Zusätzlich beschriften
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        <div className={sec}>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Zusatz (frei, z. B. Güte oder Maße)
            <input aria-label="Zusatz" className={inputCls} value={m.extra ?? ""} onChange={(e) => upd({ extra: e.target.value || undefined })} onKeyDown={(e) => e.stopPropagation()} />
          </label>
          <p className="text-xs text-muted">
            Beschriftung: <span data-testid="mat-preview" className="font-mono text-text">{fullLabel(m)}</span>
          </p>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className={ghost + " border border-line px-3"} onClick={close}>
            Abbrechen
          </button>
          <button type="button" className="inline-flex h-9 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-contrast [@media(pointer:coarse)]:h-11" onClick={ok}>
            Übernehmen
          </button>
        </div>
      </div>
    </Modal>
    </>
  );
}

/** Gewählte Seiten auf dem Blatt orange zeigen, solange das Werkstoff-Fenster offen ist */
function SideHighlight({ fr, coat, edge }: { fr: PFrame; coat?: Coat; edge?: Edge }) {
  useEffect(() => {
    const pt = (uu: number, vv: number): P => [fr.u[0] * uu + fr.v[0] * vv, fr.u[1] * uu + fr.v[1] * vv];
    const segs: [P, P][] = [];
    if (coat) for (const k of [1, 2] as const) if (sideHas(coat.side, k)) segs.push([pt(fr.u0, k === 1 ? fr.v1 : fr.v0), pt(fr.u1, k === 1 ? fr.v1 : fr.v0)]);
    if (edge) for (const k of [1, 2] as const) if (sideHas(edge.ends, k)) segs.push([pt(k === 1 ? fr.u1 : fr.u0, fr.v0), pt(k === 1 ? fr.u1 : fr.u0, fr.v1)]);
    useDraw.getState().set({ hl: segs.length ? { segs } : null });
    return () => useDraw.getState().set({ hl: null });
  }, [fr, coat, edge]);
  return null;
}

function SizePick({ label, value, list, onSet, unit = "mm" }: { label: string; value: number | undefined; list?: number[]; onSet: (v: number) => void; unit?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <Num label={label} unit={unit} value={value} onSet={onSet} />
      {list && list.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {list.map((v) => (
            <button key={v} type="button" data-size={v} className={chipCls(value === v) + " !h-7 !px-2"} onClick={() => onSet(v)}>
              {fmtNum(v, 1)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Verbinder ändern: Länge wächst von der Mitte (Dübel auf der Fuge) oder vom Anfang aus */
function resizeFast(e: FastEnt, p: Partial<FastEnt>): FastEnt {
  const next = { ...e, ...p, L: p.L ?? e.L } as FastEnt;
  const len = (x: FastEnt) => (x.view === "bohrung" ? (x.sp ?? 32) * Math.max(0, (x.n ?? 1) - 1) : x.L);
  const d0 = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
  const u: P = d0 > 1e-9 ? [(e.b[0] - e.a[0]) / d0, (e.b[1] - e.a[1]) / d0] : [1, 0];
  const l2 = len(next);
  if (next.view !== "bohrung" && next.place === "mitte" && DOWEL_KINDS.includes(next.kind)) {
    const c: P = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2];
    return { ...next, a: [c[0] - (u[0] * l2) / 2, c[1] - (u[1] * l2) / 2], b: [c[0] + (u[0] * l2) / 2, c[1] + (u[1] * l2) / 2] };
  }
  return { ...next, b: [e.a[0] + u[0] * l2, e.a[1] + u[1] * l2] };
}

function FastDialog() {
  const draft = useDraw((s) => s.fastDraft);
  const doc = useDraw((s) => s.doc);
  const last = useDraw((s) => s.opts.lastFast);
  const mem = useDraw((s) => s.opts.fastMem);
  const editing = typeof draft === "string" ? doc.ents.find((e) => e.id === draft) : undefined;
  const [f, setF] = useState<Partial<FastEnt> & { kind: FastKind }>(() => (editing?.t === "fast" ? { ...editing } : { ...FAST_DEFAULT[last.kind], ...last }));
  if (!draft) return null;
  const close = () => useDraw.getState().set({ fastDraft: false });
  const upd = (p: Partial<FastEnt>) => setF((x) => ({ ...x, ...p }));
  const ok = () => {
    const st = useDraw.getState();
    if (editing?.t === "fast") {
      st.update([resizeFast(editing, f)]);
    } else st.setOpts({ lastFast: f, fastMem: { ...mem, [f.kind]: f } });
    close();
  };
  const k = f.kind;
  const sizes = FAST_SIZES[k];
  const screw = SCREW_NORMS.find((x) => x[0] === (f.norm ?? "DIN 7997"));
  const holeKinds = k === "topf" || k === "exzenter" || k === "boden";
  return (
    <Modal title={editing ? "Verbindungsmittel ändern" : "Verbindungsmittel"} onClose={close}>
      <div className="flex flex-col gap-3" data-testid="fast-dialog">
        <Chips value={k} items={FAST_KINDS} testid="fast-kind" onPick={(v) => setF({ kind: v, ...FAST_DEFAULT[v], ...(mem[v] ?? {}) })} />
        <p className="rounded-md bg-surface2 px-2.5 py-1.5 text-xs text-muted" data-testid="fast-rule">{FAST_RULE[k]}</p>
        {k === "schraube" && (
          <div className="flex flex-col gap-1.5">
            <Select
              aria-label="Schraubennorm"
              className={inputCls}
              value={f.norm ?? "DIN 7997"}
              onChange={(e) => {
                const nm = SCREW_NORMS.find((x) => x[0] === e.target.value)!;
                upd({ norm: nm[0], drive: nm[2][0] });
              }}
            >
              {SCREW_NORMS.map(([v, l]) => (
                <option key={v} value={v}>
                  {v} · {l}
                </option>
              ))}
            </Select>
            {screw && screw[2].length > 0 && (
              <div className="flex items-center gap-2 text-xs text-muted">
                Antrieb
                <Chips value={f.drive} items={screw[2].map((d) => [d, d === "Z" ? "Z (Pozidriv)" : d === "H" ? "H (Phillips)" : d] as [string, string])} onPick={(v) => upd({ drive: v })} />
              </div>
            )}
          </div>
        )}
        {k === "nagel" && <Chips value={f.norm ?? "DIN 1151 A"} items={NAIL_NORMS.map(([v, l]) => [v, `${v} · ${l}`] as [string, string])} onPick={(v) => upd({ norm: v })} />}
        {k === "flach" && <Chips value={f.nr} items={[["0", "Gr. 0"], ["10", "Gr. 10"], ["20", "Gr. 20"]]} onPick={(v) => upd({ nr: v, L: v === "0" ? 16 : v === "10" ? 18 : 20 })} />}
        <div className="grid gap-3 sm:grid-cols-2">
          {k !== "flach" && <SizePick label={k === "muffe" ? "Gewinde M" : "Ø"} value={f.d} list={sizes.d} onSet={(v) => upd({ d: v })} />}
          <SizePick label={holeKinds ? "Bohrtiefe" : k === "flach" ? "Einschnitt" : "Länge"} value={f.L} list={sizes.L} onSet={(v) => upd({ L: v })} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {(k === "duebel" || k === "domino") && (
            <label className="flex items-center gap-1.5 text-xs text-muted">
              Holzart
              <Select aria-label="Holzart Verbinder" className={inputCls} value={f.art ?? ""} onChange={(e) => upd({ art: e.target.value || undefined })}>
                <option value="">ohne</option>
                {HOLZARTEN.map(([c, l]) => (
                  <option key={c} value={c}>
                    {c} {l}
                  </option>
                ))}
              </Select>
            </label>
          )}
          {(k === "schraube" || k === "nagel") && (
            <label className="flex items-center gap-1.5 text-xs text-muted">
              Werkstoff
              <Select aria-label="Werkstoff Verbinder" className={inputCls} value={f.mat ?? ""} onChange={(e) => upd({ mat: e.target.value || undefined })}>
                <option value="">ohne Angabe</option>
                {FAST_MATS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
            </label>
          )}
        </div>
        <div className="flex flex-col gap-1.5 border-t border-line pt-3">
          <span className={secT}>Darstellung</span>
          <Chips value={f.view ?? "achse"} testid="fast-view" items={[["achse", "Achse (Schnitt, Seitenansicht)"], ["bohrung", "Bohrbild (Draufsicht)"]]} onPick={(v) => upd({ view: v })} />
          {DOWEL_KINDS.includes(k) && (f.view ?? "achse") === "achse" && (
            <div className="flex flex-col gap-2" data-testid="dowel-opts">
              <Chips value={f.draw ?? "umriss"} testid="fast-draw" items={[["umriss", "Umriss mit Bohrung"], ["linie", "Nur Mittellinie (vereinfacht)"]]} onPick={(v) => upd({ draw: v })} />
              {(f.draw ?? "umriss") === "umriss" && <SizePick label="Luft je Ende" value={f.luft ?? 1} list={[0, 0.5, 1, 1.5, 2, 3]} onSet={(v) => upd({ luft: v })} />}
              <Chips value={f.place ?? "mitte"} testid="fast-place" items={[["mitte", "Mitte auf die Fuge setzen"], ["ende", "Am Ende ansetzen"]]} onPick={(v) => upd({ place: v })} />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Num label="Anzahl" unit="" value={f.n ?? 1} onSet={(v) => upd({ n: Math.max(1, Math.round(v)) })} />
            {f.view === "bohrung" && (f.n ?? 1) > 1 && <SizePick label="Abstand" value={f.sp ?? 32} list={[16, 25, 32, 64, 96]} onSet={(v) => upd({ sp: v })} />}
          </div>
        </div>
        <p className="text-xs text-muted">
          Angabe: <span data-testid="fast-preview" className="font-mono text-text">{fastLabel({ ...f, L: f.L ?? 0 })}</span>
        </p>
        <p className="text-xs text-muted">
          {f.view === "bohrung"
            ? "Bohrbild: Mitte der Bohrung tippen, bei einer Reihe danach die Richtung."
            : DOWEL_KINDS.includes(k) && (f.place ?? "mitte") === "mitte"
              ? "Dübel: Mitte auf der Fuge tippen, dann die Richtung. Die Bohrung ist je Ende um die Luft tiefer, die Schraffur bleibt dort frei."
              : "Achse: Strichpunktlinie, beginnt kurz vor dem Werkstück und ist so lang wie das Teil. Punkt an der Oberfläche tippen, dann die Richtung ins Material."}
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" className={ghost + " border border-line px-3"} onClick={close}>
            Abbrechen
          </button>
          <button type="button" className="inline-flex h-9 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-contrast [@media(pointer:coarse)]:h-11" onClick={ok}>
            Übernehmen
          </button>
        </div>
      </div>
    </Modal>
  );
}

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
  const [h, setH] = useState(editing?.t === "text" ? editing.h : draft?.view ? doc.sheet.style.viewH : opts.textH);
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
    else if (s && draft.view) change([{ id: eid(), t: "text", p: draft.p, s, h, rot: 0, al: "c" }]);
    else if (s) change([{ id: eid(), t: "text", p: draft.p, s, h, rot: r, al: "l" }]);
    if (!draft.view) setOpts({ textH: h, textRot: r });
    close();
  };
  return (
    <Modal title={editing ? "Text ändern" : draft.leader ? "Hinweistext" : draft.view ? "Ansicht benennen" : "Text"} onClose={close}>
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
        {(draft.leader ? LEADER_PRESETS : draft.view ?? PRESETS).map((p) => (
          <button key={p} type="button" className={chipCls(false)} onClick={() => setTxt(p)}>
            {p}
          </button>
        ))}
      </div>
      {!draft.leader && (<>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted">
        <span>Schrifthöhe</span>
        {[1.8, 2.5, 3.5, 5, 7, 10, 14].map((x) => (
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

function NumField({ k, label, unit, def, onEnter, onType }: { k: string; label: string; unit: string; def?: number; onEnter: () => void; onType?: () => void }) {
  return (
    <label className="flex items-center gap-1.5 text-xs text-muted">
      {label}
      <input
        data-num={k}
        aria-label={label}
        inputMode="decimal"
        enterKeyHint="done"
        defaultValue={def !== undefined ? fmtNum(def, 3) : ""}
        className={inputCls + " !h-8 w-[4.5rem] text-right font-mono [@media(pointer:coarse)]:!h-10"}
        onInput={onType}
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

const SURF_PRESETS = ["geschliffen", "lackiert", "geölt", "gewachst", "gebeizt", "furniert", "Ra 3,2", "Ra 6,3"];

function SurfOpts({ kind, text, onKind, onText }: { kind: "grund" | "abtrag" | "auftrag"; text: string; onKind: (k: "grund" | "abtrag" | "auftrag") => void; onText: (t: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" data-testid="surf-opts">
      <Chips value={kind} items={[["grund", "Grundsymbol"], ["abtrag", "Materialabtrag"], ["auftrag", "ohne Abtrag"]]} onPick={onKind} />
      <input aria-label="Oberflächentext" className={inputCls + " w-36"} value={text} onChange={(e) => onText(e.target.value)} onKeyDown={(e) => e.stopPropagation()} list="surf-presets" />
      <datalist id="surf-presets">
        {SURF_PRESETS.map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>
    </div>
  );
}

/** Wie viele Antipp-Schritte ein Werkzeug hat (nur für die Schrittanzeige in der Hinweisleiste) */
const STEPS: Partial<Record<ToolId, number>> = { line: 2, rect: 2, circle: 2, arc: 3, measure: 2, grain: 2, gap: 2, detail: 3 };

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
    useDraw.getState().set({ typed: null });
    s.numeric(vals);
    bar.current?.querySelectorAll<HTMLInputElement>("input[data-num]").forEach((i) => {
      if (!["offset", "fillet", "chamfer", "array"].includes(s.tool)) i.value = "";
    });
  };
  const o = s.opts;
  const pick = NEEDS_SEL.includes(s.tool) && s.phase === "pick";
  const fieldKey = `${s.tool}-${s.pts.length}-${s.phase}`;
  // getippte Zahlen als Vorschau auf dem Blatt
  const onType = () => {
    const vals: Record<string, number> = {};
    bar.current?.querySelectorAll<HTMLInputElement>("input[data-num]").forEach((i) => {
      const v = parseNum(i.value);
      if (v !== null && i.value.trim()) vals[i.dataset.num!] = v;
    });
    useDraw.getState().set({ typed: Object.keys(vals).length ? vals : null });
  };
  useEffect(() => {
    useDraw.getState().set({ typed: null });
  }, [fieldKey]);
  return (
    <div ref={bar} data-testid="context-bar" className="ctx-bar flex min-h-10 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-line bg-surface px-3 py-1 [@media(pointer:coarse)]:min-h-12">
      {STEPS[s.tool] && !pick && (
        <span data-testid="step" aria-label={`Schritt ${Math.min(s.pts.length + 1, STEPS[s.tool]!)} von ${STEPS[s.tool]}`} className="inline-flex shrink-0 items-center gap-1" title={`Schritt ${Math.min(s.pts.length + 1, STEPS[s.tool]!)} von ${STEPS[s.tool]}`}>
          {Array.from({ length: STEPS[s.tool]! }, (_, i) => (
            <span key={i} className={"h-1.5 rounded-full transition-all " + (i === Math.min(s.pts.length, STEPS[s.tool]! - 1) ? "w-4 bg-accent" : i < s.pts.length ? "w-1.5 bg-accent/60" : "w-1.5 bg-line")} />
          ))}
        </span>
      )}
      <span data-testid="prompt" className="min-w-0 text-sm font-medium text-text">
        {prompt(s)}
      </span>
      <div key={fieldKey} className="flex flex-wrap items-center gap-2">
        {fields.map((f) => (
          <NumField key={f.key} k={f.key} label={f.label} unit={f.unit} def={f.def} onEnter={submit} onType={onType} />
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
          <Select aria-label="Schraffur-Muster" className={inputCls} value={o.pat} onChange={(e) => s.setOpts({ pat: e.target.value as HatchPattern })}>
            {PATTERNS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </Select>
          <button type="button" className={chipCls(o.hatchFlip)} onClick={() => s.setOpts({ hatchFlip: !o.hatchFlip })}>
            Richtung wechseln
          </button>
          <Select aria-label="Schraffur-Abstand" className={inputCls} value={o.hatchSp ?? 0} onChange={(e) => s.setOpts({ hatchSp: Number(e.target.value) || null })}>
            <option value={0}>Abstand automatisch</option>
            {[1.5, 2, 2.5, 3, 4, 5].map((x) => (
              <option key={x} value={x}>
                {fmtNum(x)} mm
              </option>
            ))}
          </Select>
        </div>
      )}
      {s.tool === "fast" && (
        <>
          <span className="font-mono text-xs text-muted">{fastLabel({ ...o.lastFast, L: o.lastFast.L ?? 0 })}</span>
          <button type="button" className={chipCls(false)} onClick={() => s.set({ fastDraft: true })}>
            Art ändern
          </button>
        </>
      )}
      {s.tool === "grain" && (
        <div className="flex flex-wrap gap-1" data-testid="grain-style">
          {(
            [
              ["faser", "Faser (3 Striche)"],
              ["doppel", "Furnier ↔"],
              ["pfeil", "Längs →"],
              ["kreuz", "Hirnholz ✕"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" data-v={k} className={chipCls(o.grainStyle === k)} onClick={() => s.setOpts({ grainStyle: k })}>
              {l}
            </button>
          ))}
        </div>
      )}
      {s.tool === "glue" && (
        <div className="flex flex-wrap items-center gap-2" data-testid="glue-opts">
          <Chips value={o.glueKind} testid="glue-kind" items={[["voll", "Ganze Fuge (4 Striche)"], ["teil", "Teilstrecke"]]} onPick={(v) => s.setOpts({ glueKind: v })} />
          <label className="flex items-center gap-1.5 text-xs text-muted">
            Klebstoff
            <input aria-label="Klebstoff" className={inputCls + " !h-8 w-24"} value={o.glueText} placeholder="z. B. PVAC" onChange={(e) => s.setOpts({ glueText: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
          </label>
        </div>
      )}
      {s.tool === "hw" && (
        <div className="flex flex-wrap items-center gap-2" data-testid="hw-opts">
          <Select aria-label="Beschlag" data-testid="hw-kind" className={inputCls + " !h-8 w-56"} value={o.hwKind} onChange={(e) => s.setOpts({ hwKind: e.target.value as HwKind })}>
            {HW_KINDS.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </Select>
          <span className="text-[11px] text-muted">Vereinfacht nach DIN 919. Maße danach im Feld rechts ändern.</span>
        </div>
      )}
      {s.tool === "detail" && (
        <div className="flex flex-wrap items-center gap-2" data-testid="detail-opts">
          <label className="flex items-center gap-1.5 text-xs text-muted">
            Vergrößerung
            <Select aria-label="Vergrößerung der Einzelheit" data-testid="detail-k" className={inputCls + " !h-8 w-40"} value={o.detailK} onChange={(e) => s.setOpts({ detailK: Number(e.target.value) })}>
              {[2, 2.5, 4, 5, 10, 20].map((k) => {
                const r = (s.doc.sheet.scale[0] / s.doc.sheet.scale[1]) * k;
                return (
                  <option key={k} value={k}>
                    {fmtNum(k, 1)}× → M {r >= 1 ? `${fmtNum(r, 2)}:1` : `1:${fmtNum(1 / r, 2)}`}
                  </option>
                );
              })}
            </Select>
          </label>
        </div>
      )}
      {s.tool === "grain" && (
        <div className="flex flex-wrap gap-1">
          {(
            [
              ["oben", "Sichtseite (Volllinie)"],
              ["unten", "Rückseite (Strichlinie)"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" className={chipCls(o.grainFace === k)} onClick={() => s.setOpts({ grainFace: k })}>
              {l}
            </button>
          ))}
        </div>
      )}
      {s.tool === "dimrow" && (
        <>
          <button type="button" className={chipCls(o.rowTotal)} onClick={() => s.setOpts({ rowTotal: !o.rowTotal })}>
            Mit Gesamtmaß
          </button>
          {!s.place && s.pts.length >= 2 && (
            <button type="button" className={chipCls(true)} onClick={() => s.finish()}>
              Fertig
            </button>
          )}
        </>
      )}
      {s.tool === "pos" && <span className="text-xs text-muted">Nächste Nummer: {nextPos(s.doc)}</span>}
      {s.tool === "surf" && <SurfOpts kind={o.surfKind} text={o.surfText} onKind={(k) => s.setOpts({ surfKind: k })} onText={(t) => s.setOpts({ surfText: t })} />}
      {s.tool === "gap" && (
        <div className="flex flex-wrap items-center gap-2" data-testid="gap-opts">
          <button type="button" className={chipCls(o.gapShorten)} data-testid="gap-shorten" onClick={() => s.setOpts({ gapShorten: !o.gapShorten })}>
            Teil kürzen
          </button>
          {o.gapShorten && <Num label="Lücke auf dem Blatt" value={o.gapPaper} onSet={(v) => v >= 1 && s.setOpts({ gapPaper: v })} />}
        </div>
      )}
      {s.tool === "groove" && (
        <div className="flex flex-wrap items-center gap-2" data-testid="groove-opts">
          <Num label="Breite" value={o.grooveW} onSet={(v) => v > 0 && s.setOpts({ grooveW: v })} />
          <Num label="Tiefe" value={o.grooveD} onSet={(v) => v > 0 && s.setOpts({ grooveD: v })} />
          <Chips value={o.grooveAt} testid="groove-at" items={[["tipp", "An der Tippstelle"], ["mitte", "Mitte der Kante"]]} onPick={(v) => s.setOpts({ grooveAt: v })} />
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
        <button type="button" className={chipCls(false) + " ml-auto"} onClick={() => s.cancel()}>
          Abbrechen
          <kbd className="hidden rounded border border-line px-1 font-mono text-[10px] font-normal text-muted [@media(pointer:fine)]:inline">Esc</kbd>
        </button>
      )}
    </div>
  );
}

function Props() {
  const s = useDrawUi();
  const ents = s.doc.ents.filter((e) => s.sel.includes(e.id));
  // „Verschieben“ gilt nur für die aktuelle Auswahl
  useEffect(() => {
    if (s.grab && (s.tool !== "select" || !ents.length)) s.set({ grab: false });
  });
  if (s.tool !== "select" || !ents.length) return null;
  const one = ents.length === 1 ? ents[0]! : null;
  const names: Record<Ent["t"], string> = { line: "Linie", poly: "Polylinie", circle: "Kreis", arc: "Bogen", text: "Text", dim: "Maß", hatch: "Schraffur", sect: "Schnittverlauf", xline: "Hilfslinie", leader: "Hinweislinie", bom: "Stückliste", pos: "Positionsnummer", fast: "Verbindungsmittel", grain: "Faser- und Furnierrichtung", surf: "Oberflächenangabe", glue: "Verklebung", hw: "Beschlag", detail: "Einzelheit" };
  const rot90 = () => {
    const b = ents.map(entBox).reduce((a, x) => [Math.min(a[0], x[0]), Math.min(a[1], x[1]), Math.max(a[2], x[2]), Math.max(a[3], x[3])]);
    const c: [number, number] = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    s.update(ents.map((e) => rotateEnt(e, c, Math.PI / 2)));
  };
  // Spiegeln an der Mitte der Auswahl, sofort und ohne Werkzeugwechsel
  const flip = (vertical: boolean) => {
    const b = ents.map(entBox).reduce((a, x) => [Math.min(a[0], x[0]), Math.min(a[1], x[1]), Math.max(a[2], x[2]), Math.max(a[3], x[3])]);
    const c: [number, number] = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    const axis: [number, number] = vertical ? [c[0], c[1] + 1] : [c[0] + 1, c[1]];
    s.update(ents.map((e) => mirrorEnt(e, c, axis)));
  };
  const dup = () => {
    const d = 10 / (s.doc.sheet.scale[0] / s.doc.sheet.scale[1]);
    // Anhänge mitnehmen (Schraffur, Texte, Hinweise, Verbindungsmittel …), die zum gewählten Teil gehören; Maße zwischen zwei Teilen bleiben
    const ids = new Set(ents.map((e) => e.id));
    const att = attachments(s.doc, ids, s.doc.sheet.scale[0] / s.doc.sheet.scale[1]);
    const all = [...ents, ...s.doc.ents.filter((e) => att.full.has(e.id) && !ids.has(e.id))];
    const copies = all.map((e) => ({ ...translate(e, [d, -d]), id: eid() }));
    s.change(copies, [], copies.map((e) => e.id));
    // Kopie gleich greifbar: überall anfassen und ziehen, es bewegt sich nur die Kopie
    s.set({ grab: true, solo: copies.map((e) => e.id) });
  };
  const small = "inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted hover:bg-surface2 hover:text-text [@media(pointer:coarse)]:h-10";
  const act = "flex h-14 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[11px] font-medium leading-tight text-muted hover:bg-surface2 hover:text-text [@media(pointer:coarse)]:h-16";
  return (
    <MovablePanel id="props" testid="props" className="pop absolute right-2 top-2 z-10 max-h-[calc(100%-16px)] w-[min(344px,calc(100%-16px))] overflow-y-auto rounded-xl border border-line bg-surface/95 px-3 pb-0 pt-1 shadow-[var(--shadow)] backdrop-blur scroll-thin">
      {(grip) => (
      <>
      {grip}
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-text">{one ? names[one.t] : `${ents.length} Objekte`}</div>
          <div className="truncate text-[11px] text-muted">{summary(ents)}</div>
        </div>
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
      {(one?.t === "line" || one?.t === "circle" || one?.t === "arc" || one?.t === "poly") && <GeoFields key={one.id} e={one} />}
      {ents.some((e) => e.t === "line") && <DivideLines lines={ents.filter((e): e is Extract<Ent, { t: "line" }> => e.t === "line")} />}
      {ents.length === 1 && ents[0]!.t === "line" && (() => {
        const l = ents[0] as Extract<Ent, { t: "line" }>;
        const L = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
        return L > 1e-6 ? <AutoGap id={l.id} origin={l.a} dir={norm(sub(l.b, l.a))} length={L} label="Unterbrechung" testid="gap-line" /> : null;
      })()}
      {ents.length === 1 && ents[0]!.t === "line" && (ents[0] as Extract<Ent, { t: "line" }>).lt === "mittel" && (
        <SymButton id={ents[0]!.id} />
      )}
      {ents.length === 1 && ents[0]!.t === "poly" && (() => {
        const pl = ents[0] as Extract<Ent, { t: "poly" }>;
        const ri = pl.closed ? rectInfo(pl.pts) : null;
        if (!ri) return null;
        return (
          <>
            <AutoGap id={pl.id} origin={pl.pts[0]!} dir={norm(sub(pl.pts[1]!, pl.pts[0]!))} length={ri.w} label="Unterbrechung in der Breite" testid="gap-w" />
            <AutoGap id={pl.id} origin={pl.pts[1]!} dir={norm(sub(pl.pts[2]!, pl.pts[1]!))} length={ri.h} label="Unterbrechung in der Höhe" testid="gap-h" />
          </>
        );
      })()}
      <PartTools ents={ents} />
      <Placement ents={ents} />
      {one?.t === "dim" && <DimDrive key={one.id} e={one} />}
      {one?.t === "bom" && <p className="mb-1.5 text-xs text-muted">Inhalt über den Knopf „Stückliste“ in der Werkzeugleiste ändern.</p>}
      {ents.some((e) => e.t === "dim" && (e.k === "h" || e.k === "v")) && (
        <button type="button" data-testid="dims-arrange-sel" className={chipCls(false) + " mb-1.5 self-start"} onClick={() => arrangeDimsUi()}>
          <LayoutDashboard size={13} /> Maße ordnen
        </button>
      )}
      {one?.t === "dim" && (
        <label className="mb-1.5 flex flex-col gap-1 text-xs text-muted">
          Maßzahl von Hand, die Linien bleiben, wie sie sind (leer = gemessen: {dimText({ ...one, txt: undefined })}, &lt;&gt; = Messwert)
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
      {one?.t === "pos" && (
        <div className="mb-1.5 flex items-center gap-2" data-testid="pos-props">
          <Num label="Nummer" unit="" value={one.n} onSet={(v) => s.update([{ ...one, n: Math.max(1, Math.round(v)) }])} />
        </div>
      )}
      {one?.t === "fast" && (
        <div className="mb-1.5 flex flex-col gap-1.5" data-testid="fast-props">
          <span className="font-mono text-xs text-text">{fastLabel(one)}</span>
          <div className="flex flex-wrap items-center gap-2">
            {one.kind !== "flach" && <Num label="Ø" value={one.d} onSet={(v) => s.update([resizeFast(one, { d: v })])} />}
            <Num label={one.view === "bohrung" ? "Tiefe" : "Länge"} value={one.L} onSet={(v) => s.update([resizeFast(one, { L: v })])} />
            {isUmriss(one) && <NumZero label="Luft" value={one.luft ?? 1} onSet={(v) => s.update([resizeFast(one, { luft: v })])} />}
          </div>
          <button type="button" className={chipCls(false) + " self-start"} onClick={() => s.set({ fastDraft: one.id })}>
            <Hammer size={13} /> Ändern
          </button>
          <button type="button" className={chipCls(false) + " self-start"} onClick={() => s.update([autoPlace(s.doc, { ...one, lp: undefined })])}>
            Hinweis neu legen
          </button>
        </div>
      )}
      {one?.t === "surf" && (
        <div className="mb-1.5">
          <SurfOpts kind={one.kind} text={one.s ?? ""} onKind={(k) => s.update([{ ...one, kind: k }])} onText={(t) => s.update([{ ...one, s: t || undefined }])} />
        </div>
      )}
      {one?.t === "glue" && (
        <div className="mb-1.5 flex flex-col gap-1.5" data-testid="glue-props">
          <Chips value={one.kind} items={[["voll", "Ganze Fuge"], ["teil", "Teilstrecke"]]} onPick={(v) => s.update([{ ...one, kind: v }])} />
          <input
            aria-label="Klebstoff an der Verklebung"
            className={inputCls}
            placeholder="Klebstoff, z. B. PVAC (leer = ohne Hinweis)"
            defaultValue={one.s ?? ""}
            key={one.id}
            onBlur={(e) => e.target.value !== (one.s ?? "") && s.update([{ ...one, s: e.target.value.trim() || undefined }])}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            }}
          />
        </div>
      )}
      {one?.t === "hw" && <HwFields key={one.id} e={one} />}
      {one?.t === "detail" && (
        <div className="mb-1.5 flex gap-1.5">
          <input key={one.id} aria-label="Buchstabe der Einzelheit" maxLength={2} className={inputCls + " w-16"} defaultValue={one.lab} onBlur={(e) => e.target.value.trim() && s.update([{ ...one, lab: e.target.value.trim().toUpperCase() }])} onKeyDown={(e) => e.stopPropagation()} />
        </div>
      )}
      {one?.t === "grain" && (
        <div className="mb-1.5 flex flex-col gap-1.5">
          <Chips value={one.style ?? "doppel"} items={[["faser", "Faser"], ["doppel", "↔"], ["pfeil", "→"], ["kreuz", "✕"]]} onPick={(v) => s.update([{ ...one, style: v }])} />
          <Chips value={one.face} items={[["oben", "Sichtseite"], ["unten", "Rückseite"]]} onPick={(v) => s.update([{ ...one, face: v }])} />
          <input
            aria-label="Beschriftung Furnierrichtung"
            className={inputCls}
            placeholder="z. B. Furnier EI"
            defaultValue={one.s ?? ""}
            key={one.id}
            onBlur={(e) => e.target.value !== (one.s ?? "") && s.update([{ ...one, s: e.target.value || undefined }])}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            }}
          />
        </div>
      )}
      {one?.t === "hatch" && one.mat && (
        <div className="mb-1.5 flex flex-col gap-1.5" data-testid="mat-props">
          <span className="font-mono text-xs text-text">{fullLabel(one.mat)}</span>
          <div className="flex flex-wrap gap-1">
            <button type="button" className={chipCls(false)} onClick={() => s.set({ matDraft: { loops: one.loops, id: one.id } })}>
              <SwatchBook size={13} /> Werkstoff ändern
            </button>
            <button type="button" className={chipCls(one.mat.label !== "aus")} onClick={() => s.update([{ ...one, mat: { ...one.mat!, label: one.mat!.label === "aus" ? "auto" : "aus" } }])}>
              Beschriftung
            </button>
            <button type="button" className={chipCls(false)} onClick={() => s.update([{ ...one, mat: { ...one.mat!, lside: one.mat!.lside === 2 ? 1 : 2, lp: undefined } }])}>
              Hinweis andere Seite
            </button>
            <button type="button" className={chipCls(false)} data-testid="hatch-autoplace" onClick={() => s.update([autoPlace(s.doc, { ...one, mat: { ...one.mat!, lp: undefined } })])}>
              Hinweise neu legen
            </button>
          </div>
        </div>
      )}
      {one?.t === "hatch" && (
        <div className="mb-1.5 grid grid-cols-2 gap-1.5">
          <Select aria-label="Muster" className={inputCls + " col-span-2"} value={one.pat} onChange={(e) => s.update([{ ...one, pat: e.target.value as HatchPattern, free: e.target.value !== "metall" }])}>
            {PATTERNS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </Select>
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
      {ents.some((e) => ["dim", "leader", "text", "pos", "fast", "grain", "surf", "glue", "hw"].includes(e.t) || (e.t === "hatch" && !!e.mat)) && (
        <div className="mb-1.5 flex flex-col gap-1 text-xs text-muted">
          Schrifthöhe auf dem Blatt
          <div className="flex flex-wrap gap-1" data-testid="text-height">
            {[0, 1.8, 2.5, 3.5, 5, 7, 10].map((h) => {
              const tx = ents.filter((e) => ["dim", "leader", "text", "pos", "fast", "grain", "surf", "glue", "hw"].includes(e.t) || (e.t === "hatch" && !!e.mat));
              const cur = tx.map((e) => (e.t === "hatch" ? e.mat?.h : (e as { h?: number }).h) ?? 0);
              const active = cur.every((v) => v === h);
              if (h === 0 && tx.every((e) => e.t === "text")) return null;
              return (
                <button
                  key={h}
                  type="button"
                  data-h={h}
                  className={chipCls(active)}
                  onClick={() =>
                    s.update(
                      tx.map((e) => {
                        if (e.t === "text") return { ...e, h: h || s.doc.sheet.style.textDef };
                        if (e.t === "hatch") return { ...e, mat: { ...e.mat!, h: h || undefined } };
                        return { ...e, h: h || undefined } as Ent;
                      }),
                    )
                  }
                >
                  {h ? fmtNum(h, 1) : "Wie Blatt"}
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div className="sticky bottom-0 -mx-3 mt-2 grid grid-cols-4 gap-0.5 border-t border-line bg-surface/95 px-2 py-1.5 backdrop-blur" data-testid="props-actions">
        <button type="button" className={act} onClick={() => s.copySel()}>
          <ClipboardCopy size={17} /> Kopieren
        </button>
        <button type="button" className={act + (s.grab ? " !bg-accent-soft !text-accent" : "")} aria-pressed={s.grab} data-testid="props-grab" onClick={() => s.set({ grab: !s.grab })}>
          <Move size={17} /> Verschieben
        </button>
        <button type="button" className={act + (s.beh.joined ? " !bg-accent-soft !text-accent" : "")} aria-pressed={!!s.beh.joined} data-testid="props-joined" title="Beim Bewegen auch Verbundenes mitnehmen" onClick={() => s.setBeh({ joined: !s.beh.joined })}>
          <Link2 size={17} /> Verbunden
        </button>
        <button type="button" className={act} data-testid="props-dup" onClick={dup}>
          <Copy size={17} /> Duplizieren
        </button>
        <button type="button" className={act} onClick={rot90}>
          <RotateCw size={17} /> 90°
        </button>
        <button type="button" className={act} data-testid="props-flip-h" title="An der senkrechten Mittellinie spiegeln" onClick={() => flip(true)}>
          <FlipVertical2 size={17} />
          Links/Rechts
        </button>
        <button type="button" className={act} data-testid="props-flip-v" title="An der waagrechten Mittellinie spiegeln" onClick={() => flip(false)}>
          <FlipHorizontal2 size={17} /> Oben/Unten
        </button>
        {ents.some((e) => e.t === "poly") && (
          <button
            type="button"
            className={act}
            onClick={() => {
              const polys = ents.filter((e) => e.t === "poly");
              const parts = polys.flatMap((p) => explode(p as never));
              s.change(parts, polys.map((p) => p.id), parts.map((p) => p.id));
            }}
          >
            <Ungroup size={17} /> Auflösen
          </button>
        )}
        <button type="button" className={act + " !text-danger"} onClick={() => s.deleteSel()}>
          <Trash2 size={17} /> Löschen
        </button>
      </div>
      </>
      )}
    </MovablePanel>
  );
}

/** Symmetriezeichen an die Enden einer Mittellinie setzen */
function SymButton({ id }: { id: string }) {
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="mb-2 space-y-1">
      <button type="button" data-testid="sym-go" className={chipCls(false) + " w-full justify-center"} onClick={() => setErr(useDraw.getState().symMarks(id))}>
        <FlipHorizontal2 size={14} /> Symmetriezeichen setzen
      </button>
      {err && <p role="alert" className="text-[11px] text-danger">{err}</p>}
    </div>
  );
}

/** Unterbrechung mit einem Handgriff: nur eingeben, wie groß es auf dem Blatt sein soll, die Lücke kommt von selbst in die Mitte */
function AutoGap({ id, origin, dir, length, label, testid }: { id: string; origin: P; dir: P; length: number; label: string; testid: string }) {
  const sc = useDraw((s) => s.doc.sheet.scale[0] / s.doc.sheet.scale[1]);
  const [v, setV] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [keep, setKeep] = useState(false);
  const onSheet = length * sc;
  const num = parseNum(v);
  const go = () => {
    if (num === null) return setErr("Gib eine Zahl in mm ein.");
    const r = useDraw.getState().autoGap(id, origin, dir, length, num, keep);
    setErr(r);
    if (!r) setV("");
  };
  return (
    <div className="mb-2 space-y-1" data-testid={testid}>
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-0.5 text-[11px] font-medium text-muted">
          {keep ? `${label}: Lücke in der Mitte (mm)` : `${label}: Größe auf dem Blatt (mm)`}
          <input
            aria-label={`${label}, ${keep ? "Lücke" : "Größe"} auf dem Blatt in Millimetern`}
            data-testid={testid + "-mm"}
            inputMode="decimal"
            className={inputCls + " w-full text-right font-mono"}
            value={v}
            placeholder={keep ? `Linie ${fmtNum(onSheet, 1)}` : `jetzt ${fmtNum(onSheet, 1)}`}
            onChange={(e) => (setV(e.target.value), setErr(null))}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") go();
            }}
          />
        </label>
        <button type="button" data-testid={testid + "-go"} disabled={num === null} className={chipCls(false) + " shrink-0 disabled:opacity-40"} onClick={go}>
          <Unlink size={14} /> Unterbrechen
        </button>
      </div>
      <label className="flex items-center gap-2 text-[11px] text-muted">
        <input type="checkbox" data-testid={testid + "-keep"} checked={keep} onChange={(e) => (setKeep(e.target.checked), setErr(null))} />
        Länge behalten, nur mittig ein Stück herausschneiden
      </label>
      {err && <p role="alert" className="text-[11px] text-danger">{err}</p>}
    </div>
  );
}

/** Gewählte Linien in gleich lange Stücke teilen; so viele Linien, wie man angibt */
function DivideLines({ lines }: { lines: Extract<Ent, { t: "line" }>[] }) {
  const [n, setN] = useState("2");
  const k = Math.round(parseNum(n) ?? 0);
  const ok = k >= 2 && k <= 200;
  const go = () => {
    if (!ok) return;
    const pieces = lines.flatMap((l) => divideLine(l, k));
    useDraw.getState().change(pieces, lines.map((l) => l.id), pieces.map((p) => p.id));
    useDraw.getState().flash(`${lines.length === 1 ? "Linie" : `${lines.length} Linien`} in ${k} gleiche Teile geteilt.`, 2500, true);
  };
  return (
    <div className="mb-2 flex items-end gap-2" data-testid="divide">
      <label className="flex min-w-0 flex-1 flex-col gap-0.5 text-[11px] font-medium text-muted">
        Teilen in … gleiche Stücke
        <input
          aria-label="Anzahl der Stücke"
          data-testid="divide-n"
          inputMode="numeric"
          className={inputCls + " w-full text-right font-mono"}
          value={n}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setN(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") go();
          }}
        />
      </label>
      <button type="button" data-testid="divide-go" disabled={!ok} className={chipCls(false) + " shrink-0 disabled:opacity-40"} onClick={go}>
        <Divide size={14} /> Teilen
      </button>
    </div>
  );
}

/** Eine Zeile über dem Panel: Größe und Lage der Auswahl in Werkstückmaß */
function summary(ents: Ent[]): string {
  const b = ents.map(entBox).reduce((a, x) => [Math.min(a[0], x[0]), Math.min(a[1], x[1]), Math.max(a[2], x[2]), Math.max(a[3], x[3])]);
  const w = Math.abs(b[2] - b[0]);
  const h = Math.abs(b[3] - b[1]);
  return `Breite ${fmtNum(w, 1)} · Höhe ${fmtNum(h, 1)} mm`;
}

type Hl = NonNullable<ReturnType<typeof useDraw.getState>["hl"]>;
const setHl = (hl: Hl | null) => useDraw.getState().set({ hl });

function GeoField({ label, value, onSet, hl, preview }: { label: string; value: number; onSet: (v: number) => void; hl?: () => Hl | null; preview?: (v: number) => Hl["ghost"] | null }) {
  const [delta, setDelta] = useState<string | null>(null);
  // Fenster wird geschlossen, während das Feld noch aktiv ist: Blur kommt dann nicht mehr, also Hervorhebung hier wegnehmen
  const active = useRef(false);
  useEffect(() => () => { if (active.current) setHl(null); }, []);
  return (
    <label className="flex min-w-0 flex-col gap-0.5 text-[11px] font-medium text-muted">
      {label}
      <input
        key={value}
        aria-label={label}
        data-geo={label}
        inputMode="decimal"
        className={inputCls + " w-full min-w-[5.5rem] text-right font-mono"}
        defaultValue={fmtNum(value, 2)}
        onFocus={(e) => {
          e.target.select();
          active.current = true;
          if (hl) setHl(hl());
        }}
        onChange={(e) => {
          // Vorschau: so sieht es nach dem Übernehmen aus (grün gestrichelt), das Alte bleibt orange
          const v = parseNum(e.target.value);
          const base = hl?.();
          if (!base) return;
          const g = v !== null && v !== value && preview ? preview(v) : null;
          setHl(g ? { ...base, ghost: g } : base);
          setDelta(v !== null && Math.abs(v - value) > 1e-9 ? `${v - value > 0 ? "+" : "−"}${fmtNum(Math.abs(v - value), 2)}` : null);
        }}
        onBlur={(e) => {
          active.current = false;
          setHl(null);
          setDelta(null);
          const v = parseNum(e.target.value);
          if (v !== null && Math.abs(v - value) > 1e-9) onSet(v);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
      />
      {delta && <span className="text-right font-mono text-[11px] text-accent">{delta}</span>}
    </label>
  );
}

/** Kanten und Kreise, die ein Objekt auf dem Blatt zeichnet (für die Vorschau) */
function ghostOf(ents: Ent[]): NonNullable<Hl["ghost"]> {
  const segs: [P, P][] = [];
  const circles: { c: P; r: number }[] = [];
  for (const x of ents) {
    if (x.t === "line") segs.push([x.a, x.b]);
    else if (x.t === "poly") {
      for (let i = 0; i + 1 < x.pts.length; i++) segs.push([x.pts[i]!, x.pts[i + 1]!]);
      if (x.closed && x.pts.length > 2) segs.push([x.pts[x.pts.length - 1]!, x.pts[0]!]);
    } else if (x.t === "circle" || x.t === "arc") circles.push({ c: x.c, r: x.r });
  }
  return { segs, circles };
}

/** Rechteck als geschlossene Polylinie mit vier rechten Winkeln */
function rectInfo(pts: P[]) {
  if (pts.length !== 4) return null;
  const v = (i: number) => sub(pts[(i + 1) % 4]!, pts[i % 4]!);
  for (let i = 0; i < 4; i++) {
    const a = v(i);
    const b = v(i + 1);
    const la = Math.hypot(a[0], a[1]);
    const lb = Math.hypot(b[0], b[1]);
    if (la < 1e-9 || lb < 1e-9 || Math.abs(a[0] * b[0] + a[1] * b[1]) / (la * lb) > 1e-6) return null;
  }
  return { w: Math.hypot(v(0)[0], v(0)[1]), h: Math.hypot(v(1)[0], v(1)[1]) };
}

function GeoFields({ e }: { e: Ent }) {
  const update = useDraw((s) => s.update);
  const flash = useDraw((s) => s.flash);
  const [fix, setFix] = useState<"a" | "m" | "b">("a");
  const [follow, setFollow] = useState(true);
  if (e.t === "line") {
    const L = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
    let A = (Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]) * 180) / Math.PI;
    if (A < 0) A += 360;
    // Winkel nach dem Blatt: waagrecht 0°, senkrecht 90°, egal in welcher Richtung gezeichnet
    const sheetA = A >= 180 - 1e-9 ? A - 180 : A;
    const planLA = (l: number, aSheet: number): Ent[] | null => {
      if (l <= 0) return null;
      const n = ((aSheet % 180) + 180) % 180;
      const diff = (x: number) => Math.abs(((x - A + 540) % 360) - 180);
      const a = diff(n) <= diff(n + 180) ? n : n + 180;
      const r = (a * Math.PI) / 180;
      return planDir(l, [Math.cos(r), Math.sin(r)], a);
    };
    const setLA = (l: number, aSheet: number) => {
      const pl = planLA(l, aSheet);
      if (pl) update(pl);
    };
    // Breite (X) und Höhe (Y) der Linie auf dem Blatt, Richtung bleibt (links/rechts, oben/unten)
    const dx0 = e.b[0] - e.a[0];
    const dy0 = e.b[1] - e.a[1];
    const planXY = (w: number | null, h: number | null): Ent[] | null => {
      const nx = w === null ? dx0 : (dx0 < 0 ? -1 : 1) * Math.abs(w);
      const ny = h === null ? dy0 : (dy0 < 0 ? -1 : 1) * Math.abs(h);
      const l = Math.hypot(nx, ny);
      if (l < 1e-9) return null;
      let a = (Math.atan2(ny, nx) * 180) / Math.PI;
      if (a < 0) a += 360;
      return planDir(l, [nx / l, ny / l], a);
    };
    const setXY = (w: number | null, h: number | null) => {
      const pl = planXY(w, h);
      if (pl) update(pl);
    };
    const planDir = (l: number, d: P, a: number): Ent[] => {
      const c: P = fix === "a" ? e.a : fix === "b" ? e.b : [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2];
      const ne: typeof e =
        fix === "a"
          ? { ...e, b: [c[0] + l * d[0], c[1] + l * d[1]] }
          : fix === "b"
            ? { ...e, a: [c[0] - l * d[0], c[1] - l * d[1]] }
            : { ...e, a: [c[0] - (l / 2) * d[0], c[1] - (l / 2) * d[1]], b: [c[0] + (l / 2) * d[0], c[1] + (l / 2) * d[1]] };
      // Angeschlossene Kanten ziehen mit, damit die Kontur geschlossen bleibt
      const moves = [
        { from: e.a, d: sub(ne.a, e.a) },
        { from: e.b, d: sub(ne.b, e.b) },
      ];
      const pinned = fix === "a" ? [e.a] : fix === "b" ? [e.b] : [];
      const extra = follow ? followConnected(useDraw.getState().doc, moves, e.id, pinned, Math.abs(a - A) < 1e-9 || Math.abs(Math.abs(a - A) - 360) < 1e-9) : [];
      return [ne, ...extra];
    };
    const moving = (): Hl => {
      const ends = fix === "a" ? [e.b] : fix === "b" ? [e.a] : [e.a, e.b];
      const doc = useDraw.getState().doc;
      return { segs: [[e.a, e.b], ...(follow ? ends.flatMap((p) => joinedSegs(doc, p, e.id)) : [])], pts: ends };
    };
    return (
      <div className="mb-2 flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          <GeoField label="Länge" value={L} onSet={(v) => setLA(v, sheetA)} hl={moving} preview={(v) => { const p = planLA(v, sheetA); return p && ghostOf(p); }} />
          <GeoField label="Winkel" value={sheetA} onSet={(v) => setLA(L, v)} hl={moving} preview={(v) => { const p = planLA(L, v); return p && ghostOf(p); }} />
          <GeoField label="X" value={Math.abs(dx0)} onSet={(v) => setXY(v, null)} hl={moving} preview={(v) => { const p = planXY(v, null); return p && ghostOf(p); }} />
          <GeoField label="Y" value={Math.abs(dy0)} onSet={(v) => setXY(null, v)} hl={moving} preview={(v) => { const p = planXY(null, v); return p && ghostOf(p); }} />
        </div>
        <div className="flex flex-col gap-1 text-[11px] font-medium text-muted">
          Fest bleibt
          <Chips value={fix} testid="line-fix" items={[["a", "Punkt A"], ["m", "Mitte"], ["b", "Punkt B"]]} onPick={setFix} />
        </div>
        <label className="flex items-center gap-2 text-xs text-muted">
          <input type="checkbox" data-testid="follow-connected" checked={follow} onChange={(ev) => setFollow(ev.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
          Angeschlossene Kanten mitziehen
        </label>
        <span className="text-[11px] leading-snug text-muted">Orange: wandert beim Ändern. Grün gestrichelt: so wird es. Winkel: waagrecht 0°, senkrecht 90°.</span>
      </div>
    );
  }
  if (e.t === "circle" || e.t === "arc") {
    const nb = e.t === "arc" ? filletNeighbours(useDraw.getState().doc, e) : null;
    const hl = (): Hl => ({ segs: nb ? nb.map((l) => [l.a, l.b] as [P, P]) : [], circles: [{ c: e.c, r: e.r }] });
    const setR = (v: number) => {
      if (v <= 0) return;
      if (e.t === "arc" && nb) {
        const res = refillet(useDraw.getState().doc, e, v);
        if (typeof res === "string") return flash(res);
        if (res) return update(res);
      }
      update([{ ...e, r: v }]);
    };
    return (
      <div className="mb-2 grid grid-cols-2 gap-2">
        <GeoField label="Radius" value={e.r} onSet={setR} hl={hl} preview={(v) => (v > 0 ? { segs: [], circles: [{ c: e.c, r: v }] } : null)} />
        {e.t === "circle" && <GeoField label="Ø" value={e.r * 2} onSet={(v) => v > 0 && update([{ ...e, r: v / 2 }])} hl={hl} preview={(v) => (v > 0 ? { segs: [], circles: [{ c: e.c, r: v / 2 }] } : null)} />}
      </div>
    );
  }
  if (e.t === "poly") {
    const pts = e.pts;
    const ri = e.closed ? rectInfo(pts) : null;
    if (ri) {
      // Breite: Seite 1–2 wandert, Höhe: Seite 2–3 wandert
      const u = norm(sub(pts[1]!, pts[0]!));
      const v = norm(sub(pts[2]!, pts[1]!));
      const planW = (w: number): Ent[] | null => {
        if (w <= 0) return null;
        const d = mul(u, w - ri.w);
        return [{ ...e, pts: pts.map((p, i) => (i === 1 || i === 2 ? add(p, d) : p)) }];
      };
      const planH = (h: number): Ent[] | null => {
        if (h <= 0) return null;
        const d = mul(v, h - ri.h);
        return [{ ...e, pts: pts.map((p, i) => (i === 2 || i === 3 ? add(p, d) : p)) }];
      };
      return (
        <div className="mb-2 grid grid-cols-2 gap-2">
          <GeoField label="Breite" value={ri.w} onSet={(w) => { const pl = planW(w); if (pl) update(pl); }} hl={() => ({ segs: [[pts[1]!, pts[2]!]], pts: [pts[1]!, pts[2]!] })} preview={(w) => { const pl = planW(w); return pl && ghostOf(pl); }} />
          <GeoField label="Höhe" value={ri.h} onSet={(h) => { const pl = planH(h); if (pl) update(pl); }} hl={() => ({ segs: [[pts[2]!, pts[3]!]], pts: [pts[2]!, pts[3]!] })} preview={(h) => { const pl = planH(h); return pl && ghostOf(pl); }} />
        </div>
      );
    }
    const n = pts.length;
    const segs: [number, number][] = [];
    for (let i = 0; i + 1 < n; i++) segs.push([i, i + 1]);
    if (e.closed && n > 2) segs.push([n - 1, 0]);
    if (segs.length > 12) return null;
    return (
      <div className="mb-1.5 grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto">
        {segs.map(([i, j], k) => {
          const L = Math.hypot(pts[j]![0] - pts[i]![0], pts[j]![1] - pts[i]![1]);
          const plan = (l: number): Ent[] | null => {
            if (l <= 0 || L < 1e-9) return null;
            const d = mul(norm(sub(pts[j]!, pts[i]!)), l - L);
            // Endpunkt der Seite und alle folgenden Punkte wandern mit
            return [{ ...e, pts: pts.map((p, x) => (j === 0 ? x === 0 : x >= j) ? add(p, d) : p) }];
          };
          return <GeoField key={k} label={`${pointName(i)}–${pointName(j)}`} value={L} onSet={(l) => { const pl = plan(l); if (pl) update(pl); }} hl={() => ({ segs: [[pts[i]!, pts[j]!]], pts: [pts[j]!] })} preview={(l) => { const pl = plan(l); return pl && ghostOf(pl); }} />;
        })}
      </div>
    );
  }
  return null;
}

/** Maß ändert das Teil */
function DimDrive({ e }: { e: Extract<Ent, { t: "dim" }> }) {
  // „Oben/Rechts“ ist immer die Grenze, die auf dem Blatt oben bzw. rechts liegt, egal in welcher Richtung gezeichnet wurde
  const vert = e.k === "v" || (e.k === "al" && Math.abs(e.b[1] - e.a[1]) > Math.abs(e.b[0] - e.a[0]));
  const ax = vert ? 1 : 0;
  const hiKey: "a" | "b" = e.b[ax] >= e.a[ax] ? "b" : "a";
  const loKey: "a" | "b" = hiKey === "b" ? "a" : "b";
  const [side, setSide] = useState<"a" | "b">(hiKey);
  if (e.k === "ang") return null;
  const st = useDraw.getState;
  const scale = () => st().doc.sheet.scale[0] / st().doc.sheet.scale[1];
  const val = dimValue(e);
  const plan = () => {
    const r = dimDrive(st().doc, e, null, side, scale());
    return r ? { segs: r.segs, pts: r.pts, circles: r.circles } : null;
  };
  const apply = (v: number) => {
    const r = dimDrive(st().doc, e, v, side, scale());
    if (!r) return st().flash("Hier lässt sich das Maß nicht übertragen.");
    st().update(r.ents);
  };
  return (
    <div className="mb-1.5 flex flex-col gap-1.5 rounded-lg bg-surface2 p-2" data-testid="dim-drive">
      <span className="text-xs font-medium text-text">Maß ändert das Teil</span>
      <div className="flex flex-wrap items-center gap-2">
        <GeoField label="Maß" value={val} onSet={apply} hl={plan} />
        {e.k !== "d" && e.k !== "r" && (
          <Chips value={side} testid="dim-side" items={[[hiKey, vert ? "Oben wandert" : "Rechts wandert"], [loKey, vert ? "Unten wandert" : "Links wandert"]]} onPick={setSide} />
        )}
      </div>
      <span className="text-[11px] text-muted">Beim Tippen leuchtet auf, welche Kanten sich bewegen.</span>
    </div>
  );
}

/** Maßstäbe auf dem Blatt: jede Zeichnung hat ihren eigenen, Antippen wechselt, „+“ legt eine weitere an */
function ScaleChips() {
  const sheets = useDraw((s) => s.sheets);
  const active = useDraw((s) => s.active);
  const scale = useDraw((s) => s.doc.sheet?.scale);
  const hasSel = useDraw((s) => s.sel.length > 0);
  const moveDraw = useDraw((s) => s.moveDraw);
  const showAll = useDraw((s) => s.showAll);
  const hasEnts = useDraw((s) => s.doc.ents?.length > 0);
  const st = useDraw.getState;
  const [menu, setMenu] = useState<{ kind: "chip" | "add"; x: number; y: number } | null>(null);
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => !(e.target as HTMLElement).closest?.("[data-scale-menu]") && setMenu(null);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [menu]);
  useEffect(() => {
    if (!menu) setAsk(false);
  }, [menu]);
  const cur = sheets[active];
  if (!cur || !scale) return null;
  const rid = rootOf(cur);
  const grp = sheets.map((x, i) => ({ x, i })).filter(({ x }) => rootOf(x) === rid);
  const scaleOf = (i: number): [number, number] => (i === active ? scale : sheets[i]!.sheet.scale);
  const item = "flex w-full rounded-md px-2.5 py-2 text-left text-sm hover:bg-surface2 disabled:opacity-40 [@media(pointer:coarse)]:py-3 text-text";
  const pos = menu ? { left: Math.min(menu.x, window.innerWidth - 210), bottom: window.innerHeight - menu.y + 6, maxHeight: Math.max(160, menu.y - 14) } : {};
  return (
    <div className="flex shrink-0 items-center gap-0.5" data-testid="scale-chips">
      {grp.map(({ x, i }) => (
        <button
          key={x.id}
          type="button"
          data-testid="scale-chip"
          aria-label={`Zeichnung im Maßstab ${fmtScale(scaleOf(i))}`}
          aria-current={i === active}
          className={"h-7 shrink-0 rounded-md px-2 font-sans text-xs font-medium [@media(pointer:coarse)]:h-9 " + (i === active ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface2 hover:text-text")}
          onClick={(e) => {
            if (i !== active) return st().switchSheet(i);
            const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
            setMenu(menu?.kind === "chip" ? null : { kind: "chip", x: r.left, y: r.top });
          }}
        >
          {fmtScale(scaleOf(i))}
        </button>
      ))}
      {grp.length > 1 && (
        <button
          type="button"
          data-testid="show-all"
          aria-label="Alle Zeichnungen gleich stark anzeigen"
          aria-pressed={showAll}
          title="Alle Zeichnungen gleich stark anzeigen"
          className={"inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:w-9 " + (showAll ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface2 hover:text-text")}
          onClick={() => st().setShowAll(!showAll)}
        >
          {showAll ? <Eye size={14} /> : <EyeOff size={14} />}
        </button>
      )}
      <button
        type="button"
        data-testid="add-scale"
        aria-label="Weiteren Maßstab auf diesem Blatt hinzufügen"
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface2 hover:text-text [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:w-9"
        onClick={(e) => {
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
          setMenu(menu?.kind === "add" ? null : { kind: "add", x: r.left, y: r.top });
        }}
      >
        <Scaling size={14} />
      </button>
      {menu &&
        createPortal(
          <div data-scale-menu role="menu" className="pop fixed z-[95] w-52 rounded-xl border border-line bg-surface p-1 shadow-[var(--shadow)]" style={pos}>
            {menu.kind === "add" ? (
              <>
                <p className="px-2.5 pb-1 pt-1.5 text-xs text-muted">Weitere Zeichnung auf diesem Blatt, mit eigenem Maßstab:</p>
                <div className="grid grid-cols-3 gap-1 p-1">
                  {SCALES.map((sc) => (
                    <button
                      key={fmtScale(sc)}
                      type="button"
                      role="menuitem"
                      data-testid="add-scale-opt"
                      className="rounded-md border border-line px-1 py-2 text-center text-sm text-text hover:bg-surface2"
                      onClick={() => {
                        setMenu(null);
                        st().addDrawing(sc);
                      }}
                    >
                      {fmtScale(sc)}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <button type="button" role="menuitem" className={item} data-testid="move-draw" onClick={() => { setMenu(null); st().set({ moveDraw: !moveDraw, tool: "select", sel: [] }); }}>
                  {moveDraw ? "Verschieben beenden" : "Zeichnung verschieben"}
                </button>
                <button type="button" role="menuitem" className={item} onClick={() => { setMenu(null); window.dispatchEvent(new Event("nodra-sheet-dialog")); }}>
                  Maßstab ändern
                </button>
                {grp
                  .filter(({ i }) => i !== active)
                  .map(({ x, i }) => (
                    <button key={x.id} type="button" role="menuitem" disabled={!hasSel} className={item} data-testid="sel-to-drawing" onClick={() => { setMenu(null); st().moveSelToDrawing(i); }}>
                      Auswahl nach {fmtScale(scaleOf(i))}
                    </button>
                  ))}
                {grp.length > 1 &&
                  (ask ? (
                    <div className="flex items-center gap-1 p-1">
                      <button type="button" role="menuitem" className="flex-1 rounded-md bg-danger px-2 py-2 text-sm font-medium text-white" data-testid="del-drawing-yes" onClick={() => { setMenu(null); st().removeDrawing(active); }}>
                        Ja, entfernen
                      </button>
                      <button type="button" role="menuitem" className="flex-1 rounded-md border border-line px-2 py-2 text-sm text-text hover:bg-surface2" onClick={() => setAsk(false)}>
                        Abbrechen
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      className={item + " !text-danger"}
                      data-testid="del-drawing"
                      onClick={() => {
                        if (hasEnts) setAsk(true);
                        else {
                          setMenu(null);
                          st().removeDrawing(active);
                        }
                      }}
                    >
                      Diese Zeichnung entfernen
                    </button>
                  ))}
              </>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}

function SheetTabs({ viewOnly }: { viewOnly?: boolean }) {
  const sheets = useDraw((s) => s.sheets);
  const active = useDraw((s) => s.active);
  const st = useDraw.getState;
  const [menu, setMenu] = useState<{ i: number; x: number; y: number } | null>(null);
  const pdfInput = useRef<HTMLInputElement>(null);
  const [lapse, setLapse] = useState(false);
  const takePdf = async (f: File | undefined) => {
    if (!f) return;
    try {
      const r = await busy("PDF wird eingelesen …", async () => {
        const { importPdf } = await import("@/lib/draw/pdfImport");
        return importPdf(new Uint8Array(await f.arrayBuffer()), f.name);
      });
      st().addSheets(r.book.sheets);
      st().flash(r.mode === "nodra" ? `${r.book.sheets.length} ${r.book.sheets.length === 1 ? "Blatt" : "Blätter"} aus dem PDF eingefügt.` : "PDF als Linien eingefügt, weiterzeichnen geht wie gewohnt.", 3500, true);
    } catch (e) {
      st().flash(e instanceof Error ? e.message : "Das PDF ließ sich nicht lesen.", 5000);
    }
  };
  const [rename, setRename] = useState<number | null>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => !(e.target as HTMLElement).closest?.("[data-sheet-menu]") && setMenu(null);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [menu]);
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto scroll-thin">
      {sheets.map((x, i) =>
        x.host ? null : rename === i ? (
          <input
            key={x.id}
            autoFocus
            aria-label="Blattname"
            defaultValue={x.name}
            className="h-7 w-28 rounded-md border border-accent bg-surface px-2 font-sans text-xs text-text outline-none"
            onBlur={(e) => {
              st().renameSheet(i, e.target.value);
              setRename(null);
            }}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              if (e.key === "Escape") setRename(null);
            }}
          />
        ) : (
          <button
            key={x.id}
            type="button"
            data-sheet={i}
            aria-current={rootOf(sheets[active]!) === x.id}
            className={"h-7 shrink-0 rounded-md px-2.5 font-sans text-xs font-medium [@media(pointer:coarse)]:h-9 " + (rootOf(sheets[active]!) === x.id ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface2 hover:text-text")}
            onClick={(e) => {
              if (viewOnly) {
                if (rootOf(sheets[active]!) !== x.id) st().switchSheet(i);
              } else if (rootOf(sheets[active]!) === x.id) {
                const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                setMenu(menu ? null : { i, x: r.left, y: r.top });
              } else st().switchSheet(i);
            }}
            onDoubleClick={() => !viewOnly && setRename(i)}
          >
            {x.name}
          </button>
        ),
      )}
      {lapse && <Timelapse doc={st().doc} onClose={() => setLapse(false)} />}
      <input ref={pdfInput} type="file" accept=".pdf,application/pdf" hidden data-testid="sheet-pdf-input" onChange={(e) => void takePdf(e.target.files?.[0]).then(() => (e.target.value = ""))} />
      {!viewOnly && <button type="button" aria-label="Neues Blatt" data-testid="add-sheet" className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface2 hover:text-text [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:w-9" onClick={() => st().addSheet()}>
        <Plus size={15} />
      </button>}
      {menu &&
        createPortal(
          <div data-sheet-menu role="menu" className="pop fixed z-[95] w-48 rounded-xl border border-line bg-surface p-1 shadow-[var(--shadow)]" style={{ left: Math.min(menu.x, window.innerWidth - 200), bottom: window.innerHeight - menu.y + 6, maxHeight: Math.max(160, menu.y - 14) }}>
            {(
              [
                ["Umbenennen", () => setRename(menu.i)],
                ["Duplizieren", () => st().addSheet(true)],
                ["Zeitraffer abspielen", () => setLapse(true)],
                ["PDF als Blatt einfügen …", () => pdfInput.current?.click()],
                ["Nach links", () => st().moveSheet(menu.i, -1)],
                ["Nach rechts", () => st().moveSheet(menu.i, 1)],
                ["Löschen", () => sheets.filter((y) => !y.host).length > 1 && st().delSheet(menu.i)],
              ] as [string, () => void][]
            ).map(([l, fn]) => (
              <button
                key={l}
                type="button"
                role="menuitem"
                disabled={l === "Löschen" && sheets.filter((y) => !y.host).length < 2}
                className={"flex w-full rounded-md px-2.5 py-2 text-left text-sm hover:bg-surface2 disabled:opacity-40 [@media(pointer:coarse)]:py-3 " + (l === "Löschen" ? "text-danger" : "text-text")}
                onClick={() => {
                  setMenu(null);
                  fn();
                }}
              >
                {l}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}

function StatusBar({ viewOnly }: { viewOnly?: boolean }) {
  const cursor = useDraw((s) => s.cursor);
  const z = useDraw((s) => s.view.z);
  const field = useDraw((s) => s.field);
  const setField = useDraw((s) => s.setField);
  const notice = useDraw((s) => s.notice);
  const info = useDraw((s) => s.noticeInfo);
  const f = (n: number) => fmtNum(n, 1);
  return (
    <div className="box-content flex h-8 shrink-0 items-center gap-2 border-t border-line bg-surface px-2 pb-[var(--sab)] font-mono text-[11px] text-muted [@media(pointer:coarse)]:h-9">
      <SheetTabs viewOnly={viewOnly} />
      {!viewOnly && <ScaleChips />}
      {notice && (
        <span role="status" data-testid="draw-notice" className={"max-w-[45%] truncate font-sans font-medium " + (info ? "text-accent" : "text-danger")}>
          {notice}
        </span>
      )}
      <span data-testid="coords" className="hidden shrink-0 sm:inline">{cursor ? `X ${f(cursor[0])} · Y ${f(cursor[1])}` : ""}</span>
      <span className="hidden shrink-0 md:inline">{Math.round((z / 3.7795) * 100)} %</span>
      {!viewOnly && (
        <>
          <button type="button" aria-label="Alle Blätter auf einem Feld" aria-pressed={field} data-testid="field-toggle" title="Alle Blätter und die Aufgabe nebeneinander auf einem Feld" className={"inline-flex h-7 shrink-0 items-center gap-1 rounded px-1.5 font-sans hover:bg-surface2 hover:text-text " + (field ? "text-accent" : "")} onClick={() => setField(!field)}>
            <LayoutGrid size={13} /> <span className="hidden sm:inline">Feld</span>
          </button>
          {field && (
            <button type="button" aria-label="Alle Blätter einpassen" data-testid="field-fit" className="inline-flex h-7 shrink-0 items-center gap-1 rounded px-1.5 font-sans hover:bg-surface2 hover:text-text" onClick={() => window.dispatchEvent(new Event("nodra-draw-fit-field"))}>
              <Maximize size={13} /> <span className="hidden md:inline">Alle</span>
            </button>
          )}
        </>
      )}
      <button type="button" aria-label="Blatt einpassen" className="inline-flex h-7 shrink-0 items-center gap-1 rounded px-1.5 font-sans hover:bg-surface2 hover:text-text" onClick={() => window.dispatchEvent(new Event("nodra-draw-fit"))}>
        <Maximize size={13} /> <span className="hidden sm:inline">Einpassen</span>
      </button>
    </div>
  );
}

/** Stückliste bearbeiten: im Fenster oder als Reiter (inline) */
type RowsCtl = [string[][], (r: string[][]) => void];
const initialBomRows = (): string[][] => {
  const e = useDraw.getState().doc.ents.find((x) => x.t === "bom") as BomEnt | undefined;
  return e?.rows.map((r) => [...r]) ?? [["1", "", "", "", ""], ["2", "", "", "", ""], ["3", "", "", "", ""]];
};

function BomEditor({ onClose, inline, ctl, viewOnly }: { onClose: () => void; inline?: boolean; ctl?: RowsCtl; viewOnly?: boolean }) {
  const doc = useDraw((s) => s.doc);
  const change = useDraw((s) => s.change);
  const update = useDraw((s) => s.update);
  const existing = doc.ents.find((e) => e.t === "bom") as BomEnt | undefined;
  const own = useState<string[][]>(initialBomRows);
  const [rows, setRows] = ctl ?? own;
  const setCell = (r: number, c: number, v: string) => setRows(rows.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row)));
  const fill = () => {
    // Positionen aller Blätter, Werkstoff und Maße aus der verknüpften Schraffur
    const info = new Map<number, { mat?: string; size?: string }>();
    for (const sh of useDraw.getState().book().sheets) {
      for (const e of sh.ents) {
        if (e.t !== "pos") continue;
        const cur = info.get(e.n) ?? {};
        const h = e.hid ? sh.ents.find((x) => x.id === e.hid) : undefined;
        if (h?.t === "hatch" && h.mat && !cur.mat) {
          const m = h.mat;
          const f = panelFrame(h.loops);
          const c = coatLabel(m.coat);
          cur.mat = mainLabel(m) + (c ? ", " + c : "");
          if (f) {
            const r = (x: number) => fmtNum(x, 1);
            cur.size = m.kind === "vollholz" ? `– × ${r(f.len)} × ${r(f.thick)}` : `${r(f.len)} × – × ${r(m.thick ?? f.thick)}`;
          }
        }
        info.set(e.n, cur);
      }
    }
    // Verbindungsmittel zusammenzählen (gleiche Angabe = eine Zeile)
    const fasts = new Map<string, { n: number; mat: string }>();
    for (const sh of useDraw.getState().book().sheets)
      for (const e of sh.ents) {
        if (e.t !== "fast") continue;
        const k = fastLabel({ ...e, n: 1, sp: undefined, view: "achse" });
        const cur = fasts.get(k) ?? { n: 0, mat: e.mat ?? e.art ?? "" };
        cur.n += Math.max(1, e.n ?? 1);
        fasts.set(k, cur);
      }
    // Teile ohne Positionsnummer: Werkstoff-Schraffuren, die keine Position hat, nach Werkstoff und Maß zusammenzählen
    const loose = new Map<string, { n: number; mat: string; size: string }>();
    for (const sh of useDraw.getState().book().sheets) {
      const numbered = new Set(sh.ents.flatMap((e) => (e.t === "pos" && e.hid ? [e.hid] : [])));
      for (const e of sh.ents) {
        if (e.t !== "hatch" || !e.mat || numbered.has(e.id)) continue;
        const m = e.mat;
        const f = panelFrame(e.loops);
        const c = coatLabel(m.coat);
        const mat = mainLabel(m) + (c ? ", " + c : "");
        const r = (x: number) => fmtNum(x, 1);
        const size = f ? (m.kind === "vollholz" ? `– × ${r(f.len)} × ${r(f.thick)}` : `${r(f.len)} × – × ${r(m.thick ?? f.thick)}`) : "";
        const k = mat + "|" + size;
        const cur = loose.get(k) ?? { n: 0, mat, size };
        cur.n += 1;
        loose.set(k, cur);
      }
    }
    if (!info.size && !fasts.size && !loose.size) return useDraw.getState().flash("Noch keine Teile gefunden. Werkstoff-Schraffur anlegen oder Positionsnummern setzen (Werkzeug „Position“ unter Werkstoff).");
    const byPos = new Map(rows.map((r) => [r[0]!.trim(), r]));
    const next = [...info.keys()].sort((a, b) => a - b).map((n) => {
      const old = byPos.get(String(n));
      const i = info.get(n)!;
      return [String(n), old?.[1] || "1", old?.[2] ?? "", i.mat ?? old?.[3] ?? "", i.size ?? old?.[4] ?? ""];
    });
    const fastNames = new Set(fasts.keys());
    const extra = rows.filter((r) => !info.has(Number(r[0])) && !fastNames.has(r[2] ?? "") && r.slice(1).some((x) => x.trim()));
    let pos = Math.max(0, ...next.map((r) => Number(r[0]) || 0), ...extra.map((r) => Number(r[0]) || 0));
    const have = new Set([...next, ...extra].map((r) => (r[3] ?? "") + "|" + (r[4] ?? "")));
    const lr = [...loose.values()].filter((v) => !have.has(v.mat + "|" + v.size)).map((v) => [String(++pos), String(v.n), "", v.mat, v.size]);
    const fr = [...fasts.entries()].map(([k, v]) => [String(++pos), String(v.n), k, v.mat, ""]);
    setRows([...next, ...extra, ...lr, ...fr]);
    if (lr.length) useDraw.getState().flash(`${lr.length} ${lr.length === 1 ? "Teil" : "Teile"} ohne Positionsnummer aus den Schraffuren gelesen. Mengen zählen gleiche Flächen, ein Teil in mehreren Ansichten zählt mehrfach. Bitte prüfen und benennen.`, 7000, true);
  };
  const csv = () => {
    const q = (x: string) => (/[;"\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x);
    const lines = [BOM_HEAD, ...rows.filter((r) => r.slice(1).some((x) => x.trim()))].map((r) => r.map(q).join(";"));
    download(new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }), `${safeName(doc.sheet.fields.title || "stueckliste")}-stueckliste.csv`);
  };
  const save = () => {
    const clean = rows.filter((r) => r.slice(1).some((x) => x.trim()));
    if (existing) {
      if (!clean.length) change([], [existing.id]);
      else update([{ ...existing, rows: clean }]);
    } else if (clean.length) {
      const xf = sheetXf(doc.sheet);
      const [W] = sheetSize(doc.sheet);
      const px = W - FRAME.other - BOM_COLS.reduce((a, b) => a + b, 0);
      const py = FRAME.other + (doc.sheet.titleBlock ? tbSize(doc.sheet).h : 0);
      change([{ id: eid(), t: "bom", p: [(px - xf.ox) / xf.s, (py - xf.oy) / xf.s], rows: clean }]);
    }
    onClose();
  };
  return (
    <>
      {!viewOnly && <p className="mb-2 text-xs text-muted">{inline ? "Die Liste wird aus den Positionsnummern und Verbindern der Zeichnung gelesen. " : ""}Auf dem Blatt steht sie über dem Schriftfeld und lässt sich wie jedes Objekt verschieben. Leere Zeilen werden weggelassen.</p>}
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
                    <input aria-label={`${BOM_HEAD[c]} Zeile ${r + 1}`} readOnly={viewOnly} className={inputCls + " w-full " + (c < 2 ? "min-w-12" : "min-w-24")} value={v} onChange={(e) => setCell(r, c, e.target.value)} />
                  </td>
                ))}
                {!viewOnly && <td className="p-0.5">
                  <button type="button" aria-label={`Zeile ${r + 1} entfernen`} className={ghost} onClick={() => setRows(rows.filter((_, i) => i !== r))}>
                    <X size={15} />
                  </button>
                </td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {!viewOnly && (
            <>
              <button type="button" className={chipCls(false)} onClick={() => setRows([...rows, [String(rows.length + 1), "", "", "", ""]])}>
                Zeile hinzufügen
              </button>
              <button type="button" data-testid="bom-fill" className={chipCls(true)} onClick={fill}>
                Aus Zeichnung füllen
              </button>
            </>
          )}
          <button type="button" data-testid="bom-csv" className={chipCls(false)} onClick={csv}>
            CSV
          </button>
        </div>
        {!viewOnly && <div className="flex gap-2">
          {existing && (
            <button type="button" className={ghost + " border border-line px-3 !text-danger"} onClick={() => { change([], [existing.id]); onClose(); }}>
              Entfernen
            </button>
          )}
          <button type="button" className="inline-flex h-9 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-contrast [@media(pointer:coarse)]:h-11" onClick={save}>
            {inline ? (existing ? "Auf dem Blatt aktualisieren" : "Auf das Blatt legen") : "Übernehmen"}
          </button>
        </div>}
      </div>
    </>
  );
}

function BomDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Stückliste" onClose={onClose}>
      <BomEditor onClose={onClose} />
    </Modal>
  );
}

/** Reiter „Liste“: Stückliste, Zuschnitt, Material, Kanten und Plattenaufteilung neben der Zeichnung */
type ListView = "liste" | "zuschnitt" | "material" | "kanten" | "platten" | "pruefen";
function BomPanel({ viewOnly }: { viewOnly?: boolean }) {
  const ctl = useState<string[][]>(initialBomRows);
  const [view, setView] = useState<ListView>("liste");
  const book = useDraw((s) => s.book)();
  const ctx = useCtx(ctl[0], book);
  const title = useDraw((s) => s.doc.sheet.fields.title) || "Zeichnung";
  const nFind = useFindings().length;
  const tabs: [ListView, string][] = [["liste", "Stückliste"], ["zuschnitt", "Zuschnitt"], ["material", "Material"], ["kanten", "Kanten"], ["platten", "Platten"], ["pruefen", nFind ? `Prüfen (${nFind})` : "Prüfen"]];
  const all = () => listSections(ctx, ["liste", "zuschnitt", "material", "kanten", "platten"]);
  return (
    <aside data-testid="bom-panel" aria-label="Listen zur Zeichnung" className={"scroll-thin overflow-y-auto bg-surface p-3 " + (viewOnly ? "absolute inset-0 z-20" : "w-[min(620px,62vw)] shrink-0 border-l border-line")}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="Ansicht der Liste" className="inline-flex flex-wrap rounded-full border border-line p-0.5 text-xs font-medium">
          {tabs.map(([k, t]) => (
            <button key={k} type="button" role="tab" aria-selected={view === k} data-view={k} onClick={() => setView(k)} className={"rounded-full px-3 py-1.5 transition-colors " + (view === k ? "bg-accent text-accent-contrast" : "text-muted hover:text-text")}>
              {t}
            </button>
          ))}
        </div>
        <PdfButton title={title} secs={all} name={`${safeName(title)}-listen.pdf`} />
      </div>
      {view === "liste" && <BomEditor inline onClose={() => {}} ctl={ctl} viewOnly={viewOnly} />}
      {view === "zuschnitt" && <CutList ctx={ctx} pdf={() => listSections(ctx, ["zuschnitt"])} />}
      {view === "material" && <MaterialView ctx={ctx} setDb={ctx.setDb} pdf={() => listSections(ctx, ["material"])} />}
      {view === "kanten" && <EdgesView ctx={ctx} pdf={() => listSections(ctx, ["kanten"])} />}
      {view === "platten" && <PlatesView ctx={ctx} setOpts={ctx.setOpts} pdf={() => listSections(ctx, ["platten"])} />}
      {view === "pruefen" && <CheckView />}
    </aside>
  );
}

/** Zuschnittliste: aus der Stückliste (Maße) und den verknüpften Schraffuren (Faser, Kanten), nach Werkstoff sortiert. Nur lesend. */
function CutList({ ctx, pdf }: { ctx: ListCtx; pdf: () => PdfSection[] }) {
  const { cuts, open } = ctx;
  const f = (x: number) => (Number.isNaN(x) ? "–" : fmtNum(x, 1));
  const area = new Map<string, number>();
  for (const c of cuts) if (!Number.isNaN(c.l) && !Number.isNaN(c.b)) area.set(c.mat, (area.get(c.mat) ?? 0) + (c.n * c.l * c.b) / 1e6);
  const csv = () => {
    const q = (x: string) => (/[;"\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x);
    const head = ["Pos.", "Menge", "Benennung", "Werkstoff", "Länge", "Breite", "Dicke", "Faser", "Kanten"];
    const lines = [head, ...cuts.map((c) => [c.pos, String(c.n), c.name, c.mat, f(c.l), f(c.b), f(c.d), faserText(c.faser), c.kante])].map((r) => r.map(q).join(";"));
    download(new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }), `${safeName(useDraw.getState().doc.sheet.fields.title || "zuschnitt")}-zuschnitt.csv`);
  };
  return (
    <div data-testid="cut-list">
      <h3 className="mb-1 text-sm font-semibold">Zuschnittliste</h3>
      <p className="mb-2 text-xs text-muted">Aus den Maßen der Stückliste, mit Faser und Kanten aus der verknüpften Schraffur (über die Positionsnummer). Sie ändert nichts an der Zeichnung.</p>
      {cuts.length === 0 ? (
        <p className="rounded-lg border border-line px-3 py-4 text-sm text-muted">Noch keine Teile mit Maßen. In der Stückliste „Aus Zeichnung füllen“ oder Maße eintragen.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse text-sm">
            <thead>
              <tr className="text-left text-xs font-medium text-muted">
                {["Pos.", "Menge", "Benennung", "Werkstoff", "Länge", "Breite", "Dicke", "Faser", "Kanten"].map((h) => (
                  <th key={h} className="px-1.5 pb-1">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cuts.map((c, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="px-1.5 py-1.5 font-mono text-xs">{c.pos}</td>
                  <td className="px-1.5 py-1.5">{c.n}</td>
                  <td className="px-1.5 py-1.5">{c.name}</td>
                  <td className="px-1.5 py-1.5">{c.mat}</td>
                  <td className="px-1.5 py-1.5 text-right font-mono text-xs">{f(c.l)}</td>
                  <td className="px-1.5 py-1.5 text-right font-mono text-xs">{f(c.b)}</td>
                  <td className="px-1.5 py-1.5 text-right font-mono text-xs">{f(c.d)}</td>
                  <td className="px-1.5 py-1.5 text-xs">{faserText(c.faser)}</td>
                  <td className="px-1.5 py-1.5 text-xs">{c.kante}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {area.size > 0 && (
        <div data-testid="cut-area" className="mt-3 rounded-lg border border-line px-3 py-2 text-xs text-muted">
          <p className="mb-1 font-medium text-text">Fläche je Werkstoff</p>
          {[...area.entries()].map(([m, a]) => (
            <p key={m} className="flex justify-between gap-3">
              <span>{m || "ohne Werkstoff"}</span>
              <span className="font-mono">{fmtNum(a, 2)} m²</span>
            </p>
          ))}
        </div>
      )}
      {open.length > 0 && <p className="mt-2 text-xs text-muted">{open.length} {open.length === 1 ? "Zeile" : "Zeilen"} ohne Maße (zum Beispiel Verbindungsmittel) {open.length === 1 ? "steht" : "stehen"} nicht in der Zuschnittliste.</p>}
      <div className="mt-3 flex gap-2">
        <button type="button" data-testid="cut-csv" className={chipCls(false)} onClick={csv} disabled={!cuts.length}>
          CSV
        </button>
        <PdfButton title="Zuschnittliste" secs={pdf} name="zuschnittliste.pdf" disabled={!cuts.length} />
      </div>
    </div>
  );
}

function HelpDialog({ onClose, onTour }: { onClose: () => void; onTour: () => void }) {
  const row = (k: string, v: string) => (
    <div className="flex gap-3 py-1 text-sm">
      <span className="w-40 shrink-0 font-medium text-text">{k}</span>
      <span className="text-muted">{v}</span>
    </div>
  );
  return (
    <Modal title="Kurzanleitung Zeichnen" onClose={onClose}>
      <button type="button" data-testid="tour-start" onClick={onTour} className="mb-3 flex w-full items-center gap-3 rounded-lg border border-accent/40 bg-accent-soft px-3 py-2.5 text-left hover:border-accent">
        <Sparkles size={18} className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-accent">Einführung starten</span>
          <span className="block text-xs text-muted">13 kurze Schritte durch Blatt, Fang, Werkstoff, Verbinder, Bemaßen und Layer</span>
        </span>
      </button>
      <div className="divide-y divide-line">
        <div className="pb-2">
          {row("Werkzeuge", "Oben die Gruppen (Zeichnen, Bemaßen, Ändern …). Antippen zeigt darunter deren Werkzeuge, nochmal antippen blendet die Leiste aus.")}
          {row("Blatt", "Der Knopf mit Format und Maßstab öffnet Format, Schriftfeld sowie Größen und Abstände (Schrifthöhe, Pfeile, Maßlinienabstände). Gezeichnet wird immer in echten Millimetern.")}
          {row("Mehrere Blätter", "Unten die Blatt-Reiter. + legt ein neues an, das aktive Blatt antippen: umbenennen, duplizieren, verschieben, löschen. PDF-Export nimmt alle Blätter.")}
          {row("Vollbild", "Pfeile oben rechts: nur Zeichnung und Werkzeuge.")}
        </div>
        <div className="py-2">
          {row("Punkte setzen", "Tippen oder klicken. Am Finger zeigt eine Lupe die Stelle, gesetzt wird beim Loslassen.")}
          {row("Genaue Maße", "Nach dem ersten Punkt Länge, Winkel, Breite oder Radius unten eintippen und Enter.")}
          {row("Fang", "Grüne Marken an Endpunkt, Mitte, Schnittpunkt. Kurz auf einem Punkt verweilen merkt ihn sich (grünes Kreuz), dann erscheinen gestrichelte Hinweislinien, sobald du auf gleicher Höhe, in Flucht oder im Winkel bist. Einrasten nur direkt auf der Linie.")}
          {row("Spurpunkte", "Standard höchstens 3, der älteste fällt dann weg. Nochmal auf einem Kreuz verweilen entfernt es. Alle weg: Esc, Werkzeug wechseln oder „Spuren“ oben links antippen. Anzahl und Verweilzeit unter Fang.")}
          {row("Fang aus", "Magnet oben (F3) schaltet alles ab, Alt gedrückt halten setzt frei. Fangradius und Winkelschritt unter „Fang“.")}
        </div>
        <div className="py-2">
          {row("Ansichten", "Projektionslinien und Hinweislinien richten Draufsicht und Seitenansicht an der Vorderansicht aus.")}
          {row("Schnitt", "Schnittverlauf setzen, dann „Werkstoff“ (W) und in die Schnittfläche tippen: Vollholz, Plattenwerkstoff oder Glas/Metall/Dämmstoff wählen. Schraffur nach DIN 919 und Kurzzeichen (z. B. „P2 19“) entstehen automatisch, Dicke wird erkannt.")}
          {row("Furnier, Kanten", "Im Werkstoff-Fenster Oberfläche (Furnier, HPL, Melamin) und Kante (Anleimer, ABS …) wählen. Furnier erscheint als Linie 1 mm unter der Oberfläche mit Hinweis.")}
          {row("Benennen", "„Benennen“ (B) und in eine Ansicht tippen: „Schnitt A–A“, „Vorderansicht“ usw. kommt mittig darunter.")}
          {row("Verbinder", "„Verbinder“ (V): Dübel, Schrauben, Nägel, Flachdübel, Domino, Topfband. Punkt an der Oberfläche, dann Richtung ins Material.")}
          {row("Furnierrichtung", "Doppelpfeil in der Ansicht (U), Sichtseite als Volllinie, Rückseite als Strichlinie.")}
          {row("Position, Stückliste", "„Position“ (N) ins Teil tippen, dann Stelle der Nummer. Im Reiter „Liste“ übernimmt „Aus Zeichnung füllen“ Werkstoff und Maße; Teile ohne Nummer werden aus den Werkstoff-Schraffuren gelesen.")}
          {row("Hinweise verschieben", "Schraffur oder Verbinder antippen, die runden Griffe an den Hinweisen ziehen.")}
          {row("Verbinder", "Eigener Reiter: Dübel (DIN 68150), Holzschrauben (DIN 7997, 7996, 7995, 97, 96, 95, 571), Spanplattenschrauben, Drahtstifte (DIN 1151, 1152), Flachdübel, Domino, Topfband, Exzenter, Konfirmat, Muffe, Bodenträger. „Maße, Norm“ stellt alles ein, „Achse“ / „Bohrbild“ wechselt die Darstellung.")}
          {row("Oberfläche", "Werkstoff → Oberfläche: Punkt auf der Kante, dann die Seite. Zeichen nach DIN EN ISO 1302 mit Text wie „geschliffen“.")}
          {row("Schriftfeld", "Direkt ins Feld tippen und schreiben. Maßstab öffnet die Blatt-Einstellungen.")}
          {row("Zahlen ändern", "Beim Tippen in Länge, Breite, Höhe, Maß usw. leuchtet orange auf, was sich ändert. Ein Maß antippen und neuen Wert eingeben verschiebt die Kanten.")}
          {row("Bemaßen", "Zwei Punkte, dann die Lage. Rastet beim eingestellten Abstand ein (Standard 10 mm, dann 8 mm).")}
          {row("Schneller bemaßen", "„Teil bemaßen“ (Q): in ein Teil tippen, Länge und Breite kommen automatisch. „Maßkette“ (Z): Punkte nacheinander, „Fertig“, dann Lage der Maßlinie, mit Gesamtmaß. Neue Maße rücken in die nächste freie Reihe.")}
          {row("Maße ordnen", "Legt Längenmaße nach DIN 406 außen an die Ansicht: erste Maßlinie im Abstand „Erste Maßlinie“, jede weitere „Weitere Maßlinien“ weiter außen, kürzere innen, Ketten in einer Reihe. Mit Auswahl nur deren Seite. Maße in der Ansicht bleiben, wo sie sind.")}
          {row("Einzelheit", "Teil auswählen, kopieren, „Skalieren“ mit Faktor 2 oder 5. Maße zeigen weiter das echte Maß.")}
        </div>
        <div className="py-2">
          {row("Verschieben, Zoomen", "Zwei Finger oder Mausrad. Mittlere Maustaste oder Leertaste + Ziehen verschiebt.")}
          {row("Auswählen", "Antippen oder ziehen. Unter Auswahl wählst du Rahmen oder Lasso (frei umkreisen) und ob „berührt“ reicht, alles „ganz drin“ sein muss oder die Richtung entscheidet (von rechts berührt, von links ganz drin). Griffe an den Punkten verändern die Form.")}
          {row("Linien", "Linien in einer Flucht, die sich berühren, werden eine Linie. Endet eine Linie mitten auf einer anderen gleicher Art, wird diese dort geteilt. Löschst du eine Rundung oder Fase, laufen die Kanten wieder bis zur Ecke. Alles abschaltbar unter Fang → Verhalten.")}
          {row("Drucken", "Export → PDF, dann mit 100 % bzw. „Tatsächliche Größe“ drucken.")}
          {row("DIN-Übersicht", "Knopf „DIN“ oben: alle Linienarten, Maße, Schraffuren, Werkstoffe, Kanten, Verbinder und Symbole, so wie Nodra sie zeichnet, mit Normbezug. Rechts lassen sich die Werte fürs Blatt ändern.")}
        </div>
        <div className="pt-2">
          {row("Tasten", "L Linie · P Polylinie · R Rechteck · C Kreis · A Bogen · T Text · D Maß · M Verschieben · K Kopieren · G Skalieren · O Parallele · X Trimmen · E Löschen · H Schraffur · W Werkstoff · B Benennen · V Verbinder · N Position · U Furnierrichtung · Q Teil bemaßen · Z Maßkette · S Auswahl · F Einpassen · F3 Fang · F8 Ortho · Strg+C/X/V/A · Esc · Strg+Z")}
        </div>
      </div>
    </Modal>
  );
}

type Cat = "auswahl" | "zeichnen" | "bemassen" | "aendern" | "ansichten" | "werkstoff" | "verbinder" | "liste" | "fang" | "layer";
const CATS: [Cat, string, LucideIcon][] = [
  ["auswahl", "Auswahl", MousePointer2],
  ["zeichnen", "Zeichnen", PenTool],
  ["bemassen", "Bemaßen", RulerDimensionLine],
  ["aendern", "Ändern", Wrench],
  ["ansichten", "Ansichten", Slice],
  ["werkstoff", "Werkstoff", SwatchBook],
  ["verbinder", "Verbinder", Hammer],
  ["liste", "Liste", TableProperties],
  ["fang", "Fang", Magnet],
  ["layer", "Layer", Layers],
];
const CAT_FIRST: Partial<Record<Cat, ToolId>> = { auswahl: "select", zeichnen: "line", bemassen: "dim", aendern: "move", ansichten: "xline", werkstoff: "mat", verbinder: "fast" };
const TOOL_CAT: Partial<Record<ToolId, Cat>> = {
  erase: "auswahl", piece: "auswahl", gap: "aendern", groove: "aendern", glue: "werkstoff", hw: "verbinder", detail: "ansichten",
  line: "zeichnen", poly: "zeichnen", rect: "zeichnen", circle: "zeichnen", arc: "zeichnen", offset: "zeichnen", text: "zeichnen",
  dim: "bemassen", dimd: "bemassen", dimr: "bemassen", dima: "bemassen", leader: "bemassen", measure: "bemassen", dimpart: "bemassen", dimrow: "bemassen",
  move: "aendern", copy: "aendern", rotate: "aendern", mirror: "aendern", scale: "aendern", trim: "aendern", extend: "aendern", fillet: "aendern", chamfer: "aendern", array: "aendern",
  xline: "ansichten", cmark: "ansichten", sect: "ansichten", vlabel: "ansichten",
  mat: "werkstoff", hatch: "werkstoff", grain: "werkstoff", pos: "werkstoff", surf: "werkstoff",
  fast: "verbinder",
};

function CatTabs({ cat, setCat, open, setOpen, className, compact, vertical }: { cat: Cat; setCat: (c: Cat) => void; open: boolean; setOpen: (o: boolean) => void; className?: string; compact?: boolean; vertical?: boolean }) {
  return (
    <div role="tablist" aria-label="Werkzeuggruppen" aria-orientation={vertical ? "vertical" : "horizontal"} className={"scroll-thin items-center gap-0.5 " + (vertical ? "flex-col overflow-y-auto overflow-x-hidden " : "overflow-x-auto ") + (className ?? "")}>
      {CATS.map(([k, l, Icon]) => {
        const active = cat === k && open;
        return (
          <button
            key={k}
            type="button"
            role="tab"
            data-cat={k}
            title={l}
            aria-label={l}
            aria-selected={cat === k}
            className={
              (vertical ? "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[13px] font-medium transition-colors [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11 " : "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors [@media(pointer:coarse)]:h-9 ") +
              (active ? "bg-accent text-accent-contrast" : cat === k ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface2 hover:text-text")
            }
            onClick={() => {
              if (cat === k) setOpen(!open);
              else {
                setCat(k);
                setOpen(true);
                // neue Gruppe: gleich ihr erstes Werkzeug
                const first = CAT_FIRST[k];
                if (first && useDraw.getState().tool !== first) useDraw.getState().setTool(first);
              }
            }}
          >
            <Icon size={vertical ? 18 : 15} />
            {vertical ? null : compact ? <span className="hidden @[1500px]:inline">{l}</span> : l}
          </button>
        );
      })}
    </div>
  );
}

function FangStrip() {
  const snap = useDraw((s) => s.snap);
  const setSnap = useDraw((s) => s.setSnap);
  const grid = useDraw((s) => s.grid);
  const set = useDraw((s) => s.set);
  const off = !snap.on;
  return (
    <>
      <StripBtn icon={Magnet} label={snap.on ? "Fang an" : "Fang aus"} active={snap.on} testid="snap-master" onClick={() => setSnap({ on: !snap.on })} />
      <Sep />
      <div className={"flex items-center gap-0.5 " + (off ? "opacity-45" : "")}>
        <StripBtn icon={CornerDownRight} label="Ortho F8" active={snap.ortho} testid="snap-ortho" onClick={() => setSnap({ ortho: !snap.ortho })} />
        <StripBtn icon={Crosshair} label="Spur" active={snap.track} testid="snap-track" onClick={() => setSnap({ track: !snap.track })} />
        <StripBtn icon={TriangleRight} label="Winkel" active={snap.polar} testid="snap-polar" onClick={() => setSnap({ polar: !snap.polar })} />
        <div className="flex shrink-0 flex-col items-center gap-0.5 px-1">
          <Select aria-label="Winkelschritt" className="h-7 rounded-md border border-line bg-surface px-1 text-xs text-text [@media(pointer:coarse)]:h-8" value={snap.polarStep} onChange={(e) => setSnap({ polarStep: Number(e.target.value), polar: true })}>
            {[5, 15, 30, 45, 90].map((v) => (
              <option key={v} value={v}>
                {v}°
              </option>
            ))}
          </Select>
          <span className="text-[10px] leading-none text-muted">Schritt</span>
        </div>
        <Sep />
        <StripBtn icon={Grid3x3} label="Raster" active={snap.grid} testid="snap-grid" onClick={() => setSnap({ grid: !snap.grid })} />
        <div className="flex shrink-0 flex-col items-center gap-0.5 px-1">
          <Select aria-label="Rastermaß" className="h-7 rounded-md border border-line bg-surface px-1 text-xs text-text [@media(pointer:coarse)]:h-8" value={grid} onChange={(e) => set({ grid: Number(e.target.value) })}>
            <option value={0}>auto</option>
            {[1, 2, 5, 10, 20, 25, 50, 100].map((g) => (
              <option key={g} value={g}>
                {g} mm
              </option>
            ))}
          </Select>
          <span className="text-[10px] leading-none text-muted">Raster</span>
        </div>
        <Sep />
        <div className="flex shrink-0 flex-col items-center gap-0.5 px-1">
          <div className="flex rounded-md border border-line p-0.5" role="radiogroup" aria-label="Fangradius">
            {(
              [
                ["s", "klein"],
                ["m", "mittel"],
                ["l", "groß"],
              ] as const
            ).map(([k, l]) => (
              <button key={k} type="button" role="radio" aria-checked={snap.radius === k} data-radius={k} className={"h-6 rounded px-2 text-xs [@media(pointer:coarse)]:h-7 " + (snap.radius === k ? "bg-accent-soft text-accent" : "text-muted")} onClick={() => setSnap({ radius: k })}>
                {l}
              </button>
            ))}
          </div>
          <span className="text-[10px] leading-none text-muted">Fangradius</span>
        </div>
        <SnapMenu />
      </div>
    </>
  );
}

function LayerStrip() {
  const doc = useDraw((s) => s.doc);
  const commit = useDraw((s) => s.commit);
  return (
    <>
      {LAYERS.map((l) => {
        const st = doc.layers[l.id];
        return (
          <StripBtn
            key={l.id}
            icon={st.visible ? Eye : EyeOff}
            label={l.label}
            active={st.visible}
            testid={"layer-" + l.id}
            onClick={() => commit({ ...doc, layers: { ...doc.layers, [l.id]: { ...st, visible: !st.visible } } })}
          />
        );
      })}
      <Sep />
      <LayerMenu />
    </>
  );
}

const FAST_ICONS = Object.fromEntries(FAST_KINDS.map(([k]) => [k, fastIcon(k)])) as unknown as Record<FastKind, (p: { size?: number }) => ReactNode>;

/** Längenmaße nach DIN 406 in Reihen legen: alle, oder die Gruppen der gewählten Maße */
function arrangeDimsUi() {
  const st = useDraw.getState();
  const sel = new Set(st.sel.filter((id) => st.doc.ents.some((e) => e.id === id && e.t === "dim")));
  const upd = arrangeDims(st.doc, sel.size ? sel : undefined);
  const dup = duplicateDims(st.doc).length;
  const extra = dup ? ` ${dup === 1 ? "Ein Maß steht" : `${dup} Maße stehen`} doppelt, nach DIN jedes Maß nur einmal.` : "";
  if (upd.length) {
    st.update(upd);
    st.flash(`${upd.length} ${upd.length === 1 ? "Maß" : "Maße"} neu gereiht.${extra}`, dup ? 4500 : 2500, true);
  } else st.flash(`Die Maße stehen schon in Reihe.${extra}`, dup ? 4500 : 2500, true);
}

/** Alle Werkstoff- und Verbinder-Hinweise frei legen */
function arrangeLabels() {
  const st = useDraw.getState();
  const upd = autoPlaceAll(st.doc);
  if (upd.length) {
    st.update(upd);
    st.flash(`${upd.length} ${upd.length === 1 ? "Hinweis" : "Hinweise"} neu gelegt.`, 2500, true);
  } else st.flash("Keine Hinweise mit Hinweislinie auf diesem Blatt.", 2500, true);
}

const FAST_RULE: Record<FastKind, string> = {
  duebel: "Verdeckt: quer durch die Fuge in beide Teile. „An Fuge“ setzt ihn mittig, ins dünne Teil höchstens 2/3 der Dicke, Länge passend aus 25 bis 80.",
  domino: "Verdeckt wie der Runddübel, quer durch die Fuge in beide Teile.",
  flach: "Verdeckt: mittig in der Fuge, halb in jedem Teil, nur sichtbar im Schnitt.",
  schraube: "Von außen durch das dünnere Teil ins andere, nie ganz durch. Etwa 2,5-mal so lang wie das Teil dick ist. Nicht ins Hirnholz von Vollholz.",
  nagel: "Von außen durch das dünnere Teil ins andere, etwa 3-mal so lang wie das Teil dick ist, nicht durch.",
  konfirmat: "Durch die Fläche des einen Teils in die Kante des anderen, nicht durch.",
  topf: "Bohrbild in der Tür (Draufsicht), Abstand zur Kante nach Hersteller.",
  exzenter: "Bohrbild in der Fläche, dazu Bolzen in der Kante des anderen Teils.",
  muffe: "In die Kante oder Fläche eingedreht, Achse wie gezeichnet.",
  boden: "Bohrbild als Reihe, üblich im 32er-Raster.",
};

function FastStrip() {
  const tool = useDraw((s) => s.tool);
  const lf = useDraw((s) => s.opts.lastFast);
  const auto = useDraw((s) => s.opts.fastAuto);
  const at = useDraw((s) => s.opts.fastAt);
  const flip = useDraw((s) => s.opts.fastFlip);
  const mem = useDraw((s) => s.opts.fastMem);
  const st = useDraw.getState;
  const pick = (k: FastKind) => {
    const cur = st().opts.lastFast;
    st().setOpts({ lastFast: { kind: k, ...FAST_DEFAULT[k], ...(mem[k] ?? {}) }, fastMem: { ...mem, [cur.kind]: cur } });
    st().setTool("fast");
  };
  return (
    <>
      {FAST_KINDS.map(([k, l]) => (
        <StripBtn key={k} icon={FAST_ICONS[k]} label={l} testid={"fast-" + k} active={tool === "fast" && lf.kind === k} onClick={() => pick(k)} />
      ))}
      <Sep />
      <StripBtn icon={Settings2} label="Maße, Norm" testid="fast-settings" onClick={() => st().set({ fastDraft: true })} />
      <StripBtn icon={LayoutDashboard} label="Hinweise ordnen" onClick={() => arrangeLabels()} />
      <Sep />
      <StripBtn icon={Crosshair} label="An Fuge" testid="fast-auto" active={auto} onClick={() => st().setOpts({ fastAuto: !auto })} />
      {auto && (
        <div className="flex shrink-0 flex-col items-center gap-0.5 px-1">
          <Select aria-label="Lage an der Fuge" data-testid="fast-at" className="h-7 rounded-md border border-line bg-surface px-1 text-xs text-text [@media(pointer:coarse)]:h-8" value={at} onChange={(e) => st().setOpts({ fastAt: e.target.value as "mitte" | "tipp" })}>
            <option value="mitte">mittig</option>
            <option value="tipp">Tippstelle</option>
          </Select>
          <span className="text-[10px] leading-none text-muted">Lage</span>
        </div>
      )}
      {auto && (lf.kind === "schraube" || lf.kind === "nagel" || lf.kind === "konfirmat") && (
        <StripBtn icon={ArrowLeftRight} label={flip ? "Vom dicken Teil" : "Vom dünnen Teil"} testid="fast-flip" active={flip} onClick={() => st().setOpts({ fastFlip: !flip })} />
      )}
      <StripBtn
        icon={lf.view === "bohrung" ? Circle : Minus}
        label={lf.view === "bohrung" ? "Bohrbild" : "Achse"}
        testid="fast-viewtoggle"
        onClick={() => st().setOpts({ lastFast: { ...lf, view: lf.view === "bohrung" ? "achse" : "bohrung" } })}
      />
      <Sep />
      <ToolBtn id="hw" icon={DoorOpen} label="Beschlag" />
    </>
  );
}

/** Maße eines Beschlags: je Art die passenden Felder */
function HwFields({ e }: { e: Extract<Ent, { t: "hw" }> }) {
  const st = useDraw.getState;
  const fields: [keyof typeof e & ("w" | "L"), string, number][] =
    e.kind === "topf_a" ? [["w", "Topf Ø", 35]]
    : e.kind === "topf_s" ? [["w", "Topf Ø", 35], ["L", "Tiefe", 13]]
    : e.kind === "knopf" ? [["w", "Ø", 30]]
    : e.kind === "buegel" ? [["L", "Lochabstand", 128], ["w", "Breite", 10]]
    : e.kind === "leiste" ? [["L", "Länge", 300], ["w", "Höhe", 20]]
    : [["L", "Dornmaß", 20], ["w", "Kastenbreite", 50]];
  return (
    <div className="mb-1.5 flex flex-col gap-1.5" data-testid="hw-props">
      <div className="grid grid-cols-2 gap-1.5">
        {fields.map(([k, l, d]) => (
          <label key={k} className="flex items-center gap-1 text-xs text-muted">
            {l}
            <input
              aria-label={l}
              inputMode="decimal"
              className={inputCls + " w-full"}
              defaultValue={fmtNum(e[k] ?? d)}
              onBlur={(ev) => {
                const v = parseNum(ev.target.value);
                if (v && v > 0 && v !== (e[k] ?? d)) st().update([{ ...e, [k]: v }]);
              }}
              onKeyDown={(ev) => {
                ev.stopPropagation();
                if (ev.key === "Enter") (ev.target as HTMLInputElement).blur();
              }}
            />
          </label>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        <button type="button" className={chipCls(false)} onClick={() => st().update([{ ...e, flip: !e.flip }])}>
          Andere Seite
        </button>
        <button type="button" className={chipCls(false)} onClick={() => st().update([{ ...e, ang: e.ang + Math.PI / 2 }])}>
          Um 90° drehen
        </button>
      </div>
      <input
        aria-label="Angabe am Beschlag"
        className={inputCls}
        placeholder="Angabe (leer = automatisch, - = keine)"
        defaultValue={e.s ?? ""}
        onBlur={(ev) => {
          const v = ev.target.value.trim();
          if (v !== (e.s ?? "")) st().update([{ ...e, s: v === "-" ? "" : v || undefined }]);
        }}
        onKeyDown={(ev) => {
          ev.stopPropagation();
          if (ev.key === "Enter") (ev.target as HTMLInputElement).blur();
        }}
      />
    </div>
  );
}

const HW_KINDS: [HwKind, string][] = [
  ["topf_a", "Topfscharnier (Ansicht)"],
  ["topf_s", "Topfbohrung (Schnitt)"],
  ["knopf", "Knopf"],
  ["buegel", "Bügelgriff"],
  ["leiste", "Griffleiste"],
  ["schloss", "Aufschraubschloss"],
];

function ToolStrip({ cat, onBom, side }: { cat: Cat; onBom: () => void; side?: "links" | "rechts" }) {
  const st = useDraw.getState;
  const hasSel = useDraw((s) => s.sel.length > 0);
  const multi = useDraw((s) => s.multi);
  const rectCenter = useDraw((s) => s.opts.rectCenter);
  const beh = useDraw((s) => s.beh);
  const cls = side
    ? "scroll-thin flex w-[70px] shrink-0 flex-col items-center gap-0.5 overflow-y-auto overflow-x-hidden bg-surface py-1.5 [&_.nodra-sep]:mx-0 [&_.nodra-sep]:my-1 [&_.nodra-sep]:h-px [&_.nodra-sep]:w-9 [@media(pointer:coarse)]:w-[76px] " + (side === "links" ? "border-r border-line" : "border-l border-line")
    : "scroll-thin flex h-12 shrink-0 items-center gap-0.5 overflow-x-auto overflow-y-hidden border-b border-line bg-surface px-1.5 [@media(pointer:coarse)]:h-[53px]";
  return (
    <div role="toolbar" aria-label="Werkzeuge" aria-orientation={side ? "vertical" : "horizontal"} data-testid="tool-strip" data-side={side} className={cls}>
      {cat === "auswahl" && (
        <>
          <ToolBtn id="select" icon={MousePointer2} label="Auswählen" />
          <ToolBtn id="erase" icon={Eraser} label="Löschen" />
          <ToolBtn id="piece" icon={Scissors} label="Stück löschen" />
          <Sep />
          <StripBtn icon={ListChecks} label="Mehrfach" testid="sel-multi" active={multi} onClick={() => st().set({ multi: !multi })} />
          <StripBtn icon={beh.shape === "lasso" ? Lasso : SquareDashed} label={beh.shape === "lasso" ? "Lasso" : "Rahmen"} testid="sel-shape" active={beh.shape === "lasso"} onClick={() => st().setBeh({ shape: beh.shape === "lasso" ? "rect" : "lasso" })} />
          <div className="flex shrink-0 flex-col items-center gap-0.5 px-1">
            <Select aria-label="Auswahl wählt" data-testid="sel-box" className="h-7 rounded-md border border-line bg-surface px-1 text-xs text-text [@media(pointer:coarse)]:h-8" value={beh.box} onChange={(e) => st().setBeh({ box: e.target.value as typeof beh.box })}>
              <option value="touch">berührt</option>
              <option value="inside">ganz drin</option>
              <option value="dir">nach Richtung</option>
            </Select>
            <span className="text-[10px] leading-none text-muted">wählt</span>
          </div>
          <Sep />
          <StripBtn icon={BoxSelect} label="Alles" onClick={() => st().set({ tool: "select", sel: st().doc.ents.filter((e) => layerOpen(st().doc, e)).map((e) => e.id) })} />
          <StripBtn icon={ClipboardCopy} label="Kopieren" testid="clip-copy" onClick={() => (hasSel ? st().copySel() : st().flash("Erst etwas auswählen."))} />
          <StripBtn icon={ScissorsLineDashed} label="Ausschneiden" testid="clip-cut" onClick={() => (hasSel ? st().copySel(true) : st().flash("Erst etwas auswählen."))} />
          <StripBtn icon={ClipboardPaste} label="Einfügen" testid="clip-paste" onClick={() => st().paste()} />
        </>
      )}
      {cat === "zeichnen" && (
        <>
          <ToolBtn id="line" icon={Minus} label="Linie" />
          <ToolBtn id="poly" icon={Waypoints} label="Polylinie" />
          <ToolBtn id="rect" icon={Square} label="Rechteck" />
          <ToolBtn id="circle" icon={Circle} label="Kreis" />
          <ToolBtn id="arc" icon={Spline} label="Bogen" />
          <ToolBtn id="offset" icon={Columns2} label="Parallele" />
          <ToolBtn id="text" icon={Type} label="Text" />
          <Sep />
          <StripBtn icon={Crosshair} label="Von Mitte" testid="rect-center" active={rectCenter} onClick={() => st().setOpts({ rectCenter: !rectCenter })} />
          <div className="flex shrink-0 flex-col items-center gap-0.5">
            <LineTypePicker />
            <span className="text-[10px] leading-none text-muted">Linienart</span>
          </div>
        </>
      )}
      {cat === "bemassen" && (
        <>
          <ToolBtn id="dim" icon={RulerDimensionLine} label="Längenmaß" />
          <ToolBtn id="dimd" icon={Diameter} label="Durchmesser" />
          <ToolBtn id="dimr" icon={Radius} label="Radius" />
          <ToolBtn id="dima" icon={TriangleRight} label="Winkel" />
          <ToolBtn id="leader" icon={MoveUpRight} label="Hinweis" />
          <Sep />
          <ToolBtn id="dimpart" icon={Scan} label="Teil bemaßen" />
          <ToolBtn id="dimrow" icon={ArrowLeftRight} label="Maßkette" />
          <Sep />
          <ToolBtn id="measure" icon={Ruler} label="Messen" />
          <Sep />
          <StripBtn icon={LayoutDashboard} label="Maße ordnen" testid="dims-arrange" onClick={() => arrangeDimsUi()} />
        </>
      )}
      {cat === "aendern" && (
        <>
          <ToolBtn id="move" icon={Move} label="Verschieben" />
          <ToolBtn id="copy" icon={Copy} label="Kopieren" />
          <ToolBtn id="rotate" icon={RotateCw} label="Drehen" />
          <ToolBtn id="mirror" icon={FlipHorizontal2} label="Spiegeln" />
          <ToolBtn id="scale" icon={Scaling} label="Skalieren" />
          <ToolBtn id="array" icon={Rows3} label="Reihe" />
          <Sep />
          <ToolBtn id="trim" icon={Scissors} label="Trimmen" />
          <ToolBtn id="extend" icon={ArrowRightToLine} label="Verlängern" />
          <ToolBtn id="fillet" icon={SquareRoundCorner} label="Abrunden" />
          <ToolBtn id="chamfer" icon={Combine} label="Fase" />
          <Sep />
          <ToolBtn id="gap" icon={Unlink} label="Unterbrechen" />
          <ToolBtn id="groove" icon={BetweenHorizontalStart} label="Nut" />
        </>
      )}
      {cat === "ansichten" && (
        <>
          <ToolBtn id="xline" icon={DraftingCompass} label="Projektion" />
          <ToolBtn id="cmark" icon={Crosshair} label="Mittelkreuz" />
          <ToolBtn id="sect" icon={Slice} label="Schnittverlauf" />
          <ToolBtn id="detail" icon={ZoomIn} label="Einzelheit" />
          <ToolBtn id="vlabel" icon={Heading} label="Benennen" />
        </>
      )}
      {cat === "werkstoff" && (
        <>
          <ToolBtn id="mat" icon={SwatchBook} label="Werkstoff" />
          <ToolBtn id="hatch" icon={PaintBucket} label="Schraffur" />
          <ToolBtn id="grain" icon={MoveHorizontal} label="Faser" />
          <ToolBtn id="glue" icon={Droplets} label="Verleimung" />
          <ToolBtn id="surf" icon={Check} label="Oberfläche" />
          <Sep />
          <ToolBtn id="pos" icon={Hash} label="Position" />
          <StripBtn icon={TableProperties} label="Stückliste" testid="bom-open" onClick={onBom} />
          <Sep />
          <StripBtn icon={LayoutDashboard} label="Hinweise ordnen" testid="labels-arrange" onClick={() => arrangeLabels()} />
        </>
      )}
      {cat === "verbinder" && <FastStrip />}
      {cat === "fang" && <FangStrip />}
      {cat === "layer" && <LayerStrip />}
    </div>
  );
}

function sheetChip(sh: Sheet) {
  const sc = `${fmtNum(sh.scale[0], 3)}:${fmtNum(sh.scale[1], 3)}`;
  if (sh.format === "frei") {
    const [w, h] = sh.size ?? [297, 210];
    return `${fmtNum(w, 0)}×${fmtNum(h, 0)} · ${sc}`;
  }
  return `${sh.format} ${sh.orient} · ${sc}`;
}

function drawTour(open: (c: Cat) => void): TourStep[] {
  const cat = (c: Cat) => `[data-cat="${c}"]`;
  return [
    { title: "Zeichnen in Nodra", text: "Gezeichnet wird immer in echten Millimetern. Der Maßstab entscheidet nur, wie groß es auf dem Blatt erscheint. Diese Einführung zeigt die wichtigsten Regeln, Pfeiltasten oder „Weiter“ blättern." },
    { sel: '[data-testid="sheet-chip"]', title: "Blatt", text: "Format, Maßstab, Schriftfeld und alle Größen und Abstände (Schrifthöhe, Pfeile, Maßlinienabstände). Jeder Wert lässt sich ändern und auf Norm zurücksetzen." },
    { sel: cat("zeichnen"), before: () => open("zeichnen"), title: "Werkzeug-Gruppen", text: "Oben die Gruppen, darunter ihre Werkzeuge. Nochmal antippen blendet die Leiste aus. Fast jedes Werkzeug hat eine Taste, zum Beispiel L Linie, R Rechteck, D Maß." },
    { sel: '[data-testid="context-bar"]', title: "Genaue Maße", text: "Nach dem ersten Punkt hier Länge, Winkel, Breite oder Radius eintippen und Enter. Am Finger zeigt eine Lupe die Stelle, gesetzt wird beim Loslassen." },
    { sel: '[data-testid="snap-quick"]', title: "Fang und Spurpunkte", text: "Grüne Marken zeigen Endpunkt, Mitte, Schnittpunkt.\nKurz auf einem Punkt verweilen merkt ihn (grünes Kreuz). Dann erscheinen gestrichelte Linien, sobald du auf gleicher Höhe oder in Flucht bist.\nHöchstens 3 Kreuze, das älteste fällt weg. Nochmal verweilen entfernt eins, „Spuren“ oben links antippen alle. Der Magnet (F3) schaltet den Fang aus." },
    { sel: cat("auswahl"), before: () => open("auswahl"), title: "Auswählen", text: "Antippen oder einen Rahmen ziehen. Standard: berühren reicht. Umschaltbar auf „ganz drin“, „nach Richtung“ oder Lasso zum freien Umkreisen." },
    { sel: cat("aendern"), before: () => open("aendern"), title: "Linien halten zusammen", text: "Linien in einer Flucht werden eine Linie, an Abzweigen wird geteilt. Löschst du eine Rundung oder Fase, laufen die Kanten wieder zur Ecke. Abschaltbar unter Fang → Verhalten." },
    { sel: cat("werkstoff"), before: () => open("werkstoff"), title: "Werkstoff", text: "„Werkstoff“ (W) und in eine Schnittfläche tippen: Schraffur nach DIN 919 und Kurzzeichen kommen automatisch, die Dicke wird erkannt. Furnier und Kanten wählst du Seite für Seite in einer Skizze, auf dem Blatt leuchten sie orange." },
    { sel: cat("verbinder"), before: () => open("verbinder"), title: "Verbinder", text: "Dübel, Schrauben, Flachdübel, Domino und mehr. Mit „An Fuge“ reicht ein Tipp auf die Fuge zwischen zwei Teilen: Nodra setzt den Verbinder mittig, wählt die Länge nach Regel und warnt, wenn etwas nicht passt (zu dünn, Hirnholz). Ohne „An Fuge“: Punkt, dann Richtung. Länge, Ø und Luft sind einstellbar." },
    { sel: '[data-testid="dims-arrange"]', before: () => open("bemassen"), title: "Bemaßen", text: "Zwei Punkte, dann die Lage. „Teil bemaßen“ (Q) misst ein Teil in einem Tipp, „Maßkette“ (Z) mehrere Punkte. „Maße ordnen“ legt alles nach DIN 406: erste Maßlinie 10 mm von der Ansicht, jede weitere 8 mm, kurze innen." },
    { sel: '[data-cat="layer"]', before: () => open("layer"), title: "Layer", text: "15 Ebenen in drei Gruppen: Linien, Werkstoff (Schraffur, Hinweise, Furnier, Kanten, Verbinder) und Beschriftung. Jede einzeln zeigen, drucken oder sperren. Gesperrtes bleibt sichtbar, lässt sich aber nicht wählen." },
    { sel: '[data-testid="norm-btn"]', title: "DIN-Übersicht", text: "Alle Linien, Maße, Schraffuren, Kanten, Verbinder und Symbole so, wie Nodra sie zeichnet, mit Normbezug. Stimmt etwas nicht mit der Berufsschule überein, änderst du es dort." },
    { sel: '[aria-label="Kurzanleitung"]', before: () => open("zeichnen"), title: "Hilfe", text: "Hier steht alles noch einmal ausführlich, mit allen Tasten, und hier startest du diese Einführung wieder. Die Zurück-Geste schließt immer zuerst das Oberste: Menü, Werkzeug, Auswahl, dann das Blatt." },
  ];
}

export function DrawingEditor({ initial, title, onChange, onClose, embedded }: { initial: Book; title: string; onChange: (b: Book) => void; onClose?: () => void; embedded?: boolean }) {
  const [ready, setReady] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [normOpen, setNormOpen] = useState(false);
  const [bomOpen, setBomOpen] = useState(false);
  const [pickOpen, setPickOpen] = useState(false);
  const [cat, setCat] = useState<Cat>("zeichnen");
  const [stripOpen, setStripOpen] = useState(true);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourNew] = useState(() => !tourDone("zeichnen"));
  const [full, setFull] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  // Antippen eines Aufgabenblatts auf dem Feld öffnet die Aufgabe
  useEffect(() => {
    const open = () => setTaskOpen(true);
    window.addEventListener("nodra-draw-task", open);
    return () => window.removeEventListener("nodra-draw-task", open);
  }, []);
  const [phoneList, setPhoneList] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const s = useDrawUi();
  const phone = usePhoneView();
  const phoneRef = useRef(false);
  phoneRef.current = phone;
  const cb = useRef(onChange);
  cb.current = onChange;

  useLayoutEffect(() => {
    useDraw.getState().load(initial);
    const st = useDraw.getState();
    if (st.sheets.length === 1 && !st.doc.ents.length && !st.doc.sheet.picked && !isPhoneNow()) setPickOpen(true);
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // neues leeres Blatt: Grundeinstellungen abfragen
  useEffect(() => {
    if (!ready) return;
    const st = useDraw.getState();
    if (st.sheets.length > 1 && !st.doc.ents.length && st.doc.sheet.picked === false && !phoneRef.current) setPickOpen(true);
  }, [s.active, ready]);

  // Am Handy nur ansehen: kein Werkzeug, keine Auswahl, keine angefangene Aktion
  useEffect(() => {
    if (!phone) return;
    useDraw.getState().set({ tool: "select", sel: [], pts: [], picks: [], chain: null, place: false, moveDraw: false });
    setPickOpen(false);
    setSheetOpen(false);
    setTourOpen(false);
  }, [phone]);

  useEffect(() => {
    let rev = useDraw.getState().rev;
    return useDraw.subscribe((st) => {
      if (st.rev !== rev) {
        rev = st.rev;
        cb.current(st.book());
      }
    });
  }, []);

  // Werkzeug per Taste gewählt → passende Gruppe zeigen
  useEffect(() => {
    const c = TOOL_CAT[s.tool];
    if (c) {
      setCat((old) => (old === c ? old : c));
      setStripOpen(true);
    }
  }, [s.tool]);

  // Vollbild: Fullscreen-API, wo vorhanden; sonst nur das Overlay über der App
  const toggleFull = () => {
    const next = !full;
    setFull(next);
    try {
      if (next && !document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => {});
      if (!next && document.fullscreenElement) void document.exitFullscreen?.().catch(() => {});
    } catch {}
    setTimeout(() => window.dispatchEvent(new Event("nodra-draw-fit")), 120);
  };
  // Zurück-Geste: Aktion abbrechen, Werkzeug zurück auf Auswahl, Auswahl aufheben, Vollbild verlassen, schließen
  useBack(true, () => {
    const st = useDraw.getState();
    if (st.pts.length || st.picks.length || st.chain || st.place) {
      st.set({ pts: [], picks: [], chain: null, place: false });
      return true;
    }
    if (st.tool !== "select") {
      st.setTool("select");
      return true;
    }
    if (st.sel.length) {
      st.set({ sel: [] });
      return true;
    }
    if (full) {
      toggleFull();
      return true;
    }
    if (onClose) {
      onClose();
      return true;
    }
    return false;
  });
  useEffect(() => {
    const open = () => setSheetOpen(true);
    window.addEventListener("nodra-sheet-dialog", open);
    return () => window.removeEventListener("nodra-sheet-dialog", open);
  }, []);

  useEffect(() => {
    const fc = () => {
      if (!document.fullscreenElement) setFull(false);
    };
    document.addEventListener("fullscreenchange", fc);
    return () => {
      document.removeEventListener("fullscreenchange", fc);
      if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => {});
    };
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (phoneRef.current) return;
      const t = e.target as HTMLElement;
      const typing = t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || t.isContentEditable;
      if (document.querySelector('[aria-modal="true"]')) return;
      const st = useDraw.getState();
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === "z") {
        e.preventDefault();
        if (e.shiftKey) st.redo();
        else st.undo();
        return;
      }
      if (mod && k === "y") {
        e.preventDefault();
        st.redo();
        return;
      }
      if (typing) return;
      if (mod && (k === "c" || k === "x")) {
        if (!st.sel.length) return;
        e.preventDefault();
        st.copySel(k === "x");
        return;
      }
      if (mod && k === "v") {
        e.preventDefault();
        st.paste();
        return;
      }
      if (mod && k === "a") {
        e.preventDefault();
        st.set({ tool: "select", sel: st.doc.ents.filter((x) => layerOpen(st.doc, x)).map((x) => x.id) });
        return;
      }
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
      if (e.key === "F3") {
        e.preventDefault();
        st.setSnap({ on: !st.snap.on });
        st.flash(st.snap.on ? "Fang aus" : "Fang an", 1500, true);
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
      const map: Record<string, ToolId> = { l: "line", p: "poly", r: "rect", c: "circle", a: "arc", t: "text", d: "dim", m: "move", k: "copy", e: "erase", h: "hatch", s: "select", o: "offset", x: "trim", g: "scale", w: "mat", b: "vlabel", v: "fast", n: "pos", u: "grain", q: "dimpart", z: "dimrow" };
      const tl = map[k];
      if (tl) {
        e.preventDefault();
        st.setTool(tl);
      }
      if (k === "f") window.dispatchEvent(new Event("nodra-draw-fit"));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const dock = useDock();
  if (!ready || !s.doc.sheet) return <div className="h-full" aria-busy="true" />;

  const viewTabs = (
    <div role="tablist" aria-label="Ansicht" data-testid="view-tabs" className="flex min-w-0 flex-1 items-center gap-0.5">
      {(
        [
          ["zeichnung", "Zeichnung"],
          ["liste", "Listen"],
        ] as const
      ).map(([k, l]) => {
        const on = k === "liste" ? phoneList : !phoneList;
        return (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={on}
            data-view-tab={k}
            className={"inline-flex h-8 shrink-0 items-center rounded-full px-3 text-[13px] font-medium transition-colors [@media(pointer:coarse)]:h-9 " + (on ? "bg-accent text-accent-contrast" : "text-muted hover:bg-surface2 hover:text-text")}
            onClick={() => setPhoneList(k === "liste")}
          >
            {l}
          </button>
        );
      })}
    </div>
  );
  const catTabs = (cls: string, compact?: boolean) => <CatTabs cat={cat} setCat={setCat} open={stripOpen} setOpen={setStripOpen} className={cls} compact={compact} />;
  const side = phone || dock === "oben" ? undefined : dock;
  /** ganze Menüleiste (Gruppen und Werkzeuge) an der Seite */
  const sidePanel = (where: "links" | "rechts") => (
    <div data-testid="side-dock" data-side={where} className="flex shrink-0 bg-surface">
      {where === "links" && <CatTabs cat={cat} setCat={setCat} open={stripOpen} setOpen={setStripOpen} vertical className={"flex w-12 shrink-0 border-r border-line py-1.5 [@media(pointer:coarse)]:w-14"} />}
      {stripOpen && cat !== "liste" && <ToolStrip cat={cat} side={where} onBom={() => setBomOpen(true)} />}
      {where === "rechts" && <CatTabs cat={cat} setCat={setCat} open={stripOpen} setOpen={setStripOpen} vertical className={"flex w-12 shrink-0 border-l border-line py-1.5 [@media(pointer:coarse)]:w-14"} />}
    </div>
  );

  return (
    <div
      ref={rootRef}
      data-testid="drawing-editor"
      data-full={full || undefined}
      className={"@container flex min-h-0 flex-col bg-bg text-text " + (full ? "fixed inset-0 z-[70] pt-[var(--top-gap)]" : "h-full")}
    >
      <div className="flex h-11 shrink-0 items-center gap-1 border-b border-line bg-surface px-2 [@media(pointer:coarse)]:h-12">
        {!full && !embedded && onClose && (
          <button type="button" aria-label="Zeichnung schließen" className={ghost} onClick={onClose}>
            <X size={19} />
          </button>
        )}
        {!full && !phone && <span className="hidden min-w-0 max-w-44 shrink truncate px-1 text-sm font-semibold @[1600px]:inline">{s.doc.sheet.fields.title || title}</span>}
        {phone ? (
          <span data-testid="view-title" className="min-w-0 flex-1 truncate px-1 text-sm font-semibold">{s.doc.sheet.fields.title || title}</span>
        ) : (
          <>
            {side ? <span className="min-w-0 flex-1" /> : catTabs(full ? "hidden min-w-0 flex-1 @[1180px]:flex" : "hidden min-w-0 flex-1 @[1380px]:flex")}
            {!side && <span className={"flex-1 " + (full ? "@[1180px]:hidden" : "@[1380px]:hidden")} />}
          </>
        )}
        <button
          type="button"
          data-testid="task-toggle"
          aria-label="Aufgabe"
          aria-pressed={taskOpen}
          title="Aufgabenstellung"
          className={(taskOpen ? on : ghost) + " relative"}
          onClick={() => setTaskOpen(!taskOpen)}
        >
          <ClipboardList size={18} />
          <span className="hidden text-[13px] font-medium @[700px]:inline">Aufgabe</span>
          {s.task && !taskOpen && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-accent" />}
        </button>
        {!phone && (
          <>
            <button type="button" aria-label="Rückgängig" className={ghost} disabled={!s.past.length} onClick={s.undo}>
              <Undo2 size={18} />
            </button>
            <button type="button" aria-label="Wiederholen" className={ghost} disabled={!s.future.length} onClick={s.redo}>
              <Redo2 size={18} />
            </button>
            <button
              type="button"
              aria-label={s.snap.on ? "Fang ausschalten (F3)" : "Fang einschalten (F3)"}
              title={s.snap.on ? "Fang an (F3)" : "Fang aus (F3)"}
              data-testid="snap-quick"
              className={s.snap.on ? on : ghost}
              onClick={() => s.setSnap({ on: !s.snap.on })}
            >
              <Magnet size={18} />
            </button>
          </>
        )}
        {phone && !full && <ExportMenu title={title} />}
        {!full && !phone && (
          <>
            <button type="button" data-testid="sheet-chip" aria-label={`${sheetChip(s.doc.sheet)}, Blatt einrichten`} className={ghost + " border border-line font-mono text-xs"} onClick={() => setSheetOpen(true)}>
              <Settings2 size={15} />
              <span className="hidden sm:inline">{sheetChip(s.doc.sheet)}</span>
            </button>
            <ExportMenu title={title} />
            <button type="button" aria-label="DIN-Übersicht" data-testid="norm-btn" title="DIN-Übersicht: alle Linien, Maße, Werkstoffe, Verbinder" className={ghost + " font-mono text-xs font-semibold"} onClick={() => setNormOpen(true)}>
              DIN
            </button>
            <button type="button" aria-label="Kurzanleitung" title={tourNew && !tourDone("zeichnen") ? "Kurzanleitung und Einführung" : "Kurzanleitung"} className={ghost + " relative"} onClick={() => setHelpOpen(true)}>
              <CircleHelp size={18} />
              {tourNew && !tourDone("zeichnen") && !tourOpen && <span data-testid="tour-dot" className="absolute right-1.5 top-1.5 h-2 w-2 animate-pulse rounded-full bg-accent" />}
            </button>
          </>
        )}
        {!phone && <DockMenu className={ghost} />}
        <button type="button" data-testid="fullscreen" aria-label={full ? "Vollbild beenden" : "Vollbild"} title={full ? "Vollbild beenden" : "Vollbild: nur Zeichnung und Werkzeuge"} className={full ? on : ghost} onClick={toggleFull}>
          {full ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
        </button>
        {!full && !embedded && onClose && (
          <button type="button" className="ml-1 inline-flex h-9 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-contrast [@media(pointer:coarse)]:h-11" onClick={onClose}>
            Fertig
          </button>
        )}
      </div>
      {phone ? (
        <div className="flex shrink-0 border-b border-line bg-surface px-1.5 py-0.5">{viewTabs}</div>
      ) : (
        <>
          {!side && <div className={"flex shrink-0 border-b border-line bg-surface px-1.5 py-0.5 " + (full ? "@[1180px]:hidden" : "@[1380px]:hidden")}>{catTabs("flex min-w-0 flex-1")}</div>}
          {!side && stripOpen && cat !== "liste" && <ToolStrip cat={cat} onBom={() => setBomOpen(true)} />}
        </>
      )}
      <div className="relative flex min-h-0 flex-1">
        {side === "links" && sidePanel("links")}
        <div className="relative min-h-0 min-w-0 flex-1">
          <Canvas onEditText={(id) => {
            const e = useDraw.getState().doc.ents.find((x) => x.id === id);
            if (e?.t === "text") useDraw.getState().set({ textDraft: { p: e.p, s: e.s, id } });
          }} viewOnly={phone} />
          {!phone && <Props />}
        </div>
        {(phone ? phoneList : cat === "liste" && stripOpen) && <BomPanel viewOnly={phone} />}
        {taskOpen && <TaskPanel onClose={() => setTaskOpen(false)} viewOnly={phone} />}
        {side === "rechts" && sidePanel("rechts")}
      </div>
      {!phone && <ContextBar />}
      <StatusBar viewOnly={phone} />
      {!phone && s.fastDraft && <FastDialog key={String(s.fastDraft)} />}
      {!phone && s.matDraft && <MaterialDialog key={s.matDraft.id ?? JSON.stringify(s.matDraft.loops[0]?.[0])} />}
      {!phone && s.textDraft && <TextDialog key={s.textDraft.id ?? `${s.textDraft.p[0]},${s.textDraft.p[1]}`} />}
      {!phone && sheetOpen && <SheetDialog onClose={() => setSheetOpen(false)} />}
      {helpOpen && (
        <HelpDialog
          onClose={() => setHelpOpen(false)}
          onTour={() => {
            setHelpOpen(false);
            setTourOpen(true);
          }}
        />
      )}
      {tourOpen && (
        <Tour
          id="zeichnen"
          steps={drawTour((c) => {
            setCat(c);
            setStripOpen(true);
          })}
          onClose={() => setTourOpen(false)}
        />
      )}
      {normOpen && <NormOverview onClose={() => setNormOpen(false)} />}
      {bomOpen && <BomDialog onClose={() => setBomOpen(false)} />}
      {!phone && pickOpen && <FormatPicker onDone={() => setPickOpen(false)} />}
    </div>
  );
}
