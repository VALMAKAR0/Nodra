import { Extension, type Editor, type JSONContent } from "@tiptap/core";
import { Table, TableCell, TableHeader } from "@tiptap/extension-table";
import { Fragment, type Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { CellSelection, TableMap } from "@tiptap/pm/tables";
import { colName, compareCells, evalGrid, fmtResult, isFormula, shown, stats, type CellValue } from "@/lib/tableCalc";
import { useEditorStore } from "@/store/editor";
import { normalizeHex } from "@/lib/color";

// Tabellen: Aussehen (Streifen, Ausrichtung, Zellfarben), Rechnen (Formeln), Sortieren, Filtern, Vorlagen

export type Align = "left" | "center" | "right";
export const BG_KEYS = ["gelb", "gruen", "blau", "rot", "grau"] as const;
export type Bg = (typeof BG_KEYS)[number];

const cellAttrs = () => ({
  align: {
    default: null as Align | null,
    parseHTML: (el: HTMLElement) => (el.getAttribute("data-align") as Align | null) ?? null,
    renderHTML: (a: Record<string, unknown>) => (a.align ? { "data-align": String(a.align) } : {}),
  },
  bg: {
    // einer der festen Töne oder eine eigene Farbe (#rrggbb, z. B. aus einem importierten Dokument)
    default: null as Bg | null,
    parseHTML: (el: HTMLElement) => {
      const v = el.getAttribute("data-bg");
      return ((v?.startsWith("#") ? normalizeHex(v) : v) as Bg | null) ?? null;
    },
    renderHTML: (a: Record<string, unknown>) => {
      if (!a.bg) return {};
      const v = String(a.bg);
      return v.startsWith("#") ? { "data-bg": v, style: `--cell:${v}` } : { "data-bg": v };
    },
  },
});

export type LineKind = "o" | "h" | "v" | "s";
export type LineStyle = "solid" | "dashed" | "dotted";
export type LineDef = { on?: boolean; w?: number; st?: LineStyle; c?: string | null };
export type Lines = Partial<Record<LineKind, LineDef>>;

/** Bezeichnungen der vier Linienarten: Rahmen, innen waagerecht, innen senkrecht, Trennlinie zwischen Kopf und Inhalt */
export const LINE_KINDS: { id: LineKind; label: string; hint: string }[] = [
  { id: "o", label: "Rahmen", hint: "um die ganze Tabelle" },
  { id: "h", label: "Innen waagerecht", hint: "zwischen den Zeilen" },
  { id: "v", label: "Innen senkrecht", hint: "zwischen den Spalten" },
  { id: "s", label: "Kopf-Trennlinie", hint: "unter Kopfzeile und neben Kopfspalte" },
];
export const LINE_DEFAULT: Record<LineKind, Required<Pick<LineDef, "on" | "w" | "st">> & { c: string | null }> = {
  o: { on: true, w: 1, st: "solid", c: null },
  h: { on: true, w: 1, st: "solid", c: null },
  v: { on: true, w: 1, st: "solid", c: null },
  s: { on: true, w: 1, st: "solid", c: null },
};
export const lineOf = (lines: Lines | null | undefined, k: LineKind) => ({ ...LINE_DEFAULT[k], ...(lines?.[k] ?? {}) });
const STRONG = "color-mix(in srgb, var(--line) 60%, var(--text))";
const lineCss = (k: LineKind, d: LineDef) => {
  const l = { ...LINE_DEFAULT[k], ...d };
  if (!l.on) return "0 none";
  return `${l.w}px ${l.st} ${l.c ?? (k === "s" ? STRONG : "var(--line)")}`;
};

/** Linien aus importiertem HTML; nur Bekanntes übernehmen, die Werte landen im CSS */
export function parseLines(v: string | null): Lines | null {
  if (!v) return null;
  try {
    const src = JSON.parse(v) as Record<string, LineDef>;
    const out: Lines = {};
    for (const k of ["o", "h", "v", "s"] as LineKind[]) {
      const d = src[k];
      if (!d) continue;
      out[k] = {
        on: d.on !== false,
        ...(d.w ? { w: Math.max(1, Math.min(4, Number(d.w) || 1)) } : {}),
        ...(d.st === "dashed" || d.st === "dotted" || d.st === "solid" ? { st: d.st } : {}),
        ...(d.c ? { c: normalizeHex(d.c) } : {}),
      };
    }
    return Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}

export const StyledTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      zebra: {
        default: true,
        parseHTML: (el: HTMLElement) => el.getAttribute("data-zebra") !== "0",
        renderHTML: () => ({}),
      },
      headAlign: { default: null as Align | null, parseHTML: () => null, renderHTML: () => ({}) },
      bodyAlign: { default: null as Align | null, parseHTML: () => null, renderHTML: () => ({}) },
      lines: {
        default: null as Lines | null,
        parseHTML: (el: HTMLElement) => parseLines(el.getAttribute("data-lines")),
        renderHTML: (a: Record<string, unknown>) => (a.lines ? { "data-lines": JSON.stringify(a.lines) } : {}),
      },
    };
  },
  // Neue Zeilen übernehmen die Ausrichtung der Zellen daneben (sonst fängt jede Zeile wieder linksbündig an)
  addCommands() {
    const base = this.parent?.() as Record<string, () => (props: any) => boolean>;
    const wrap = (name: "addRowAfter" | "addRowBefore") => () => (props: any) => {
      const c = tableCtx(props.state);
      const ok = base[name]!()(props);
      if (!ok || !c || !props.dispatch) return ok;
      const after = name === "addRowAfter";
      const newRow = after ? c.rect.bottom : c.rect.top;
      const tr = props.tr as Transaction;
      const t = tr.doc.nodeAt(c.pos);
      if (!t || t.type.spec.tableRole !== "table") return ok;
      const map = TableMap.get(t);
      const isHead = (r: number) => {
        let all = true;
        for (let col = 0; col < map.width; col++) all = all && t.nodeAt(map.map[r * map.width + col]!)?.type.name === "tableHeader";
        return all;
      };
      let src = after ? newRow - 1 : newRow + 1;
      if (src < 0 || src >= map.height || isHead(src)) src = after ? newRow + 1 : newRow - 1;
      if (src < 0 || src >= map.height || isHead(src)) return ok;
      for (let col = 0; col < map.width; col++) {
        const so = map.map[src * map.width + col]!;
        const to = map.map[newRow * map.width + col]!;
        const a = t.nodeAt(so)?.attrs.align;
        const dst = t.nodeAt(to);
        if (a && dst && !dst.attrs.align) tr.setNodeMarkup(c.pos + 1 + to, undefined, { ...dst.attrs, align: a });
      }
      return ok;
    };
    return { ...base, addRowAfter: wrap("addRowAfter"), addRowBefore: wrap("addRowBefore") } as never;
  },
});
export const StyledCell = TableCell.extend({ addAttributes: function () { return { ...this.parent?.(), ...cellAttrs() }; } });
export const StyledHeader = TableHeader.extend({ addAttributes: function () { return { ...this.parent?.(), ...cellAttrs() }; } });

