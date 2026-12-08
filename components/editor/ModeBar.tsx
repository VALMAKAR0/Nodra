"use client";

import type { ReactNode } from "react";
import {
  ArrowUpRight, Bold, Box, ChevronDown, ChevronUp, Circle, Code, Copy, Eraser, FileOutput, FlipHorizontal, Grid3x3, Heading1,
  Highlighter, Image as ImageIcon, Info, Italic, Lasso, Layers, Link as LinkIcon, List, ListChecks, ListCollapse, ListOrdered,
  Magnet, Minus, Network, Paperclip, Pen, PenLine, Pilcrow, Palette, Quote, Redo2, RectangleHorizontal, Ruler,
  RulerDimensionLine, Scaling, Scissors, Shapes, Sigma, Slice, Spline, Square, SquareCode, Strikethrough, Table, Type,
  Underline, Undo2, PanelsTopLeft, Waypoints,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { FeatureKey } from "@/lib/plannedFeatures";
import { useUi, type Mode } from "@/store/ui";
import { Planned } from "@/components/ui/Planned";

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-col items-center justify-between gap-1 border-r border-line pr-3 last:border-0">
      <div className="flex items-center gap-0.5">{children}</div>
      <span className="text-[10px] font-medium uppercase tracking-wide text-muted">{label}</span>
    </div>
  );
}

function Tool({ k, icon: Icon, label, text, active }: { k: FeatureKey; icon: LucideIcon; label: string; text?: string; active?: boolean }) {
  return (
    <Planned
      k={k}
      label={label}
      className={
        "flex min-w-9 flex-col items-center justify-center gap-0.5 rounded-md px-1.5 py-1 text-muted transition-colors hover:bg-surface2 hover:text-text " +
        (active ? "bg-accent-soft text-accent " : "") +
        (text ? "h-12 min-w-12" : "h-9")
      }
    >
      <Icon size={text ? 18 : 17} />
      {text && <span className="text-[10px] leading-none">{text}</span>}
    </Planned>
  );
}

function Swatch({ color }: { color: string }) {
  return (
    <Planned k="penColor" label="Farbe" className="flex h-9 w-7 items-center justify-center rounded-md hover:bg-surface2">
      <span className="h-4 w-4 rounded-full border border-line" style={{ background: color }} />
    </Planned>
  );
}

function Width({ w }: { w: number }) {
  return (
    <Planned k="penWidth" label="Strichstärke" className="flex h-9 w-8 items-center justify-center rounded-md hover:bg-surface2">
      <span className="rounded-full bg-text" style={{ height: w, width: 18 }} />
    </Planned>
  );
}

function Schreiben() {
  return (
    <>
      <Group label="Absatz">
        <Planned k="textStyle" label="Absatzstil" className="flex h-9 items-center gap-1.5 rounded-md border border-line px-2.5 text-sm text-text hover:bg-surface2">
          <Pilcrow size={15} className="text-muted" /> Absatz <ChevronDown size={13} className="text-muted" />
        </Planned>
        <Tool k="undo" icon={Undo2} label="Rückgängig" />
        <Tool k="redo" icon={Redo2} label="Wiederholen" />
      </Group>
      <Group label="Stil">
        <Tool k="bold" icon={Bold} label="Fett" />
        <Tool k="italic" icon={Italic} label="Kursiv" />
        <Tool k="underline" icon={Underline} label="Unterstrichen" />
        <Tool k="strike" icon={Strikethrough} label="Durchgestrichen" />
        <Tool k="highlight" icon={Highlighter} label="Hervorhebung" />
        <Tool k="textColor" icon={Palette} label="Textfarbe" />
        <Tool k="inlineCode" icon={Code} label="Code im Text" />
      </Group>
      <Group label="Listen">
        <Tool k="listBullet" icon={List} label="Aufzählung" />
        <Tool k="listNumber" icon={ListOrdered} label="Nummerierte Liste" />
        <Tool k="listCheck" icon={ListChecks} label="Checkliste" />
      </Group>
      <Group label="Einfügen">
        <Tool k="insertLink" icon={LinkIcon} label="Link einfügen" />
        <Tool k="insertImage" icon={ImageIcon} label="Bild einfügen" />
        <Tool k="insertFile" icon={Paperclip} label="Datei anhängen" />
        <Tool k="insertTable" icon={Table} label="Tabelle" />
        <Tool k="insertFormula" icon={Sigma} label="Formel" />
        <Tool k="insertQuote" icon={Quote} label="Zitat" />
        <Tool k="insertCallout" icon={Info} label="Callout" />
        <Tool k="insertToggle" icon={ListCollapse} label="Toggle-Block" />
        <Tool k="insertDivider" icon={Minus} label="Trennlinie" />
        <Tool k="insertCodeBlock" icon={SquareCode} label="Codeblock" />
      </Group>
      <Group label="Blöcke">
        <Tool k="insertFreehand" icon={PenLine} label="Freihand-Fläche einfügen" />
        <Tool k="insertMindmap" icon={Network} label="Mindmap einfügen" />
        <Tool k="insertDrawing" icon={Ruler} label="Zeichenblatt einfügen" />
      </Group>
    </>
  );
}

