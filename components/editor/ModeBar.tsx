"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowUpRight, Bold, Box, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Circle, Code, Copy, Eraser, FileOutput, FlipHorizontal, Grid3x3, Heading1,
  Highlighter, Image as ImageIcon, Info, Italic, Lasso, Layers, Link as LinkIcon, List, ListChecks, ListCollapse, ListOrdered,
  Magnet, Minus, Network, Paperclip, Pen, PenLine, Pilcrow, Palette, Quote, Redo2, RectangleHorizontal, Ruler,
  RulerDimensionLine, Scaling, Scissors, Shapes, Sigma, Slice, Spline, Square, SquareCode, Strikethrough, Table, Type,
  Underline, Undo2, PanelsTopLeft, Waypoints, Hand, Mic,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ALargeSmall, AlignCenter, AlignLeft, AlignRight, CircleHelp, Columns2, Columns3, Crop, Download, FilePlus2, Heading2, Heading3, Maximize2, PencilRuler, Rows3, Trash2, WandSparkles, WrapText } from "lucide-react";
import { useEditorState } from "@tiptap/react";
import { PanelLeft, PanelTop } from "lucide-react";
import { TableLinesPanel } from "@/components/editor/TableLines";
import type { FeatureKey } from "@/lib/plannedFeatures";
import { useUi, type Mode } from "@/store/ui";
import { isPane } from "@/lib/pane";
import { Planned } from "@/components/ui/Planned";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { useEditorStore } from "@/store/editor";
import { openAttachment } from "@/lib/attachments";
import { insertFiles } from "@/lib/insertFiles";
import { calloutTypes } from "@/components/editor/extensions";
import { insertDrawing, findDrawing } from "@/components/editor/drawingNode";
import { insertFreehand } from "@/components/editor/freehandNode";
import { insertMindmap } from "@/components/editor/mindmapNode";
import { useFree } from "@/components/free/store";
import { FREE_COLORS, FREE_SIZES, type FreeBg, type FreeTool } from "@/lib/free/types";
import { newPageAndOpen } from "@/lib/uiActions";
import { useWorkspaces } from "@/lib/hooks";
import { Tour, tourDone, type TourStep } from "@/components/ui/Tour";
import { alignText, indentSel, isolateLine, setHeadingLine } from "@/components/editor/textExtras";
import { IndentDecrease, IndentIncrease, ListTree, TableOfContents, TextSearch } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { SHEET_BGS, setPageSheet, sheetOf } from "@/lib/sheetStyle";
import { usePhoneView } from "@/lib/phoneView";
import { useVoice } from "@/lib/voice";
import {
  BG_KEYS, TABLE_TEMPLATES, filterOf, insertSum, insertTemplate, moveColumn, moveRow, setAlign, setBg, setBodyAlign, setColWidth, setFilter, setHeadAlign, setZebra,
  sortColumn, tableState, type Bg,
} from "@/components/editor/tableExtras";
import { ArrowDownAZ, ArrowUpAZ, ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Filter, PaintBucket, StretchHorizontal } from "lucide-react";

const BG_LABEL: Record<Bg, { label: string; color: string }> = {
  gelb: { label: "Gelb", color: "#fde68a" },
  gruen: { label: "Grün", color: "#bbf7d0" },
  blau: { label: "Blau", color: "#bfdbfe" },
  rot: { label: "Rot", color: "#fecaca" },
  grau: { label: "Grau", color: "#e5e7eb" },
};

