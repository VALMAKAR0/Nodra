import { unzipSync, strFromU8 } from "fflate";
import { inkOn } from "@/lib/color";

// Word-Dateien (.docx, auch aus Google Docs: Datei → Herunterladen → Microsoft Word) und Google-Webseiten (.zip) in HTML umwandeln.
// Das Ergebnis läuft durch denselben Import wie jede HTML-Datei.

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", bmp: "image/bmp" };

function b64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const dataUrl = (path: string, bytes: Uint8Array) => `data:${MIME[path.split(".").pop()!.toLowerCase()] ?? "application/octet-stream"};base64,${b64(bytes)}`;

const kids = (el: Element, name: string): Element[] => [...el.children].filter((c) => c.localName === name);
const kid = (el: Element | null | undefined, name: string): Element | null => (el ? (kids(el, name)[0] ?? null) : null);
const attr = (el: Element | null | undefined, name: string): string | null => {
  if (!el) return null;
  for (const a of [...el.attributes]) if (a.localName === name) return a.value;
  return null;
};
const on = (el: Element | null) => !!el && !["0", "false", "off", "none"].includes(attr(el, "val") ?? "true");

type ListColors = Map<string, { b: string | null; f: string | null }>;

/** Name und Werte einer Auswahlliste (w:sdt mit dropDownList oder comboBox) */
function dropDown(sdt: Element) {
  const pr = kid(sdt, "sdtPr");
  const list = kid(pr, "dropDownList") ?? kid(pr, "comboBox");
  if (!list) return null;
  const items = kids(list, "listItem").map((i) => ({ t: attr(i, "displayText") || attr(i, "value") || "", v: attr(i, "value") })).filter((i) => i.t);
  return { name: attr(kid(pr, "alias"), "val") ?? "", items };
}
const listId = (d: NonNullable<ReturnType<typeof dropDown>>) => d.name + "\u0000" + d.items.map((i) => i.t).join("\u0000");
const chosen = (sdt: Element) => [...(kid(sdt, "sdtContent")?.getElementsByTagName("*") ?? [])].filter((x) => x.localName === "t").map((x) => x.textContent ?? "").join("").trim();

/** Word speichert nur die Farbe des gewählten Werts: aus allen Auswahlen derselben Liste zusammentragen */
function listColors(all: Element[]) {
  const byList = new Map<string, ListColors>();
  const byText: ListColors = new Map();
  for (const sdt of all) {
    if (sdt.localName !== "sdt") continue;
    const d = dropDown(sdt);
    if (!d) continue;
    const value = chosen(sdt);
    const rp = [...sdt.getElementsByTagName("*")].find((x) => x.localName === "rPr" && !!fillOf(x)) ?? null;
    const b = fillOf(rp);
    if (!value || !b) continue;
    const c = attr(kid(rp, "color"), "val");
    const look = { b, f: c && /^[0-9a-f]{6}$/i.test(c) ? "#" + c.toLowerCase() : null };
    const id = listId(d);
    if (!byList.has(id)) byList.set(id, new Map());
    byList.get(id)!.set(value, look);
    byText.set(value, look);
  }
  return { byList, byText };
}

function choiceHtml(sdt: Element, d: NonNullable<ReturnType<typeof dropDown>>, c: Ctx) {
  const look = (t: string) => c.colors.byList.get(listId(d))?.get(t) ?? c.colors.byText.get(t);
  const value = chosen(sdt);
  const options = d.items.map((i) => ({ t: i.t, ...look(i.t) }));
  // frei eingetragener Wert (Kombinationsfeld): als eigener Wert mitnehmen
  if (value && !options.some((o) => o.t === value)) options.push({ t: value, ...look(value) });
  return `<span data-choice data-value="${esc(value)}" data-name="${esc(d.name)}" data-options="${esc(JSON.stringify(options))}">${esc(value)}</span>`;
}

