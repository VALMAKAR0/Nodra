import { mindLinks, parseMind } from "@/lib/mind/types";
import { Extension, Node, mergeAttributes } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Suggestion, exitSuggestion } from "@tiptap/suggestion";
import { FilePlus2 } from "lucide-react";
import { createPage } from "@/lib/actions";
import { findPages, usePageIndex } from "@/lib/pageIndex";
import type { SlashItem } from "@/lib/slashItems";
import { kindIconFor } from "@/components/kindIcon";
import { useSlash } from "@/store/slash";
import { useUi } from "@/store/ui";
import { db } from "@/lib/db";

export const HASHTAG = /(^|[\s(])#([\p{L}][\p{L}\p{N}_-]{0,39})/gu;

export function hashtagsOf(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(HASHTAG)) {
    const t = m[2]!;
    if (!out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
  }
  return out;
}

export function linksOf(doc: PMNode): string[] {
  const out = new Set<string>();
  doc.descendants((n) => {
    if (n.type.name === "pageLink" && n.attrs.id) out.add(n.attrs.id as string);
    if (n.type.name === "mindmap") for (const id of mindLinks(parseMind(n.attrs.data as string))) out.add(id);
    return true;
  });
  return [...out];
}

export const PageLink = Node.create({
  name: "pageLink",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      id: { default: null, parseHTML: (el: HTMLElement) => el.getAttribute("data-page-link"), renderHTML: (a: Record<string, unknown>) => ({ "data-page-link": a.id }) },
      title: { default: "", parseHTML: (el: HTMLElement) => el.textContent ?? "", renderHTML: () => ({}) },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-page-link]" }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { class: "nodra-pagelink" }), String(node.attrs.title || "Seite")];
  },
  renderText({ node }) {
    return `[[${String(node.attrs.title || "Seite")}]]`;
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement("span");
      dom.className = "nodra-pagelink";
      dom.contentEditable = "false";
      dom.setAttribute("role", "link");
      let id = node.attrs.id as string | null;
      let fallback = String(node.attrs.title || "");
      const paint = () => {
        const p = id ? usePageIndex.getState().pages.get(id) : undefined;
        dom.textContent = p?.title || fallback || "Seite";
        dom.classList.toggle("is-missing", !p);
        dom.title = p ? `Zu „${p.title}“` : "Seite gelöscht oder im Papierkorb";
      };
      paint();
      const unsub = usePageIndex.subscribe(paint);
      dom.addEventListener("click", (e) => {
        e.preventDefault();
        const p = id ? usePageIndex.getState().pages.get(id) : undefined;
        if (!p) return;
        if (p.workspace_id !== usePageIndex.getState().active) void db.meta.put({ key: "activeWorkspace", value: p.workspace_id });
        useUi.getState().openPage(p.id, p.kind);
      });
      return {
        dom,
        update(n: PMNode) {
          if (n.type.name !== "pageLink") return false;
          id = n.attrs.id as string | null;
          fallback = String(n.attrs.title || "");
          paint();
          return true;
        },
        stopEvent: (e: Event) => e.type === "click",
        destroy: unsub,
      };
    };
  },
});

const hashKey = new PluginKey("hashtags");

function hashDecos(doc: PMNode) {
  const decos: Decoration[] = [];
  doc.descendants((n, pos, parent) => {
    if (!n.isText || parent?.type.spec.code || n.marks.some((m) => m.type.name === "code" || m.type.name === "link")) return;
    for (const m of (n.text ?? "").matchAll(HASHTAG)) {
      const from = pos + (m.index ?? 0) + m[1]!.length;
      decos.push(Decoration.inline(from, from + m[2]!.length + 1, { class: "nodra-hashtag" }));
    }
  });
  return DecorationSet.create(doc, decos);
}

export const Hashtags = Extension.create({
  name: "hashtags",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: hashKey,
        state: {
          init: (_, s) => hashDecos(s.doc),
          apply: (tr, old) => (tr.docChanged ? hashDecos(tr.doc) : old),
        },
        props: { decorations: (s) => hashKey.getState(s) },
      }),
    ];
  },
});

const linkKey = new PluginKey("pageLinkSuggest");

const sync = (p: { items: SlashItem[]; clientRect?: (() => DOMRect | null) | null; command: (i: SlashItem) => void; query: string }, reset: boolean) => {
  const r = p.clientRect?.();
  const prev = useSlash.getState();
  prev.set({
    open: true,
    items: p.items,
    query: p.query || " ",
    index: reset || prev.query !== p.query ? 0 : Math.min(prev.index, Math.max(0, p.items.length - 1)),
    rect: r ? { left: r.left, top: r.top, bottom: r.bottom } : prev.rect,
    command: p.command,
  });
};

export const PageLinkSuggest = Extension.create<{ pageId: string | null }>({
  name: "pageLinkSuggest",
  addOptions() {
    return { pageId: null };
  },
  addProseMirrorPlugins() {
    const self = this.options.pageId;
    return [
      Suggestion<SlashItem, SlashItem>({
        pluginKey: linkKey,
        editor: this.editor,
        char: "[[",
        allowSpaces: true,
        allowedPrefixes: null,
        allow: ({ state, range }) => !state.doc.resolve(range.from).parent.type.spec.code,
        items: ({ query }) => {
          const q = query.replace(/\]+$/, "");
          const list: SlashItem[] = findPages(q, self ?? undefined).map((p) => ({
            id: "page-" + p.id,
            title: p.title || "Ohne Titel",
            hint: p.workspace_id === usePageIndex.getState().active ? "Seite verlinken" : "In anderem Workspace",
            keywords: "",
            icon: kindIconFor(p.kind, p.note),
            group: "Seiten",
            run: (ed) => ed.chain().focus().insertContent([{ type: "pageLink", attrs: { id: p.id, title: p.title } }, { type: "text", text: " " }]).run(),
          }));
          const t = q.trim();
          if (t && !list.some((p) => p.title.toLowerCase() === t.toLowerCase()))
            list.push({
              id: "new-page",
              title: `Neue Seite „${t}“`,
              hint: "Anlegen und verlinken",
              keywords: "",
              icon: FilePlus2,
              group: "Seiten",
              run: (ed) => {
                const ws = usePageIndex.getState().active;
                if (!ws) return;
                void createPage(ws, t, "text").then((p) =>
                  ed.chain().focus().insertContent([{ type: "pageLink", attrs: { id: p.id, title: p.title } }, { type: "text", text: " " }]).run(),
                );
              },
            });
          return list;
        },
        command: ({ editor, range, props }) => {
          editor.chain().focus().deleteRange(range).run();
          props.run?.(editor);
        },
        render: () => ({
          onStart: (p) => sync(p as never, true),
          onUpdate: (p) => sync(p as never, false),
          onKeyDown: ({ event, view }) => {
            const s = useSlash.getState();
            if (event.key === "Escape") {
              exitSuggestion(view, linkKey);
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