function Freihand() {
  return (
    <>
      <Group label="Werkzeuge">
        <Tool k="penTool" icon={Pen} label="Stift" text="Stift" active />
        <Tool k="markerTool" icon={Highlighter} label="Marker" text="Marker" />
        <Tool k="eraserTool" icon={Eraser} label="Radierer" text="Radierer" />
        <Tool k="lassoTool" icon={Lasso} label="Auswahl (Lasso)" text="Auswahl" />
      </Group>
      <Group label="Farbe">
        {["#17171c", "#6d28d9", "#2563eb", "#16a34a", "#dc2626", "#f59e0b"].map((c) => (
          <Swatch key={c} color={c} />
        ))}
      </Group>
      <Group label="Stärke">
        <Width w={2} />
        <Width w={4} />
        <Width w={7} />
      </Group>
      <Group label="Formen">
        <Tool k="shapes" icon={Minus} label="Linie" />
        <Tool k="shapes" icon={ArrowUpRight} label="Pfeil" />
        <Tool k="shapes" icon={Square} label="Rechteck" />
        <Tool k="shapes" icon={Circle} label="Kreis" />
      </Group>
      <Group label="Fläche">
        <Tool k="canvasBackground" icon={Square} label="Leer" />
        <Tool k="canvasBackground" icon={Grid3x3} label="Kariert" />
        <Tool k="canvasBackground" icon={List} label="Liniert" />
        <Tool k="canvasBackground" icon={Waypoints} label="Punkte" />
      </Group>
      <Group label="Bearbeiten">
        <Tool k="freehandUndo" icon={Undo2} label="Rückgängig" />
        <Tool k="freehandUndo" icon={Redo2} label="Wiederholen" />
        <Tool k="handwritingToText" icon={Type} label="Handschrift in Text" />
      </Group>
    </>
  );
}

