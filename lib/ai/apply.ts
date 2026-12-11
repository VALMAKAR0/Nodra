import type { Editor } from "@tiptap/react";
import { addTag } from "@/lib/actions";
import { eid } from "@/lib/draw/types";
import { mid, type MindDoc, type MindNode } from "@/lib/mind/types";
import type { Card, MindTree, QuizQ, Result } from "./tasks";

// Ergebnisse in die Seite übernehmen
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Text der Auswahl oder der ganzen Seite */
export function sourceText(ed: Editor, scope: "auswahl" | "seite"): { text: string; from: number; to: number; whole: boolean } {
  const { from, to } = ed.state.selection;
  const t = to > from ? ed.state.doc.textBetween(from, to, "\n", " ") : "";
  // markierte Objekte (Mindmap, Bild) ohne Text zählen nicht als Auswahl
  if (scope === "auswahl" && t.trim()) return { text: t, from, to, whole: false };
  return { text: ed.getText({ blockSeparator: "\n" }), from: 0, to: ed.state.doc.content.size, whole: true };
}

/** hinter dem Block, in dem die Auswahl endet (oder am Seitenende) */
function afterPos(ed: Editor, to: number, whole: boolean) {
  if (whole) return ed.state.doc.content.size;
  const $to = ed.state.doc.resolve(Math.min(to, ed.state.doc.content.size));
  return $to.depth >= 1 ? $to.after(1) : ed.state.doc.content.size;
}

async function mdHtml(text: string) {
  const { marked } = await import("marked");
  return marked.parse(text, { gfm: true, breaks: false }) as string;
}

const cardsHtml = (cards: Card[]) =>
  `<h2>Lernkarten</h2>` + cards.map((c) => `<details><summary>${esc(c.f)}</summary><div data-type="detailsContent"><p>${esc(c.a)}</p></div></details>`).join("");

const quizHtml = (qs: QuizQ[]) =>
  `<h2>Quiz</h2>` +
  qs
    .map((q, i) => {
      const letters = "ABCDEFGH";
      return (
        `<p><strong>${i + 1}. ${esc(q.q)}</strong></p>` +
        `<ul data-type="taskList">${q.o.map((o, k) => `<li data-type="taskItem" data-checked="false"><p>${letters[k]}) ${esc(o)}</p></li>`).join("")}</ul>` +
        `<details><summary>Lösung</summary><div data-type="detailsContent"><p>${letters[q.r]}) ${esc(q.o[q.r] ?? "")}${q.w ? " – " + esc(q.w) : ""}</p></div></details>`
      );
    })
    .join("");

export function mindFromTree(tree: MindTree): MindDoc {
  const nodes: MindNode[] = [];
  const walk = (n: MindTree, parent: string | null) => {
    const id = mid();
    nodes.push({ id, text: n.t, parent });
    for (const c of n.c ?? []) walk(c, id);
  };
  walk(tree, null);
  return { v: 1, nodes, layout: "beidseitig", h: Math.min(720, Math.max(320, 120 + nodes.length * 22)) };
}

export type Apply = "ersetzen" | "einfuegen";

export async function applyResult(ed: Editor, r: Result, src: { from: number; to: number; whole: boolean }, how: Apply, pageId?: string): Promise<string> {
  const at = afterPos(ed, src.to, src.whole);
  switch (r.kind) {
    case "text": {
      const html = await mdHtml(r.text);
      if (how === "ersetzen" && !src.whole && src.to > src.from) {
        ed.chain().focus().insertContentAt({ from: src.from, to: src.to }, html).run();
        return "Ersetzt.";
      }
      if (how === "ersetzen" && src.whole) {
        ed.chain().focus().setContent(html).run();
        return "Seite ersetzt. Rückgängig mit Strg+Z.";
      }
      ed.chain().focus().insertContentAt(at, html).run();
      return "Eingefügt.";
    }
    case "cards":
      ed.chain().focus().insertContentAt(at, cardsHtml(r.cards)).run();
      return `${r.cards.length} Lernkarten eingefügt. Antippen klappt die Antwort auf.`;
    case "quiz":
      ed.chain().focus().insertContentAt(at, quizHtml(r.qs)).run();
      return `${r.qs.length} Fragen eingefügt. Die Lösung steht jeweils zum Aufklappen darunter.`;
    case "mind":
      ed.chain().focus().insertContentAt(at, { type: "mindmap", attrs: { id: eid(), data: JSON.stringify(mindFromTree(r.tree)) } }).run();
      return "Mindmap eingefügt.";
    case "tags":
      if (pageId) for (const t of r.tags) await addTag(pageId, t);
      return `${r.tags.length} Tags hinzugefügt.`;
  }
}

/** Länge des markierten Textes */
export const selectedChars = (ed: Editor) => {
  const { from, to } = ed.state.selection;
  return to > from ? ed.state.doc.textBetween(from, to, "\n", " ").trim().length : 0;
};