/** textEmu: Breite des Satzspiegels, daran misst sich die Breite der Bilder */
type Ctx = { rels: Map<string, string>; files: Record<string, Uint8Array>; styles: Map<string, string>; num: Map<string, Map<number, boolean>>; textEmu: number; colors: ReturnType<typeof listColors>; styleJc: Map<string, string> };

/** Füllfarbe aus <w:shd>; weiß und „auto“ zählen nicht */
const fillOf = (el: Element | null): string | null => {
  const f = attr(kid(el, "shd"), "fill")?.toLowerCase();
  return f && /^[0-9a-f]{6}$/.test(f) && f !== "ffffff" ? "#" + f : null;
};
/** Schwarz und dunkles Grau sind auf weißem Papier die normale Schrift: nicht festschreiben, sonst im Dunkeln unlesbar */
const plainDark = (hex: string) => {
  const c = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return Math.max(...c) < 110 && Math.max(...c) - Math.min(...c) < 24;
};
const hasContent = (html: string) => html.includes("<img") || !!html.replace(/<[^>]+>|&nbsp;|\s/g, "");

function parseXml(u8: Uint8Array | undefined): Document | null {
  if (!u8) return null;
  const d = new DOMParser().parseFromString(strFromU8(u8), "application/xml");
  return d.getElementsByTagName("parsererror").length ? null : d;
}

function headingLevel(styleId: string | null, c: Ctx): number {
  if (!styleId) return 0;
  const name = (c.styles.get(styleId) ?? styleId).toLowerCase().replace(/\s+/g, "");
  if (name === "title") return 1;
  const m = name.match(/^heading(\d)$/);
  return m ? Math.min(6, Number(m[1])) : 0;
}

function runHtml(r: Element, c: Ctx): string {
  const rp = kid(r, "rPr");
  let out = "";
  for (const ch of [...r.children]) {
    if (ch.localName === "t" || ch.localName === "delText") out += esc(ch.textContent ?? "");
    else if (ch.localName === "tab") out += " ";
    else if (ch.localName === "br" || ch.localName === "cr") out += attr(ch, "type") === "page" ? "" : "<br>";
    else if (ch.localName === "drawing" || ch.localName === "pict") out += drawingHtml(ch, c);
  }
  if (!out) return "";
  if (rp) {
    if (on(kid(rp, "b"))) out = `<strong>${out}</strong>`;
    if (on(kid(rp, "i"))) out = `<em>${out}</em>`;
    const u = kid(rp, "u");
    if (u && attr(u, "val") !== "none") out = `<u>${out}</u>`;
    if (on(kid(rp, "strike")) || on(kid(rp, "dstrike"))) out = `<s>${out}</s>`;
    const hl = attr(kid(rp, "highlight"), "val");
    if (hl && hl !== "none") out = `<mark>${out}</mark>`;
    const col = attr(kid(rp, "color"), "val");
    const color = col && /^[0-9a-f]{6}$/i.test(col) ? col.toLowerCase() : null;
    // farbig hinterlegte Schrift (Auswahl-Chips aus Google Docs) wird eine Markierung mit passender Schriftfarbe
    const fill = fillOf(rp);
    if (fill) out = `<mark data-color="${fill}" style="background-color:${fill}"><span style="color:${color && color !== "000000" ? "#" + color : inkOn(fill)}">${out}</span></mark>`;
    else if (color && !plainDark(color)) out = `<span style="color:#${color}">${out}</span>`;
    const va = attr(kid(rp, "vertAlign"), "val");
    if (va === "superscript") out = `<sup>${out}</sup>`;
    else if (va === "subscript") out = `<sub>${out}</sub>`;
  }
  return out;
}

