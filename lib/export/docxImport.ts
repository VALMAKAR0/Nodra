import { unzipSync, strFromU8 } from "fflate";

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

type Ctx = { rels: Map<string, string>; files: Record<string, Uint8Array>; styles: Map<string, string>; num: Map<string, Map<number, boolean>> };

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
    if (col && /^[0-9a-f]{6}$/i.test(col) && !["000000", "auto"].includes(col.toLowerCase())) out = `<span style="color:#${col}">${out}</span>`;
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
  const pr = [...el.getElementsByTagName("*")].find((x) => x.localName === "docPr");
  return `<img src="${dataUrl(path, bytes)}" alt="${esc(attr(pr, "descr") ?? "")}">`;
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
    } else if (["ins", "smartTag", "sdt", "sdtContent", "fldSimple"].includes(ch.localName)) out += inlineHtml(ch, c);
  }
  return out;
}

function tableHtml(t: Element, c: Ctx): string {
  const rows = kids(t, "tr").map((tr, ri) => {
    const head = ri === 0 && !!kid(kid(tr, "trPr"), "tblHeader");
    const cells = kids(tr, "tc").map((tc) => `<${head ? "th" : "td"}>${blocksHtml(tc, c) || "<p></p>"}</${head ? "th" : "td"}>`);
    return `<tr>${cells.join("")}</tr>`;
  });
  return rows.length ? `<table><tbody>${rows.join("")}</tbody></table>` : "";
}

function blocksHtml(parent: Element, c: Ctx): string {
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
    const ppr = kid(ch, "pPr");
    const style = attr(kid(ppr, "pStyle"), "val");
    const numPr = kid(ppr, "numPr");
    const numId = attr(kid(numPr, "numId"), "val");
    const html = inlineHtml(ch, c);
    const lvl = Number(attr(kid(numPr, "ilvl"), "val") ?? 0);
    const h = headingLevel(style, c);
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
      out += `<p>${html}</p>`;
      continue;
    }
    closeTo(0);
    if (h) out += `<h${h}>${html.replace(/<\/?strong>/g, "")}</h${h}>`;
    else if (html.replace(/<[^>]+>|&nbsp;|\s/g, "") || html.includes("<img")) out += `<p>${html}</p>`;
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
  if (stXml) for (const s of [...stXml.getElementsByTagName("*")].filter((x) => x.localName === "style")) styles.set(attr(s, "styleId") ?? "", attr(kid(s, "name"), "val") ?? "");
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
  return `<!doctype html><html><body>${blocksHtml(body, { rels, files, styles, num })}</body></html>`;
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
