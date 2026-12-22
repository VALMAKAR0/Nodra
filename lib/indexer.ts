import * as Y from "yjs";
import { db } from "@/lib/db";
import { tasksFromY, withDue } from "@/lib/tasks";
import { hashtagsOf } from "@/components/editor/links";

const BLOCKS = new Set(["paragraph", "heading", "listItem", "taskItem", "blockquote", "codeBlock", "tableCell", "tableHeader", "detailsSummary"]);

function walk(node: Y.XmlFragment | Y.XmlElement, out: { text: string[]; links: Set<string> }) {
  for (const c of node.toArray()) {
    if (c instanceof Y.XmlText) out.text.push(c.toString().replace(/<[^>]+>/g, ""));
    else if (c instanceof Y.XmlElement) {
      if (c.nodeName === "pageLink") {
        const id = c.getAttribute("id");
        if (typeof id === "string") out.links.add(id);
        out.text.push(String(c.getAttribute("title") ?? ""));
        continue;
      }
      if (c.nodeName === "choice") {
        out.text.push(String(c.getAttribute("value") ?? ""));
        continue;
      }
      walk(c, out);
      if (BLOCKS.has(c.nodeName)) out.text.push("\n");
    }
  }
}

export function indexOf(update: Uint8Array) {
  const y = new Y.Doc();
  Y.applyUpdate(y, update);
  const out = { text: [] as string[], links: new Set<string>() };
  walk(y.getXmlFragment("default"), out);
  const tasks = tasksFromY(y);
  y.destroy();
  const text = out.text.join("").replace(/[ \t]+/g, " ").replace(/\n{2,}/g, "\n").trim();
  return { text: text.slice(0, 50000), links: [...out.links], htags: hashtagsOf(text), tasks };
}

// Seiten aus älteren Versionen haben noch keinen Suchtext, den holen wir einmal nach
export async function backfillIndex() {
  const todo = (await db.pages.toArray()).filter((p) => p.kind === "text" && (p.text === undefined || p.tasks === undefined));
  for (const p of todo) {
    const d = await db.docs.get(p.id);
    if (!d) {
      await db.pages.update(p.id, p.text === undefined ? { text: "", links: [], htags: [], tasks: [] } : { tasks: [] });
      continue;
    }
    const idx = indexOf(d.update);
    await db.pages.update(p.id, { ...idx, tasks: withDue(idx.tasks, p.tasks) });
  }
}