// ——— Tabelle im Dokument finden ———

type Ctx = {
  table: PMNode;
  pos: number; // Position der Tabelle
  map: TableMap;
  rect: { top: number; left: number; bottom: number; right: number }; // ausgewählte Zellen
};

export function tableCtx(state: EditorState): Ctx | null {
  const sel = state.selection;
  const $h = sel.$head;
  for (let d = $h.depth; d > 0; d--) {
    const n = $h.node(d);
    if (n.type.spec.tableRole !== "table") continue;
    const pos = $h.before(d);
    const map = TableMap.get(n);
    const start = pos + 1;
    let rect: Ctx["rect"];
    if (sel instanceof CellSelection) rect = map.rectBetween(sel.$anchorCell.pos - start, sel.$headCell.pos - start);
    else {
      let cellPos = -1;
      for (let k = $h.depth; k > d; k--) if ($h.node(k).type.spec.tableRole === "cell" || $h.node(k).type.spec.tableRole === "header_cell") cellPos = $h.before(k);
      if (cellPos < 0) return null;
      rect = map.findCell(cellPos - start);
    }
    return { table: n, pos, map, rect };
  }
  return null;
}

const cellText = (n: PMNode) => n.textBetween(0, n.content.size, " ").replace(/\s+/g, " ").trim();

