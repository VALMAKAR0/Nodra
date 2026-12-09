"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Network, PenLine, Plus, Ruler, WifiOff } from "lucide-react";
import { renamePage } from "@/lib/actions";
import { formatWhen } from "@/lib/format";
import { usePage } from "@/lib/hooks";
import { useUi } from "@/store/ui";
import { Planned } from "@/components/ui/Planned";
import { ghostBtn } from "@/components/ui/styles";
import { ModeBar } from "@/components/editor/ModeBar";
import { TextEditor } from "@/components/editor/TextEditor";
import { useEditorStore } from "@/store/editor";
import { insertSlashBelow } from "@/lib/blocks";
import { insertDrawing } from "@/components/editor/drawingNode";
import { DrawingPage } from "@/components/draw/DrawingPage";

function AddBlockRow() {
  const editor = useEditorStore((s) => s.editor);
  const addBlock = () => {
    if (editor) insertSlashBelow(editor, editor.state.doc.childCount - 1);
  };
  const chip =
    "inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-xs text-muted hover:border-accent hover:text-text [@media(pointer:coarse)]:py-2.5";
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-line pt-4">
      <button type="button" data-testid="add-block" className={chip} onMouseDown={(e) => e.preventDefault()} onClick={addBlock}>
        <Plus size={14} /> Block hinzufügen
      </button>
      <Planned k="freehandBlock" className={chip}>
        <PenLine size={14} /> Freihand
      </Planned>
      <Planned k="mindmapBlock" className={chip}>
        <Network size={14} /> Mindmap
      </Planned>
      <button type="button" className={chip} onMouseDown={(e) => e.preventDefault()} onClick={() => editor && insertDrawing(editor)}>
        <Ruler size={14} /> Zeichnung
      </button>
    </div>
  );
}

function Soon({ kind }: { kind: string }) {
  return (
    <div className="rounded-xl border border-dashed border-line px-6 py-14 text-center">
      <p className="font-medium">{kind} gibt es noch nicht</p>
      <p className="mt-1 text-sm text-muted">Diese Seitenart kommt in einer späteren Version.</p>
    </div>
  );
}

function StatusBar() {
  const mode = useUi((s) => s.mode);
  const words = useEditorStore((s) => s.words);
  const saving = useEditorStore((s) => s.saving);
  const notice = useEditorStore((s) => s.notice);
  return (
    <footer className="flex h-9 shrink-0 items-center gap-4 border-t border-line bg-surface px-4 text-xs text-muted pb-[env(safe-area-inset-bottom)]">
      <span>{words === 1 ? "1 Wort" : `${words} Wörter`}</span>
      <span className="flex items-center gap-1">
        <Check size={13} /> {saving ? "Speichert …" : "Lokal gespeichert"}
      </span>
      {notice && (
        <span role="status" className="truncate font-medium text-danger">
          {notice}
        </span>
      )}
      <div className="flex-1" />
      <Planned k="offlineMode" className="flex items-center gap-1 hover:text-text">
        <WifiOff size={13} /> Offline-Modus
      </Planned>
    </footer>
  );
}

function TitleInput({ id, title }: { id: string; title: string }) {
  const focusTitle = useUi((s) => s.focusTitle);
  const clearFocusTitle = useUi((s) => s.clearFocusTitle);
  const [value, setValue] = useState(title);
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (focusTitle) {
      input.current?.focus();
      input.current?.select();
      clearFocusTitle();
    }
  }, [focusTitle, clearFocusTitle]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const commit = async (v: string) => {
    clearTimeout(timer.current);
    await renamePage(id, v);
  };

  return (
    <input
      ref={input}
      value={value}
      aria-label="Titel der Seite"
      placeholder="Ohne Titel"
      onChange={(e) => {
        setValue(e.target.value);
        clearTimeout(timer.current);
        const v = e.target.value;
        timer.current = setTimeout(() => void commit(v), 400);
      }}
      onBlur={async () => {
        await commit(value);
        if (!value.trim()) setValue("Ohne Titel");
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setValue(title);
          e.currentTarget.blur();
        }
      }}
      className="w-full bg-transparent text-3xl font-bold tracking-tight outline-none placeholder:text-muted"
    />
  );
}

export function EditorView() {
  const pageId = useUi((s) => s.pageId);
  const setView = useUi((s) => s.setView);
  const page = usePage(pageId);

  if (!page || page.id !== pageId) return <div className="h-full" aria-busy="true" />;
  if (page.deleted_at) {
    return (
      <div className="mx-auto max-w-md px-6 py-20 text-center">
        <p className="font-medium">Diese Seite liegt im Papierkorb</p>
        <button type="button" className={ghostBtn + " mt-4"} onClick={() => setView("trash")}>Zum Papierkorb</button>
      </div>
    );
  }

  if (page.kind === "drawing") {
    return (
      <div className="flex h-full flex-col">
        <DrawingPage key={page.id} page={page} />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <ModeBar />
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
        <article className="mx-auto max-w-3xl px-4 py-8 sm:px-12">
          <TitleInput key={page.id} id={page.id} title={page.title} />
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <Planned k="tags" className="rounded-full border border-dashed border-line px-2.5 py-0.5 text-[11px] text-muted hover:border-accent hover:text-accent">
              + Tag
            </Planned>
            <span className="ml-2 text-xs text-muted">Zuletzt geändert: {formatWhen(page.updated_at)}</span>
          </div>

          <div className="mt-6">
            {page.kind === "text" ? (<><TextEditor key={page.id} page={page} /><AddBlockRow /></>) : <Soon kind={page.kind === "freehand" ? "Die Freihand-Seite" : "Die Mindmap"} />}
          </div>

          <section className="mt-2 border-t border-line pt-5">
            <Planned k="backlinks" className="text-xs font-semibold uppercase tracking-wider text-muted hover:text-text">
              Verlinkt von
            </Planned>
            <p className="mt-2 text-sm text-muted">Noch keine Verweise auf diese Seite.</p>
          </section>
        </article>
      </div>
      <StatusBar />
    </div>
  );
}
