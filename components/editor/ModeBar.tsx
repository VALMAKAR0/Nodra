"use client";

import { useEffect, useRef, type ReactNode } from "react";
import {
  ArrowUpRight, Bold, Box, ChevronDown, ChevronUp, Circle, Code, Copy, Eraser, FileOutput, FlipHorizontal, Grid3x3, Heading1,
  Highlighter, Image as ImageIcon, Info, Italic, Lasso, Layers, Link as LinkIcon, List, ListChecks, ListCollapse, ListOrdered,
  Magnet, Minus, Network, Paperclip, Pen, PenLine, Pilcrow, Palette, Quote, Redo2, RectangleHorizontal, Ruler,
  RulerDimensionLine, Scaling, Scissors, Shapes, Sigma, Slice, Spline, Square, SquareCode, Strikethrough, Table, Type,
  Underline, Undo2, PanelsTopLeft, Waypoints,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Columns3, Crop, Download, Heading2, Heading3, Rows3, Trash2 } from "lucide-react";
import { useEditorState } from "@tiptap/react";
import type { FeatureKey } from "@/lib/plannedFeatures";
import { useUi, type Mode } from "@/store/ui";
import { Planned } from "@/components/ui/Planned";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { useEditorStore } from "@/store/editor";
import { openAttachment } from "@/lib/attachments";
import { insertFiles } from "@/lib/insertFiles";
import { calloutTypes } from "@/components/editor/extensions";