/** Zellentexte als Raster (verbundene Zellen zählen nur an ihrem Ursprung) */
export function gridOf(table: PMNode, map = TableMap.get(table)) {
  const grid: string[][] = [];
  const offs: (number | null)[][] = [];
  for (let r = 0; r < map.height; r++) {
    grid.push([]);
    offs.push([]);
    for (let c = 0; c < map.width; c++) {
      const off = map.map[r * map.width + c]!;
      const same = (c > 0 && map.map[r * map.width + c - 1] === off) || (r > 0 && map.map[(r - 1) * map.width + c] === off);
      offs[r]!.push(same ? null : off);
      grid[r]!.push(same ? "" : cellText(table.nodeAt(off)!));
    }
  }
  return { grid, offs };
}

/** Kopfzeile/-spalte, Ausrichtung und Linien einer Tabelle als Attribute für das CSS */
function tableDeco(node: PMNode, map: TableMap): Record<string, string> {
  const head = (r: number, c: number) => node.nodeAt(map.map[r * map.width + c]!)?.type.name === "tableHeader";
  let hrow = map.height > 1;
  for (let c = 0; c < map.width; c++) hrow = hrow && head(0, c);
  let hcol = map.width > 1;
  for (let r = 0; r < map.height; r++) hcol = hcol && head(r, 0);
  const a: Record<string, string> = { "data-zebra": node.attrs.zebra === false ? "0" : "1" };
  let style = `--cols:${map.width}`;
  if (hrow) a["data-hrow"] = "1";
  if (hcol) a["data-hcol"] = "1";
  if (node.attrs.headAlign) a["data-ha"] = String(node.attrs.headAlign);
  if (node.attrs.bodyAlign) a["data-ba"] = String(node.attrs.bodyAlign);
  const lines = node.attrs.lines as Lines | null;
  if (lines) for (const k of ["o", "h", "v", "s"] as LineKind[]) if (lines[k]) style += `;--l${k}:${lineCss(k, lines[k]!)}`;
  a.style = style;
  return a;
}

// ——— Ansicht: Zahlen rechts, Formelergebnisse, Streifen, Filter ———

type Filters = { pos: number; q: string }[];
const viewKey = new PluginKey<Filters>("tableView");

