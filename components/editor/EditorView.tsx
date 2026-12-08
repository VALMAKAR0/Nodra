"use client";

import { useEffect, useRef, useState } from "react";
import { Check, WifiOff } from "lucide-react";
import { backlinksSample } from "@/lib/sampleData";
import { renamePage } from "@/lib/actions";
import { formatWhen } from "@/lib/format";
import { usePage } from "@/lib/hooks";
import { useUi } from "@/store/ui";
import { Planned } from "@/components/ui/Planned";
import { ghostBtn } from "@/components/ui/styles";
import { ModeBar } from "@/components/editor/ModeBar";
import { SampleBlocks } from "@/components/editor/Blocks";

function Empty() {
  return (
    <div className="rounded-xl border border-dashed border-line px-6 py-14 text-center">
      <p className="font-medium">Diese Seite ist noch leer</p>
      <p className="mt-1 text-sm text-muted">Der Texteditor kommt mit V0.3. Titel und Seite sind schon gespeichert.</p>
      <Planned k="slashMenu" className="mt-4 rounded-md border border-line px-3 py-1.5 text-sm hover:bg-surface2">
        Block hinzufügen
      </Planned>
    </div>
  );
}

function StatusBar() {
  const mode = useUi((s) => s.mode);
  return (
    <footer className="flex h-9 shrink-0 items-center gap-4 border-t border-line bg-surface px-4 text-xs text-muted pb-[env(safe-area-inset-bottom)]">
      <Planned k="wordCount" className="hover:text-text">128 Wörter</Planned>
      <Planned k="wordCount" className="flex items-center gap-1 hover:text-text">
        <Check size={13} /> Lokal gespeichert
      </Planned>
      {mode === "zeichnen" && (
        <Planned k="drawScale" className="hidden font-mono hover:text-text sm:block">
          X 120,0 · Y 84,0 mm · 1:10 · A4 quer
        </Planned>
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

  return (
    <div className="flex h-full flex-col">
      <ModeBar />
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
        <article className="mx-auto max-w-3xl px-4 py-8 sm:px-10">
          <TitleInput key={page.id} id={page.id} title={page.title} />
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <Planned k="tags" className="rounded-full border border-dashed border-line px-2.5 py-0.5 text-[11px] text-muted hover:border-accent hover:text-accent">
              + Tag
            </Planned>
            <span className="ml-2 text-xs text-muted">Zuletzt geändert: {formatWhen(page.updated_at)}</span>
          </div>

          <div className="mt-8">{page.demo ? <SampleBlocks /> : <Empty />}</div>

          {page.demo && (
            <section className="mt-12 border-t border-line pt-5">
              <Planned k="backlinks" className="text-xs font-semibold uppercase tracking-wider text-muted hover:text-text">
                Verlinkt von
              </Planned>
              <div className="mt-2 flex flex-wrap gap-2">
                {backlinksSample.map((title) => (
                  <Planned key={title} k="backlinks" className="rounded-md border border-line px-2.5 py-1 text-sm text-accent hover:bg-accent-soft">
                    {title}
                  </Planned>
                ))}
              </div>
            </section>
          )}
        </article>
      </div>
      <StatusBar />
    </div>
  );
}
