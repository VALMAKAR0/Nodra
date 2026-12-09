"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronRight, FolderOpen, Network, PenLine, Plus, Ruler, WifiOff, X } from "lucide-react";
import { NodeSelection, Selection } from "@tiptap/pm/state";
import { addTag, removeTag, renamePage } from "@/lib/actions";
import type { Folder, Page } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import { useAllTags, useBacklinks, useFolders, usePage } from "@/lib/hooks";
import { KindIcon } from "@/components/kindIcon";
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
    <footer className="flex min-h-9 shrink-0 items-center gap-4 border-t border-line bg-surface px-4 pb-[var(--sab)] text-xs text-muted [&>*]:py-2.5">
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

// Tippen neben ein ausgewähltes Bild, eine Zeichnung o. Ä. hebt die Auswahl auf
function clearNodeSelection(e: React.PointerEvent) {
  const ed = useEditorStore.getState().editor;
  if (!ed || ed.isDestroyed) return;
  const t = e.target as HTMLElement;
  if (ed.view.dom.contains(t) || t.closest("button, a, [role=menu], [data-testid=block-handle]")) return;
  const sel = ed.state.selection;
  if (!(sel instanceof NodeSelection)) return;
  const tr = ed.state.tr.setSelection(Selection.near(ed.state.doc.resolve(sel.to), 1));
  ed.view.dispatch(tr);
  (document.activeElement as HTMLElement | null)?.blur?.();
}

function FolderPath({ folderId }: { folderId: string | null }) {
  const folders = useFolders();
  const openFolder = useUi((s) => s.openFolder);
  if (!folderId || !folders) return null;
  const path: Folder[] = [];
  let cur = folders.find((f) => f.id === folderId);
  while (cur && path.length < 20) {
    path.unshift(cur);
    cur = cur.parent_id ? folders.find((f) => f.id === cur!.parent_id) : undefined;
  }
  if (!path.length) return null;
  return (
    <nav aria-label="Ordner" className="mb-2 flex flex-wrap items-center gap-1 text-xs text-muted">
      <FolderOpen size={13} />
      {path.map((f, i) => (
        <span key={f.id} className="flex items-center gap-1">
          {i > 0 && <ChevronRight size={12} />}
          <button type="button" className="rounded px-1 py-0.5 hover:bg-surface2 hover:text-text" onClick={() => openFolder(f.id)}>
            {f.name}
          </button>
        </span>
      ))}
    </nav>
  );
}

function TagsRow({ page }: { page: Page }) {
  const [adding, setAdding] = useState(false);
  const [val, setVal] = useState("");
  const setTag = useUi((s) => s.setTag);
  const all = useAllTags();
  const own = page.tags ?? [];
  const inline = (page.htags ?? []).filter((t) => !own.some((x) => x.toLowerCase() === t.toLowerCase()));
  const pill = "inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-[12px] font-medium text-accent [@media(pointer:coarse)]:py-1.5";
  const submit = () => {
    if (val.trim()) void addTag(page.id, val);
    setVal("");
    setAdding(false);
  };
  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5" data-testid="tags-row">
      {own.map((t) => (
        <span key={t} className={pill}>
          <button type="button" title={`Alle Seiten mit #${t}`} onClick={() => setTag(t)}>#{t}</button>
          <button type="button" aria-label={`Tag ${t} entfernen`} className="-mr-1 rounded-full p-0.5 opacity-70 hover:opacity-100" onClick={() => void removeTag(page.id, t)}>
            <X size={12} />
          </button>
        </span>
      ))}
      {inline.map((t) => (
        <button key={t} type="button" title="Aus dem Text" className={pill + " !bg-transparent ring-1 ring-accent-soft"} onClick={() => setTag(t)}>
          #{t}
        </button>
      ))}
      {adding ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <input
            autoFocus
            list="nodra-tags"
            value={val}
            aria-label="Neuer Tag"
            placeholder="Tag"
            onChange={(e) => setVal(e.target.value)}
            onBlur={submit}
            onKeyDown={(e) => e.key === "Escape" && (setVal(""), setAdding(false))}
            className="h-7 w-32 rounded-full border border-accent bg-transparent px-2.5 text-[12px] outline-none [@media(pointer:coarse)]:h-9"
          />
          <datalist id="nodra-tags">
            {all.filter((x) => !own.includes(x.tag)).map((x) => (
              <option key={x.tag} value={x.tag} />
            ))}
          </datalist>
        </form>
      ) : (
        <button
          type="button"
          data-testid="add-tag"
          onClick={() => setAdding(true)}
          className="rounded-full border border-dashed border-line px-2.5 py-0.5 text-[12px] text-muted hover:border-accent hover:text-accent [@media(pointer:coarse)]:py-1.5"
        >
          + Tag
        </button>
      )}
      <span className="ml-2 text-xs text-muted">Zuletzt geändert: {formatWhen(page.updated_at)}</span>
    </div>
  );
}

function Backlinks({ id }: { id: string }) {
  const list = useBacklinks(id);
  const open = useUi((s) => s.openPage);
  return (
    <section className="mt-2 border-t border-line pt-5" data-testid="backlinks">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Verlinkt von</h2>
      {!list?.length ? (
        <p className="mt-2 text-sm text-muted">Noch keine Verweise. Mit [[ im Text verlinkst du eine andere Seite.</p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-2">
          {list.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => open(p.id, p.kind)} className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-sm hover:border-accent hover:text-accent">
                <KindIcon kind={p.kind} size={15} className="text-muted" /> {p.title || "Ohne Titel"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function EditorView() {
  const pageId = useUi((s) => s.pageId);
  const setView = useUi((s) => s.setView);
  const paper = useUi((s) => s.paper);
  const scroller = useRef<HTMLDivElement>(null);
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
      <div ref={scroller} className="scroll-thin min-h-0 flex-1 overflow-y-auto" onPointerDown={clearNodeSelection}>
        <article
          data-testid="page-sheet"
          className={"mx-auto max-w-3xl " + (paper ? "nodra-paper my-3 px-5 py-8 sm:my-8 sm:px-14 sm:py-12" : "px-4 py-8 sm:px-12")}
        >
          <FolderPath folderId={page.folder_id ?? null} />
          <TitleInput key={page.id} id={page.id} title={page.title} />
          <TagsRow page={page} />

          <div className="mt-6">
            {page.kind === "text" ? (<><TextEditor key={page.id} page={page} /><AddBlockRow /></>) : <Soon kind={page.kind === "freehand" ? "Die Freihand-Seite" : "Die Mindmap"} />}
          </div>

          <Backlinks id={page.id} />
        </article>
      </div>
      <StatusBar />
    </div>
  );
}
