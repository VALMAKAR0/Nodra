"use client";

import { useEffect, useRef, useState, type PointerEvent as RPE } from "react";
import { Eraser, Pen, Type, Undo2, X } from "lucide-react";
import { ZoomImage } from "@/components/ui/ZoomImage";
import { useBack } from "@/lib/back";
import { watchAttachmentUrl } from "@/lib/attachments";
import { ANN_W, annSvgInner, composite, parseAnn, strokePath, type Ann, type AnnItem } from "@/lib/annot";
import { useEditorStore } from "@/store/editor";

type View = { att: string; ann: string | null };
type Edit = { pos: number; att: string; ann: string | null };

/** Vollbild und Ausfüllen für Bilder in Seiten; hört auf Ereignisse aus dem Bildknoten und der Leiste */
export function ImageHost() {
  const [view, setView] = useState<View | null>(null);
  const [edit, setEdit] = useState<Edit | null>(null);
  useEffect(() => {
    const v = (e: Event) => setView((e as CustomEvent<View>).detail);
    const a = (e: Event) => setEdit((e as CustomEvent<Edit>).detail);
    window.addEventListener("nodra-image-view", v);
    window.addEventListener("nodra-image-annotate", a);
    return () => {
      window.removeEventListener("nodra-image-view", v);
      window.removeEventListener("nodra-image-annotate", a);
    };
  }, []);
  return (
    <>
      {view && <FullView v={view} onClose={() => setView(null)} />}
      {edit && <Annotate e={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function useEsc(on: () => void) {
  useBack(true, () => {
    on();
    return true;
  });
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      on();
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [on]);
}

function FullView({ v, onClose }: { v: View; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => watchAttachmentUrl(v.att, setUrl), [v.att]);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    composite(url, parseAnn(v.ann))
      .then((u) => alive && setShown(u))
      .catch(() => alive && setShown(url));
    return () => {
      alive = false;
    };
  }, [url, v.ann]);
  useEsc(onClose);
  return (
    <div role="dialog" aria-modal="true" aria-label="Bild im Vollbild" data-testid="img-viewer" className="fixed inset-0 z-[96] flex flex-col bg-black/92 pt-[var(--top-gap)]">
      <div className="flex justify-end gap-1 p-2">
        <button type="button" aria-label="Schließen" onClick={onClose} className="inline-flex h-11 w-11 items-center justify-center rounded-md text-white/80 hover:bg-white/10">
          <X size={22} />
        </button>
      </div>
      {shown && <ZoomImage src={shown} dark className="min-h-0 flex-1" testid="img-viewer-zoom" />}
    </div>
  );
}

const COLORS = ["#1f2937", "#2563eb", "#dc2626", "#16a34a"];

function Annotate({ e, onClose }: { e: Edit; onClose: () => void }) {
  const editor = useEditorStore((s) => s.editor);
  const [url, setUrl] = useState<string | null>(null);
  const [size, setSize] = useState<[number, number]>([1000, 750]);
  const [items, setItems] = useState<AnnItem[]>(() => parseAnn(e.ann)?.items ?? []);
  const [tool, setTool] = useState<"pen" | "text" | "erase">("pen");
  const [color, setColor] = useState(COLORS[0]!);
  const [w, setW] = useState(3);
  const [live, setLive] = useState<[number, number][] | null>(null);
  const [typing, setTyping] = useState<{ x: number; y: number; s: string; i: number } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => watchAttachmentUrl(e.att, setUrl), [e.att]);
  useEffect(() => {
    if (!url) return;
    const im = new Image();
    im.onload = () => setSize([im.naturalWidth, im.naturalHeight]);
    im.src = url;
  }, [url]);
  const H = (ANN_W * size[1]) / size[0];
  const finish = () => {
    if (typing && typing.s.trim()) commitText();
    onClose();
  };
  useEsc(finish);

  const toLocal = (ev: { clientX: number; clientY: number }): [number, number] => {
    const r = svg.current!.getBoundingClientRect();
    return [((ev.clientX - r.left) / r.width) * ANN_W, ((ev.clientY - r.top) / r.height) * H];
  };
  const commitText = () => {
    if (!typing) return;
    const t = typing;
    setTyping(null);
    setItems((it) => {
      const next = it.slice();
      if (!t.s.trim()) {
        if (t.i >= 0) next.splice(t.i, 1);
        return next;
      }
      const ent: AnnItem = { t: "x", x: t.x, y: t.y, s: t.s, c: color, h: 28 };
      if (t.i >= 0) next[t.i] = { ...(next[t.i] as AnnItem), ...ent, c: (next[t.i] as { c: string }).c };
      else next.push(ent);
      return next;
    });
  };
  const hitItem = (p: [number, number]) => {
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i]!;
      if (it.t === "x") {
        const lines = it.s.split("\n");
        const wd = Math.max(...lines.map((l) => l.length)) * it.h * 0.55;
        if (p[0] >= it.x - 6 && p[0] <= it.x + wd + 6 && p[1] >= it.y - 6 && p[1] <= it.y + lines.length * it.h * 1.25 + 6) return i;
      } else if (it.pts.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.max(10, it.w * 2))) return i;
    }
    return -1;
  };
  const down = (ev: RPE<SVGSVGElement>) => {
    if (ev.button > 0) return;
    const p = toLocal(ev);
    if (typing) commitText();
    if (tool === "erase") {
      const i = hitItem(p);
      if (i >= 0) setItems((it) => it.filter((_, j) => j !== i));
      return;
    }
    if (tool === "text") {
      ev.preventDefault();
      const i = hitItem(p);
      const hit = i >= 0 && items[i]!.t === "x" ? (items[i] as Extract<AnnItem, { t: "x" }>) : null;
      setTyping(hit ? { x: hit.x, y: hit.y, s: hit.s, i } : { x: p[0], y: p[1], s: "", i: -1 });
      return;
    }
    svg.current?.setPointerCapture(ev.pointerId);
    setLive([p]);
  };
  const move = (ev: RPE<SVGSVGElement>) => {
    if (!live) return;
    const p = toLocal(ev);
    const l = live[live.length - 1]!;
    if (Math.hypot(p[0] - l[0], p[1] - l[1]) < 1.5) return;
    setLive([...live, p]);
  };
  const up = () => {
    if (!live) return;
    const pts = live;
    setLive(null);
    setItems((it) => [...it, { t: "s", c: color, w, pts }]);
  };
  const save = () => {
    const finalItems = typing && typing.s.trim() ? [...items.filter((_, i) => i !== typing.i), { t: "x" as const, x: typing.x, y: typing.y, s: typing.s, c: color, h: 28 }] : items;
    if (editor) {
      const node = editor.state.doc.nodeAt(e.pos);
      if (node?.type.name === "image" && node.attrs.att === e.att) {
        const ann: Ann | null = finalItems.length ? { v: 1, items: finalItems } : null;
        editor.view.dispatch(editor.state.tr.setNodeMarkup(e.pos, undefined, { ...node.attrs, ann: ann ? JSON.stringify(ann) : null }));
      }
    }
    onClose();
  };
  const toolBtn = (id: typeof tool, I: typeof Pen, label: string) => (
    <button
      type="button"
      aria-label={label}
      aria-pressed={tool === id}
      data-ann-tool={id}
      onClick={() => setTool(id)}
      className={"inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm " + (tool === id ? "bg-accent text-white" : "text-text hover:bg-surface2")}
    >
      <I size={16} /> {label}
    </button>
  );
  const shown: Ann = { v: 1, items: typing ? items.filter((_, i) => i !== typing.i) : items };
  return (
    <div role="dialog" aria-modal="true" aria-label="Bild ausfüllen" data-testid="img-annotate" className="fixed inset-0 z-[96] flex flex-col bg-bg pt-[var(--top-gap)]">
      <div className="flex flex-wrap items-center gap-1 border-b border-line bg-surface p-2">
        {toolBtn("pen", Pen, "Stift")}
        {toolBtn("text", Type, "Text")}
        {toolBtn("erase", Eraser, "Löschen")}
        <span className="mx-1 h-6 w-px bg-line" />
        {COLORS.map((c) => (
          <button key={c} type="button" aria-label={`Farbe ${c}`} aria-pressed={color === c} onClick={() => setColor(c)} className={"h-8 w-8 rounded-full border-2 " + (color === c ? "border-accent" : "border-transparent")}>
            <span className="mx-auto block h-5 w-5 rounded-full" style={{ background: c }} />
          </button>
        ))}
        {[2, 3, 6].map((s) => (
          <button key={s} type="button" aria-label={`Stärke ${s}`} aria-pressed={w === s} onClick={() => setW(s)} className={"inline-flex h-8 w-8 items-center justify-center rounded-lg " + (w === s ? "bg-surface2" : "")}>
            <span className="rounded-full bg-text" style={{ width: s * 2 + 2, height: s * 2 + 2 }} />
          </button>
        ))}
        <button type="button" aria-label="Rückgängig" disabled={!items.length} onClick={() => setItems((it) => it.slice(0, -1))} className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-text hover:bg-surface2 disabled:opacity-40">
          <Undo2 size={16} />
        </button>
        <span className="flex-1" />
        <button type="button" onClick={onClose} className="h-10 rounded-lg px-3 text-sm text-muted hover:bg-surface2">
          Abbrechen
        </button>
        <button type="button" data-testid="ann-save" onClick={save} className="h-10 rounded-lg bg-accent px-4 text-sm font-medium text-white">
          Übernehmen
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-3">
        <div className="relative max-h-full" style={{ aspectRatio: `${size[0]} / ${size[1]}`, width: `min(100%, calc((100dvh - 9rem) * ${size[0] / size[1]}))` }}>
          {url && <img src={url} alt="" draggable={false} className="absolute inset-0 h-full w-full select-none rounded-md" />}
          <svg
            ref={svg}
            data-testid="ann-svg"
            viewBox={`0 0 ${ANN_W} ${H}`}
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full touch-none"
            style={{ cursor: tool === "text" ? "text" : "crosshair" }}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          >
            <g dangerouslySetInnerHTML={{ __html: annSvgInner(shown) }} />
            {live && <path d={strokePath(live)} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />}
          </svg>
          {typing && (
            <textarea
              autoFocus
              data-testid="ann-text"
              value={typing.s}
              onChange={(ev) => setTyping({ ...typing, s: ev.target.value })}
              onBlur={commitText}
              onKeyDown={(ev) => {
                if (ev.key === "Enter" && !ev.shiftKey) {
                  ev.preventDefault();
                  commitText();
                }
              }}
              className="absolute min-w-[8rem] resize-none rounded border border-accent bg-white/85 p-0.5 leading-tight outline-none"
              style={{
                left: `${(typing.x / ANN_W) * 100}%`,
                top: `${(typing.y / H) * 100}%`,
                color,
                fontSize: `calc(${28 / ANN_W} * min(100vw - 1.5rem, (100dvh - 9rem) * ${size[0] / size[1]}))`,
              }}
              rows={Math.max(1, typing.s.split("\n").length)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
