import { mergeAttributes, Node } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import { BlockMath, InlineMath } from "@tiptap/extension-mathematics";
import type { Node as PMNode } from "@tiptap/pm/model";
import { formatBytes, openAttachment, watchAttachmentUrl } from "@/lib/attachments";
import { useEditorStore } from "@/store/editor";
import { useUi } from "@/store/ui";

export const AttachedImage = Image.extend({
  addAttributes() {
    return {
      att: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute("data-att"),
        renderHTML: (a: Record<string, unknown>) => (a.att ? { "data-att": a.att } : {}),
      },
      alt: { default: "" },
      width: {
        default: 100,
        parseHTML: (el: HTMLElement) => Number(el.getAttribute("data-width")) || 100,
        renderHTML: (a: Record<string, unknown>) => ({ "data-width": a.width }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "img[data-att]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["img", mergeAttributes(HTMLAttributes)];
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement("div");
      dom.className = "nodra-image";
      dom.contentEditable = "false";
      const img = document.createElement("img");
      img.draggable = false;
      img.alt = (node.attrs.alt as string) ?? "";
      img.addEventListener("load", () => (dom.style.maxWidth = `${img.naturalWidth}px`));
      dom.appendChild(img);
      let current = node.attrs.att as string | null;
      let release: (() => void) | null = null;
      const load = (id: string | null) => {
        release?.();
        release = null;
        dom.classList.remove("is-missing");
        if (!id) return;
        release = watchAttachmentUrl(id, (u) => {
          if (u) img.src = u;
          else dom.classList.add("is-missing");
        });
      };
      dom.style.width = `${node.attrs.width}%`;
      load(current);
      return {
        dom,
        update(n: PMNode) {
          if (n.type.name !== "image") return false;
          dom.style.width = `${n.attrs.width}%`;
          if (n.attrs.att !== current) {
            current = n.attrs.att as string | null;
            load(current);
          }
          return true;
        },
        destroy() {
          release?.();
        },
      };
    };
  },
});

const ext = (name: string) => (name.includes(".") ? name.split(".").pop()!.slice(0, 4).toUpperCase() : "DATEI");

export const FileAttachment = Node.create({
  name: "fileAttachment",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return { att: { default: null }, name: { default: "Datei" }, size: { default: 0 }, mime: { default: "" } };
  },
  parseHTML() {
    return [{ tag: "div[data-file]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-file": "" })];
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement("div");
      dom.className = "nodra-file";
      dom.contentEditable = "false";
      const badge = document.createElement("span");
      badge.className = "nodra-file-badge";
      const meta = document.createElement("span");
      meta.className = "nodra-file-meta";
      const name = document.createElement("strong");
      const size = document.createElement("small");
      meta.append(name, size);
      const open = document.createElement("button");
      open.type = "button";
      open.textContent = "Öffnen";
      open.setAttribute("aria-label", "Datei öffnen");
      let att = node.attrs.att as string | null;
      open.addEventListener("click", () => att && void openAttachment(att));
      dom.append(badge, meta, open);
      const fill = (n: PMNode) => {
        att = n.attrs.att as string | null;
        badge.textContent = ext(n.attrs.name as string);
        name.textContent = n.attrs.name as string;
        size.textContent = formatBytes(n.attrs.size as number);
      };
      fill(node);
      return {
        dom,
        update(n: PMNode) {
          if (n.type.name !== "fileAttachment") return false;
          fill(n);
          return true;
        },
        stopEvent: (e: Event) => (e.target as HTMLElement).closest("button") !== null,
      };
    };
  },
});

export const calloutTypes = [
  { id: "info", label: "Info", color: "#2563eb" },
  { id: "tip", label: "Tipp", color: "#16a34a" },
  { id: "warn", label: "Achtung", color: "#d97706" },
  { id: "danger", label: "Wichtig", color: "#dc2626" },
] as const;

export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return {
      type: {
        default: "info",
        parseHTML: (el: HTMLElement) => el.getAttribute("data-callout") || "info",
        renderHTML: (a: Record<string, unknown>) => ({ "data-callout": a.type }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-callout]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { class: "nodra-callout" }), 0];
  },
});

const editFormula = (block: boolean) => (node: PMNode, pos: number) => {
  useEditorStore.getState().setFormula({ pos, latex: node.attrs.latex as string, block });
  useUi.getState().setDialog("formula");
};

export const mathExtensions = [
  InlineMath.configure({ katexOptions: { throwOnError: false }, onClick: editFormula(false) }),
  BlockMath.configure({ katexOptions: { throwOnError: false, displayMode: true }, onClick: editFormula(true) }),
];
