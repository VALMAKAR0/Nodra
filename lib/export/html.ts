import { choiceColors, parseOptions } from "@/components/editor/choiceNode";
import { composite, parseAnn } from "@/lib/annot";
import { attachmentImage, drawingSvgs, escHtml as e, freehandSvg, mathMl, mindmapSvg } from "./assets";
import type { TNode } from "./tree";

export type Ctx = { titleOf: (id?: string) => string; title: string; heads?: { level: number; text: string }[] };

const plain = (n: TNode): string => (n.text ?? "") + n.content.map(plain).join("");
/** alle Überschriften für das Inhaltsverzeichnis */
export const collectHeads = (tree: TNode[]): { level: number; text: string }[] => {
  const out: { level: number; text: string }[] = [];
  const walk = (ns: TNode[]) => ns.forEach((n) => (n.type === "heading" ? out.push({ level: Number(n.attrs.level) || 1, text: plain(n).trim() }) : walk(n.content)));
  walk(tree);
  return out.filter((h) => h.text);
};

const CALLOUT: Record<string, [string, string]> = { info: ["#eff6ff", "#2563eb"], tip: ["#f0fdf4", "#16a34a"], warn: ["#fffbeb", "#d97706"], danger: ["#fef2f2", "#dc2626"] };

function marks(n: TNode): string {
  let s = e(n.text ?? "").replace(/\n/g, "<br>");
  const m = n.marks ?? {};
  if (m.code) s = `<code>${s}</code>`;
  if (m.bold) s = `<strong>${s}</strong>`;
  if (m.italic) s = `<em>${s}</em>`;
  if (m.underline) s = `<u>${s}</u>`;
  if (m.strike) s = `<s>${s}</s>`;
  if (m.sideNote) s = `<small style="color:#8a8a96;font-style:italic">${s}</small>`;
  if (m.highlight) {
    const c = typeof m.highlight === "object" ? (m.highlight.color as string | undefined) : undefined;
    s = `<mark${c ? ` style="background:${e(c)}"` : ""}>${s}</mark>`;
  }
  if (typeof m.textStyle === "object" && m.textStyle.color) s = `<span style="color:${e(String(m.textStyle.color))}">${s}</span>`;
  if (typeof m.link === "object" && m.link.href) s = `<a href="${e(String(m.link.href))}">${s}</a>`;
  return s;
}

async function kids(ns: TNode[], c: Ctx): Promise<string> {
  let out = "";
  for (const n of ns) out += await node(n, c);
  return out;
}

async function node(n: TNode, c: Ctx): Promise<string> {
  const k = () => kids(n.content, c);
  switch (n.type) {
    case "text":
      return marks(n);
    case "paragraph": {
      const st = [Number(n.attrs.indent) ? `margin-left:${Number(n.attrs.indent) * 2}em` : "", n.attrs.align ? `text-align:${String(n.attrs.align)}` : ""].filter(Boolean).join(";");
      return `<p${st ? ` style="${st}"` : ""}>${await k()}</p>\n`;
    }
    case "choice": {
      const col = choiceColors(parseOptions(n.attrs.options), String(n.attrs.value ?? ""));
      return `<span data-choice data-value="${e(String(n.attrs.value ?? ""))}" data-name="${e(String(n.attrs.name ?? ""))}" data-options="${e(JSON.stringify(parseOptions(n.attrs.options)))}" style="background:${col?.bg ?? "#ececf2"};color:${col?.ink ?? "#17171c"};border-radius:999px;padding:0 .5em">${e(String(n.attrs.value ?? ""))}</span>`;
    }
    case "heading": {
      const l = Math.min(6, Math.max(1, Number(n.attrs.level) || 1)) + 1;
      return `<h${l}${n.attrs.align ? ` style="text-align:${String(n.attrs.align)}"` : ""}>${await k()}</h${l}>\n`;
    }
    case "bulletList":
      return `<ul>\n${await k()}</ul>\n`;
    case "orderedList":
      return `<ol${Number(n.attrs.start) > 1 ? ` start="${Number(n.attrs.start)}"` : ""}${n.attrs.kind && n.attrs.kind !== "1" ? ` type="${e(String(n.attrs.kind))}"` : ""}>\n${await k()}</ol>\n`;
    case "listItem":
      return `<li>${await k()}</li>\n`;
    case "taskList":
      return `<ul class="tasks">\n${await k()}</ul>\n`;
    case "taskItem":
      return `<li><input type="checkbox" disabled${n.attrs.checked === true || n.attrs.checked === "true" ? " checked" : ""}> <div>${await k()}</div></li>\n`;
    case "blockquote":
      return `<blockquote>${await k()}</blockquote>\n`;
    case "codeBlock":
      return `<pre><code>${e(n.content.map((t) => t.text ?? "").join(""))}</code></pre>\n`;
    case "horizontalRule":
      return `<hr style="border:0;border-top:${Number(n.attrs.thick) || 1}px solid #ccc;width:${Number(n.attrs.width) || 100}%">\n`;
    case "toc": {
      const hs = c.heads ?? [];
      if (!hs.length) return "";
      const min = Math.min(...hs.map((h) => h.level));
      return `<nav class="toc"><strong>Inhalt</strong>\n${hs.map((h) => `<div style="padding-left:${(h.level - min) * 1.2}em">${e(h.text)}</div>`).join("\n")}</nav>\n`;
    }
    case "hardBreak":
      return "<br>";
    case "table":
      return `<table>\n${await k()}</table>\n`;
    case "tableRow":
      return `<tr>${await k()}</tr>\n`;
    case "tableHeader":
    case "tableCell": {
      const t = n.type === "tableHeader" ? "th" : "td";
      const cs = Number(n.attrs.colspan) > 1 ? ` colspan="${n.attrs.colspan}"` : "";
      const rs = Number(n.attrs.rowspan) > 1 ? ` rowspan="${n.attrs.rowspan}"` : "";
      const st = [n.attrs.align ? `text-align:${n.attrs.align}` : "", n.attrs.bg ? `background:${BG[String(n.attrs.bg)] ?? String(n.attrs.bg)}` : ""].filter(Boolean).join(";");
      return `<${t}${cs}${rs}${st ? ` style="${st}"` : ""}>${await k()}</${t}>`;
    }
    case "image": {
      const img = n.attrs.att ? await attachmentImage(String(n.attrs.att)) : null;
      if (!img) return "";
      const w = Number(n.attrs.width) || 100;
      const src = await composite(img.url, parseAnn(n.attrs.ann)).catch(() => img.url);
      const al = String(n.attrs.align ?? "center");
      const pos = n.attrs.wrap && al !== "center" ? `float:${al};width:${w}%;margin:${al === "left" ? "4px 16px 8px 0" : "4px 0 8px 16px"}` : `width:${w}%;margin:8px ${al === "left" ? "auto 8px 0" : al === "right" ? "0 8px auto" : "auto"}`;
      return `<figure style="${pos}"><img src="${src}" alt="${e(String(n.attrs.alt ?? ""))}" style="width:100%"></figure>\n`;
    }
    case "fileAttachment":
      return `<p class="file">📎 ${e(String(n.attrs.name ?? "Datei"))}</p>\n`;
    case "callout": {
      const [bg, fg] = CALLOUT[String(n.attrs.kind)] ?? CALLOUT.info!;
      return `<div class="callout" style="background:${bg};border-color:${fg}">${await k()}</div>\n`;
    }
    case "details":
      return `<details open>${await k()}</details>\n`;
    case "detailsSummary":
      return `<summary>${await k()}</summary>\n`;
    case "detailsContent":
      return `<div>${await k()}</div>\n`;
    case "inlineMath":
      return mathMl(String(n.attrs.latex ?? ""), false);
    case "blockMath":
      return `<div class="math">${mathMl(String(n.attrs.latex ?? ""), true)}</div>\n`;
    case "pageLink":
      return `<span class="pagelink">${e(c.titleOf(String(n.attrs.id)) || String(n.attrs.title ?? ""))}</span>`;
    case "drawing":
      return drawingSvgs(n.attrs.data)
        .map((s) => `<figure class="sheet">${s.svg.replace(/width="[^"]+mm" height="[^"]+mm"/, `width="100%" style="max-width:${s.wmm}mm"`)}</figure>\n`)
        .join("");
    case "freehand":
      return `<figure>${freehandSvg(n.attrs.data).svg.replace(/width="800" height="\d+(\.\d+)?"/, 'width="100%"')}</figure>\n`;
    case "mindmap": {
      const m = mindmapSvg(n.attrs.data, c.titleOf, c.title);
      return `<figure>${m.svg.replace(`width="${m.w}" height="${m.h}"`, `width="100%" style="max-width:${m.w}px"`)}</figure>\n`;
    }
    default:
      return await k();
  }
}