export const TableView = Extension.create({
  name: "tableView",
  addProseMirrorPlugins() {
    return [
      new Plugin<Filters>({
        key: viewKey,
        state: {
          init: () => [],
          apply(tr, f) {
            let n = tr.docChanged ? f.map((x) => ({ ...x, pos: tr.mapping.map(x.pos) })) : f;
            const meta = tr.getMeta(viewKey) as { pos: number; q: string } | undefined;
            if (meta) n = [...n.filter((x) => x.pos !== meta.pos), ...(meta.q ? [meta] : [])];
            return n;
          },
        },
        props: {
          decorations(state) {
            const filters = viewKey.getState(state) ?? [];
            const sel = state.selection;
            const decos: Decoration[] = [];
            state.doc.descendants((node, pos) => {
              if (node.type.name !== "table") return true;
              const map = TableMap.get(node);
              const { grid, offs } = gridOf(node, map);
              const vals = evalGrid(grid);
              decos.push(
                Decoration.node(pos, pos + node.nodeSize, tableDeco(node, map)),
              );
              const start = pos + 1;
              for (let r = 0; r < map.height; r++)
                for (let c = 0; c < map.width; c++) {
                  const off = offs[r]![c];
                  if (off == null) continue;
                  const cell = node.nodeAt(off)!;
                  const cpos = start + off;
                  const v: CellValue = vals[r]![c]!;
                  const raw = grid[r]![c]!;
                  const cls: string[] = [];
                  const attrs: Record<string, string> = {};
                  if (v.kind === "num" && !cell.attrs.align) cls.push("is-num");
                  const text = shown(raw, v);
                  if (text !== null) {
                    const editing = sel.from >= cpos && sel.to <= cpos + cell.nodeSize;
                    if (!editing) {
                      cls.push("is-formula");
                      attrs["data-result"] = text;
                    }
                    if (v.kind === "err") cls.push("is-err");
                    if (!cell.attrs.align) cls.push("is-num");
                  }
                  if (cls.length) decos.push(Decoration.node(cpos, cpos + cell.nodeSize, { ...attrs, class: cls.join(" ") }));
                }
              // Filter: Zeilen ohne Treffer ausblenden (Kopfzeile bleibt)
              const f = filters.find((x) => x.pos === pos);
              if (f) {
                const q = f.q.toLowerCase();
                const head = node.child(0).firstChild?.type.name === "tableHeader";
                node.forEach((row, off, i) => {
                  if (head && i === 0) return;
                  if (!row.textContent.toLowerCase().includes(q)) decos.push(Decoration.node(start + off, start + off + row.nodeSize, { class: "nodra-row-hide" }));
                });
              }
              return false;
            });
            return DecorationSet.create(state.doc, decos);
          },
        },
      }),
    ];
  },
});

// ——— Bearbeiten ———

const note = (m: string) => useEditorStore.getState().showNotice(m);

const cellRoles = (n: PMNode) => n.type.spec.tableRole === "cell" || n.type.spec.tableRole === "header_cell";

/** Alle Zellen (Ursprünge) im Auswahlrechteck */
function cellsIn(c: Ctx, rect: Ctx["rect"]) {
  const out: { pos: number; node: PMNode; r: number; c: number }[] = [];
  const seen = new Set<number>();
  for (let r = rect.top; r < rect.bottom; r++)
    for (let col = rect.left; col < rect.right; col++) {
      const off = c.map.map[r * c.map.width + col]!;
      if (seen.has(off)) continue;
      seen.add(off);
      out.push({ pos: c.pos + 1 + off, node: c.table.nodeAt(off)!, r, c: col });
    }
  return out;
}

function setAttrs(editor: Editor, cells: { pos: number; node: PMNode }[], patch: Record<string, unknown>) {
  const tr = editor.state.tr;
  for (const x of cells) tr.setNodeMarkup(x.pos, undefined, { ...x.node.attrs, ...patch });
  editor.view.dispatch(tr);
}

/** Ausrichtung: markierte Zellen, sonst die ganze Spalte der Zelle mit dem Cursor */
export function setAlign(editor: Editor, a: Align | null) {
  const c = tableCtx(editor.state);
  if (!c) return;
  const multi = editor.state.selection instanceof CellSelection;
  const rect = multi ? c.rect : { top: 0, bottom: c.map.height, left: c.rect.left, right: c.rect.left + 1 };
  setAttrs(editor, cellsIn(c, rect), { align: a });
}

export function setBg(editor: Editor, bg: Bg | null) {
  const c = tableCtx(editor.state);
  if (!c) return;
  setAttrs(editor, cellsIn(c, c.rect), { bg });
}

/** Spaltenbreite in Pixeln (null = automatisch) für die Spalte mit dem Cursor */
export function setColWidth(editor: Editor, px: number | null) {
  const c = tableCtx(editor.state);
  if (!c) return;
  const rect = { top: 0, bottom: c.map.height, left: c.rect.left, right: c.rect.left + 1 };
  const tr = editor.state.tr;
  for (const x of cellsIn(c, rect)) if (Number(x.node.attrs.colspan) === 1) tr.setNodeMarkup(x.pos, undefined, { ...x.node.attrs, colwidth: px ? [px] : null });
  editor.view.dispatch(tr);
}

