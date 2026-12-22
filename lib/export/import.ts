import * as Y from "yjs";
import { getSchema } from "@tiptap/core";
import { DOMParser as PMParser } from "@tiptap/pm/model";
import { prosemirrorJSONToYXmlFragment } from "@tiptap/y-tiptap";
import { contentExtensions } from "@/components/editor/contentExtensions";
import { createPage, normTag } from "@/lib/actions";
import { addAttachment } from "@/lib/attachments";
import { db } from "@/lib/db";
import { saveDoc } from "@/lib/docStore";
import { indexOf } from "@/lib/indexer";

// Import von Text, Markdown, HTML, Word (.docx, auch aus Google Docs) und Google-Webseiten (.zip) als neue Seiten

export const IMPORT_TYPES = ".md,.markdown,.txt,.text,.html,.htm,.docx,.zip,.pdf,application/pdf,text/plain,text/markdown,text/html,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/zip";
export type ImportResult = { id: string; title: string; warnings: string[]; kind?: "text" | "drawing" };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const CALLOUT: Record<string, string> = { NOTE: "info", INFO: "info", TIP: "tip", HINT: "tip", WARNING: "warn", CAUTION: "warn", IMPORTANT: "danger", DANGER: "danger" };

/** Markdown vorbereiten: Formeln, Hervorhebung, Seitenlinks, Callouts (GitHub/Obsidian) */
async function mdToHtml(md: string): Promise<string> {
  const { marked } = await import("marked");
  const math: string[] = [];
  const keep = (html: string) => `\uE000${math.push(html) - 1}\uE000`;
  let s = md.replace(/\r\n?/g, "\n");
  // Codeblöcke nicht anfassen
  const code: string[] = [];
  s = s.replace(/(^|\n)(```|~~~)[^\n]*\n[\s\S]*?\n\2(?=\n|$)/g, (m) => `${m.startsWith("\n") ? "\n" : ""}\uE001${code.push(m.replace(/^\n/, "")) - 1}\uE001`);
  s = s.replace(/`[^`\n]+`/g, (m) => `\uE001${code.push(m) - 1}\uE001`);
  s = s.replace(/\$\$\s*([\s\S]+?)\s*\$\$/g, (_m, t: string) => keep(`<div data-type="block-math" data-latex="${esc(t.trim())}"></div>`));
  s = s.replace(/(^|[^\\$])\$([^\s$](?:[^$\n]*[^\s$])?)\$(?!\d)/g, (_m, pre: string, t: string) => pre + keep(`<span data-type="inline-math" data-latex="${esc(t)}"></span>`));
  s = s.replace(/==([^=\n]+)==/g, "<mark>$1</mark>");
  s = s.replace(/\uE001(\d+)\uE001/g, (_m, i: string) => code[Number(i)]!);
  let html = await marked.parse(s, { gfm: true, breaks: false });
  html = html.replace(/<p>\s*\uE000(\d+)\uE000\s*<\/p>/g, (_m, i: string) => math[Number(i)]!);
  html = html.replace(/\uE000(\d+)\uE000/g, (_m, i: string) => math[Number(i)]!);
  return html;
}

const txtToHtml = (t: string) =>
  t
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`)
    .join("");

function dataUrlFile(url: string, name: string): File | null {
  const m = url.match(/^data:([^;,]+)(;base64)?,(.*)$/s);
  if (!m) return null;
  const raw = m[2] ? atob(m[3]!) : decodeURIComponent(m[3]!);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  const ext = m[1]!.split("/")[1]?.replace("+xml", "") ?? "bin";
  return new File([bytes], `${name}.${ext}`, { type: m[1] });
}

/** HTML-Baum an das Nodra-Schema anpassen */
async function normalize(body: HTMLElement, warn: string[]) {
  const doc = body.ownerDocument;
  body.querySelectorAll("script,style,iframe,object,embed,noscript,template,link,meta").forEach((e) => e.remove());
  // Aufgabenlisten
  body.querySelectorAll("li").forEach((li) => {
    const box = li.querySelector(":scope > input[type=checkbox], :scope > p > input[type=checkbox]");
    if (!box) return;
    const checked = (box as HTMLInputElement).checked || box.hasAttribute("checked");
    box.remove();
    li.setAttribute("data-type", "taskItem");
    li.setAttribute("data-checked", String(checked));
    const ul = li.parentElement;
    if (ul && ul.tagName === "UL") ul.setAttribute("data-type", "taskList");
    if (!li.querySelector(":scope > p")) {
      const p = doc.createElement("p");
      while (li.firstChild && !(li.firstChild instanceof HTMLElement && /^(UL|OL)$/.test(li.firstChild.tagName))) p.appendChild(li.firstChild);
      li.insertBefore(p, li.firstChild);
    }
  });
  // Callouts: GitHub/Obsidian „> [!NOTE]“ und Nodra-HTML
  body.querySelectorAll("blockquote").forEach((q) => {
    const first = q.querySelector(":scope > p");
    const m = first?.innerHTML.match(/^\s*\[!(\w+)\]\s*(<br>)?\s*/i);
    if (!first || !m) return;
    first.innerHTML = first.innerHTML.slice(m[0].length);
    if (!first.textContent?.trim()) first.remove();
    const div = doc.createElement("div");
    div.setAttribute("data-callout", CALLOUT[m[1]!.toUpperCase()] ?? "info");
    while (q.firstChild) div.appendChild(q.firstChild);
    q.replaceWith(div);
  });
  body.querySelectorAll("div.callout").forEach((d) => {
    const c = (d as HTMLElement).style.borderColor;
    const kind = /22, 163, 74|16a34a/.test(c) ? "tip" : /217, 119, 6|d97706/.test(c) ? "warn" : /220, 38, 38|dc2626/.test(c) ? "danger" : "info";
    d.setAttribute("data-callout", kind);
  });
  // Toggles
  body.querySelectorAll("details").forEach((d) => {
    const sum = d.querySelector(":scope > summary");
    const inner = doc.createElement("div");
    inner.setAttribute("data-type", "detailsContent");
    for (const ch of [...d.childNodes]) if (ch !== sum) inner.appendChild(ch);
    if (!inner.textContent?.trim()) inner.innerHTML = "<p></p>";
    d.appendChild(inner);
  });
  // Formeln aus MathML (Nodra-HTML)
  body.querySelectorAll("math").forEach((m) => {
    const tex = m.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
    if (!tex) return;
    const display = m.getAttribute("display") === "block";
    const el = doc.createElement(display ? "div" : "span");
    el.setAttribute("data-type", display ? "block-math" : "inline-math");
    el.setAttribute("data-latex", tex);
    const host = (m.closest(".katex-display, .katex, .math") as HTMLElement | null) ?? m;
    host.replaceWith(el);
  });
  // Bilder in Anhänge
  let n = 0;
  for (const img of [...body.querySelectorAll("img"), ...body.querySelectorAll("svg")]) {
    n++;
    let file: File | null = null;
    if (img.tagName.toLowerCase() === "svg") file = new File([new XMLSerializer().serializeToString(img)], `Bild ${n}.svg`, { type: "image/svg+xml" });
    else {
      const src = img.getAttribute("src") ?? "";
      if (src.startsWith("data:")) file = dataUrlFile(src, (img.getAttribute("alt") || `Bild ${n}`).slice(0, 60));
      else if (/^https?:/.test(src)) {
        try {
          const r = await fetch(src);
          if (r.ok) {
            const b = await r.blob();
            if (b.type.startsWith("image/")) file = new File([b], (img.getAttribute("alt") || `Bild ${n}`) + "." + (b.type.split("/")[1] ?? "png"), { type: b.type });
          }
        } catch {}
        if (!file) {
          const a = doc.createElement("a");
          a.href = src;
          a.textContent = img.getAttribute("alt") || "Bild (Link)";
          img.replaceWith(a);
          warn.push("Ein Bild aus dem Internet ließ sich nicht laden, es steht als Link in der Seite.");
          continue;
        }
      }
    }
    if (!file) {
      img.remove();
      continue;
    }
    try {
      const att = await addAttachment(file, "image");
      const el = doc.createElement("img");
      el.setAttribute("data-att", att.id);
      el.setAttribute("data-width", img.getAttribute("data-width") || "100");
      el.setAttribute("alt", img.getAttribute("alt") ?? "");
      const host = img.closest("figure") ?? img;
      // Bild aus einem Absatz heben, damit es ein eigener Block wird
      const p = host.parentElement?.tagName === "P" ? host.parentElement : null;
      if (p && p.textContent?.trim() === "") p.replaceWith(el);
      else if (p) p.after(el), host.remove();
      else host.replaceWith(el);
    } catch (e) {
      img.remove();
      warn.push(e instanceof Error ? e.message : "Ein Bild ließ sich nicht speichern.");
    }
  }
  // Seitenlinks [[Titel]] auf vorhandene Seiten
  const pages = await db.pages.filter((p) => !p.deleted_at).toArray();
  const byTitle = new Map(pages.map((p) => [p.title.trim().toLowerCase(), p]));
  const walker = doc.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const t of texts) {
    if (!t.data.includes("[[") || t.parentElement?.closest("code,pre")) continue;
    const frag = doc.createDocumentFragment();
    let last = 0;
    for (const m of t.data.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)) {
      const hit = byTitle.get(m[1]!.trim().toLowerCase());
      if (!hit) continue;
      frag.append(t.data.slice(last, m.index));
      const sp = doc.createElement("span");
      sp.setAttribute("data-page-link", hit.id);
      sp.textContent = hit.title;
      frag.append(sp);
      last = (m.index ?? 0) + m[0].length;
    }
    if (!last) continue;
    frag.append(t.data.slice(last));
    t.replaceWith(frag);
  }
}

/** Titel und Tags aus dem Kopf holen (erste Überschrift, Zeile mit #tags) und Überschriften eine Stufe höher setzen */
function takeHead(body: HTMLElement, fallback: string) {
  let title = fallback;
  const tags: string[] = [];
  const h1s = body.querySelectorAll("h1");
  const first = body.firstElementChild;
  if (h1s.length === 1 && first?.tagName === "H1") {
    title = first.textContent?.trim() || fallback;
    first.remove();
    for (const l of [2, 3, 4, 5, 6]) body.querySelectorAll("h" + l).forEach((h) => {
      const n = body.ownerDocument.createElement("h" + (l - 1));
      for (const a of h.attributes) n.setAttribute(a.name, a.value);
      n.innerHTML = h.innerHTML;
      h.replaceWith(n);
    });
  }
  const tagLine = body.firstElementChild;
  if (tagLine?.tagName === "P" && /^\s*(#[\p{L}][\p{L}\p{N}_-]*\s*)+$/u.test(tagLine.textContent ?? "")) {
    for (const m of (tagLine.textContent ?? "").matchAll(/#([\p{L}][\p{L}\p{N}_-]*)/gu)) tags.push(normTag(m[1]!));
    tagLine.remove();
  }
  return { title: title.slice(0, 200), tags };
}

let schema: ReturnType<typeof getSchema> | null = null;

export async function importText(text: string, name: string, kind: "md" | "html" | "txt", workspaceId: string, folderId: string | null): Promise<ImportResult> {
  const warnings: string[] = [];
  const html = kind === "md" ? await mdToHtml(text) : kind === "txt" ? txtToHtml(text) : text;
  const dom = new DOMParser().parseFromString(html, "text/html");
  const body = dom.body;
  await normalize(body, warnings);
  const base = name.replace(/\.[^.]+$/, "") || "Import";
  const head = kind === "txt" ? { title: base, tags: [] as string[] } : takeHead(body, dom.title.trim() || base);
  schema ??= getSchema(contentExtensions());
  const json = PMParser.fromSchema(schema).parse(body).toJSON();
  const page = await createPage(workspaceId, head.title, "text", folderId);
  const y = new Y.Doc();
  prosemirrorJSONToYXmlFragment(schema, json, y.getXmlFragment("default"));
  const idx = indexOf(Y.encodeStateAsUpdate(y));
  await saveDoc(page.id, y, idx.text.replace(/\s+/g, " ").slice(0, 200), idx);
  if (head.tags.length) await db.pages.update(page.id, { tags: [...new Set(head.tags)] });
  y.destroy();
  return { id: page.id, title: head.title, warnings };
}

/** PDF als Zeichnung: Nodra-PDFs mit allem, was drin war, andere PDFs als Linien. Die Seite lässt sich danach weiterzeichnen. */
async function importPdfDrawing(file: File, workspaceId: string, folderId: string | null): Promise<ImportResult> {
  const { importPdf } = await import("@/lib/draw/pdfImport");
  const r = importPdf(new Uint8Array(await file.arrayBuffer()), file.name);
  const first = r.book.sheets[0]!;
  const title = (first.sheet.fields.title || file.name.replace(/\.pdf$/i, "") || "Zeichnung").replace(/ 1$/, "").slice(0, 200);
  const n = r.book.sheets.reduce((a, x) => a + x.ents.length, 0);
  const preview = `${title} · ${r.book.sheets.length > 1 ? `${r.book.sheets.length} Blätter` : first.sheet.format === "frei" ? "Freies Format" : `${first.sheet.format} ${first.sheet.orient}`} · ${n} Objekte`;
  const page = await createPage(workspaceId, title, "drawing", folderId, { tags: ["Zeichnen"], text: title });
  const y = new Y.Doc();
  const el = new Y.XmlElement("drawing");
  el.setAttribute("id", page.id);
  el.setAttribute("data", JSON.stringify(r.book));
  y.getXmlFragment("default").insert(0, [el]);
  await saveDoc(page.id, y, preview);
  y.destroy();
  return { id: page.id, title, warnings: r.mode === "nodra" ? [] : r.warnings.map((w) => `${file.name}: ${w}`), kind: "drawing" };
}

/** PDF zum Beschriften: jede Seite wird ein Bild in einer neuen Textseite; ein Bild lässt sich dann wie ein Foto ausfüllen */
export async function importPdfPages(file: File, workspaceId: string, folderId: string | null, onPage?: (i: number, n: number) => void): Promise<ImportResult> {
  if (file.size > 20 * 1024 * 1024) throw new Error(`„${file.name}“ ist zu groß (höchstens 20 MB).`);
  const { renderPdfPages, MAX_PDF_PAGES } = await import("@/lib/pdfPages");
  let r: Awaited<ReturnType<typeof renderPdfPages>>;
  try {
    r = await renderPdfPages(new Uint8Array(await file.arrayBuffer()), { onProgress: onPage });
  } catch (e) {
    throw new Error(`„${file.name}“ ließ sich nicht öffnen${e instanceof Error && e.message ? ` (${e.message.slice(0, 80)})` : ""}.`);
  }
  if (!r.pages.length) throw new Error(`„${file.name}“ hat keine Seiten.`);
  const title = (file.name.replace(/\.pdf$/i, "") || "PDF").slice(0, 200);
  const html = `<h1>${esc(title)}</h1>` + r.pages.map((p, i) => `<img src="${p.dataUrl}" alt="Seite ${i + 1}">`).join("");
  const res = await importText(html, file.name, "html", workspaceId, folderId);
  if (r.total > MAX_PDF_PAGES) res.warnings.push(`„${file.name}“ hat ${r.total} Seiten, übernommen sind die ersten ${MAX_PDF_PAGES}.`);
  return res;
}

export async function importFile(file: File, workspaceId: string, folderId: string | null): Promise<ImportResult> {
  const n = file.name.toLowerCase();
  if (file.size > 20 * 1024 * 1024) throw new Error(`„${file.name}“ ist zu groß (höchstens 20 MB).`);
  if (/\.pdf$/.test(n) || file.type === "application/pdf") return importPdfDrawing(file, workspaceId, folderId);
  // Word und Google-Webseite (zip): erst in HTML umwandeln, dann wie jede HTML-Datei
  if (/\.docx$/.test(n) || file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    const { docxToHtml } = await import("./docxImport");
    return importText(docxToHtml(new Uint8Array(await file.arrayBuffer())), file.name, "html", workspaceId, folderId);
  }
  if (/\.zip$/.test(n) || file.type === "application/zip") {
    const { zipToHtml } = await import("./docxImport");
    const z = zipToHtml(new Uint8Array(await file.arrayBuffer()));
    return importText(z.html, z.name + ".html", "html", workspaceId, folderId);
  }
  const kind = /\.(md|markdown)$/.test(n) || file.type === "text/markdown" ? "md" : /\.html?$/.test(n) || file.type === "text/html" ? "html" : /\.(txt|text)$/.test(n) || file.type === "text/plain" ? "txt" : null;
  if (!kind) throw new Error(`„${file.name}“: nur Text, Markdown, HTML, Word (.docx), ZIP aus Google Docs oder PDF (Zeichnung).`);
  return importText(await file.text(), file.name, kind, workspaceId, folderId);
}