function Group({ label, children, anchor }: { label: string; children: ReactNode; anchor?: string }) {
  return (
    <div data-anchor={anchor} className="flex shrink-0 flex-col items-center justify-between gap-1 border-r border-line pr-3 last:border-0">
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
        (text ? "h-12 min-w-12 [@media(pointer:coarse)]:h-14" : "h-9 [@media(pointer:coarse)]:h-11")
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

type BtnProps = {
  icon: LucideIcon;
  label: string;
  text?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
};

const toolCls = (text?: string, active?: boolean) =>
  "flex min-w-9 flex-col items-center justify-center gap-0.5 rounded-md px-1.5 py-1 transition-colors disabled:pointer-events-none disabled:opacity-40 [@media(pointer:coarse)]:min-w-11 " +
  (active ? "bg-accent-soft text-accent " : "text-muted hover:bg-surface2 hover:text-text ") +
  (text ? "h-12 min-w-12 [@media(pointer:coarse)]:h-14" : "h-9 [@media(pointer:coarse)]:h-11");

function Btn({ icon: Icon, label, text, active, disabled, onClick }: BtnProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={toolCls(text, active)}
    >
      <Icon size={text ? 18 : 17} />
      {text && <span className="text-[10px] leading-none">{text}</span>}
    </button>
  );
}

const textColors = [
  { label: "Standard", value: "" },
  { label: "Violett", value: "#7c3aed" },
  { label: "Blau", value: "#2563eb" },
  { label: "Grün", value: "#16a34a" },
  { label: "Rot", value: "#dc2626" },
  { label: "Orange", value: "#d97706" },
  { label: "Grau", value: "#8a8a98" },
];
const highlightColors = [
  { label: "Gelb", value: "#fde68a" },
  { label: "Grün", value: "#bbf7d0" },
  { label: "Blau", value: "#bfdbfe" },
  { label: "Rosa", value: "#fbcfe8" },
];

function Schreiben() {
  const editor = useEditorStore((s) => s.editor);
  const setDialog = useUi((s) => s.setDialog);
  const st = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e
        ? {
            h1: e.isActive("heading", { level: 1 }),
            h2: e.isActive("heading", { level: 2 }),
            h3: e.isActive("heading", { level: 3 }),
            bold: e.isActive("bold"),
            italic: e.isActive("italic"),
            underline: e.isActive("underline"),
            strike: e.isActive("strike"),
            code: e.isActive("code"),
            highlight: e.isActive("highlight"),
            color: (e.getAttributes("textStyle").color as string | undefined) ?? "",
            bullet: e.isActive("bulletList"),
            ordered: e.isActive("orderedList"),
            task: e.isActive("taskList"),
            link: e.isActive("link"),
            quote: e.isActive("blockquote"),
            codeBlock: e.isActive("codeBlock"),
            table: e.isActive("table"),
            image: e.isActive("image"),
            imgW: Number(e.getAttributes("image").width ?? 100),
            file: e.isActive("fileAttachment"),
            callout: e.isActive("callout"),
            calloutType: (e.getAttributes("callout").type as string | undefined) ?? "",
            details: e.isActive("details"),
            canUndo: e.can().undo(),
            canRedo: e.can().redo(),
          }
        : null,
  });
  const off = !editor;
  const imgInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const setFormula = useEditorStore((s) => s.setFormula);
  const setImageEdit = useEditorStore((s) => s.setImageEdit);
  const anchor = st?.table ? "table" : st?.image ? "image" : st?.file ? "file" : null;
  useEffect(() => {
    if (anchor) document.querySelector(`[data-anchor="${anchor}"]`)?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [anchor]);
  const pick = (kind: "image" | "file") => (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    if (editor && files.length) void insertFiles(editor, files, kind);
  };
  const openFormula = () => {
    setFormula({ pos: null, latex: "", block: false });
    setDialog("formula");
  };
  const run = () => editor?.chain().focus();
  const styleLabel = st?.h1 ? "Überschrift 1" : st?.h2 ? "Überschrift 2" : st?.h3 ? "Überschrift 3" : "Absatz";

  const styleItems: MenuItem[] = [
    { label: "Absatz", icon: Pilcrow, checked: styleLabel === "Absatz", onSelect: () => run()?.setParagraph().run() },
    { label: "Überschrift 1", icon: Heading1, checked: !!st?.h1, onSelect: () => run()?.setHeading({ level: 1 }).run() },
    { label: "Überschrift 2", icon: Heading2, checked: !!st?.h2, onSelect: () => run()?.setHeading({ level: 2 }).run() },
    { label: "Überschrift 3", icon: Heading3, checked: !!st?.h3, onSelect: () => run()?.setHeading({ level: 3 }).run() },
  ];
  const colorItems: MenuItem[] = textColors.map((c) => ({
    label: c.label,
    swatch: c.value || "var(--text)",
    checked: (st?.color ?? "") === c.value,
    onSelect: () => (c.value ? run()?.setColor(c.value).run() : run()?.unsetColor().run()),
  }));
  const highlightItems: MenuItem[] = [
    ...highlightColors.map((c) => ({
      label: c.label,
      swatch: c.value,
      onSelect: () => run()?.setHighlight({ color: c.value }).run(),
    })),
    { divider: true },
    { label: "Hervorhebung entfernen", icon: Eraser, onSelect: () => run()?.unsetHighlight().run() },
  ];
  const calloutItems: MenuItem[] = [
    ...calloutTypes.map((c) => ({
      label: c.label,
      swatch: c.color,
      checked: st?.calloutType === c.id,
      onSelect: () => (st?.callout ? run()?.updateAttributes("callout", { type: c.id }).run() : run()?.wrapIn("callout", { type: c.id }).run()),
    })),
    ...(st?.callout ? [{ divider: true } as MenuItem, { label: "Callout entfernen", icon: Eraser, onSelect: () => run()?.lift("callout").run() } as MenuItem] : []),
  ];
  const menuCls = (active?: boolean) =>
    "flex h-9 items-center gap-1 rounded-md px-1.5 transition-colors [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:min-w-11 [@media(pointer:coarse)]:justify-center " +
    (active ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface2 hover:text-text");

  return (
    <>
      <input ref={imgInput} type="file" accept="image/*" multiple hidden onChange={pick("image")} aria-hidden="true" tabIndex={-1} />
      <input ref={fileInput} type="file" multiple hidden onChange={pick("file")} aria-hidden="true" tabIndex={-1} />
      <Group label="Absatz">
        <Menu
          label="Absatzstil"
          keepFocus
          width={210}
          items={styleItems}
          className="flex h-9 items-center gap-1.5 rounded-md border border-line px-2.5 text-sm text-text hover:bg-surface2 disabled:opacity-40 [@media(pointer:coarse)]:h-11"
          trigger={
            <>
              <Pilcrow size={15} className="text-muted" /> {styleLabel} <ChevronDown size={13} className="text-muted" />
            </>
          }
        />
        <Btn icon={Undo2} label="Rückgängig" disabled={off || !st?.canUndo} onClick={() => run()?.undo().run()} />
        <Btn icon={Redo2} label="Wiederholen" disabled={off || !st?.canRedo} onClick={() => run()?.redo().run()} />
      </Group>
      <Group label="Stil">
        <Btn icon={Bold} label="Fett" disabled={off} active={st?.bold} onClick={() => run()?.toggleBold().run()} />
        <Btn icon={Italic} label="Kursiv" disabled={off} active={st?.italic} onClick={() => run()?.toggleItalic().run()} />
        <Btn icon={Underline} label="Unterstrichen" disabled={off} active={st?.underline} onClick={() => run()?.toggleUnderline().run()} />
        <Btn icon={Strikethrough} label="Durchgestrichen" disabled={off} active={st?.strike} onClick={() => run()?.toggleStrike().run()} />
        <Menu label="Hervorhebung" keepFocus width={230} items={highlightItems} className={menuCls(st?.highlight)} trigger={<Highlighter size={17} />} />
        <Menu label="Textfarbe" keepFocus width={200} items={colorItems} className={menuCls(!!st?.color)} trigger={<Palette size={17} />} />
        <Btn icon={Code} label="Code im Text" disabled={off} active={st?.code} onClick={() => run()?.toggleCode().run()} />
      </Group>
      <Group label="Listen">
        <Btn icon={List} label="Aufzählung" disabled={off} active={st?.bullet} onClick={() => run()?.toggleBulletList().run()} />
        <Btn icon={ListOrdered} label="Nummerierte Liste" disabled={off} active={st?.ordered} onClick={() => run()?.toggleOrderedList().run()} />
        <Btn icon={ListChecks} label="Checkliste" disabled={off} active={st?.task} onClick={() => run()?.toggleTaskList().run()} />
      </Group>
      <Group label="Einfügen">
        <Btn icon={LinkIcon} label="Link einfügen" disabled={off} active={st?.link} onClick={() => setDialog("link")} />
        <Btn icon={ImageIcon} label="Bild einfügen" disabled={off} onClick={() => imgInput.current?.click()} />
        <Btn icon={Paperclip} label="Datei anhängen" disabled={off} onClick={() => fileInput.current?.click()} />
        <Btn
          icon={Table}
          label="Tabelle"
          disabled={off || !!st?.table}
          onClick={() => run()?.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
        />
        <Btn icon={Sigma} label="Formel" disabled={off} onClick={openFormula} />
        <Btn icon={Quote} label="Zitat" disabled={off} active={st?.quote} onClick={() => run()?.toggleBlockquote().run()} />
        <Menu label="Callout" keepFocus width={210} items={calloutItems} className={menuCls(st?.callout)} trigger={<Info size={17} />} />
        <Btn
          icon={ListCollapse}
          label="Toggle-Block"
          disabled={off}
          active={st?.details}
          onClick={() => (st?.details ? run()?.unsetDetails().run() : run()?.setDetails().run())}
        />
        <Btn icon={Minus} label="Trennlinie" disabled={off} onClick={() => run()?.setHorizontalRule().run()} />
        <Btn icon={SquareCode} label="Codeblock" disabled={off} active={st?.codeBlock} onClick={() => run()?.toggleCodeBlock().run()} />
      </Group>
      {st?.table && (
        <Group label="Tabelle" anchor="table">
          <Btn icon={Rows3} text="Zeile +" label="Zeile darunter einfügen" onClick={() => run()?.addRowAfter().run()} />
          <Btn icon={Columns3} text="Spalte +" label="Spalte rechts einfügen" onClick={() => run()?.addColumnAfter().run()} />
          <Btn icon={Rows3} text="Zeile ×" label="Zeile löschen" onClick={() => run()?.deleteRow().run()} />
          <Btn icon={Columns3} text="Spalte ×" label="Spalte löschen" onClick={() => run()?.deleteColumn().run()} />
          <Btn icon={Trash2} text="Tabelle ×" label="Tabelle löschen" onClick={() => run()?.deleteTable().run()} />
        </Group>
      )}
      {st?.image && (
        <Group label="Bild" anchor="image">
          <Btn
            icon={Crop}
            text="Bearbeiten"
            label="Bild bearbeiten"
            onClick={() => {
              const sel = editor?.state.selection;
              if (!editor || !sel || sel.empty) return;
              const att = editor.getAttributes("image").att as string | undefined;
              if (!att) return;
              setImageEdit({ pos: sel.from, att });
              setDialog("imageEdit");
            }}
          />
          {[25, 50, 75, 100].map((w) => (
            <Btn key={w} icon={ImageIcon} text={`${w} %`} label={`Bildbreite ${w} Prozent`} active={st.imgW === w} onClick={() => run()?.updateAttributes("image", { width: w }).run()} />
          ))}
          <Btn icon={Trash2} text="Entfernen" label="Bild entfernen" onClick={() => run()?.deleteSelection().run()} />
        </Group>
      )}
      {st?.file && (
        <Group label="Datei" anchor="file">
          <Btn icon={Download} text="Öffnen" label="Datei öffnen" onClick={() => void openAttachment(String(editor?.getAttributes("fileAttachment").att ?? ""))} />
          <Btn icon={Trash2} text="Entfernen" label="Datei entfernen" onClick={() => run()?.deleteSelection().run()} />
        </Group>
      )}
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
