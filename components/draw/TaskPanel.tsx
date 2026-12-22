"use client";

import { useEffect, useRef, useState } from "react";
import { ClipboardList, Expand, ImagePlus, NotebookPen, SlidersHorizontal, Trash2, X } from "lucide-react";
import { ZoomImage } from "@/components/ui/ZoomImage";
import { addAttachment, watchAttachmentUrl } from "@/lib/attachments";
import { useDraw } from "@/components/draw/store";
import { useEditorStore } from "@/store/editor";
import { useUi } from "@/store/ui";
import { busy } from "@/store/busy";
import { useBack } from "@/lib/back";

function Thumb({ id, onOpen, onRemove, onEdit, viewOnly }: { id: string; onOpen: () => void; onRemove: () => void; onEdit: () => void; viewOnly?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => watchAttachmentUrl(id, setUrl), [id]);
  return (
    <div className="group relative overflow-hidden rounded-lg border border-line bg-surface2">
      {url ? <ZoomImage src={url} className="h-72 w-full" testid="task-zoom" /> : <div className="h-24" />}
      <div className="absolute right-1.5 top-1.5 flex gap-1">
        <button
          type="button"
          aria-label="Bild groß ansehen"
          onClick={onOpen}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-surface/90 text-muted shadow hover:text-accent [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10"
        >
          <Expand size={15} />
        </button>
        {!viewOnly && <button
          type="button"
          aria-label="Bild bearbeiten"
          data-testid="task-edit-image"
          onClick={onEdit}
          className="inline-flex h-8 items-center gap-1 rounded-md bg-surface/90 px-2 text-xs font-medium text-text shadow hover:text-accent [@media(pointer:coarse)]:h-10"
        >
          <SlidersHorizontal size={14} /> Bearbeiten
        </button>}
        {!viewOnly && <button
          type="button"
          aria-label="Bild entfernen"
          onClick={onRemove}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-surface/90 text-muted shadow hover:text-danger [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10"
        >
          <Trash2 size={15} />
        </button>}
      </div>
    </div>
  );
}

function Viewer({ id, onClose }: { id: string; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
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
        <button type="button" aria-label="Schließen" onClick={onClose} className="inline-flex h-11 w-11 items-center justify-center rounded-md text-white/80 hover:bg-white/10">
          <X size={22} />
        </button>
      </div>
      {url && <ZoomImage src={url} dark className="min-h-0 flex-1" testid="task-viewer-zoom" />}
    </div>
  );
}

// Aufgabenstellung zur Zeichnung: Text und Fotos vom Arbeitsblatt, gespeichert mit der Zeichnung
export function TaskPanel({ onClose, viewOnly }: { onClose: () => void; viewOnly?: boolean }) {
  const task = useDraw((s) => s.task);
  const setTask = useDraw((s) => s.setTask);
  const [text, setText] = useState(task?.text ?? "");
  const [view, setView] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const images = task?.images ?? [];
  // weitere Notizblätter: bleiben im Fenster stehen, auch wenn sie gerade leer sind
  const [notes, setNotes] = useState<string[]>(() => task?.notes ?? []);
  const saveNotes = (n: string[]) => {
    setNotes(n);
    const cur = useDraw.getState().task;
    setTask({ text: cur?.text ?? text, images: cur?.images ?? [], notes: n.length ? n : undefined });
  };
  useBack(true, () => {
    onClose();
    return true;
  });

  const saveText = (v: string) => {
    clearTimeout(timer.current);
    const cur = useDraw.getState().task;
    setTask({ ...cur, text: v, images: cur?.images ?? [] });
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const add = async (files: File[]) => {
    setErr(null);
    const ids: string[] = [];
    if (!files.length) return;
    await busy(files.length > 1 ? "Bilder werden eingefügt" : "Bild wird eingefügt", async (update) => {
      for (const [i, f] of files.entries()) {
        update({ done: i, total: files.length });
        try {
          ids.push((await addAttachment(f, "image")).id);
        } catch (e) {
          setErr(e instanceof Error ? e.message : "Bild ließ sich nicht speichern.");
        }
      }
    });
    const cur = useDraw.getState().task;
    if (ids.length) setTask({ ...cur, text: cur?.text ?? text, images: [...(cur?.images ?? []), ...ids] });
  };

  // Breite der Spalte: ziehen am linken Rand, bleibt gespeichert
  const [w, setW] = useState<number>(() => {
    try {
      return Number(localStorage.getItem("nodra-task-w")) || 380;
    } catch {
      return 380;
    }
  });
  const rs = useRef<{ id: number; sx: number; w0: number } | null>(null);
  return (
    <aside
      data-testid="task-panel"
      aria-label="Aufgabenstellung"
      style={{ width: `min(${w}px, 70%)` }}
      className="relative z-20 flex shrink-0 flex-col border-l border-line bg-surface max-sm:absolute max-sm:inset-y-0 max-sm:right-0 max-sm:!w-[92%] max-sm:shadow-[var(--shadow)]"
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Breite der Aufgabe ändern"
        data-testid="task-resize"
        className="absolute inset-y-0 -left-1.5 z-10 w-3 cursor-col-resize touch-none [@media(pointer:coarse)]:-left-2.5 [@media(pointer:coarse)]:w-5"
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          rs.current = { id: e.pointerId, sx: e.clientX, w0: w };
        }}
        onPointerMove={(e) => {
          const r = rs.current;
          if (!r || r.id !== e.pointerId) return;
          setW(Math.max(240, Math.min(900, r.w0 - (e.clientX - r.sx))));
        }}
        onPointerUp={() => {
          rs.current = null;
          try {
            localStorage.setItem("nodra-task-w", String(w));
          } catch {}
          window.dispatchEvent(new Event("resize"));
        }}
      />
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
          onBlur={() => !viewOnly && saveText(text)}
          readOnly={viewOnly}
          rows={6}
          placeholder={viewOnly ? "Keine Aufgabe eingetragen." : "Aufgabentext, zum Beispiel: Zeichne den Korpus M 1:5 in Vorderansicht und Schnitt A–A …"}
          className="w-full resize-y rounded-lg border border-line bg-bg p-2.5 text-sm leading-relaxed text-text outline-none placeholder:text-muted focus:border-accent"
        />
        {notes.map((n, i) => (
          <div key={i} className="space-y-1" data-testid="task-note">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
              <NotebookPen size={13} /> <span className="flex-1">Notizblatt {i + 2}</span>
              {!viewOnly && (
                <button type="button" aria-label={`Notizblatt ${i + 2} entfernen`} onClick={() => saveNotes(notes.filter((_, j) => j !== i))} className="rounded p-1 hover:bg-surface2 hover:text-danger">
                  <Trash2 size={13} />
                </button>
              )}
            </div>
            <textarea
              data-testid="task-note-text"
              value={n}
              readOnly={viewOnly}
              rows={5}
              onChange={(e) => saveNotes(notes.map((x, j) => (j === i ? e.target.value : x)))}
              placeholder="Notizen zur Aufgabe, zum Beispiel Maße, Hinweise oder Teilaufgaben …"
              className="w-full resize-y rounded-lg border border-line bg-bg p-2.5 text-sm leading-relaxed text-text outline-none placeholder:text-muted focus:border-accent"
            />
          </div>
        ))}
        {!viewOnly && (
          <button
            type="button"
            data-testid="task-add-note"
            onClick={() => saveNotes([...notes, ""])}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-line py-2.5 text-sm text-muted hover:border-accent hover:text-accent"
          >
            <NotebookPen size={16} /> Notizblatt hinzufügen
          </button>
        )}
        {images.map((id) => (
          <Thumb
            key={id}
            id={id}
            viewOnly={viewOnly}
            onOpen={() => setView(id)}
            onRemove={() => setTask({ ...useDraw.getState().task, text, images: images.filter((x) => x !== id) })}
            onEdit={() => {
              useEditorStore.getState().setImageEdit({
                pos: -1,
                att: id,
                onDone: (nid) => {
                  const cur = useDraw.getState().task;
                  setTask({ ...cur, text: cur?.text ?? text, images: (cur?.images ?? images).map((x) => (x === id ? nid : x)) });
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
        {!viewOnly && <button
          type="button"
          data-testid="task-add-image"
          onClick={() => input.current?.click()}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-line py-3 text-sm text-muted hover:border-accent hover:text-accent"
        >
          <ImagePlus size={17} /> Foto oder Bild hinzufügen
        </button>}
        {err && <p className="text-sm text-danger">{err}</p>}
      </div>
      {view && <Viewer id={view} onClose={() => setView(null)} />}
    </aside>
  );
}
