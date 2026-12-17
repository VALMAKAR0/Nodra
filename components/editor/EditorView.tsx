"use client";

import { OfflineStatus } from "@/components/OfflineStatus";
import { useEffect, useRef, useState } from "react";
import { CalendarDays, Check, ChevronLeft, ChevronRight, FolderOpen, Network, PenLine, Plus, Ruler, StickyNote, X } from "lucide-react";
import { NodeSelection } from "@tiptap/pm/state";
import { quietSelection } from "@/components/editor/beside";
import { FindBar } from "@/components/editor/FindBar";
import { SelectionMenu } from "@/components/editor/SelectionMenu";
import { ImageHost } from "@/components/editor/ImageHost";
import { FreeFullHost } from "@/components/free/full";
import { sheetCss, sheetDefault, sheetOf } from "@/lib/sheetStyle";
import { addTag, removeTag, renamePage, setAutoTitle } from "@/lib/actions";
import type { Folder, Page } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import { tagStyle, useAllTags, useBacklinks, useFolders, usePage, useTagColors } from "@/lib/hooks";
import { colorOf } from "@/lib/tags";
import { KindIcon } from "@/components/kindIcon";
import { useUi } from "@/store/ui";
import { Planned } from "@/components/ui/Planned";
import { SuggestInput } from "@/components/ui/SuggestInput";
import { ghostBtn } from "@/components/ui/styles";
import { ModeBar } from "@/components/editor/ModeBar";
import { TextEditor } from "@/components/editor/TextEditor";
import { neighbourDay, openDay } from "@/lib/daily";
import { todayIso } from "@/lib/report";
import { useEditorStore } from "@/store/editor";
import { insertSlashBelow } from "@/lib/blocks";
import { insertDrawing } from "@/components/editor/drawingNode";
import { DrawingPage } from "@/components/draw/DrawingPage";
import { KeyboardBar } from "@/components/editor/KeyboardBar";
import { insertFreehand } from "@/components/editor/freehandNode";
import { FreehandPage } from "@/components/free/FreehandPage";
import { insertMindmap } from "@/components/editor/mindmapNode";
import { MindmapPage } from "@/components/mind/MindmapPage";
import { ReportPage } from "@/components/report/ReportPage";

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
      <button type="button" data-testid="add-freehand" className={chip} onMouseDown={(e) => e.preventDefault()} onClick={() => editor && insertFreehand(editor)}>
        <PenLine size={14} /> Freihand
      </button>
      <button type="button" data-testid="add-mindmap" className={chip} onMouseDown={(e) => e.preventDefault()} onClick={() => editor && insertMindmap(editor)}>
        <Network size={14} /> Mindmap
      </button>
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

function StatusBar({ kind }: { kind: string }) {
  const mode = useUi((s) => s.mode);
  const words = useEditorStore((s) => s.words);
  const saving = useEditorStore((s) => s.saving);
  const notice = useEditorStore((s) => s.notice);
  return (
    <footer className="flex min-h-9 shrink-0 items-center gap-4 border-t border-line bg-surface px-4 pb-[var(--sab)] text-xs text-muted [&>*]:py-2.5">
      {kind === "text" && (
        <span>
          {words === 1 ? "1 Wort" : `${words} Wörter`}
          {words >= 150 && <span className="hidden sm:inline"> · {Math.max(1, Math.round(words / 200))} Min Lesezeit</span>}
        </span>
      )}
      <span className="flex items-center gap-1">
        <Check size={13} /> {saving ? "Speichert …" : "Lokal gespeichert"}
      </span>
      {notice && (
        <span role="status" className="truncate font-medium text-danger">
          {notice}
        </span>
      )}
      <div className="flex-1" />
      <OfflineStatus />
    </footer>
  );
}

const SCROLL_KEY = "nodra-scroll";
const loadScrollAll = (): Record<string, { y: number; t: number }> => {
  try {
    return JSON.parse(localStorage.getItem(SCROLL_KEY) ?? "{}");
  } catch {
    return {};
  }
};
const loadScroll = (id: string) => loadScrollAll()[id]?.y ?? 0;
function saveScroll(id: string, y: number) {
  try {
    const all = loadScrollAll();
    if (y > 40) all[id] = { y: Math.round(y), t: Date.now() };
    else delete all[id];
    const keep = Object.entries(all).sort((a, b) => b[1].t - a[1].t).slice(0, 80);
    localStorage.setItem(SCROLL_KEY, JSON.stringify(Object.fromEntries(keep)));
  } catch {}
}