const CSS = `body{font:16px/1.6 -apple-system,"Segoe UI",Inter,Roboto,Helvetica,Arial,sans-serif;color:#17171c;max-width:760px;margin:40px auto;padding:0 20px}
h1{font-size:2em;line-height:1.2;margin:0 0 .6em}h2{font-size:1.5em}h3{font-size:1.25em}h4{font-size:1.1em}
code{font-family:ui-monospace,Consolas,monospace;background:#f0f0f5;border-radius:4px;padding:.1em .3em;font-size:.9em}
pre{background:#f6f6f9;border:1px solid #e4e4ec;border-radius:8px;padding:12px 14px;overflow:auto}pre code{background:none;padding:0}
blockquote{border-left:3px solid #6d28d9;margin:1em 0;padding:.2em 1em;color:#444}
table{border-collapse:collapse;width:100%;margin:1em 0}th,td{border:1px solid #d4d4dc;padding:6px 10px;text-align:left;vertical-align:top}th{background:#f0f0f5}
td>p,th>p,li>p{margin:0}
ul.tasks{list-style:none;padding-left:.4em}ul.tasks li{display:flex;gap:.5em;align-items:flex-start}ul.tasks input{margin-top:.45em}
.callout{border-left:4px solid;border-radius:8px;padding:.6em 1em;margin:1em 0}.callout>p:first-child{margin-top:0}.callout>p:last-child{margin-bottom:0}
figure{margin:1em 0}figure img,figure svg{display:block;max-width:100%;height:auto}figure.sheet svg{border:1px solid #e4e4ec}
.math{text-align:center;margin:1em 0}.pagelink{color:#6d28d9;font-weight:500}mark{background:#fef08a}
details{border:1px solid #e4e4ec;border-radius:8px;padding:.4em 1em;margin:1em 0}summary{font-weight:600;cursor:pointer}
.tags{color:#6b6b78;font-size:.9em;margin:-.4em 0 1.4em}.file{color:#444}`;

const BG: Record<string, string> = { gelb: "#fdf3c4", gruen: "#d8f2df", blau: "#d9e6fb", rot: "#f9d9dc", grau: "#e6e6ea" };

export async function toHtml(tree: TNode[], c: Ctx, tags: string[] = []): Promise<string> {
  const body = await kids(tree, c);
  return `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${e(c.title)}</title><style>${CSS}</style></head>
<body>
<h1>${e(c.title)}</h1>
${tags.length ? `<p class="tags">${tags.map((t) => "#" + e(t)).join(" ")}</p>\n` : ""}${body}</body></html>
`;
}