function drawingHtml(el: Element, c: Ctx): string {
  const blip = el.getElementsByTagName("a:blip")[0] ?? [...el.getElementsByTagName("*")].find((x) => x.localName === "blip");
  const id = blip ? attr(blip, "embed") : null;
  const target = id ? c.rels.get(id) : null;
  if (!target) return "";
  const path = target.startsWith("/") ? target.slice(1) : "word/" + target.replace(/^\.\//, "");
  const bytes = c.files[path];
  if (!bytes) return "";
  const all = [...el.getElementsByTagName("*")];
  const pr = all.find((x) => x.localName === "docPr");
  const cx = Number(attr(all.find((x) => x.localName === "extent") ?? null, "cx"));
  const width = cx && c.textEmu ? Math.max(10, Math.min(100, Math.round((cx / c.textEmu) * 100))) : 100;
  return `<img src="${dataUrl(path, bytes)}" data-width="${width}" alt="${esc(attr(pr, "descr") ?? "")}">`;
}

function inlineHtml(p: Element, c: Ctx): string {
  let out = "";
  for (const ch of [...p.children]) {
    if (ch.localName === "r") out += runHtml(ch, c);
    else if (ch.localName === "hyperlink") {
      const id = attr(ch, "id");
      const href = (id && c.rels.get(id)) || (attr(ch, "anchor") ? "#" + attr(ch, "anchor") : "");
      const inner = inlineHtml(ch, c);
      out += href && /^(https?:|mailto:)/.test(href) ? `<a href="${esc(href)}">${inner}</a>` : inner;
    } else if (ch.localName === "sdt" && dropDown(ch)) out += choiceHtml(ch, dropDown(ch)!, c);
    else if (["ins", "smartTag", "sdt", "sdtContent", "fldSimple"].includes(ch.localName)) out += inlineHtml(ch, c);
  }
  return out;
}

type Cell = { tc: Element; col: number; span: number; rows: number; merged: boolean };
type Kind = "o" | "h" | "v" | "s";

/** Rahmen aus Word auf die vier Linienarten von Nodra abbilden (je Art gewinnt, was am häufigsten vorkommt) */
function tableLines(t: Element, rows: Cell[][]) {
  const table = kid(kid(t, "tblPr"), "tblBorders");
  const read = (el: Element | null): string | null => {
    if (!el) return null;
    const val = attr(el, "val") ?? "single";
    if (val === "nil" || val === "none") return "off";
    const sz = Number(attr(el, "sz")) || 8;
    const color = attr(el, "color")?.toLowerCase() ?? "";
    const c = /^[0-9a-f]{6}$/.test(color) && !plainDark(color) && !/^(.)\1(.)\1(.)\1$|^ffffff$/.test(color) ? "#" + color : "";
    const st = /dash/i.test(val) ? "dashed" : /dot/i.test(val) ? "dotted" : "solid";
    return `${st}|${sz >= 12 ? 2 : 1}|${c}`;
  };
  const side = (cell: Cell | undefined, name: string) => (cell ? read(kid(kid(kid(cell.tc, "tcPr"), "tcBorders"), name) ?? (name === "left" ? kid(kid(kid(cell.tc, "tcPr"), "tcBorders"), "start") : name === "right" ? kid(kid(kid(cell.tc, "tcPr"), "tcBorders"), "end") : null)) : null);
  const count: Record<Kind, Map<string, number>> = { o: new Map(), h: new Map(), v: new Map(), s: new Map() };
  const vote = (k: Kind, a: string | null, b: string | null, fallback: string) => {
    const set = [a, b].filter((x): x is string => !!x);
    const line = set.find((x) => x !== "off") ?? (set.length ? "off" : (read(kid(table, fallback)) ?? "off"));
    count[k].set(line, (count[k].get(line) ?? 0) + 1);
  };
  const width = Math.max(...rows.map((r) => r.reduce((n, c) => n + c.span, 0)));
  rows.forEach((r, ri) => {
    r.forEach((cell, i) => {
      const last = cell.col + cell.span >= width;
      if (ri === 0) vote("o", side(cell, "top"), null, "top");
      if (cell.col === 0) vote("o", side(cell, "left") ?? side(cell, "start"), null, "left");
      if (last) vote("o", side(cell, "right"), null, "right");
      else vote("v", side(cell, "right"), side(r[i + 1], "left"), "insideV");
      if (ri === rows.length - 1) vote("o", side(cell, "bottom"), null, "bottom");
      else {
        const below = rows[ri + 1]!.find((x) => x.col <= cell.col && cell.col < x.col + x.span);
        if (below?.merged) return; // in verbundenen Zellen gibt es dort keine Linie
        vote(ri === 0 ? "s" : "h", side(cell, "bottom"), side(below, "top"), "insideH");
      }
    });
  });
  const out: Partial<Record<Kind, { on: boolean; w?: number; st?: string; c?: string }>> = {};
  for (const k of ["o", "h", "v", "s"] as Kind[]) {
    const top = [...count[k]].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (!top) continue;
    if (top === "off") out[k] = { on: false };
    else {
      const [st, w, c] = top.split("|");
      out[k] = { on: true, st, w: Number(w), ...(c ? { c } : {}) };
    }
  }
  return out;
}

function tableHtml(t: Element, c: Ctx): string {
  const widths = kids(kid(t, "tblGrid") ?? t, "gridCol").map((g) => Number(attr(g, "w")) || 0);
  // Spaltenbreiten nur übernehmen, wenn sie deutlich ungleich sind; sonst verteilt Nodra selbst
  const uneven = widths.length > 1 && widths.every(Boolean) && Math.max(...widths) > 1.35 * Math.min(...widths);
  const total = widths.reduce((a, b) => a + b, 0);
  const px = uneven ? widths.map((w) => Math.max(60, Math.round((w / total) * 670))) : null;

  const open = new Map<number, Cell>(); // senkrecht verbundene Zellen, je Spalte
  const rows = kids(t, "tr").map((tr) => {
    let col = 0;
    return kids(tr, "tc").map((tc) => {
      const pr = kid(tc, "tcPr");
      const span = Number(attr(kid(pr, "gridSpan"), "val")) || 1;
      const vm = kid(pr, "vMerge");
      const cell: Cell = { tc, col, span, rows: 1, merged: false };
      if (vm && attr(vm, "val") !== "restart" && open.has(col)) {
        open.get(col)!.rows++;
        cell.merged = true;
      } else if (vm) open.set(col, cell);
      else open.delete(col);
      col += span;
      return cell;
    });
  });

  const paras = (tc: Element) => [...tc.getElementsByTagName("*")].filter((x) => x.localName === "p");
  // erste Zeile ist eine Kopfzeile, wenn Word das sagt oder alles darin fett ist
  const boldRow = (cells: Cell[]) => {
    const runs = cells.flatMap((x) => [...x.tc.getElementsByTagName("*")].filter((y) => y.localName === "r" && !!y.textContent?.trim()));
    return runs.length > 0 && runs.every((r) => on(kid(kid(r, "rPr"), "b")));
  };
  const trs = kids(t, "tr");
  const out = rows.map((cells, ri) => {
    const head = ri === 0 && (on(kid(kid(trs[0]!, "trPr"), "tblHeader")) || boldRow(cells));
    const tag = head ? "th" : "td";
    const html = cells
      .filter((x) => !x.merged)
      .map((x) => {
        const at: string[] = [];
        if (x.span > 1) at.push(`colspan="${x.span}"`);
        if (x.rows > 1) at.push(`rowspan="${x.rows}"`);
        if (px) at.push(`colwidth="${px.slice(x.col, x.col + x.span).join(",")}"`);
        const fill = fillOf(kid(x.tc, "tcPr"));
        if (fill) at.push(`data-bg="${fill}"`);
        const jc = new Set(paras(x.tc).filter((p) => p.textContent?.trim()).map((p) => alignOf(p, c)));
        const only = jc.size === 1 ? [...jc][0]! : null;
        if (only) at.push(`data-align="${only}"`);
        return `<${tag}${at.length ? " " + at.join(" ") : ""}>${blocksHtml(x.tc, c, only) || "<p></p>"}</${tag}>`;
      });
    return `<tr>${html.join("")}</tr>`;
  });
  return out.length ? `<table data-zebra="0" data-lines="${esc(JSON.stringify(tableLines(t, rows)))}"><tbody>${out.join("")}</tbody></table>` : "";
}

/** zentriert oder rechtsbündig, aus dem Absatz selbst oder seiner Formatvorlage */
function alignOf(p: Element, c: Ctx): "center" | "right" | null {
  const ppr = kid(p, "pPr");
  const jc = attr(kid(ppr, "jc"), "val") ?? c.styleJc.get(attr(kid(ppr, "pStyle"), "val") ?? "");
  return jc === "center" ? "center" : jc === "right" || jc === "end" ? "right" : null;
}

function blocksHtml(parent: Element, c: Ctx, cellAlign: string | null = null): string {
  let out = "";
  const stack: { tag: "ul" | "ol"; lvl: number }[] = [];
  const closeTo = (lvl: number) => {
    while (stack.length && stack[stack.length - 1]!.lvl >= lvl) out += `</li></${stack.pop()!.tag}>`;
  };
  const kidsList = [...parent.children].flatMap((ch) => (["sdt", "sdtContent", "ins"].includes(ch.localName) ? (ch.localName === "sdt" ? kids(kid(ch, "sdtContent") ?? ch, "p").concat(kids(kid(ch, "sdtContent") ?? ch, "tbl")) : [...ch.children]) : [ch]));
  for (const ch of kidsList) {
    if (ch.localName === "tbl") {
      closeTo(0);
      out += tableHtml(ch, c);
      continue;
    }
    if (ch.localName !== "p") continue;
    // waagerechte Linie (Google Docs schreibt sie als Rechteck mit hr-Kennzeichen)
    const rule = [...ch.getElementsByTagName("*")].some((x) => x.localName === "rect" && !!attr(x, "hr"));
    const ppr = kid(ch, "pPr");
    const style = attr(kid(ppr, "pStyle"), "val");
    const numPr = kid(ppr, "numPr");
    const numId = attr(kid(numPr, "numId"), "val");
    const html = inlineHtml(ch, c).replace(/(<br>)+$/, "");
    const lvl = Number(attr(kid(numPr, "ilvl"), "val") ?? 0);
    const h = headingLevel(style, c);
    const align = alignOf(ch, c);
    // was für die ganze Zelle gilt, steht schon an der Zelle
    const at = align && align !== cellAlign ? ` data-align="${align}"` : "";
    if (numId && numId !== "0" && !h) {
      const ordered = !(c.num.get(numId)?.get(lvl) ?? true);
      // gleiche Ebene, gleicher Typ: nächster Punkt; sonst Liste öffnen oder schließen
      const top = stack[stack.length - 1];
      if (top && top.lvl === lvl && top.tag === (ordered ? "ol" : "ul")) out += "</li><li>";
      else {
        if (top && top.lvl >= lvl) closeTo(lvl);
        out += `<${ordered ? "ol" : "ul"}><li>`;
        stack.push({ tag: ordered ? "ol" : "ul", lvl });
      }
      out += `<p${at}>${html}</p>`;
      continue;
    }
    closeTo(0);
    if (hasContent(html)) out += h ? `<h${h}${at}>${html.replace(/<\/?strong>/g, "")}</h${h}>` : `<p${at}>${html}</p>`;
    if (rule) out += "<hr>";
  }
  closeTo(0);
  return out;
}

/** .docx in HTML; Titel aus dem Dateinamen kommt vom Aufrufer */
export function docxToHtml(buf: Uint8Array): string {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(buf, { filter: (f) => !f.name.endsWith("/") });
  } catch {
    throw new Error("Die Word-Datei ließ sich nicht öffnen.");
  }
  const docXml = parseXml(files["word/document.xml"]);
  if (!docXml) throw new Error("In der Datei steht kein Word-Text.");
  const rels = new Map<string, string>();
  const relXml = parseXml(files["word/_rels/document.xml.rels"]);
  if (relXml) for (const r of [...relXml.getElementsByTagName("*")].filter((x) => x.localName === "Relationship")) rels.set(r.getAttribute("Id") ?? "", r.getAttribute("Target") ?? "");
  const styles = new Map<string, string>();
  const stXml = parseXml(files["word/styles.xml"]);
  const styleJc = new Map<string, string>();
  if (stXml)
    for (const s of [...stXml.getElementsByTagName("*")].filter((x) => x.localName === "style")) {
      styles.set(attr(s, "styleId") ?? "", attr(kid(s, "name"), "val") ?? "");
      const jc = attr(kid(kid(s, "pPr"), "jc"), "val");
      if (jc) styleJc.set(attr(s, "styleId") ?? "", jc);
    }
  // Nummerierung: numId → Ebene → Aufzählung (true) oder Zahl (false)
  const num = new Map<string, Map<number, boolean>>();
  const nXml = parseXml(files["word/numbering.xml"]);
  if (nXml) {
    const abs = new Map<string, Map<number, boolean>>();
    for (const a of [...nXml.getElementsByTagName("*")].filter((x) => x.localName === "abstractNum")) {
      const m = new Map<number, boolean>();
      for (const l of kids(a, "lvl")) m.set(Number(attr(l, "ilvl") ?? 0), attr(kid(l, "numFmt"), "val") === "bullet");
      abs.set(attr(a, "abstractNumId") ?? "", m);
    }
    for (const n of [...nXml.getElementsByTagName("*")].filter((x) => x.localName === "num")) {
      const m = abs.get(attr(kid(n, "abstractNumId"), "val") ?? "");
      if (m) num.set(attr(n, "numId") ?? "", m);
    }
  }
  const body = [...docXml.getElementsByTagName("*")].find((x) => x.localName === "body");
  if (!body) throw new Error("In der Datei steht kein Word-Text.");
  // Seitenbreite minus Ränder (in Twips), umgerechnet in EMU
  const all = [...docXml.getElementsByTagName("*")];
  const size = all.find((x) => x.localName === "pgSz") ?? null;
  const mar = all.find((x) => x.localName === "pgMar") ?? null;
  const textEmu = Math.max(0, (Number(attr(size, "w")) - Number(attr(mar, "left")) - Number(attr(mar, "right"))) * 635) || 5_900_000;
  return `<!doctype html><html><body>${blocksHtml(body, { rels, files, styles, num, textEmu, styleJc, colors: listColors(all) })}</body></html>`;
}

/** Google-Webseite (.zip mit HTML und Bildern): Bilder als Daten in das HTML schreiben */
export function zipToHtml(buf: Uint8Array): { html: string; name: string } {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(buf, { filter: (f) => !f.name.endsWith("/") });
  } catch {
    throw new Error("Die ZIP-Datei ließ sich nicht öffnen.");
  }
  const htmlName = Object.keys(files).find((n) => /\.html?$/i.test(n) && !n.includes("__MACOSX"));
  if (!htmlName) throw new Error("In der ZIP-Datei liegt keine HTML-Seite.");
  const dir = htmlName.includes("/") ? htmlName.slice(0, htmlName.lastIndexOf("/") + 1) : "";
  const html = strFromU8(files[htmlName]!).replace(/(<img[^>]*\ssrc=")([^"]+)(")/gi, (m, a: string, src: string, z: string) => {
    if (/^(data:|https?:)/i.test(src)) return m;
    const path = dir + decodeURIComponent(src);
    const bytes = files[path] ?? files[decodeURIComponent(src)];
    return bytes ? a + dataUrl(path, bytes) + z : m;
  });
  return { html, name: htmlName.split("/").pop()!.replace(/\.html?$/i, "") };
}
