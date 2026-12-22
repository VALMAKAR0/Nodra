import * as Y from "yjs";
import { db, type Page } from "@/lib/db";
import { liveDoc } from "@/lib/docStore";

// Seiteninhalt als einfacher Baum (aus dem Yjs-Dokument), Grundlage für alle Exportformate
export type Marks = Record<string, Record<string, unknown> | true>;
export type TNode = { type: string; attrs: Record<string, unknown>; content: TNode[]; text?: string; marks?: Marks };

function fromY(el: Y.XmlElement | Y.XmlFragment): TNode[] {
  const out: TNode[] = [];
  for (const c of el.toArray()) {
    if (c instanceof Y.XmlText) {
      for (const d of c.toDelta() as { insert?: unknown; attributes?: Record<string, unknown> }[]) {
        if (typeof d.insert !== "string" || !d.insert) continue;
        const marks: Marks = {};
        for (const [k, v] of Object.entries(d.attributes ?? {})) marks[k] = v && typeof v === "object" ? (v as Record<string, unknown>) : true;
        out.push({ type: "text", attrs: {}, content: [], text: d.insert, marks });
      }
    } else if (c instanceof Y.XmlElement) {
      out.push({ type: c.nodeName, attrs: c.getAttributes() as Record<string, unknown>, content: fromY(c) });
    }
  }
  return out;
}

type PMJson = { type: string; attrs?: Record<string, unknown>; content?: PMJson[]; text?: string; marks?: { type: string; attrs?: Record<string, unknown> }[] };

/** ProseMirror-JSON (Beispielseiten vor dem ersten Öffnen) in denselben Baum */
export function fromJson(n: PMJson): TNode {
  const marks: Marks = {};
  for (const m of n.marks ?? []) marks[m.type] = m.attrs && Object.keys(m.attrs).length ? m.attrs : true;
  return { type: n.type, attrs: n.attrs ?? {}, content: (n.content ?? []).map(fromJson), ...(n.type === "text" ? { text: n.text ?? "", marks } : {}) };
}

export async function pageTree(page: Page): Promise<TNode[]> {
  let y = liveDoc(page.id);
  let tmp = false;
  if (!y) {
    const d = await db.docs.get(page.id);
    if (!d) return page.seedDoc ? fromJson(page.seedDoc as PMJson).content : [];
    y = new Y.Doc();
    Y.applyUpdate(y, d.update);
    tmp = true;
  }
  const t = fromY(y.getXmlFragment("default"));
  if (tmp) y.destroy();
  return t;
}

export const textOf = (n: TNode): string => (n.type === "text" ? (n.text ?? "") : n.type === "pageLink" ? String(n.attrs.title ?? "") : n.type === "hardBreak" ? "\n" : n.type === "choice" ? String(n.attrs.value ?? "") : n.content.map(textOf).join(""));

/** Überschriften für das Inhaltsverzeichnis */
export const headings = (t: TNode[]) => t.filter((n) => n.type === "heading").map((n) => ({ level: Number(n.attrs.level) || 1, text: textOf(n) }));