/** Notiz ohne eigenen Titel: die erste Zeile ist der Titel */
function NoteBar({ page }: { page: Page }) {
  return (
    <div className="mb-3 flex items-center gap-2 text-xs text-muted" data-testid="note-bar">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 font-medium text-accent">
        <StickyNote size={13} /> Notiz
      </span>
      {page.autoTitle ? (
        <>
          <span className="truncate">Der Titel kommt aus der ersten Zeile.</span>
          <button type="button" data-testid="note-own-title" className="shrink-0 underline-offset-2 hover:text-text hover:underline" onClick={() => void setAutoTitle(page.id, false)}>
            Eigenen Titel setzen
          </button>
        </>
      ) : (
        <button type="button" data-testid="note-auto-title" className="underline-offset-2 hover:text-text hover:underline" onClick={() => void setAutoTitle(page.id, true)}>
          Titel wieder aus der ersten Zeile nehmen
        </button>
      )}
    </div>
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
        if (e.key === "Enter") {
          e.preventDefault();
          // weiter im Text schreiben statt den Fokus zu verlieren
          const ed = useEditorStore.getState().editor;
          if (ed && !ed.isDestroyed) ed.commands.focus("start", { scrollIntoView: false });
          else e.currentTarget.blur();
        }
        if (e.key === "Escape") {
          setValue(title);
          e.currentTarget.blur();
        }
      }}
      className="font-display w-full bg-transparent text-3xl font-bold tracking-tight outline-none sm:text-4xl placeholder:text-muted"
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
  const tr = ed.state.tr.setSelection(quietSelection(ed.state, sel.to, 1));
  ed.view.dispatch(tr);
  (document.activeElement as HTMLElement | null)?.blur?.();
}

