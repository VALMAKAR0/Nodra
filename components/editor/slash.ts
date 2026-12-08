import { Extension } from "@tiptap/core";
import { Suggestion, exitSuggestion } from "@tiptap/suggestion";
import { filterSlash, type SlashItem } from "@/lib/slashItems";
import { moveBlock, selectedIndex } from "@/lib/blocks";
import { useUi } from "@/store/ui";
import { useSlash } from "@/store/slash";

type P = { items: SlashItem[]; clientRect?: (() => DOMRect | null) | null; command: (i: SlashItem) => void; query: string };

const sync = (p: P, reset: boolean) => {
  const r = p.clientRect?.();
  const prev = useSlash.getState();
  useSlash.getState().set({
    open: true,
    items: p.items,
    query: p.query,
    index: reset || prev.query !== p.query ? 0 : Math.min(prev.index, Math.max(0, p.items.length - 1)),
    rect: r ? { left: r.left, top: r.top, bottom: r.bottom } : prev.rect,
    command: p.command,
  });
};

export const SlashCommand = Extension.create({
  name: "slashCommand",

  addKeyboardShortcuts() {
    const move = (d: number) => () => {
      const i = selectedIndex(this.editor);
      return moveBlock(this.editor, i, d < 0 ? i - 1 : i + 2);
    };
    return { "Alt-ArrowUp": move(-1), "Alt-ArrowDown": move(1) };
  },

  addProseMirrorPlugins() {
    return [
      Suggestion<SlashItem, SlashItem>({
        editor: this.editor,
        char: "/",
        allow: ({ state, range }) => {
          const $p = state.doc.resolve(range.from);
          return !$p.parent.type.spec.code;
        },
        items: ({ query }) => filterSlash(query),
        command: ({ editor, range, props }) => {
          editor.chain().focus().deleteRange(range).run();
          if (props.feature) {
            const dom = editor.view.domAtPos(editor.state.selection.from).node;
            const el = (dom instanceof HTMLElement ? dom : dom.parentElement) as HTMLElement | null;
            useUi.getState().openFeature(props.feature, el);
            return;
          }
          props.run?.(editor);
        },
        render: () => ({
          onStart: (p) => sync(p as unknown as P, true),
          onUpdate: (p) => sync(p as unknown as P, false),
          onKeyDown: ({ event, view }) => {
            const s = useSlash.getState();
            if (event.key === "Escape") {
              exitSuggestion(view);
              return true;
            }
            if (!s.items.length) return false;
            if (event.key === "ArrowDown") {
              s.set({ index: (s.index + 1) % s.items.length });
              return true;
            }
            if (event.key === "ArrowUp") {
              s.set({ index: (s.index - 1 + s.items.length) % s.items.length });
              return true;
            }
            if (event.key === "Enter" || event.key === "Tab") {
              const it = s.items[s.index];
              if (it) s.command?.(it);
              return true;
            }
            return false;
          },
          onExit: () => useSlash.getState().set({ open: false, items: [], rect: null, command: null }),
        }),
      }),
    ];
  },
});

