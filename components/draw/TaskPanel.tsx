"use client";

import { useEffect, useRef, useState } from "react";
import { ClipboardList, ImagePlus, SlidersHorizontal, Trash2, X, ZoomIn } from "lucide-react";
import { addAttachment, watchAttachmentUrl } from "@/lib/attachments";
import { useDraw } from "@/components/draw/store";
import { useEditorStore } from "@/store/editor";
import { useUi } from "@/store/ui";
import { useBack } from "@/lib/back";

function Thumb({ id, onOpen, onRemove, onEdit }: { id: string; onOpen: () => void; onRemove: () => void; onEdit: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => watchAttachmentUrl(id, setUrl), [id]);
  return (
    <div className="group relative overflow-hidden rounded-lg border border-line bg-surface2">
      <button type="button" aria-label="Bild groß ansehen" onClick={onOpen} className="block w-full">
        {url ? <img src={url} alt="" className="block max-h-64 w-full object-contain" draggable={false} /> : <div className="h-24" />}
      </button>
      <div className="absolute right-1.5 top-1.5 flex gap-1">
        <button
          type="button"
          aria-label="Bild bearbeiten"
          data-testid="task-edit-image"
          onClick={onEdit}
          className="inline-flex h-8 items-center gap-1 rounded-md bg-surface/90 px-2 text-xs font-medium text-text shadow hover:text-accent [@media(pointer:coarse)]:h-10"
        >
          <SlidersHorizontal size={14} /> Bearbeiten
        </button>
        <button
          type="button"
          aria-label="Bild entfernen"
          onClick={onRemove}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-surface/90 text-muted shadow hover:text-danger [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10"
        >
          <Trash2 size={15} />
        </button>
      </div>
    </div>
  );
}

function Viewer({ id, onClose }: { id: string; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  useEffect(() => watchAttachmentUrl(id, setUrl), [id]);
  useBack(true, () => {
    onClose();
    return true;
  });
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label="Aufgabenbild" className="fixed inset-0 z-[96] flex flex-col bg-black/90 pt-[var(--top-gap)]">
      <div className="flex justify-end gap-1 p-2">
        <button type="button" aria-label={full ? "Einpassen" : "Originalgröße"} onClick={() => setFull(!full)} className="inline-flex h-11 w-11 items-center justify-center rounded-md text-white/80 hover:bg-white/10">
          <ZoomIn size={20} />
        </button>
        <button type="button" aria-label="Schließen" onClick={onClose} className="inline-flex h-11 w-11 items-center justify-center rounded-md text-white/80 hover:bg-white/10">
          <X size={22} />
        </button>
      </div>
      <div className={"min-h-0 flex-1 " + (full ? "overflow-auto" : "flex items-center justify-center p-3")} onClick={(e) => e.target === e.currentTarget && onClose()}>
        {url && <img src={url} alt="" className={full ? "max-w-none" : "max-h-full max-w-full object-contain"} onClick={() => setFull(!full)} />}
      </div>
    </div>
  );
}

// Aufgabenstellung zur Zeichnung: Text und Fotos vom Arbeitsblatt, gespeichert mit der Zeichnung
export function TaskPanel({ onClose }: { onClose: () => void }) {
  const task = useDraw((s) => s.task);
  const setTask = useDraw((s) => s.setTask);
  const [text, setText] = useState(task?.text ?? "");
  const [view, setView] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const images = task?.images ?? [];
  useBack(true, () => {
    onClose();
    return true;
  });

  const saveText = (v: string) => {
    clearTimeout(timer.current);
    const imgs = useDraw.getState().task?.images ?? [];
    setTask({ text: v, images: imgs });
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const add = async (files: File[]) => {
    setErr(null);
    const ids: string[] = [];
    for (const f of files) {
      try {
        ids.push((await addAttachment(f, "image")).id);
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Bild ließ sich nicht speichern.");
      }
    }
    const cur = useDraw.getState().task;
    if (ids.length) setTask({ text: cur?.text ?? text, images: [...(cur?.images ?? []), ...ids] });
  };

  return (
    <aside
      data-testid="task-panel"
      aria-label="Aufgabenstellung"
      className="absolute inset-y-0 right-0 z-20 flex w-[min(400px,92%)] flex-col border-l border-line bg-surface shadow-[var(--shadow)]"
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line px-3">
        <ClipboardList size={17} className="text-accent" />
        <h2 className="flex-1 text-sm font-semibold">Aufgabe</h2>
        <button type="button" aria-label="Aufgabe schließen" onClick={onClose} className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-surface2 hover:text-text [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11">
          <X size={18} />
        </button>
      </div>
      <div className="scroll-thin min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        <textarea
          data-testid="task-text"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            clearTimeout(timer.current);
            const v = e.target.value;
            timer.current = setTimeout(() => saveText(v), 500);
          }}
          onBlur={() => saveText(text)}
          rows={6}
          placeholder="Aufgabentext, zum Beispiel: Zeichne den Korpus M 1:5 in Vorderansicht und Schnitt A–A …"
          className="w-full resize-y rounded-lg border border-line bg-bg p-2.5 text-sm leading-relaxed text-text outline-none placeholder:text-muted focus:border-accent"
        />
        {images.map((id) => (
          <Thumb
            key={id}
            id={id}
            onOpen={() => setView(id)}
            onRemove={() => setTask({ text, images: images.filter((x) => x !== id) })}
            onEdit={() => {
              useEditorStore.getState().setImageEdit({
                pos: -1,
                att: id,
                onDone: (nid) => {
                  const cur = useDraw.getState().task;
                  setTask({ text: cur?.text ?? text, images: (cur?.images ?? images).map((x) => (x === id ? nid : x)) });
                },
              });
              useUi.getState().setDialog("imageEdit");
            }}
          />
        ))}
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const fs = [...(e.target.files ?? [])];
            e.target.value = "";
            if (fs.length) void add(fs);
          }}
        />
        <button
          type="button"
          data-testid="task-add-image"
          onClick={() => input.current?.click()}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-line py-3 text-sm text-muted hover:border-accent hover:text-accent"
        >
          <ImagePlus size={17} /> Foto oder Bild hinzufügen
        </button>
        {err && <p className="text-sm text-danger">{err}</p>}
      </div>
      {view && <Viewer id={view} onClose={() => setView(null)} />}
    </aside>
  );
}
