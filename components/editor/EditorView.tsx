"use client";

import { Check, WifiOff } from "lucide-react";
import { backlinksSample, pages } from "@/lib/sampleData";
import { useUi } from "@/store/ui";
import { Planned } from "@/components/ui/Planned";
import { tagPill } from "@/components/ui/styles";
import { ModeBar } from "@/components/editor/ModeBar";
import { SampleBlocks } from "@/components/editor/Blocks";

function Empty() {
  return (
    <div className="rounded-xl border border-dashed border-line px-6 py-14 text-center">
      <p className="font-medium">Diese Seite ist noch leer</p>
      <p className="mt-1 text-sm text-muted">Tippe einfach los oder füge mit „/“ einen Block ein.</p>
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

export function EditorView() {
  const pageId = useUi((s) => s.pageId);
  const openPage = useUi((s) => s.openPage);
  const page = pages.find((p) => p.id === pageId) ?? pages[0]!;

  return (
    <div className="flex h-full flex-col">
      <ModeBar />
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
        <article className="mx-auto max-w-3xl px-4 py-8 sm:px-10">
          <Planned as="div" k="pageRename" className="cursor-text">
            <h1 className="text-3xl font-bold tracking-tight">{page.title}</h1>
          </Planned>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {page.tags.map((t) => (
              <Planned key={t} k="tags" className={tagPill}>{t}</Planned>
            ))}
            <Planned k="tags" className="rounded-full border border-dashed border-line px-2.5 py-0.5 text-[11px] text-muted hover:border-accent hover:text-accent">
              + Tag
            </Planned>
            <span className="ml-2 text-xs text-muted">Zuletzt geändert: {page.updated}</span>
          </div>

          <div className="mt-8">{page.kind === "empty" ? <Empty /> : <SampleBlocks />}</div>

          {page.kind !== "empty" && (
            <section className="mt-12 border-t border-line pt-5">
              <Planned k="backlinks" className="text-xs font-semibold uppercase tracking-wider text-muted hover:text-text">
                Verlinkt von
              </Planned>
              <div className="mt-2 flex flex-wrap gap-2">
                {backlinksSample.map((title) => {
                  const target = pages.find((p) => p.title === title);
                  return (
                    <button
                      key={title}
                      type="button"
                      onClick={() => target && openPage(target.id)}
                      className="rounded-md border border-line px-2.5 py-1 text-sm text-accent hover:bg-accent-soft"
                    >
                      {title}
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </article>
      </div>
      <StatusBar />
    </div>
  );
}
