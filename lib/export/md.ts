import { attachmentImage, drawingSvgs, freehandSvg, mindmapSvg, svgUrl } from "./assets";
import type { Ctx } from "./html";
import { textOf, type TNode } from "./tree";

// Markdown (GitHub-Stil). Bilder und Zeichnungen als eingebettete data-URLs, so bleibt es eine Datei.
const CALLOUT: Record<string, string> = { info: "NOTE", tip: "TIP", warn: "WARNING", danger: "IMPORTANT" };

const escMd = (s: string) => s.replace(/([\\`*_[\]<>])/g, "\\$1");

function inline(ns: TNode[], c: Ctx): string {
  let out = "";
  for (const n of ns) {
    if (n.type === "text") {
      const m = n.marks ?? {};
      let s = m.code ? "`" + (n.text ?? "").replace(/`/g, "\\`") + "`" : escMd(n.text ?? "");
      const lead = s.match(/^\s*/)![0], trail = s.match(/\s*$/)![0];
      let core = s.trim();
      if (core) {
        if (m.bold) core = `**${core}**`;
        if (m.italic) core = `*${core}*`;
        if (m.strike) core = `~~${core}~~`;
        if (m.highlight) core = `==${core}==`;
        if (m.sideNote) core = `<sub>${core}</sub>`;
        if (m.underline) core = `<u>${core}</u>`;
        if (typeof m.link === "object" && m.link.href) core = `[${core}](${String(m.link.href)})`;
      }
      s = lead + core + (core ? trail : "");
      out += s;
    } else if (n.type === "hardBreak") out += "  \n";
    else if (n.type === "choice") out += String(n.attrs.value ?? "");
    else if (n.type === "inlineMath") out += `$${String(n.attrs.latex ?? "")}$`;
    else if (n.type === "pageLink") out += `[[${c.titleOf(String(n.attrs.id)) || String(n.attrs.title ?? "")}]]`;
    else out += inline(n.content, c);
  }
  return out;
}

const indent = (s: string, pre: string) => s.replace(/\n(?=.)/g, "\n" + pre);

async function blocks(ns: TNode[], c: Ctx, tight = false): Promise<string> {
  const parts: string[] = [];
  for (const n of ns) parts.push(await block(n, c));
  return parts.filter((p) => p !== "").join(tight ? "\n" : "\n\n");
}

async function list(n: TNode, c: Ctx, ordered: boolean, task: boolean): Promise<string> {
  let i = Number(n.attrs.start) || 1;
  const items: string[] = [];
  for (const it of n.content) {
    const mark = task ? `- [${it.attrs.checked === true || it.attrs.checked === "true" ? "x" : " "}] ` : ordered ? `${i++}. ` : "- ";
    const body = await blocks(it.content, c, true);
    items.push(mark + indent(body, " ".repeat(mark.length)));
  }
  return items.join("\n");
}

async function block(n: TNode, c: Ctx): Promise<string> {
  switch (n.type) {
    case "paragraph":
      return inline(n.content, c);
    case "heading":
      return "#".repeat(Math.min(6, (Number(n.attrs.level) || 1) + 1)) + " " + inline(n.content, c);
    case "bulletList":
      return list(n, c, false, false);
    case "orderedList":
      return list(n, c, true, false);
    case "taskList":
      return list(n, c, false, true);
    case "blockquote":
      return (await blocks(n.content, c)).split("\n").map((l) => "> " + l).join("\n");
    case "codeBlock": {
      const code = n.content.map((t) => t.text ?? "").join("");
      const f = code.includes("```") ? "~~~" : "```";
      return f + String(n.attrs.language ?? "") + "\n" + code + "\n" + f;
    }
    case "horizontalRule":
      return "---";
    case "table": {
      const rows = n.content.map((r) => r.content.map((cell) => inline(cell.content.flatMap((p) => (p.type === "paragraph" ? [...p.content, { type: "hardBreak", attrs: {}, content: [] }] : [p])).slice(0, -1), c).replace(/\s*\n\s*/g, "<br>").replace(/\|/g, "\\|")));
      if (!rows.length) return "";
      const w = Math.max(...rows.map((r) => r.length));
      const line = (r: string[]) => "| " + Array.from({ length: w }, (_, i) => r[i] ?? "").join(" | ") + " |";
      return [line(rows[0]!), "|" + " --- |".repeat(w), ...rows.slice(1).map(line)].join("\n");
    }
    case "image": {
      const img = n.attrs.att ? await attachmentImage(String(n.attrs.att)) : null;
      return img ? `![${String(n.attrs.alt || img.name)}](${img.url})` : "";
    }
    case "fileAttachment":
      return `📎 ${escMd(String(n.attrs.name ?? "Datei"))}`;
    case "callout":
      return `> [!${CALLOUT[String(n.attrs.kind)] ?? "NOTE"}]\n` + (await blocks(n.content, c)).split("\n").map((l) => "> " + l).join("\n");
    case "details": {
      const sum = n.content.find((x) => x.type === "detailsSummary");
      const body = n.content.find((x) => x.type === "detailsContent");
      return `<details>\n<summary>${sum ? textOf(sum) : ""}</summary>\n\n${body ? await blocks(body.content, c) : ""}\n\n</details>`;
    }
    case "blockMath":
      return "$$\n" + String(n.attrs.latex ?? "") + "\n$$";
    case "drawing":
      return drawingSvgs(n.attrs.data).map((s, i) => `![Zeichnung${i ? " " + (i + 1) : ""}](${svgUrl(s.svg)})`).join("\n\n");
    case "freehand":
      return `![Freihand](${svgUrl(freehandSvg(n.attrs.data).svg)})`;
    case "mindmap":
      return `![Mindmap](${svgUrl(mindmapSvg(n.attrs.data, c.titleOf, c.title).svg)})`;
    case "toc": {
      const hs = c.heads ?? [];
      const min = hs.length ? Math.min(...hs.map((h) => h.level)) : 1;
      return hs.length ? "**Inhalt**\n\n" + hs.map((h) => `${"  ".repeat(h.level - min)}- ${h.text}`).join("\n") : "";
    }
    default:
      return blocks(n.content, c);
  }
}

