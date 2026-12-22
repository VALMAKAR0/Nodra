import { zipSync, strToU8 } from "fflate";
import { choiceColors, parseOptions } from "@/components/editor/choiceNode";
import { composite, parseAnn } from "@/lib/annot";
import { attachmentImage, drawingSvgs, freehandSvg, mindmapSvg, rasterUrl, svgUrl } from "./assets";
import type { Ctx } from "./html";
import { textOf, type Marks, type TNode } from "./tree";

// Word-Datei (.docx) aus dem Seitenbaum. Google Drive und Docs öffnen sie direkt (Hochladen oder Teilen → Drive, dann „Mit Google Docs öffnen“).
// Überschriften, Listen, Tabellen, Formatierung, Links, Bilder und Zeichnungen (als Bild) bleiben erhalten.

const x = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const EMU = 9525; // 1 Pixel
const MAX_W = 5_600_000; // gut 15 cm

type Media = { name: string; bytes: Uint8Array; rid: string };
type St = { media: Media[]; links: { rid: string; url: string }[]; nums: number; orderedNums: number[]; docPr: number };

const dataBytes = (url: string): Uint8Array => {
  const raw = atob(url.slice(url.indexOf(",") + 1));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
};

function runProps(m: Marks | undefined, extra = ""): string {
  const o: string[] = [];
  const mk = m ?? {};
  if (mk.code) o.push('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>', '<w:shd w:val="clear" w:color="auto" w:fill="ECECF2"/>');
  if (mk.bold) o.push("<w:b/>");
  if (mk.italic || mk.sideNote) o.push("<w:i/>");
  if (mk.strike) o.push("<w:strike/>");
  if (mk.underline) o.push('<w:u w:val="single"/>');
  if (mk.highlight) o.push('<w:highlight w:val="yellow"/>');
  const col = typeof mk.textStyle === "object" ? String(mk.textStyle.color ?? "") : "";
  if (mk.sideNote) o.push('<w:color w:val="8A8A96"/>', '<w:sz w:val="18"/>');
  else if (/^#[0-9a-f]{6}$/i.test(col)) o.push(`<w:color w:val="${col.slice(1).toUpperCase()}"/>`);
  return o.length || extra ? `<w:rPr>${extra}${o.join("")}</w:rPr>` : "";
}

const run = (text: string, m?: Marks, extra = "") => (text ? `<w:r>${runProps(m, extra)}<w:t xml:space="preserve">${x(text)}</w:t></w:r>` : "");

/** Auswahlliste als echtes Word-Dropdown, so bleibt sie auch in Google Docs eine */
function choiceRun(n: TNode, extra: string): string {
  const value = String(n.attrs.value ?? "");
  const options = parseOptions(n.attrs.options);
  const col = choiceColors(options, value);
  const hex = (s: string) => s.slice(1).toUpperCase();
  const look = col ? `<w:color w:val="${hex(col.ink)}"/><w:shd w:val="clear" w:color="auto" w:fill="${hex(col.bg)}"/>` : "";
  const items = options.map((o) => `<w:listItem w:displayText="${x(o.t)}" w:value="${x(o.t)}"/>`).join("");
  const rpr = extra + look;
  return `<w:sdt><w:sdtPr><w:alias w:val="${x(String(n.attrs.name ?? ""))}"/><w:dropDownList w:lastValue="${x(value)}">${items}</w:dropDownList></w:sdtPr><w:sdtContent><w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ""}<w:t xml:space="preserve">${x(value || " ")}</w:t></w:r></w:sdtContent></w:sdt>`;
}

function inline(ns: TNode[], c: Ctx, st: St, extra = ""): string {
  let out = "";
  for (const n of ns) {
    if (n.type === "text") {
      const link = n.marks?.link;
      const r = run(n.text ?? "", n.marks, extra);
      if (typeof link === "object" && link.href) {
        const rid = `rIdL${st.links.length + 1}`;
        st.links.push({ rid, url: String(link.href) });
        out += `<w:hyperlink r:id="${rid}">${run(n.text ?? "", { ...n.marks, underline: true, textStyle: { color: "#2563eb" } }, extra)}</w:hyperlink>`;
      } else out += r;
    } else if (n.type === "hardBreak") out += "<w:r><w:br/></w:r>";
    else if (n.type === "choice") out += choiceRun(n, extra);
    else if (n.type === "inlineMath") out += run(String(n.attrs.latex ?? ""), { italic: true }, extra);
    else if (n.type === "pageLink") out += run(c.titleOf(String(n.attrs.id)) || String(n.attrs.title ?? ""), { bold: true }, extra);
    else out += inline(n.content, c, st, extra);
  }
  return out;
}

const jc = (n: TNode) => (n.attrs.align === "center" || n.attrs.align === "right" ? `<w:jc w:val="${n.attrs.align}"/>` : "");
const para = (runs: string, ppr = "") => `<w:p>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ""}${runs}</w:p>`;

async function imageRun(url: string, w: number, h: number, alt: string, st: St): Promise<string> {
  const ext = /^data:image\/jpe?g/.test(url) ? "jpeg" : "png";
  const rid = `rIdM${st.media.length + 1}`;
  const name = `image${st.media.length + 1}.${ext}`;
  st.media.push({ name, bytes: dataBytes(url), rid });
  let cx = Math.max(1, w) * EMU;
  let cy = Math.max(1, h) * EMU;
  if (cx > MAX_W) {
    cy = (cy * MAX_W) / cx;
    cx = MAX_W;
  }
  const id = ++st.docPr;
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${Math.round(cx)}" cy="${Math.round(cy)}"/><wp:docPr id="${id}" name="Bild ${id}" descr="${x(alt)}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${Math.round(cx)}" cy="${Math.round(cy)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

async function svgRun(svg: string, w: number, h: number, alt: string, st: St): Promise<string> {
  try {
    const px = Math.min(640, w);
    const url = await rasterUrl(svgUrl(svg), w, h, 1.6);
    return await imageRun(url, px, (h * px) / w, alt, st);
  } catch {
    return run(`[${alt}]`);
  }
}

async function blocks(ns: TNode[], c: Ctx, st: St, ilvl = -1, kind: "ul" | "ol" | "" = "", numId = 0): Promise<string> {
  let out = "";
  for (const n of ns) out += await block(n, c, st, ilvl, kind, numId);
  return out;
}

async function listItems(n: TNode, c: Ctx, st: St, ilvl: number, ordered: boolean, task: boolean): Promise<string> {
  let numId = 1;
  if (ordered) {
    numId = 10 + st.orderedNums.length;
    st.orderedNums.push(numId);
  }
  let out = "";
  for (const it of n.content) {
    const first = it.content[0];
    const checked = it.attrs.checked === true || it.attrs.checked === "true";
    const lead = task ? run(checked ? "☑ " : "☐ ") : "";
    out += para(lead + (first && first.type === "paragraph" ? inline(first.content, c, st) : ""), `<w:numPr><w:ilvl w:val="${ilvl}"/><w:numId w:val="${numId}"/></w:numPr>`);
    for (const rest of it.content.slice(first && first.type === "paragraph" ? 1 : 0)) {
      if (rest.type === "bulletList") out += await listItems(rest, c, st, ilvl + 1, false, false);
      else if (rest.type === "orderedList") out += await listItems(rest, c, st, ilvl + 1, true, false);
      else if (rest.type === "taskList") out += await listItems(rest, c, st, ilvl + 1, false, true);
      else out += await block(rest, c, st, ilvl, "", 0);
    }
  }
  return out;
}

async function block(n: TNode, c: Ctx, st: St, _ilvl: number, _k: string, _n: number): Promise<string> {
  switch (n.type) {
    case "paragraph": {
      const ind = Number(n.attrs.indent) > 0 ? `<w:ind w:left="${Math.min(8, Number(n.attrs.indent)) * 360}"/>` : "";
      return para(inline(n.content, c, st), ind + jc(n));
    }
    case "heading":
      return para(inline(n.content, c, st), `<w:pStyle w:val="Heading${Math.min(3, Number(n.attrs.level) || 1)}"/>` + jc(n));
    case "bulletList":
      return listItems(n, c, st, 0, false, false);
    case "orderedList":
      return listItems(n, c, st, 0, true, false);
    case "taskList":
      return listItems(n, c, st, 0, false, true);
    case "blockquote":
    case "callout": {
      const inner = await blocks(n.content, c, st);
      // Einzug und Linie links über den Absatzstil „Quote“
      return inner.replace(/<w:p>(<w:pPr>)?/g, (_m, p) => `<w:p><w:pPr><w:pStyle w:val="Quote"/>${p ? "" : "</w:pPr>"}`.replace(/<w:pPr><w:pStyle w:val="Quote"\/><\/w:pPr>/, '<w:pPr><w:pStyle w:val="Quote"/></w:pPr>'));
    }
    case "codeBlock": {
      const code = n.content.map((t) => t.text ?? "").join("");
      return code.split("\n").map((l) => para(run(l, { code: true }), '<w:pStyle w:val="Code"/>')).join("");
    }
    case "horizontalRule":
      return para("", '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="BBBBBB"/></w:pBdr>');
    case "table": {
      const rows = await Promise.all(
        n.content.map(async (r) => {
          const cells = await Promise.all(
            r.content.map(async (cell) => {
              const head = cell.type === "tableHeader";
              const inner = (await blocks(cell.content, c, st)) || para("");
              const fill = head ? '<w:shd w:val="clear" w:color="auto" w:fill="EEF0F4"/>' : "";
              return `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/>${fill}</w:tcPr>${head ? inner.replace(/<w:r>(?!<w:rPr>)/g, "<w:r><w:rPr><w:b/></w:rPr>") : inner}</w:tc>`;
            }),
          );
          return `<w:tr>${cells.join("")}</w:tr>`;
        }),
      );
      const b = (s: string) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="BBBBBB"/>`;
      return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(b).join("")}</w:tblBorders></w:tblPr>${rows.join("")}</w:tbl>${para("")}`;
    }
    case "image": {
      const img = n.attrs.att ? await attachmentImage(String(n.attrs.att), true) : null;
      if (!img) return "";
      const ann = parseAnn(n.attrs.ann);
      const url = ann ? await composite(img.url, ann).catch(() => img.url) : img.url;
      const w = Math.min(640, (img.w * (Number(n.attrs.width) || 100)) / 100);
      return para(await imageRun(url, w, (img.h * w) / img.w, String(n.attrs.alt ?? img.name), st), `<w:jc w:val="${n.attrs.align === "left" ? "left" : n.attrs.align === "right" ? "right" : "center"}"/>`);
    }
    case "fileAttachment":
      return para(run(`📎 ${String(n.attrs.name ?? "Datei")}`));
    case "blockMath":
      return para(run(String(n.attrs.latex ?? ""), { italic: true }), '<w:jc w:val="center"/>');
    case "drawing": {
      let o = "";
      for (const [i, d] of drawingSvgs(n.attrs.data).entries()) o += para(await svgRun(d.svg, Math.round(d.wmm * 3.78), Math.round(d.hmm * 3.78), `Zeichnung ${i + 1}`, st), '<w:jc w:val="center"/>');
      return o;
    }
    case "freehand": {
      const f = freehandSvg(n.attrs.data);
      return para(await svgRun(f.svg, f.w, f.h, "Freihand", st), '<w:jc w:val="center"/>');
    }
    case "mindmap": {
      const m = mindmapSvg(n.attrs.data, c.titleOf, c.title);
      return para(await svgRun(m.svg, m.w, m.h, "Mindmap", st), '<w:jc w:val="center"/>');
    }
    case "toc": {
      const hs = c.heads ?? [];
      const min = hs.length ? Math.min(...hs.map((h) => h.level)) : 1;
      return hs.length ? para(run("Inhalt", { bold: true })) + hs.map((h) => para(run(h.text), `<w:ind w:left="${(h.level - min) * 360}"/>`)).join("") : "";
    }
    case "details": {
      const sum = n.content.find((t) => t.type === "detailsSummary");
      const body = n.content.find((t) => t.type === "detailsContent");
      return para(run(sum ? textOf(sum) : "", { bold: true })) + (body ? await blocks(body.content, c, st) : "");
    }
    default:
      return blocks(n.content, c, st);
  }
}

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="de-DE"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="160"/></w:pPr><w:rPr><w:b/><w:sz w:val="52"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="320" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="280" w:after="100"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="30"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="9AA0AA"/></w:pBdr><w:ind w:left="360"/></w:pPr><w:rPr><w:color w:val="4B5563"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/></w:pPr><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="20"/></w:rPr></w:style>
</w:styles>`;

function numbering(orderedNums: number[]): string {
  const lvls = (fmt: "bullet" | "decimal") =>
    Array.from({ length: 6 }, (_, i) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${fmt === "bullet" ? (i % 2 ? "◦" : "•") : `%${i + 1}.`}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 + i * 360}" w:hanging="360"/></w:pPr></w:lvl>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${lvls("bullet")}</w:abstractNum><w:abstractNum w:abstractNumId="2"><w:multiLevelType w:val="hybridMultilevel"/>${lvls("decimal")}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num>${orderedNums.map((id) => `<w:num w:numId="${id}"><w:abstractNumId w:val="2"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`).join("")}</w:numbering>`;
}

export async function toDocx(tree: TNode[], c: Ctx, tags: string[] = []): Promise<Blob> {
  const st: St = { media: [], links: [], nums: 0, orderedNums: [], docPr: 0 };
  const head = para(run(c.title), '<w:pStyle w:val="Title"/>') + (tags.length ? para(run(tags.map((t) => "#" + t).join(" "), { sideNote: true })) : "");
  const bodyXml = head + (await blocks(tree, c, st));
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${bodyXml}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1134" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const rels = [
    '<Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
    '<Relationship Id="rIdN" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>',
    ...st.media.map((m) => `<Relationship Id="${m.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${m.name}"/>`),
    ...st.links.map((l) => `<Relationship Id="${l.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${x(l.url)}" TargetMode="External"/>`),
  ].join("");
  const types = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>`;
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(types),
    "_rels/.rels": strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    "word/document.xml": strToU8(doc),
    "word/styles.xml": strToU8(STYLES),
    "word/numbering.xml": strToU8(numbering(st.orderedNums)),
    "word/_rels/document.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`),
  };
  for (const m of st.media) files[`word/media/${m.name}`] = m.bytes;
  return new Blob([zipSync(files, { level: 6 })], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}