export function setZebra(editor: Editor, on: boolean) {
  const c = tableCtx(editor.state);
  if (!c) return;
  editor.view.dispatch(editor.state.tr.setNodeMarkup(c.pos, undefined, { ...c.table.attrs, zebra: on }));
}

/** Kopfzeile und Inhalt getrennt ausrichten. Einzelne Zellen, die früher per Hand ausgerichtet wurden, folgen dann ebenfalls der Einstellung. */
function setRegionAlign(editor: Editor, region: "head" | "body", a: Align | null) {
  const c = tableCtx(editor.state);
  if (!c) return;
  let headRow = c.map.height > 1;
  for (let k = 0; k < c.map.width; k++) headRow = headRow && c.table.nodeAt(c.map.map[k]!)?.type.name === "tableHeader";
  const tr = editor.state.tr.setNodeMarkup(c.pos, undefined, { ...c.table.attrs, [region === "head" ? "headAlign" : "bodyAlign"]: a });
  const rect = region === "head" ? { top: 0, bottom: headRow ? 1 : 0, left: 0, right: c.map.width } : { top: headRow ? 1 : 0, bottom: c.map.height, left: 0, right: c.map.width };
  if (rect.bottom > rect.top) for (const x of cellsIn(c, rect)) if (x.node.attrs.align) tr.setNodeMarkup(x.pos, undefined, { ...x.node.attrs, align: null });
  editor.view.dispatch(tr);
}
export const setHeadAlign = (editor: Editor, a: Align | null) => setRegionAlign(editor, "head", a);
export const setBodyAlign = (editor: Editor, a: Align | null) => setRegionAlign(editor, "body", a);

/** Eine Linienart ändern; ohne Angabe bleibt der Standard (null entfernt die Abweichung) */
export function setLine(editor: Editor, kind: LineKind, patch: LineDef | null) {
  const c = tableCtx(editor.state);
  if (!c) return;
  const cur = (c.table.attrs.lines as Lines | null) ?? {};
  const next: Lines = { ...cur };
  if (patch === null) delete next[kind];
  else next[kind] = { ...(cur[kind] ?? {}), ...patch };
  editor.view.dispatch(editor.state.tr.setNodeMarkup(c.pos, undefined, { ...c.table.attrs, lines: Object.keys(next).length ? next : null }));
}
/** Voreinstellungen: alle Linien, nur waagerechte, nur der Rahmen, keine */
export function setLinePreset(editor: Editor, preset: "alle" | "waagerecht" | "rahmen" | "keine") {
  const c = tableCtx(editor.state);
  if (!c) return;
  const off = { on: false };
  const on = { on: true };
  const lines: Lines | null =
    preset === "alle" ? null : preset === "waagerecht" ? { o: off, v: off, h: on, s: on } : preset === "rahmen" ? { h: off, v: off, s: off, o: on } : { o: off, h: off, v: off, s: off };
  editor.view.dispatch(editor.state.tr.setNodeMarkup(c.pos, undefined, { ...c.table.attrs, lines }));
}

export function setFilter(editor: Editor, q: string) {
  const c = tableCtx(editor.state);
  if (!c) return;
  editor.view.dispatch(editor.state.tr.setMeta(viewKey, { pos: c.pos, q: q.trim() }).setMeta("addToHistory", false));
}
export const filterOf = (state: EditorState): string => {
  const c = tableCtx(state);
  return c ? ((viewKey.getState(state) ?? []).find((x) => x.pos === c.pos)?.q ?? "") : "";
};

const noMerges = (map: TableMap) => new Set(map.map).size === map.width * map.height;

