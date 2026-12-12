import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { NodeSelection, Selection, TextSelection, type EditorState } from "@tiptap/pm/state";
import { GapCursor } from "@tiptap/pm/gapcursor";
import type { EditorView } from "@tiptap/pm/view";

/** Auswahl an einer Blockgrenze, die nie einen anderen Block (Bild, Zeichnung …) auswählt */
export function quietSelection(state: EditorState, pos: number, dir: 1 | -1 = 1): Selection {
  const $p = state.doc.resolve(Math.max(0, Math.min(pos, state.doc.content.size)));
  const near = Selection.findFrom($p, dir, true) ?? Selection.findFrom($p, dir === 1 ? -1 : 1, true);
  if ($p.parent.inlineContent) return TextSelection.create(state.doc, $p.pos);
  // direkt angrenzender Textblock → Cursor dort, sonst Lückencursor zwischen den Blöcken
  const after = $p.nodeAfter;
  const before = $p.nodeBefore;
  if (dir === 1 && after?.isTextblock) return TextSelection.create(state.doc, $p.pos + 1);
  if (dir === -1 && before?.isTextblock) return TextSelection.create(state.doc, $p.pos - 1);
  if ((GapCursor as unknown as { valid: (p: typeof $p) => boolean }).valid($p)) return new GapCursor($p);
  if (near && !(near instanceof NodeSelection)) return near;
  return Selection.atStart(state.doc);
}

const touchLike = (e: MouseEvent) => !!(e as MouseEvent & { sourceCapabilities?: { firesTouchEvents?: boolean } }).sourceCapabilities?.firesTouchEvents;

function besideClick(view: EditorView, e: MouseEvent): boolean {
  if (e.button !== 0 || e.target !== view.dom) return false;
  const { doc } = view.state;
  const y = e.clientY;
  let off = 0;
  let hit: { pos: number; size: number; text: boolean; top: number; bottom: number } | null = null;
  let prevBottom = -Infinity;
  let between: number | null = null;
  for (let i = 0; i < doc.childCount; i++) {
    const n = doc.child(i);
    const dom = view.nodeDOM(off) as HTMLElement | null;
    const r = dom?.getBoundingClientRect?.();
    if (r) {
      if (y >= r.top && y <= r.bottom) {
        hit = { pos: off, size: n.nodeSize, text: n.isTextblock || !n.isAtom, top: r.top, bottom: r.bottom };
        break;
      }
      if (y < r.top && y > prevBottom) {
        between = off;
        break;
      }
      prevBottom = r.bottom;
    }
    off += n.nodeSize;
  }
  let sel: Selection;
  if (hit) {
    if (hit.text) return false;
    const after = y > (hit.top + hit.bottom) / 2;
    sel = quietSelection(view.state, after ? hit.pos + hit.size : hit.pos, after ? 1 : -1);
  } else if (between !== null) {
    sel = quietSelection(view.state, between, -1);
  } else return false;
  e.preventDefault();
  view.dispatch(view.state.tr.setSelection(sel).setMeta("addToHistory", false));
  if (touchLike(e)) (view.dom as HTMLElement).blur();
  else view.focus();
  return true;
}

/** Tippen neben ein Bild hebt die Auswahl auf, statt das nächste Bild zu wählen */
export const BesideClick = Extension.create({
  name: "besideClick",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handleDOMEvents: { mousedown: besideClick },
          // Block ausgewählt: keine Bildschirmtastatur, sonst springt die Seite
          attributes: (state): Record<string, string> => (state.selection instanceof NodeSelection ? { inputmode: "none" } : {}),
          // ausgewählter Block, der schon sichtbar ist: nicht an sein unteres Ende springen
          handleScrollToSelection(view) {
            const s = view.state.selection;
            if (!(s instanceof NodeSelection)) return false;
            const dom = view.nodeDOM(s.from) as HTMLElement | null;
            const r = dom?.getBoundingClientRect?.();
            return !!r && r.bottom > 40 && r.top < window.innerHeight - 40;
          },
        },
      }),
    ];
  },
});