function Zeichnen() {
  return (
    <>
      <Group label="Blatt">
        <Tool k="sheetFormat" icon={RectangleHorizontal} label="Blattformat und Schriftfeld" text="A4 quer" />
        <Tool k="drawScale" icon={Scaling} label="Maßstab" text="1:10" />
      </Group>
      <Group label="Hilfen">
        <Tool k="gridSnap" icon={Grid3x3} label="Raster" text="Raster" />
        <Tool k="gridSnap" icon={Magnet} label="Fang" text="Fang" />
        <Tool k="gridSnap" icon={Ruler} label="Ortho-Modus" text="Ortho" />
      </Group>
      <Group label="Linienarten">
        <Tool k="lineTypes" icon={Minus} label="Sichtkante" text="Sichtkante" />
        <Tool k="lineTypes" icon={RulerDimensionLine} label="Maßlinie" text="Maßlinie" />
        <Tool k="lineTypes" icon={Spline} label="Verdeckte Kante" text="Verdeckt" />
        <Tool k="lineTypes" icon={Waypoints} label="Mittellinie" text="Mittellinie" />
        <Tool k="lineTypes" icon={Slice} label="Bruchlinie" text="Bruch" />
      </Group>
      <Group label="Geometrie">
        <Tool k="geometry" icon={Minus} label="Linie" text="Linie" />
        <Tool k="geometry" icon={Square} label="Rechteck" text="Rechteck" />
        <Tool k="geometry" icon={Circle} label="Kreis" text="Kreis" />
        <Tool k="geometry" icon={Spline} label="Bogen" text="Bogen" />
        <Tool k="geometry" icon={Shapes} label="Parallele, Abrunden, Fase" text="Mehr" />
      </Group>
      <Group label="Bearbeiten">
        <Tool k="modify" icon={Scissors} label="Trimmen" text="Trimmen" />
        <Tool k="modify" icon={FlipHorizontal} label="Spiegeln" text="Spiegeln" />
        <Tool k="modify" icon={Copy} label="Kopieren" text="Kopieren" />
      </Group>
      <Group label="Bemaßung">
        <Tool k="dimensioning" icon={RulerDimensionLine} label="Länge" text="Länge" />
        <Tool k="dimensioning" icon={Circle} label="Durchmesser" text="Ø" />
        <Tool k="dimensioning" icon={Scaling} label="Winkel" text="Winkel" />
      </Group>
      <Group label="Ansicht">
        <Tool k="views" icon={PanelsTopLeft} label="Ansichten" text="Ansichten" />
        <Tool k="sections" icon={Box} label="Schnitte und Schraffur" text="Schnitt" />
        <Tool k="layers" icon={Layers} label="Layer" text="Layer" />
      </Group>
      <Group label="Export">
        <Tool k="drawingExport" icon={FileOutput} label="Zeichnung exportieren" text="Export" />
      </Group>
    </>
  );
}

const tabs: { id: Mode; label: string; icon: LucideIcon }[] = [
  { id: "schreiben", label: "Schreiben", icon: Type },
  { id: "freihand", label: "Freihand", icon: PenLine },
  { id: "zeichnen", label: "Zeichnen", icon: Ruler },
];

export function ModeBar() {
  const mode = useUi((s) => s.mode);
  const setMode = useUi((s) => s.setMode);
  const ribbonOpen = useUi((s) => s.ribbonOpen);
  const toggleRibbon = useUi((s) => s.toggleRibbon);

  return (
    <div className="shrink-0 border-b border-line bg-surface">
      <div className="flex items-center gap-1 px-2 pt-1.5 sm:px-4" role="tablist" aria-label="Werkzeug-Modus">
        {tabs.map(({ id, label, icon: Icon }) => {
          const on = mode === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={on}
              aria-expanded={on ? ribbonOpen : undefined}
              onClick={() => setMode(id)}
              className={
                "flex items-center gap-2 rounded-t-lg border-b-2 px-3.5 py-2 text-sm font-medium transition-colors " +
                (on ? "border-accent text-accent" : "border-transparent text-muted hover:bg-surface2 hover:text-text")
              }
            >
              <Icon size={16} /> {label}
            </button>
          );
        })}
        <div className="flex-1" />
        <button
          type="button"
          aria-label={ribbonOpen ? "Menü einklappen" : "Menü ausklappen"}
          onClick={toggleRibbon}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-surface2"
        >
          {ribbonOpen ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
        </button>
      </div>
      {ribbonOpen && (
        <div role="tabpanel" className="scroll-thin flex gap-3 overflow-x-auto border-t border-line bg-bg/40 px-3 py-2 sm:px-5">
          {mode === "schreiben" && <Schreiben />}
          {mode === "freihand" && <Freihand />}
          {mode === "zeichnen" && <Zeichnen />}
        </div>
      )}
    </div>
  );
}