function rebuild(editor: Editor, c: Ctx, rows: PMNode[], focus: { r: number; c: number }) {
  const tr = editor.state.tr.replaceWith(c.pos + 1, c.pos + c.table.nodeSize - 1, Fragment.fromArray(rows));
  const t2 = tr.doc.nodeAt(c.pos)!;
  const m2 = TableMap.get(t2);
  const off = m2.map[Math.min(focus.r, m2.height - 1) * m2.width + Math.min(focus.c, m2.width - 1)]!;
  tr.setSelection(TextSelection.near(tr.doc.resolve(c.pos + 1 + off + 1)));
  editor.view.dispatch(tr.scrollIntoView());
}

/** Formeln, die sich auf die eigene Zeile beziehen (B2*C2), beim Verschieben mitnehmen */
function shiftOwnRow(row: PMNode, from: number, to: number): PMNode {
  if (from === to) return row;
  const type = row.type.schema;
  const cells: PMNode[] = [];
  row.forEach((cell) => {
    const t = cellText(cell);
    if (!isFormula(t)) return cells.push(cell);
    const next = t.replace(/(?<![A-Za-z:])([A-Za-z]{1,3})(\d+)(?![\d:(])/g, (m, col: string, n: string) => (Number(n) === from + 1 ? col + (to + 1) : m));
    if (next === t) return cells.push(cell);
    const para = cell.firstChild ?? type.nodes.paragraph!.create();
    cells.push(cell.copy(Fragment.from(para.copy(Fragment.from(type.text(next))))));
  });
  return row.copy(Fragment.from(cells));
}

export function moveRow(editor: Editor, dir: -1 | 1) {
  const c = tableCtx(editor.state);
  if (!c) return;
  if (!noMerges(c.map)) return note("Zeilen verschieben geht nur ohne verbundene Zellen.");
  const i = c.rect.top;
  const j = i + dir;
  const headRow = c.table.child(0).firstChild?.type.name === "tableHeader" ? 1 : 0;
  if (i < headRow || j < headRow || j >= c.table.childCount) return;
  const rows: PMNode[] = [];
  c.table.forEach((r) => rows.push(r));
  const a = shiftOwnRow(rows[i]!, i, j);
  const b = shiftOwnRow(rows[j]!, j, i);
  rows[j] = a;
  rows[i] = b;
  rebuild(editor, c, rows, { r: j, c: c.rect.left });
}

export function moveColumn(editor: Editor, dir: -1 | 1) {
  const c = tableCtx(editor.state);
  if (!c) return;
  if (!noMerges(c.map)) return note("Spalten verschieben geht nur ohne verbundene Zellen.");
  const i = c.rect.left;
  const j = i + dir;
  if (j < 0 || j >= c.map.width) return;
  const rows: PMNode[] = [];
  c.table.forEach((r) => {
    const cells: PMNode[] = [];
    r.forEach((x) => cells.push(x));
    [cells[i], cells[j]] = [cells[j]!, cells[i]!];
    rows.push(r.copy(Fragment.from(cells)));
  });
  rebuild(editor, c, rows, { r: c.rect.top, c: j });
}

/** Zeilen nach der Spalte mit dem Cursor sortieren; Kopfzeile und eine Summenzeile unten bleiben stehen */
export function sortColumn(editor: Editor, dir: "asc" | "desc") {
  const c = tableCtx(editor.state);
  if (!c) return;
  if (!noMerges(c.map)) return note("Sortieren geht nur ohne verbundene Zellen.");
  const { grid } = gridOf(c.table, c.map);
  const vals = evalGrid(grid);
  const col = c.rect.left;
  const head = c.table.child(0).firstChild?.type.name === "tableHeader" ? 1 : 0;
  let end = c.table.childCount;
  const last = grid[end - 1] ?? [];
  if (end - head > 2 && last.some((t) => isFormula(t) && t.includes(":"))) end--;
  const idx = Array.from({ length: end - head }, (_, k) => k + head);
  const sorted = [...idx].sort((x, y) => (dir === "asc" ? 1 : -1) * compareCells({ raw: grid[x]![col]!, v: vals[x]![col]! }, { raw: grid[y]![col]!, v: vals[y]![col]! }) || x - y);
  if (sorted.every((s, k) => s === idx[k])) return;
  const rows: PMNode[] = [];
  c.table.forEach((r) => rows.push(r));
  const next = [...rows.slice(0, head), ...sorted.map((old, k) => shiftOwnRow(rows[old]!, old, k + head)), ...rows.slice(end)];
  rebuild(editor, c, next, { r: c.rect.top, c: col });
}

/** Summe über die Zahlen darüber (oder, ohne Zahlen darüber, links daneben) in die Zelle mit dem Cursor schreiben */
export function insertSum(editor: Editor) {
  const c = tableCtx(editor.state);
  if (!c) return;
  const { grid } = gridOf(c.table, c.map);
  const vals = evalGrid(grid);
  const { top, left } = c.rect;
  let up = top;
  while (up - 1 >= 0 && vals[up - 1]![left]!.kind === "num") up--;
  let formula = "";
  if (up < top) formula = `=SUMME(${colName(left)}${up + 1}:${colName(left)}${top})`;
  else {
    let lf = left;
    while (lf - 1 >= 0 && vals[top]![lf - 1]!.kind === "num") lf--;
    if (lf < left) formula = `=SUMME(${colName(lf)}${top + 1}:${colName(left - 1)}${top + 1})`;
  }
  if (!formula) return note("Über oder links von dieser Zelle stehen keine Zahlen.");
  const cell = c.table.nodeAt(c.map.map[top * c.map.width + left]!)!;
  const from = c.pos + 1 + c.map.map[top * c.map.width + left]! + 1;
  const schema = editor.schema;
  const para = schema.nodes.paragraph!.create(null, schema.text(formula));
  editor.view.dispatch(editor.state.tr.replaceWith(from, from + cell.content.size, para));
}

/** Kennzahlen der markierten Zellen (oder der Spalte mit dem Cursor, wenn nur ein Cursor da ist) */
export function selectionStats(state: EditorState): { text: string; where: string } | null {
  const c = tableCtx(state);
  if (!c) return null;
  const multi = state.selection instanceof CellSelection;
  const { grid } = gridOf(c.table, c.map);
  const vals = evalGrid(grid);
  const rect = multi ? c.rect : { top: 0, bottom: c.map.height, left: c.rect.left, right: c.rect.left + 1 };
  const nums: number[] = [];
  for (let r = rect.top; r < rect.bottom; r++) for (let col = rect.left; col < rect.right; col++) {
    const v = vals[r]![col]!;
    if (v.kind === "num" && !isFormula(grid[r]![col]!)) nums.push(v.n);
    else if (v.kind === "num" && multi) nums.push(v.n);
  }
  const s = stats(nums);
  if (!s || s.n < 2) return null;
  return { where: multi ? "Auswahl" : `Spalte ${colName(c.rect.left)}`, text: `Σ ${fmtResult(s.sum)} · Ø ${fmtResult(s.avg)} · n ${s.n} · min ${fmtResult(s.min)} · max ${fmtResult(s.max)}` };
}

export type TableState = { inTable: boolean; zebra: boolean; headRow: boolean; headCol: boolean; headAlign: Align | null; bodyAlign: Align | null; lines: Lines | null; align: Align | null; bg: Bg | null; filter: string; stats: ReturnType<typeof selectionStats>; row: number; rows: number; col: number; cols: number; canSort: boolean };

export function tableState(editor: Editor): TableState | null {
  const c = tableCtx(editor.state);
  if (!c) return null;
  const cell = c.table.nodeAt(c.map.map[c.rect.top * c.map.width + c.rect.left]!);
  return {
    inTable: true,
    zebra: c.table.attrs.zebra !== false,
    headRow: (() => {
      let all = c.map.height > 1;
      for (let k = 0; k < c.map.width; k++) all = all && c.table.nodeAt(c.map.map[k]!)?.type.name === "tableHeader";
      return all;
    })(),
    headCol: (() => {
      let all = c.map.width > 1;
      for (let r = 0; r < c.map.height; r++) all = all && c.table.nodeAt(c.map.map[r * c.map.width]!)?.type.name === "tableHeader";
      return all;
    })(),
    headAlign: (c.table.attrs.headAlign as Align | null) ?? null,
    bodyAlign: (c.table.attrs.bodyAlign as Align | null) ?? null,
    lines: (c.table.attrs.lines as Lines | null) ?? null,
    align: (cell?.attrs.align as Align | null) ?? null,
    bg: (cell?.attrs.bg as Bg | null) ?? null,
    filter: filterOf(editor.state),
    stats: selectionStats(editor.state),
    row: c.rect.top,
    rows: c.map.height,
    col: c.rect.left,
    cols: c.map.width,
    canSort: noMerges(c.map),
  };
}
void cellRoles;

// ——— Vorlagen ———

const cellJson = (t: string, head: boolean): JSONContent => ({ type: head ? "tableHeader" : "tableCell", content: [t ? { type: "paragraph", content: [{ type: "text", text: t }] } : { type: "paragraph" }] });
const tableJson = (rows: string[][]): JSONContent => ({ type: "table", content: rows.map((r, i) => ({ type: "tableRow", content: r.map((t) => cellJson(t, i === 0)) })) });
const blank = (n: number, w: number) => Array.from({ length: n }, () => Array(w).fill(""));

export const TABLE_TEMPLATES: { id: string; title: string; hint: string; make: () => JSONContent }[] = [
  { id: "leer", title: "Leer, 3 × 3", hint: "Kopfzeile und zwei Zeilen", make: () => tableJson([["", "", ""], ...blank(2, 3)]) },
  {
    id: "zeitplan",
    title: "Zeitplan",
    hint: "Uhrzeit, Aufgabe, Ort",
    make: () => tableJson([["Zeit", "Aufgabe", "Ort"], ["07:30", "", ""], ["09:00", "", ""], ["12:00", "", ""], ["14:00", "", ""]]),
  },
  {
    id: "stundenplan",
    title: "Stundenplan",
    hint: "Woche, sechs Stunden",
    make: () => tableJson([["Stunde", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag"], ...[1, 2, 3, 4, 5, 6].map((n) => [`${n}.`, "", "", "", "", ""])]),
  },
  {
    id: "material",
    title: "Materialliste mit Summe",
    hint: "Menge × Preis, Summe unten",
    make: () =>
      tableJson([
        ["Menge", "Bezeichnung", "Maß / Werkstoff", "Einzelpreis", "Gesamt"],
        ["1", "", "", "", "=A2*D2"],
        ["1", "", "", "", "=A3*D3"],
        ["1", "", "", "", "=A4*D4"],
        ["", "Summe", "", "", "=SUMME(E2:E4)"],
      ]),
  },
  {
    id: "noten",
    title: "Notenübersicht",
    hint: "Fächer, Note, Durchschnitt",
    make: () => tableJson([["Fach", "Note", "Bemerkung"], ["", "", ""], ["", "", ""], ["", "", ""], ["Durchschnitt", "=MITTELWERT(B2:B4)", ""]]),
  },
  {
    id: "arbeitszeit",
    title: "Arbeitszeit",
    hint: "Tage, Stunden, Summe",
    make: () => tableJson([["Tag", "Tätigkeit", "Stunden"], ["Montag", "", "8"], ["Dienstag", "", "8"], ["Mittwoch", "", "8"], ["Donnerstag", "", "8"], ["Freitag", "", "8"], ["Summe", "", "=SUMME(C2:C6)"]]),
  },
];

export function insertTemplate(editor: Editor, id: string) {
  const t = TABLE_TEMPLATES.find((x) => x.id === id);
  if (t) editor.chain().focus().insertContent(t.make()).run();
}
