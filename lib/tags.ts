import * as Y from "yjs";
import { db, type Page } from "@/lib/db";
import { liveDoc } from "@/lib/docStore";

// Tags verwalten: umbenennen, zusammenführen, löschen, Farbe. Betrifft eigene Tags (unter dem Titel) und #tags im Text.

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const tagRe = (t: string) => new RegExp(`(^|[\\s(])#(${esc(t)})(?![\\p{L}\\p{N}_-])`, "giu");

/** #alt im Yjs-Text ersetzen (Formatierung bleibt), neu = null entfernt nur die Raute */
function replaceInDoc(y: Y.Doc, from: string, to: string | null): number {
  let n = 0;
  const walk = (node: Y.XmlFragment | Y.XmlElement) => {
    for (const c of node.toArray()) {
      if (c instanceof Y.XmlText) {
        const plain = (c.toDelta() as { insert?: unknown }[]).map((d) => (typeof d.insert === "string" ? d.insert : "\u0000")).join("");
        const hits = [...plain.matchAll(tagRe(from))];
        for (const m of hits.reverse()) {
          const at = (m.index ?? 0) + m[1]!.length;
          const attrs = attrsAt(c, at);
          if (attrs && ("code" in attrs || "link" in attrs)) continue;
          if (to === null) c.delete(at, 1);
          else {
            c.delete(at + 1, m[2]!.length);
            c.insert(at + 1, to, attrs ?? {});
          }
          n++;
        }
      } else if (c instanceof Y.XmlElement && c.nodeName !== "codeBlock") walk(c);
    }
  };
  y.transact(() => walk(y.getXmlFragment("default")), "tags");
  return n;
}

function attrsAt(t: Y.XmlText, pos: number): Record<string, unknown> | undefined {
  let i = 0;
  for (const d of t.toDelta() as { insert?: unknown; attributes?: Record<string, unknown> }[]) {
    const len = typeof d.insert === "string" ? d.insert.length : 1;
    if (pos < i + len) return d.attributes;
    i += len;
  }
  return undefined;
}

const swapText = (s: string | undefined, from: string, to: string | null) =>
  s?.replace(tagRe(from), (_m, pre: string, t: string) => (to === null ? `${pre}${t}` : `${pre}#${to}`));

async function editHashtags(p: Page, from: string, to: string | null) {
  const open = liveDoc(p.id);
  let y = open;
  if (!y) {
    const d = await db.docs.get(p.id);
    if (d) {
      y = new Y.Doc();
      Y.applyUpdate(y, d.update);
    }
  }
  // auch ein noch geladenes Dokument sofort sichern, der Editor dazu ist evtl. schon zu
  if (y && replaceInDoc(y, from, to)) await db.docs.put({ page_id: p.id, update: Y.encodeStateAsUpdate(y), updated_at: Date.now() });
  const htags = (p.htags ?? []).filter((t) => !same(t, from));
  if (to && !htags.some((t) => same(t, to))) htags.push(to);
  await db.pages.update(p.id, { htags, text: swapText(p.text, from, to), preview: swapText(p.preview, from, to), updated_at: Date.now() });
}

/** Tag umbenennen oder in einen anderen zusammenführen (gleicher Ablauf) */
export async function renameTag(workspaceId: string, from: string, to: string) {
  const neu = cleanTag(to);
  if (!validTag(neu) || from === neu) return 0;
  const pages = (await db.pages.where("workspace_id").equals(workspaceId).toArray()).filter((p) => !p.deleted_at);
  let n = 0;
  for (const p of pages) {
    let hit = false;
    if (p.tags?.some((t) => same(t, from))) {
      const tags = p.tags.filter((t) => !same(t, from));
      if (!tags.some((t) => same(t, neu))) tags.push(neu);
      await db.pages.update(p.id, { tags, updated_at: Date.now() });
      hit = true;
    }
    if (p.htags?.some((t) => same(t, from))) {
      await editHashtags(p, from, neu);
      hit = true;
    }
    if (hit) n++;
  }
  const list = await tagList();
  if (list.some((t) => same(t, from))) await saveList([...list.filter((t) => !same(t, from) && !same(t, neu)), neu]);
  const colors = await tagColors();
  const c = Object.entries(colors).find(([k]) => same(k, from))?.[1];
  if (c) {
    const next = Object.fromEntries(Object.entries(colors).filter(([k]) => !same(k, from)));
    if (!Object.keys(next).some((k) => same(k, neu))) next[neu] = c;
    await saveColors(next);
  }
  return n;
}

/** Tag entfernen: aus eigenen Tags streichen, im Text bleibt das Wort ohne Raute */
export async function deleteTag(workspaceId: string, tag: string) {
  const pages = (await db.pages.where("workspace_id").equals(workspaceId).toArray()).filter((p) => !p.deleted_at);
  let n = 0;
  for (const p of pages) {
    let hit = false;
    if (p.tags?.some((t) => same(t, tag))) {
      await db.pages.update(p.id, { tags: p.tags.filter((t) => !same(t, tag)), updated_at: Date.now() });
      hit = true;
    }
    if (p.htags?.some((t) => same(t, tag))) {
      await editHashtags(p, tag, null);
      hit = true;
    }
    if (hit) n++;
  }
  const colors = await tagColors();
  await saveColors(Object.fromEntries(Object.entries(colors).filter(([k]) => !same(k, tag))));
  await saveList((await tagList()).filter((t) => !same(t, tag)));
  return n;
}

/** Selbst angelegte Tags, auch ohne Seite */
export async function tagList(): Promise<string[]> {
  try {
    return JSON.parse((await db.meta.get("tagList"))?.value ?? "[]") as string[];
  } catch {
    return [];
  }
}

const saveList = (l: string[]) => db.meta.put({ key: "tagList", value: JSON.stringify(l) });

/** Tag anlegen, ohne ihn schon einer Seite zu geben */
export async function createTag(tag: string, color: string | null) {
  const t = cleanTag(tag);
  if (!validTag(t)) return false;
  const l = await tagList();
  if (!l.some((x) => same(x, t))) await saveList([...l, t]);
  if (color) await setTagColor(t, color);
  return true;
}

export async function tagColors(): Promise<Record<string, string>> {
  try {
    return JSON.parse((await db.meta.get("tagColors"))?.value ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

const saveColors = (c: Record<string, string>) => db.meta.put({ key: "tagColors", value: JSON.stringify(c) });

export async function setTagColor(tag: string, color: string | null) {
  const c = await tagColors();
  const next = Object.fromEntries(Object.entries(c).filter(([k]) => !same(k, tag)));
  if (color) next[tag] = color;
  await saveColors(next);
}

export const cleanTag = (s: string) => s.trim().replace(/^#/, "").replace(/\s+/g, "-");
/** gleiche Regel wie #tags im Text, sonst würde ein umbenannter Tag im Text nicht mehr erkannt */
export const validTag = (s: string) => /^[\p{L}][\p{L}\p{N}_-]{0,39}$/u.test(s);

export const TAG_COLORS = ["#6d28d9", "#2563eb", "#0891b2", "#16a34a", "#ca8a04", "#ea580c", "#dc2626", "#db2777", "#64748b"];

export const colorOf = (colors: Record<string, string> | undefined, tag: string) => (colors ? Object.entries(colors).find(([k]) => same(k, tag))?.[1] : undefined);