function Group({ label, children, anchor }: { label: string; children: ReactNode; anchor?: string }) {
  return (
    <div data-anchor={anchor} data-group={label} className="flex shrink-0 flex-col items-center justify-between gap-1 border-r border-line pr-3 last:border-0">
      <div className="flex items-center gap-0.5">{children}</div>
      <span className="nodra-group-label text-[10px] font-medium uppercase tracking-wide text-muted">{label}</span>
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
  const [linesOpen, setLinesOpen] = useState(false);
  const phone = usePhoneView();
  const editor = useEditorStore((s) => s.editor);
  const voice = useVoice(editor);
  const setDialog = useUi((s) => s.setDialog);
  const besideAtt = useUi((s) => s.beside?.att);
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
            side: e.isActive("sideNote"),
            color: (e.getAttributes("textStyle").color as string | undefined) ?? "",
            bullet: e.isActive("bulletList"),
            ordered: e.isActive("orderedList"),
            task: e.isActive("taskList"),
            link: e.isActive("link"),
            quote: e.isActive("blockquote"),
            codeBlock: e.isActive("codeBlock"),
            table: e.isActive("table"),
            tbl: tableState(e),
            image: e.isActive("image"),
            drawing: e.isActive("drawing"),
            imgW: Number(e.getAttributes("image").width ?? 100),
            align: (e.getAttributes("heading").align ?? e.getAttributes("paragraph").align ?? null) as "center" | "right" | null,
            imgAlign: String(e.getAttributes("image").align ?? "center"),
            imgWrap: !!e.getAttributes("image").wrap,
            imgAnn: !!e.getAttributes("image").ann,
            file: e.isActive("fileAttachment"),
            callout: e.isActive("callout"),
            calloutType: (e.getAttributes("callout").type as string | undefined) ?? "",
            details: e.isActive("details"),
            hr: e.isActive("horizontalRule"),
            hrThick: Number(e.getAttributes("horizontalRule").thick ?? 2),
            hrWidth: Number(e.getAttributes("horizontalRule").width ?? 100),
            olKind: String(e.getAttributes("orderedList").kind ?? "1"),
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
  const anchor = st?.table ? "table" : st?.image ? "image" : st?.file ? "file" : st?.drawing ? "drawing" : null;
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
  const run = () => editor?.chain().focus(null, { scrollIntoView: false });
  const styleLabel = st?.h1 ? "Überschrift 1" : st?.h2 ? "Überschrift 2" : st?.h3 ? "Überschrift 3" : "Absatz";

  // Überschrift gilt nur für die Zeile mit dem Cursor (Zeilen mit Umschalt+Enter werden dort getrennt)
  const styleItems: MenuItem[] = [
    { label: "Absatz", icon: Pilcrow, checked: styleLabel === "Absatz", onSelect: () => editor && setHeadingLine(editor, 0) },
    { label: "Überschrift 1", icon: Heading1, checked: !!st?.h1, onSelect: () => editor && setHeadingLine(editor, 1) },
    { label: "Überschrift 2", icon: Heading2, checked: !!st?.h2, onSelect: () => editor && setHeadingLine(editor, 2) },
    { label: "Überschrift 3", icon: Heading3, checked: !!st?.h3, onSelect: () => editor && setHeadingLine(editor, 3) },
  ];
  const olItems: MenuItem[] = (
    [
      ["1", "1, 2, 3"],
      ["a", "a, b, c"],
      ["A", "A, B, C"],
      ["i", "i, ii, iii"],
      ["I", "I, II, III"],
    ] as const
  ).map(([k, l]) => ({
    label: l,
    checked: !!st?.ordered && st.olKind === k,
    onSelect: () => {
      if (!editor) return;
      if (!editor.isActive("orderedList")) editor.chain().focus(null, { scrollIntoView: false }).toggleOrderedList().run();
      editor.chain().focus(null, { scrollIntoView: false }).updateAttributes("orderedList", { kind: k }).run();
    },
  }));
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
  const tbl = st?.tbl ?? null;
  const tableItems: MenuItem[] = TABLE_TEMPLATES.map((t) => ({
    label: t.title,
    onSelect: () => editor && insertTemplate(editor, t.id),
  }));
  const bgItems: MenuItem[] = [
    ...BG_KEYS.map((k) => ({ label: BG_LABEL[k].label, swatch: BG_LABEL[k].color, checked: tbl?.bg === k, onSelect: () => editor && setBg(editor, k) })),
    { divider: true } as MenuItem,
    { label: "Ohne Farbe", icon: Eraser, onSelect: () => editor && setBg(editor, null) },
  ];
  const alignItems = (cur: "left" | "center" | "right" | null, set: (a: "left" | "center" | "right" | null) => void): MenuItem[] => [
    { label: "Linksbündig", icon: AlignLeft, checked: !cur || cur === "left", onSelect: () => set(null) },
    { label: "Zentriert", icon: AlignCenter, checked: cur === "center", onSelect: () => set("center") },
    { label: "Rechtsbündig", icon: AlignRight, checked: cur === "right", onSelect: () => set("right") },
  ];
  const widthItems: MenuItem[] = [
    { label: "Schmal", onSelect: () => editor && setColWidth(editor, 80) },
    { label: "Normal", onSelect: () => editor && setColWidth(editor, 140) },
    { label: "Breit", onSelect: () => editor && setColWidth(editor, 240) },
    { divider: true } as MenuItem,
    { label: "Automatisch", onSelect: () => editor && setColWidth(editor, null) },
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
        <Btn icon={ALargeSmall} label="Side Note: grau, klein, kursiv" disabled={off} active={st?.side} onClick={() => run()?.toggleMark("sideNote").run()} />
        <Btn icon={Code} label="Code im Text" disabled={off} active={st?.code} onClick={() => run()?.toggleCode().run()} />
      </Group>
      <Group label="Listen">
        <Btn icon={List} label="Aufzählung" disabled={off} active={st?.bullet} onClick={() => run()?.toggleBulletList().run()} />
        <Btn icon={ListOrdered} label="Nummerierte Liste" disabled={off} active={st?.ordered} onClick={() => run()?.toggleOrderedList().run()} />
        <Menu label="Art der Nummerierung" keepFocus width={170} items={olItems} className={menuCls(st?.ordered && st.olKind !== "1")} trigger={<ChevronDown size={14} />} />
        <Btn icon={IndentIncrease} label="Einrücken (Tab)" disabled={off} onClick={() => editor && (editor.isActive("listItem") || editor.isActive("taskItem") ? (isolateLine(editor, 2), run()?.sinkListItem(editor.isActive("taskItem") ? "taskItem" : "listItem").run()) : (isolateLine(editor), indentSel(editor, 1)))} />
        <Btn icon={IndentDecrease} label="Ausrücken (Umschalt+Tab)" disabled={off} onClick={() => editor && (editor.isActive("listItem") || editor.isActive("taskItem") ? (isolateLine(editor, 2), run()?.liftListItem(editor.isActive("taskItem") ? "taskItem" : "listItem").run()) : (isolateLine(editor), indentSel(editor, -1)))} />
        <Menu label="Text ausrichten" keepFocus width={190} items={alignItems(st?.align ?? null, (a) => editor && alignText(editor, a))} className={menuCls(!!st?.align)} trigger={st?.align === "center" ? <AlignCenter size={17} /> : st?.align === "right" ? <AlignRight size={17} /> : <AlignLeft size={17} />} />
        <Btn icon={ListChecks} label="Checkliste" disabled={off} active={st?.task} onClick={() => run()?.toggleTaskList().run()} />
      </Group>
      <Group label="Einfügen">
        <Btn icon={LinkIcon} label="Link einfügen" disabled={off} active={st?.link} onClick={() => setDialog("link")} />
        <Btn icon={ImageIcon} label="Bild einfügen" disabled={off} onClick={() => imgInput.current?.click()} />
        <Btn icon={Paperclip} label="Datei anhängen" disabled={off} onClick={() => fileInput.current?.click()} />
        {voice.supported && <Btn icon={voice.on ? Square : Mic} text={voice.on ? `${Math.floor(voice.secs / 60)}:${String(voice.secs % 60).padStart(2, "0")}` : undefined} label={voice.on ? "Aufnahme beenden und einfügen" : "Sprachnotiz aufnehmen"} disabled={off} active={voice.on} onClick={() => void voice.toggle()} />}
        <Btn
          icon={Table}
          label="Tabelle"
          disabled={off || !!st?.table}
          onClick={() => run()?.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
        />
        <Menu label="Tabellen-Vorlage" keepFocus width={220} items={tableItems} className={menuCls(false)} trigger={<ChevronDown size={14} />} />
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
        <Btn icon={TableOfContents} label="Inhaltsverzeichnis" disabled={off} onClick={() => run()?.insertContent({ type: "toc" }).run()} />
        <Btn icon={SquareCode} label="Codeblock" disabled={off} active={st?.codeBlock} onClick={() => run()?.toggleCodeBlock().run()} />
      </Group>
      {st?.table && tbl && (
        <Group label="Tabelle" anchor="table">
          <Btn icon={Rows3} text="Zeile +" label="Zeile darunter einfügen" onClick={() => run()?.addRowAfter().run()} />
          <Btn icon={Columns3} text="Spalte +" label="Spalte rechts einfügen" onClick={() => run()?.addColumnAfter().run()} />
          <Btn icon={Rows3} text="Zeile ×" label="Zeile löschen" onClick={() => run()?.deleteRow().run()} />
          <Btn icon={Columns3} text="Spalte ×" label="Spalte löschen" onClick={() => run()?.deleteColumn().run()} />
          <Btn icon={Trash2} text="Tabelle ×" label="Tabelle löschen" onClick={() => run()?.deleteTable().run()} />
        </Group>
      )}
      {st?.table && tbl && (
        <Group label="Zellen" anchor="table-cells">
          <Btn icon={AlignLeft} label="Linksbündig" active={tbl.align === "left"} onClick={() => editor && setAlign(editor, tbl.align === "left" ? null : "left")} />
          <Btn icon={AlignCenter} label="Zentriert" active={tbl.align === "center"} onClick={() => editor && setAlign(editor, tbl.align === "center" ? null : "center")} />
          <Btn icon={AlignRight} label="Rechtsbündig" active={tbl.align === "right"} onClick={() => editor && setAlign(editor, tbl.align === "right" ? null : "right")} />
          <Menu label="Zellfarbe" keepFocus width={180} items={bgItems} className={menuCls(!!tbl.bg)} trigger={<PaintBucket size={17} />} />
          <Menu label="Spaltenbreite" keepFocus width={170} items={widthItems} className={menuCls(false)} trigger={<StretchHorizontal size={17} />} />
          <Btn icon={Rows3} text="Streifen" label="Zeilen abwechselnd einfärben" active={tbl.zebra} onClick={() => editor && setZebra(editor, !tbl.zebra)} />
        </Group>
      )}
      {st?.table && tbl && (
        <Group label="Tabellenstil" anchor="table-style">
          <Btn icon={PanelTop} text="Kopfzeile" label="Erste Zeile als Kopfzeile" active={tbl.headRow} onClick={() => run()?.toggleHeaderRow().run()} />
          <Btn icon={PanelLeft} text="Kopfspalte" label="Erste Spalte als Kopfspalte" active={tbl.headCol} onClick={() => run()?.toggleHeaderColumn().run()} />
          <Menu label="Kopfzeile ausrichten" keepFocus width={190} items={alignItems(tbl.headAlign, (a) => editor && setHeadAlign(editor, a))} className={menuCls(!!tbl.headAlign)} trigger={<span className="flex items-center gap-1"><PanelTop size={15} />{tbl.headAlign === "center" ? <AlignCenter size={15} /> : tbl.headAlign === "right" ? <AlignRight size={15} /> : <AlignLeft size={15} />}</span>} />
          <Menu label="Inhalt ausrichten" keepFocus width={190} items={alignItems(tbl.bodyAlign, (a) => editor && setBodyAlign(editor, a))} className={menuCls(!!tbl.bodyAlign)} trigger={<span className="flex items-center gap-1"><Rows3 size={15} />{tbl.bodyAlign === "center" ? <AlignCenter size={15} /> : tbl.bodyAlign === "right" ? <AlignRight size={15} /> : <AlignLeft size={15} />}</span>} />
          <Btn icon={Grid3x3} text="Linien" label="Linien der Tabelle einstellen" active={linesOpen || !!tbl.lines} onClick={() => setLinesOpen((o) => !o)} />
        </Group>
      )}
      {linesOpen && st?.table && tbl && editor && <TableLinesPanel editor={editor} lines={tbl.lines} onClose={() => setLinesOpen(false)} />}
      {st?.table && tbl && (
        <Group label="Ordnen" anchor="table-order">
          <Btn icon={ArrowUp} label="Zeile nach oben" disabled={!tbl.canSort || tbl.row <= 1} onClick={() => editor && moveRow(editor, -1)} />
          <Btn icon={ArrowDown} label="Zeile nach unten" disabled={!tbl.canSort || tbl.row >= tbl.rows - 1} onClick={() => editor && moveRow(editor, 1)} />
          <Btn icon={ArrowLeft} label="Spalte nach links" disabled={!tbl.canSort || tbl.col <= 0} onClick={() => editor && moveColumn(editor, -1)} />
          <Btn icon={ArrowRight} label="Spalte nach rechts" disabled={!tbl.canSort || tbl.col >= tbl.cols - 1} onClick={() => editor && moveColumn(editor, 1)} />
          <Btn icon={ArrowUpAZ} label="Spalte aufsteigend sortieren" disabled={!tbl.canSort} onClick={() => editor && sortColumn(editor, "asc")} />
          <Btn icon={ArrowDownAZ} label="Spalte absteigend sortieren" disabled={!tbl.canSort} onClick={() => editor && sortColumn(editor, "desc")} />
          <label className="flex h-9 items-center gap-1 rounded-md px-1.5 text-muted [@media(pointer:coarse)]:h-11">
            <Filter size={15} />
            <input
              data-testid="table-filter"
              aria-label="Zeilen filtern"
              placeholder="Filter"
              value={tbl.filter}
              onChange={(e) => editor && setFilter(editor, e.target.value)}
              className="h-7 w-20 rounded border border-line bg-surface px-1.5 text-xs text-text outline-none focus:border-accent"
            />
          </label>
          <Btn icon={Sigma} text="Σ Summe" label="Summe unter die Spalte setzen" onClick={() => editor && insertSum(editor)} />
          {tbl.stats && <span data-testid="table-stats" className="max-w-[16rem] truncate px-2 text-[11px] text-muted" title={tbl.stats.text}>{tbl.stats.where}: {tbl.stats.text}</span>}
        </Group>
      )}
      {st?.drawing && (
        <Group label="Zeichnung" anchor="drawing">
          <Btn
            icon={PencilRuler}
            text={phone ? "Ansehen" : "Bearbeiten"}
            label={phone ? "Zeichnung ansehen" : "Zeichnung bearbeiten"}
            onClick={() => {
              const sel = editor?.state.selection;
              if (!editor || !sel) return;
              const id = editor.getAttributes("drawing").id as string | undefined;
              const hit = id ? findDrawing(editor, sel.from, id) : null;
              if (hit && id) useEditorStore.getState().setDrawEdit({ pos: hit.pos, id });
            }}
          />
          <Btn icon={Trash2} text="Entfernen" label="Zeichnung entfernen" onClick={() => run()?.deleteSelection().run()} />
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
          <Btn
            icon={WandSparkles}
            text="Blatt erkennen"
            label="Blatt automatisch erkennen und entzerren"
            onClick={() => {
              const sel = editor?.state.selection;
              if (!editor || !sel || sel.empty) return;
              const att = editor.getAttributes("image").att as string | undefined;
              if (!att) return;
              setImageEdit({ pos: sel.from, att, auto: true });
              setDialog("imageEdit");
            }}
          />
          <Btn
            icon={PenLine}
            text="Ausfüllen"
            label="Auf dem Bild schreiben und malen"
            active={st.imgAnn}
            onClick={() => {
              const sel = editor?.state.selection;
              if (!editor || !sel || sel.empty) return;
              const a = editor.getAttributes("image");
              if (!a.att) return;
              window.dispatchEvent(new CustomEvent("nodra-image-annotate", { detail: { pos: sel.from, att: a.att, ann: a.ann ?? null } }));
            }}
          />
          {!isPane() && (
            <Btn
              icon={Columns2}
              text="Daneben"
              label="Bild neben der Seite zeigen"
              active={!!besideAtt && besideAtt === editor?.getAttributes("image").att}
              onClick={() => {
                const a = editor?.getAttributes("image");
                if (!a?.att) return;
                const ui = useUi.getState();
                ui.setBeside(ui.beside?.att === a.att ? null : { att: a.att, ann: a.ann ?? null });
              }}
            />
          )}
          <Btn
            icon={Maximize2}
            text="Vollbild"
            label="Bild im Vollbild ansehen"
            onClick={() => {
              const a = editor?.getAttributes("image");
              if (a?.att) window.dispatchEvent(new CustomEvent("nodra-image-view", { detail: { att: a.att, ann: a.ann ?? null } }));
            }}
          />
          {[25, 33, 50, 66, 75, 100].map((w) => (
            <Btn key={w} icon={ImageIcon} text={`${w} %`} label={`Bildbreite ${w} Prozent`} active={st.imgW === w} onClick={() => run()?.updateAttributes("image", { width: w }).run()} />
          ))}
          {(
            [
              ["left", AlignLeft, "Links"],
              ["center", AlignCenter, "Mitte"],
              ["right", AlignRight, "Rechts"],
            ] as const
          ).map(([a, I, t]) => (
            <Btn key={a} icon={I} text={t} label={`Bild ${t.toLowerCase()} ausrichten`} active={st.imgAlign === a} onClick={() => run()?.updateAttributes("image", { align: a, wrap: a === "center" ? false : st.imgWrap }).run()} />
          ))}
          <Btn
            icon={WrapText}
            text="Textumfluss"
            label="Text fließt neben dem Bild"
            active={st.imgWrap}
            onClick={() => run()?.updateAttributes("image", { wrap: !st.imgWrap, align: st.imgAlign === "center" ? "left" : st.imgAlign, width: !st.imgWrap && st.imgW > 66 ? 50 : st.imgW }).run()}
          />
          <Btn icon={Trash2} text="Entfernen" label="Bild entfernen" onClick={() => run()?.deleteSelection().run()} />
        </Group>
      )}
      {st?.hr && (
        <Group label="Trennlinie" anchor="hr">
          {[1, 2, 3, 5].map((t) => (
            <Btn key={t} icon={Minus} text={`${t} px`} label={`Stärke ${t} Pixel`} active={st.hrThick === t} onClick={() => run()?.updateAttributes("horizontalRule", { thick: t }).run()} />
          ))}
          {[25, 50, 75, 100].map((w) => (
            <Btn key={w} icon={Minus} text={`${w} %`} label={`Trennlinie ${w} Prozent breit`} active={st.hrWidth === w} onClick={() => run()?.updateAttributes("horizontalRule", { width: w }).run()} />
          ))}
          <Btn icon={Trash2} text="Entfernen" label="Trennlinie entfernen" onClick={() => run()?.deleteSelection().run()} />
        </Group>
      )}
      {st?.file && (
        <Group label="Datei" anchor="file">
          <Btn icon={Download} text="Öffnen" label="Datei öffnen" onClick={() => void openAttachment(String(editor?.getAttributes("fileAttachment").att ?? ""))} />
          <Btn icon={Trash2} text="Entfernen" label="Datei entfernen" onClick={() => run()?.deleteSelection().run()} />
        </Group>
      )}
      <Group label="Blöcke">
        <Btn icon={PenLine} label="Freihand-Fläche einfügen" disabled={off} onClick={() => editor && insertFreehand(editor)} />
        <Btn icon={Network} label="Mindmap einfügen" disabled={off} onClick={() => editor && insertMindmap(editor)} />
        {!phone && <Btn icon={Ruler} label="Zeichenblatt einfügen" disabled={off} onClick={() => editor && insertDrawing(editor)} />}
      </Group>
      <PageGroup />
    </>
  );
}

/** Blattvorlage der Seite (Suchen und Gliederung sitzen in der Tab-Zeile) */
function PageGroup() {
  const pageId = useUi((s) => s.pageId);
  const page = useLiveQuery(() => (pageId ? db.pages.get(pageId) : undefined), [pageId]);
  const sh = sheetOf(page);
  const items: MenuItem[] = [
    ...SHEET_BGS.map(([k, l]) => ({ label: l, checked: sh.bg === k, onSelect: () => pageId && void setPageSheet(pageId, { bg: k }) })),
    { divider: true },
    { label: "In Seiten (DIN A4)", checked: sh.paged, onSelect: () => pageId && void setPageSheet(pageId, { paged: !sh.paged }) },
  ];
  return (
    <Group label="Seite">
      <Menu
        label="Blattvorlage"
        width={210}
        items={items}
        className={"flex h-9 items-center gap-1 rounded-md px-1.5 text-muted transition-colors hover:bg-surface2 hover:text-text [@media(pointer:coarse)]:h-11"}
        trigger={
          <>
            <Grid3x3 size={17} />
            <ChevronDown size={13} />
          </>
        }
      />
    </Group>
  );
}

const FREE_TOUR: TourStep[] = [
  { title: "Freihand", text: "Freihand-Flächen liegen mitten im Text oder sind eine eigene Seite. Gezeichnet wird mit Stift, Finger oder Maus, die Fläche wächst nach unten mit." },
  { sel: '[data-group="Werkzeuge"]', title: "Werkzeuge", text: "Stift mit Druckstärke, Marker (durchscheinend, zum Hervorheben), Radierer: über Striche wischen löscht sie ganz.\nAuswahl: frei umkreisen, dann verschieben, duplizieren oder löschen." },
  { sel: '[data-group="Farbe"]', title: "Farbe und Stärke", text: "Eine Farbe antippen schaltet vom Radierer oder der Auswahl zurück auf den Stift. Daneben die Stärken." },
  { sel: '[data-group="Formen"]', title: "Formen", text: "Linie, Pfeil, Rechteck, Kreis: ziehen. Mit gedrückter Umschalttaste werden Linien waagrecht oder senkrecht und Rechteck und Kreis gleichmäßig." },
  { sel: '[data-group="Fläche"]', title: "Fläche", text: "Hintergrund leer, kariert, liniert oder gepunktet. Wer unten weiterzeichnet, bekommt automatisch Platz, „Mehr Platz unten“ gibt sofort welchen." },
  { sel: '[data-group="Bearbeiten"]', title: "Finger und Handballen", text: "Freihand hat ein eigenes Rückgängig. „Finger zeichnet“ oder „Finger scrollt“: im zweiten Fall zeichnen nur Stift und Maus. Nach dem Stift werden Berührungen 0,7 s lang ignoriert, so stört der Handballen nicht." },
  { sel: '[data-group="Einfügen"]', title: "Einfügen", text: "„Fläche“ setzt eine Freihand-Fläche an die Stelle im Text, „Neue Seite“ legt eine eigene Freihand-Seite an. Im Modus Schreiben ist die Fläche nur zum Ansehen, „Bearbeiten“ an der Fläche schaltet hierher." },
];

function Freihand() {
  const f = useFree();
  const [tour, setTour] = useState(false);
  const [fresh] = useState(() => !tourDone("freihand"));
  const api = f.api;
  const editor = useEditorStore((s) => s.editor);
  const pageId = useUi((s) => s.pageId);
  const ws = useWorkspaces().active?.id;
  const T = ({ t, icon, text }: { t: FreeTool; icon: LucideIcon; text: string }) => <Btn icon={icon} text={text} label={text} active={f.tool === t} onClick={() => f.set({ tool: t })} />;
  return (
    <>
      <Group label="Werkzeuge">
        <T t="pen" icon={Pen} text="Stift" />
        <T t="marker" icon={Highlighter} text="Marker" />
        <T t="eraser" icon={Eraser} text="Radierer" />
        <T t="lasso" icon={Lasso} text="Auswahl" />
      </Group>
      <Group label="Farbe">
        {FREE_COLORS.map((c) => (
          <button key={c} type="button" aria-label={"Farbe " + c} aria-pressed={f.color === c} data-color={c} onMouseDown={(e) => e.preventDefault()} onClick={() => f.set({ color: c, tool: f.tool === "eraser" || f.tool === "lasso" ? "pen" : f.tool })} className={"flex h-9 w-7 items-center justify-center rounded-md hover:bg-surface2 [@media(pointer:coarse)]:h-11 " + (f.color === c ? "bg-accent-soft" : "")}>
            <span className={"h-4 w-4 rounded-full border " + (f.color === c ? "border-accent ring-2 ring-accent/40" : "border-line")} style={{ background: c }} />
          </button>
        ))}
      </Group>
      <Group label="Stärke">
        {FREE_SIZES.map((w) => (
          <button key={w} type="button" aria-label={"Stärke " + w} aria-pressed={f.size === w} onMouseDown={(e) => e.preventDefault()} onClick={() => f.set({ size: w })} className={"flex h-9 w-8 items-center justify-center rounded-md hover:bg-surface2 [@media(pointer:coarse)]:h-11 " + (f.size === w ? "bg-accent-soft" : "")}>
            <span className="rounded-full bg-text" style={{ height: Math.max(2, w / 1.4), width: 18 }} />
          </button>
        ))}
      </Group>
      <Group label="Formen">
        <Btn icon={Minus} label="Linie" active={f.tool === "line"} onClick={() => f.set({ tool: "line" })} />
        <Btn icon={ArrowUpRight} label="Pfeil" active={f.tool === "arrow"} onClick={() => f.set({ tool: "arrow" })} />
        <Btn icon={Square} label="Rechteck" active={f.tool === "rect"} onClick={() => f.set({ tool: "rect" })} />
        <Btn icon={Circle} label="Kreis" active={f.tool === "ellipse"} onClick={() => f.set({ tool: "ellipse" })} />
      </Group>
      <Group label="Fläche">
        {(
          [
            ["leer", Square, "Leer"],
            ["kariert", Grid3x3, "Kariert"],
            ["liniert", List, "Liniert"],
            ["punkte", Waypoints, "Punkte"],
          ] as [FreeBg, LucideIcon, string][]
        ).map(([b, I, l]) => (
          <Btn key={b} icon={I} label={l} active={api?.bg === b} disabled={!api} onClick={() => api?.setBg(b)} />
        ))}
        <Btn icon={ChevronDown} label="Mehr Platz unten" disabled={!api} onClick={() => api?.grow()} />
      </Group>
      <Group label="Bearbeiten">
        <Btn icon={Undo2} label="Rückgängig" disabled={!api?.canUndo} onClick={() => api?.undo()} />
        <Btn icon={Redo2} label="Wiederholen" disabled={!api?.canRedo} onClick={() => api?.redo()} />
        <Btn icon={Hand} text={f.finger ? "Finger zeichnet" : "Finger scrollt"} label="Mit dem Finger zeichnen oder scrollen" active={f.finger} onClick={() => f.set({ finger: !f.finger })} />
        <Tool k="handwritingToText" icon={Type} label="Handschrift in Text" />
      </Group>
      <Group label="Einfügen">
        <Btn icon={PenLine} text="Fläche" label="Freihand-Fläche einfügen" disabled={!editor} onClick={() => editor && insertFreehand(editor)} />
        <Btn icon={FilePlus2} text="Neue Seite" label="Neue Freihand-Seite" disabled={!ws} onClick={() => ws && void newPageAndOpen(ws, "freehand", "Neue Freihand-Seite")} />
      </Group>
      <Group label="Hilfe">
        <span className="relative">
          <Btn icon={CircleHelp} text="Einführung" label="Einführung Freihand" onClick={() => setTour(true)} />
          {fresh && !tour && !tourDone("freihand") && <span className="pointer-events-none absolute right-1 top-1 h-2 w-2 animate-pulse rounded-full bg-accent" />}
        </span>
      </Group>
      {tour && <Tour id="freihand" steps={FREE_TOUR} onClose={() => setTour(false)} />}
      {!pageId && <span />}
    </>
  );
}

function Zeichnen() {
  const editor = useEditorStore((s) => s.editor);
  const page = useUi((s) => s.pageId);
  const ws = useWorkspaces().active?.id;
  return (
    <>
      <Group label="Zeichenblatt">
        <Btn icon={Ruler} text="Einfügen" label="Zeichenblatt einfügen" disabled={!editor} onClick={() => editor && insertDrawing(editor)} />
        <Btn icon={FilePlus2} text="Neue Zeichnung" label="Neue Zeichnung als eigene Seite" disabled={!ws} onClick={() => ws && void newPageAndOpen(ws, "drawing", "Neue Zeichnung")} />
      </Group>
      <p className="max-w-64 self-center text-xs text-muted">{page ? "Gezeichnet wird im Vollbild: Zeichenblatt einfügen oder ein vorhandenes antippen." : ""}</p>
    </>
  );
}

const tabs: { id: Mode; label: string; icon: LucideIcon }[] = [
  { id: "schreiben", label: "Schreiben", icon: Type },
  { id: "freihand", label: "Freihand", icon: PenLine },
  { id: "zeichnen", label: "Zeichnen", icon: Ruler },
];

type Chip = { label: string; svg: string; left: number };

/** Die Leiste scrollt seitlich; ein weicher Rand zeigt, auf welcher Seite noch etwas kommt,
 *  und kleine Symbole der verdeckten Gruppen am Rand springen dorthin */
function Ribbon({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ l: false, r: false });
  const [chips, setChips] = useState<{ l: Chip[]; r: Chip[] }>({ l: [], r: [] });
  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const l = el.scrollLeft > 4;
    const r = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setEdge((e) => (e.l === l && e.r === r ? e : { l, r }));
    const box = el.getBoundingClientRect();
    const cl: Chip[] = [], cr: Chip[] = [];
    el.querySelectorAll<HTMLElement>(":scope > [data-group]").forEach((g) => {
      const b = g.getBoundingClientRect();
      const vis = Math.min(b.right, box.right) - Math.max(b.left, box.left);
      if (vis >= b.width * 0.6) return;
      const svg = g.querySelector("svg")?.outerHTML ?? "";
      const c = { label: g.dataset.group ?? "", svg, left: b.left - box.left + el.scrollLeft };
      if (b.left < box.left) cl.push(c);
      else cr.push(c);
    });
    const same = (x: Chip[], y: Chip[]) => x.length === y.length && x.every((c, i) => c.label === y[i]!.label);
    setChips((o) => {
      const nl = cl.slice(-3), nr = cr.slice(0, 3);
      return same(o.l, nl) && same(o.r, nr) ? o : { l: nl, r: nr };
    });
  }, []);
  useEffect(() => {
    measure();
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  });
  // zur Gruppe scrollen; ganz vorn immer bis zum Anschlag, damit kein Rest die Pille stehen lässt
  const jump = (left: number) => {
    const el = ref.current;
    if (!el) return;
    const target = left - 12 < 32 ? 0 : left - 12;
    const last = el.scrollWidth - el.clientWidth;
    el.scrollTo({ left: target > last - 32 ? last : target, behavior: "smooth" });
  };
  const fade = `linear-gradient(90deg, ${edge.l ? "transparent, #000 36px" : "#000, #000 0"}, ${edge.r ? "#000 calc(100% - 36px), transparent" : "#000 100%, #000"})`;
  const chipRow = (side: "l" | "r") => {
    const list = chips[side];
    return (
      <div
        data-testid={"ribbon-jump-" + side}
        aria-hidden={!list.length}
        className={
          "absolute top-1/2 z-10 flex -translate-y-1/2 items-center gap-0.5 rounded-full border border-line bg-surface/95 p-0.5 shadow-[var(--shadow)] backdrop-blur transition-all duration-200 ease-out motion-reduce:transition-none " +
          (side === "l" ? "left-1.5 " : "right-1.5 ") +
          (list.length ? "scale-100 opacity-100" : "pointer-events-none scale-90 opacity-0 " + (side === "l" ? "-translate-x-2" : "translate-x-2"))
        }
      >
        {side === "l" && <ChevronLeft size={14} className="ml-1 text-muted" />}
        {list.map((c) => (
          <button
            key={c.label}
            type="button"
            tabIndex={list.length ? 0 : -1}
            title={c.label}
            aria-label={"Zu " + c.label + " springen"}
            onClick={() => jump(c.left)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface2 hover:text-text active:scale-95 [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10 [&_svg]:h-[17px] [&_svg]:w-[17px]"
            dangerouslySetInnerHTML={{ __html: c.svg }}
          />
        ))}
        {side === "r" && <ChevronRight size={14} className="mr-1 text-muted" />}
      </div>
    );
  };
  return (
    <div className="relative">
      <div
        ref={ref}
        role="tabpanel"
        data-testid="ribbon"
        data-fade={(edge.l ? "l" : "") + (edge.r ? "r" : "") || undefined}
        onScroll={measure}
        style={edge.l || edge.r ? { maskImage: fade, WebkitMaskImage: fade } : undefined}
        className="scroll-thin relative mx-2 mb-1.5 mt-1 flex gap-3 overflow-x-auto rounded-2xl bg-chrome px-3 py-2 sm:px-4"
      >
        {children}
      </div>
      {chipRow("l")}
      {chipRow("r")}
    </div>
  );
}

export function ModeBar() {
  const mode = useUi((s) => s.mode);
  const setMode = useUi((s) => s.setMode);
  const ribbonOpen = useUi((s) => s.ribbonOpen);
  const toggleRibbon = useUi((s) => s.toggleRibbon);
  const panel = useUi((s) => s.panel);
  const setPanel = useUi((s) => s.setPanel);
  const hasEditor = !!useEditorStore((s) => s.editor);
  const phone = usePhoneView();
  const shown = phone ? tabs.filter((t) => t.id !== "zeichnen") : tabs;
  useEffect(() => {
    if (phone && mode === "zeichnen") setMode("schreiben");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone, mode]);

  return (
    <div className="shrink-0">
      <div className="flex items-center gap-1 px-2 sm:px-4">
        <div className="flex items-center gap-1" role="tablist" aria-label="Werkzeug-Modus">
        {shown.map(({ id, label, icon: Icon }) => {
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
                "flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-medium transition-colors " +
                (on ? "bg-surface2 text-accent" : "text-muted hover:bg-surface2 hover:text-text")
              }
            >
              <Icon size={16} /> {label}
            </button>
          );
        })}
        </div>
        <div className="flex-1" />
        {hasEditor && (
          <>
            <button
              type="button"
              aria-label="In der Seite suchen"
              title="In der Seite suchen (Strg+F)"
              onClick={() => window.dispatchEvent(new Event("nodra-find"))}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface2 hover:text-text active:scale-95 [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10"
            >
              <TextSearch size={17} />
            </button>
            <button
              type="button"
              aria-label="Gliederung"
              title="Gliederung"
              aria-pressed={panel === "outline"}
              onClick={() => setPanel(panel === "outline" ? null : "outline")}
              className={"inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors active:scale-95 [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10 " + (panel === "outline" ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface2 hover:text-text")}
            >
              <ListTree size={17} />
            </button>
            <span className="mx-0.5 h-4 w-px bg-line" aria-hidden />
          </>
        )}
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
        <Ribbon>
          {mode === "schreiben" && <Schreiben />}
          {mode === "freihand" && <Freihand />}
          {mode === "zeichnen" && <Zeichnen />}
        </Ribbon>
      )}
    </div>
  );
}
