import { mergeAttributes, Node } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import { BlockMath, InlineMath } from "@tiptap/extension-mathematics";
import type { Node as PMNode } from "@tiptap/pm/model";
import { formatBytes, openAttachment, watchAttachmentUrl } from "@/lib/attachments";
import { ANN_W, annSvgInner, parseAnn } from "@/lib/annot";
import { useEditorStore } from "@/store/editor";
import { useUi } from "@/store/ui";

/** Bildbreite rastet bei diesen Prozentwerten ein (magnetisch, ±2 %) */
const IMG_SNAP = [25, 33, 50, 66, 75, 100];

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
      /** Lage: mittig, links, rechts; wrap: Text fließt daneben */
      align: {
        default: "center",
        parseHTML: (el: HTMLElement) => el.getAttribute("data-align") ?? "center",
        renderHTML: (a: Record<string, unknown>) => (a.align && a.align !== "center" ? { "data-align": a.align } : {}),
      },
      wrap: {
        default: false,
        parseHTML: (el: HTMLElement) => el.getAttribute("data-wrap") === "1",
        renderHTML: (a: Record<string, unknown>) => (a.wrap ? { "data-wrap": "1" } : {}),
      },
      /** Ausgefüllte Ebene (Striche, Textfelder) als JSON */
      ann: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute("data-ann"),
        renderHTML: (a: Record<string, unknown>) => (a.ann ? { "data-ann": a.ann } : {}),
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
    return ({ node, getPos, editor }) => {
      const dom = document.createElement("div");
      dom.className = "nodra-image";
      dom.contentEditable = "false";
      const box = document.createElement("div");
      box.className = "nodra-image-box";
      const img = document.createElement("img");
      img.draggable = false;
      img.alt = (node.attrs.alt as string) ?? "";
      const svgNS = "http://www.w3.org/2000/svg";
      const layer = document.createElementNS(svgNS, "svg");
      layer.setAttribute("class", "nodra-image-ann");
      layer.setAttribute("preserveAspectRatio", "none");
      const grip = document.createElement("div");
      grip.className = "nodra-image-grip";
      grip.title = "Ziehen ändert die Größe";
      grip.setAttribute("data-testid", "img-grip");
      box.append(img, layer, grip);
      dom.appendChild(box);
      let cur = node;
      const drawAnn = () => {
        const a = parseAnn(cur.attrs.ann);
        const w = img.naturalWidth || 1000;
        const h = img.naturalHeight || 750;
        layer.setAttribute("viewBox", `0 0 ${ANN_W} ${(ANN_W * h) / w}`);
        layer.innerHTML = a ? annSvgInner(a) : "";
        layer.style.display = a ? "" : "none";
      };
      img.addEventListener("load", () => {
        dom.style.maxWidth = `${img.naturalWidth}px`;
        drawAnn();
      });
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
      const apply = (n: PMNode) => {
        dom.style.width = `${n.attrs.width}%`;
        dom.dataset.align = String(n.attrs.align ?? "center");
        dom.dataset.wrap = n.attrs.wrap ? "1" : "0";
      };
      apply(node);
      load(current);
      drawAnn();
      // Größe frei ziehen, rastet bei 25/33/50/66/75/100 % ein
      grip.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const par = dom.parentElement;
        if (!par) return;
        const pw = par.clientWidth;
        const w0 = dom.getBoundingClientRect().width;
        const x0 = e.clientX;
        const sign = cur.attrs.align === "right" ? -1 : cur.attrs.align === "center" && !cur.attrs.wrap ? 2 : 1;
        let pct = Number(cur.attrs.width) || 100;
        grip.setPointerCapture(e.pointerId);
        const move = (ev: PointerEvent) => {
          let v = ((w0 + (ev.clientX - x0) * sign) / pw) * 100;
          v = Math.max(10, Math.min(100, v));
          const snap = IMG_SNAP.find((s) => Math.abs(s - v) <= 2);
          pct = Math.round(snap ?? v);
          dom.style.width = `${pct}%`;
          dom.dataset.pct = String(pct);
        };
        const up = () => {
          grip.removeEventListener("pointermove", move);
          grip.removeEventListener("pointerup", up);
          grip.removeEventListener("pointercancel", up);
          delete dom.dataset.pct;
          const pos = typeof getPos === "function" ? getPos() : undefined;
          if (pos === undefined || pct === cur.attrs.width) return;
          editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...cur.attrs, width: pct }));
        };
        grip.addEventListener("pointermove", move);
        grip.addEventListener("pointerup", up);
        grip.addEventListener("pointercancel", up);
      });
      // doppelt tippen: Vollbild
      let lastTap = 0;
      const open = () => current && window.dispatchEvent(new CustomEvent("nodra-image-view", { detail: { att: current, ann: cur.attrs.ann ?? null } }));
      dom.addEventListener("dblclick", (e) => {
        e.preventDefault();
        open();
      });
      // Halten (oder Rechtsklick): Menü zum Kopieren, Ausschneiden und Einfügen
      const menu = (x: number, y: number) => {
        const pos = typeof getPos === "function" ? getPos() : undefined;
        if (pos === undefined) return;
        window.dispatchEvent(new CustomEvent("nodra-image-menu", { detail: { x, y, pos } }));
      };
      let hold = 0;
      let held = false;
      const stopHold = () => {
        clearTimeout(hold);
        hold = 0;
      };
      dom.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        held = true;
        menu(e.clientX, e.clientY);
      });
      dom.addEventListener("pointermove", (e) => {
        if (hold && Math.hypot(e.clientX - holdAt.x, e.clientY - holdAt.y) > 10) stopHold();
      });
      dom.addEventListener("pointerup", stopHold);
      dom.addEventListener("pointercancel", stopHold);
      const holdAt = { x: 0, y: 0 };
      let tapStart: { x: number; y: number; t: number } | null = null;
      dom.addEventListener("pointerdown", (e) => {
        tapStart = e.target === grip ? null : { x: e.clientX, y: e.clientY, t: Date.now() };
        held = false;
        stopHold();
        if (e.target === grip || e.pointerType === "mouse") return;
        holdAt.x = e.clientX;
        holdAt.y = e.clientY;
        hold = window.setTimeout(() => {
          hold = 0;
          held = true;
          tapStart = null;
          menu(holdAt.x, holdAt.y);
        }, 550);
      });
      dom.addEventListener("pointerup", (e) => {
        if (held) {
          held = false;
          return;
        }
        if (e.pointerType !== "touch" || e.target === grip) return;
        const st = tapStart;
        tapStart = null;
        if (!st || Math.hypot(e.clientX - st.x, e.clientY - st.y) > 12 || Date.now() - st.t > 350) {
          lastTap = 0;
          return;
        }
        const now = Date.now();
        if (now - lastTap < 320) {
          lastTap = 0;
          open();
        } else lastTap = now;
      });
      return {
        dom,
        update(n: PMNode) {
          if (n.type.name !== "image") return false;
          const annChanged = n.attrs.ann !== cur.attrs.ann;
          cur = n;
          apply(n);
          if (annChanged) drawAnn();
          if (n.attrs.att !== current) {
            current = n.attrs.att as string | null;
            load(current);
          }
          return true;
        },
        stopEvent: (e: Event) => e.target === grip,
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
      // Sprachnotizen und andere Audiodateien: Player direkt im Block
      const audio = document.createElement("audio");
      audio.controls = true;
      audio.preload = "metadata";
      audio.className = "nodra-file-audio";
      audio.hidden = true;
      let unwatch: (() => void) | undefined;
      let shown: string | null = null;
      dom.append(badge, meta, open, audio);
      const fill = (n: PMNode) => {
        att = n.attrs.att as string | null;
        const isAudio = String(n.attrs.mime).startsWith("audio/") && !!att;
        audio.hidden = !isAudio;
        if (isAudio && att !== shown) {
          unwatch?.();
          shown = att;
          unwatch = watchAttachmentUrl(att!, (u) => {
            if (u) audio.src = u;
          });
        }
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
        stopEvent: (e: Event) => (e.target as HTMLElement).closest("button, audio") !== null,
        destroy() {
          unwatch?.();
        },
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