/** Auf Tagesseiten: zum vorigen oder nächsten vorhandenen Tag springen, zurück zu heute */
function DailyNav({ page }: { page: Page }) {
  const open = useUi((s) => s.openPage);
  const [prev, setPrev] = useState<Page | null>(null);
  const [next, setNext] = useState<Page | null>(null);
  const day = page.daily!;
  useEffect(() => {
    let alive = true;
    void Promise.all([neighbourDay(page.workspace_id, day, -1), neighbourDay(page.workspace_id, day, 1)]).then(([p, n]) => {
      if (!alive) return;
      setPrev(p ?? null);
      setNext(n ?? null);
    });
    return () => {
      alive = false;
    };
  }, [page.workspace_id, day]);
  const btn = "inline-flex h-8 items-center gap-1 rounded-full border border-line px-2.5 text-xs font-medium text-muted transition-colors hover:border-accent hover:text-text disabled:opacity-35 disabled:hover:border-line disabled:hover:text-muted [@media(pointer:coarse)]:h-10";
  return (
    <div data-testid="daily-nav" className="mb-3 flex flex-wrap items-center gap-2">
      <button type="button" className={btn} disabled={!prev} aria-label="Vorheriger Tag" data-testid="day-prev" onClick={() => prev && open(prev.id, "text")}>
        <ChevronLeft size={14} /> Vorher
      </button>
      <button type="button" className={btn} disabled={!next} aria-label="Nächster Tag" data-testid="day-next" onClick={() => next && open(next.id, "text")}>
        Nachher <ChevronRight size={14} />
      </button>
      {day !== todayIso() && (
        <button type="button" className={btn} data-testid="day-today" onClick={() => void openDay(page.workspace_id)}>
          <CalendarDays size={13} /> Heute
        </button>
      )}
    </div>
  );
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
  const colors = useTagColors();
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
        <span key={t} className={pill} style={tagStyle(colorOf(colors, t))}>
          <button type="button" title={`Alle Seiten mit #${t}`} onClick={() => setTag(t)}>#{t}</button>
          <button type="button" aria-label={`Tag ${t} entfernen`} className="-mr-1 rounded-full p-0.5 opacity-70 hover:opacity-100" onClick={() => void removeTag(page.id, t)}>
            <X size={12} />
          </button>
        </span>
      ))}
      {inline.map((t) => (
        <button key={t} type="button" title="Aus dem Text" className={pill + " !bg-transparent ring-1 ring-accent-soft"} style={colorOf(colors, t) ? { color: colorOf(colors, t) } : undefined} onClick={() => setTag(t)}>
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
          <SuggestInput
            autoFocus
            symbol
            value={val}
            aria-label="Neuer Tag"
            placeholder="Tag"
            onChange={setVal}
            suggestions={all.filter((x) => !own.includes(x.tag)).map((x) => ({ value: x.tag, color: colorOf(colors, x.tag), hint: x.n ? `${x.n}` : undefined }))}
            onPick={(v) => {
              void addTag(page.id, v);
              setVal("");
              setAdding(false);
            }}
            onBlur={submit}
            onKeyDown={(e) => e.key === "Escape" && (setVal(""), setAdding(false))}
            className="h-7 w-32 rounded-full border border-accent bg-transparent px-2.5 text-[12px] outline-none [@media(pointer:coarse)]:h-9"
          />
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
                <KindIcon kind={p.kind} note={p.note} size={15} className="text-muted" /> {p.title || "Ohne Titel"}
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
  const focus = useUi((s) => s.focus);
  const [sheetDef, setSheetDef] = useState(() => sheetDefault());
  useEffect(() => {
    const f = () => setSheetDef(sheetDefault());
    window.addEventListener("nodra-sheet-default", f);
    return () => window.removeEventListener("nodra-sheet-default", f);
  }, []);
  // Seitenhöhe für die Darstellung in Seiten: Breite × 297/210
  const sheetRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => el.style.setProperty("--page-h", `${Math.round((el.clientWidth * 297) / 210)}px`));
    ro.observe(el);
    return () => ro.disconnect();
  });
  const scroller = useRef<HTMLDivElement>(null);
  const docRev = useUi((s) => s.docRev);
  const page = usePage(pageId);

  // Merkt sich pro Textseite, wie weit gescrollt war, und springt beim Zurückkommen wieder dorthin
  const editor = useEditorStore((s) => s.editor);
  const kindNow = page?.kind;
  const armed = useRef(false);
  useEffect(() => {
    const el = scroller.current;
    if (!el || !pageId || kindNow !== "text") return;
    armed.current = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      if (!armed.current) return;
      clearTimeout(timer);
      timer = setTimeout(() => saveScroll(pageId, el.scrollTop), 250);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      clearTimeout(timer);
    };
  }, [pageId, kindNow, docRev]);
  useEffect(() => {
    const el = scroller.current;
    if (!el || !editor || !pageId || kindNow !== "text") return;
    const y = loadScroll(pageId);
    el.scrollTop = 0;
    const raf = requestAnimationFrame(() => {
      if (y > 40) el.scrollTop = y;
    });
    const t = setTimeout(() => (armed.current = true), 500);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, [editor, pageId, kindNow, docRev]);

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
        <DrawingPage key={page.id + ":" + docRev} page={page} />
      </div>
    );
  }

  const sheet = page.kind === "text" ? sheetOf(page, sheetDef) : { bg: "blank" as const, paged: false };
  return (
    <div className="flex h-full flex-col">
      {page.kind !== "mindmap" && page.kind !== "report" && !focus && <ModeBar />}
      <div className="relative flex min-h-0 flex-1 flex-col">
      {page.kind === "text" && <FindBar />}
      {page.kind === "text" && <SelectionMenu />}
      {page.kind === "text" && <ImageHost />}
      <FreeFullHost />
      {page.kind === "text" && <KeyboardBar />}
      <div ref={scroller} className="scroll-thin min-h-0 flex-1 overflow-y-auto" onPointerDown={clearNodeSelection}>
        <article
          ref={sheetRef}
          data-testid="page-sheet"
          data-sheet={sheet.bg}
          data-paged={sheet.paged || undefined}
          className={"mx-auto " + (paper || sheet.paged ? "max-w-3xl nodra-paper my-3 px-5 py-8 sm:my-8 sm:px-14 sm:py-12 " : "nodra-col px-4 py-8 sm:px-12 ") + sheetCss(sheet).cls}
        >
          {/* auf dem Handy bündig mit dem Text (der hat links Platz für den Block-Griff) */}
          <div className={page.kind === "text" ? "pl-7 sm:pl-0" : undefined}>
            {page.daily && <DailyNav page={page} />}
            <FolderPath folderId={page.folder_id ?? null} />
            {page.note && page.kind === "text" && <NoteBar page={page} />}
            {!(page.note && page.autoTitle) && <TitleInput key={page.id} id={page.id} title={page.title} />}
            <TagsRow page={page} />
          </div>

          <div className="mt-6">
            {page.kind === "text" ? (<><TextEditor key={page.id + ":" + docRev} page={page} /><AddBlockRow /></>) : page.kind === "freehand" ? <FreehandPage key={page.id + ":" + docRev} page={page} /> : page.kind === "report" ? <ReportPage key={page.id} page={page} /> : <MindmapPage key={page.id + ":" + docRev} page={page} />}
          </div>

          <Backlinks id={page.id} />
        </article>
      </div>
      </div>
      <StatusBar kind={page.kind} />
    </div>
  );
}