export async function toMarkdown(tree: TNode[], c: Ctx, tags: string[] = []): Promise<string> {
  const head = `# ${c.title}\n\n` + (tags.length ? tags.map((t) => "#" + t).join(" ") + "\n\n" : "");
  return head + (await blocks(tree, c)).replace(/\n{3,}/g, "\n\n") + "\n";
}

/** Reiner Text: Absätze, Listen mit Strich, Tabellen mit Tabulator */
export function toText(tree: TNode[], c: Ctx): string {
  const out: string[] = [c.title, "=".repeat(Math.min(60, Math.max(3, c.title.length))), ""];
  const walk = (ns: TNode[], pre: string) => {
    for (const n of ns) {
      switch (n.type) {
        case "paragraph":
        case "heading":
        case "detailsSummary":
          out.push(pre + textWith(n, c));
          if (n.type === "heading") out.push("");
          break;
        case "bulletList":
        case "orderedList":
        case "taskList": {
          let i = Number(n.attrs.start) || 1;
          for (const it of n.content) {
            const mark = n.type === "taskList" ? (it.attrs.checked === true || it.attrs.checked === "true" ? "[x] " : "[ ] ") : n.type === "orderedList" ? `${i++}. ` : "- ";
            const first = it.content[0];
            out.push(pre + mark + (first ? textWith(first, c) : ""));
            walk(it.content.slice(1), pre + "  ");
          }
          out.push("");
          break;
        }
        case "codeBlock":
          out.push(...n.content.map((t) => t.text ?? "").join("").split("\n").map((l) => pre + "    " + l), "");
          break;
        case "table":
          for (const r of n.content) out.push(pre + r.content.map((cell) => textWith(cell, c).replace(/\s*\n\s*/g, " ")).join("\t"));
          out.push("");
          break;
        case "horizontalRule":
          out.push(pre + "----------", "");
          break;
        case "blockMath":
          out.push(pre + String(n.attrs.latex ?? ""), "");
          break;
        case "image":
          out.push(pre + "[Bild]", "");
          break;
        case "fileAttachment":
          out.push(pre + `[Datei: ${String(n.attrs.name ?? "")}]`, "");
          break;
        case "drawing":
          out.push(pre + "[Zeichnung]", "");
          break;
        case "freehand":
          out.push(pre + "[Freihand]", "");
          break;
        case "mindmap":
          out.push(pre + "[Mindmap]", "");
          break;
        case "blockquote":
        case "callout":
          walk(n.content, pre + "> ");
          break;
        default:
          walk(n.content, pre);
      }
      if (n.type === "paragraph" && !pre) out.push("");
    }
  };
  walk(tree, "");
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

function textWith(n: TNode, c: Ctx): string {
  if (n.type === "text") return n.text ?? "";
  if (n.type === "hardBreak") return "\n";
  if (n.type === "pageLink") return c.titleOf(String(n.attrs.id)) || String(n.attrs.title ?? "");
  if (n.type === "inlineMath") return String(n.attrs.latex ?? "");
  if (n.type === "choice") return String(n.attrs.value ?? "");
  return n.content.map((x) => textWith(x, c)).join("");
}
