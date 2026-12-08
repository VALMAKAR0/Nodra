"use client";

import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import {
  ArrowUpDown, Download, FileText, FileUp, LayoutGrid, List, MoreHorizontal, Network, PenLine, Plus, Ruler, Star, X,
} from "lucide-react";
import { pages, type SamplePage } from "@/lib/sampleData";
import { useUi } from "@/store/ui";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { Planned } from "@/components/ui/Planned";
import { chip, iconBtn, primaryBtn, tagPill } from "@/components/ui/styles";
import { PageThumb } from "@/components/PageThumb";
import { KindIcon } from "@/components/kindIcon";
import { pageMenuItems } from "@/components/pageMenu";

const filters = ["Alle", "Seiten", "Freihand", "Zeichnungen", "Mindmaps"];

function PageCard({ page }: { page: SamplePage }) {
  const open = useUi((s) => s.openPage);
  return (
    <article className="group relative overflow-hidden rounded-xl border border-line bg-surface transition-shadow hover:shadow-[var(--shadow)]">
      <button type="button" onClick={() => open(page.id)} className="block w-full text-left">
        <div className="aspect-[5/3] w-full overflow-hidden border-b border-line">
          <PageThumb kind={page.kind} />
        </div>
        <div className="space-y-2 p-3">
          <div className="flex items-center gap-2">
            <KindIcon kind={page.kind} size={15} className="shrink-0 text-accent" />
            <h3 className="truncate text-sm font-semibold">{page.title}</h3>
          </div>
          <p className="text-xs text-muted">{page.updated}</p>
          <div className="flex min-h-5 flex-wrap gap-1">
            {page.tags.map((t) => (
              <span key={t} className={tagPill}>{t}</span>
            ))}
          </div>
        </div>
      </button>
      <div className="absolute right-1.5 top-1.5 flex gap-1 rounded-lg bg-surface/90 p-0.5 opacity-100 backdrop-blur sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
        <Planned k="pageFavorite" label="Zu Favoriten" className={iconBtn + " !h-8 !w-8"}>
          <Star size={16} className={page.favorite ? "fill-accent text-accent" : ""} />
        </Planned>
        <Menu label="Seitenmenü" className={iconBtn + " !h-8 !w-8"} trigger={<MoreHorizontal size={16} />} items={pageMenuItems} align="right" />
      </div>
    </article>
  );
}

function PageRow({ page }: { page: SamplePage }) {
  const open = useUi((s) => s.openPage);
  return (
    <div className="flex items-center gap-1 border-b border-line last:border-0 hover:bg-surface2">
      <button type="button" onClick={() => open(page.id)} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left">
        <KindIcon kind={page.kind} className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{page.title}</span>
        <span className="hidden gap-1 md:flex">
          {page.tags.map((t) => (
            <span key={t} className={tagPill}>{t}</span>
          ))}
        </span>
        <span className="hidden w-32 shrink-0 text-xs text-muted sm:block">{page.updated}</span>
      </button>
      <Planned k="pageFavorite" label="Zu Favoriten" className={iconBtn}>
        <Star size={16} className={page.favorite ? "fill-accent text-accent" : ""} />
      </Planned>
      <Menu label="Seitenmenü" className={iconBtn + " mr-2"} trigger={<MoreHorizontal size={16} />} items={pageMenuItems} align="right" />
    </div>
  );
}

export function Library() {
  const layout = useUi((s) => s.layout);
  const setLayout = useUi((s) => s.setLayout);
  const setDialog = useUi((s) => s.setDialog);
  const installDismissed = useUi((s) => s.installDismissed);
  const dismissInstall = useUi((s) => s.dismissInstall);
  const [native, setNative] = useState(true);

  useEffect(() => {
    setNative(Capacitor.isNativePlatform());
  }, []);

  const newItems: MenuItem[] = [
    { label: "Neue Seite", icon: FileText, feature: "newPage" },
    { label: "Freihand-Seite", icon: PenLine, feature: "newFreehand" },
    { label: "Zeichnung", icon: Ruler, feature: "newDrawing" },
    { label: "Mindmap", icon: Network, feature: "newMindmap" },
    { divider: true },
    { label: "Importieren", icon: FileUp, onSelect: () => setDialog("import") },
  ];

  const recent = pages.slice(0, 4);

  return (
    <div className="scroll-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Bibliothek</h1>
          <Menu
            label="Neu"
            className={primaryBtn}
            trigger={<><Plus size={16} /> Neu</>}
            items={newItems}
            align="right"
          />
        </div>

        {!native && !installDismissed && (
          <div className="mt-5 flex items-center gap-3 rounded-xl border border-line bg-accent-soft px-4 py-3">
            <Download size={18} className="shrink-0 text-accent" />
            <p className="flex-1 text-sm">Nodra als App installieren, damit es wie eine eigene App startet.</p>
            <Planned k="pwaInstall" className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-contrast">
              Installieren
            </Planned>
            <button type="button" aria-label="Hinweis ausblenden" onClick={dismissInstall} className={iconBtn + " !h-8 !w-8"}>
              <X size={16} />
            </button>
          </div>
        )}

        <section className="mt-8">
          <h2 className="mb-3 text-sm font-semibold text-muted">Zuletzt geöffnet</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {recent.map((p) => (
              <PageCard key={p.id} page={p} />
            ))}
          </div>
        </section>

        <section className="mt-10">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="mr-2 text-sm font-semibold text-muted">Alle Seiten</h2>
            <div className="no-scrollbar flex flex-1 gap-1.5 overflow-x-auto">
              {filters.map((f, i) => (
                <Planned
                  key={f}
                  k="libraryFilter"
                  className={chip + (i === 0 ? " !border-accent !bg-accent-soft !text-accent" : "")}
                >
                  {f}
                </Planned>
              ))}
            </div>
            <Planned k="librarySort" className={chip}>
              <ArrowUpDown size={13} /> Zuletzt geändert
            </Planned>
            <div className="flex rounded-md border border-line bg-surface p-0.5" role="group" aria-label="Ansicht">
              <button
                type="button"
                aria-label="Kartenansicht"
                aria-pressed={layout === "cards"}
                onClick={() => setLayout("cards")}
                className={iconBtn + " !h-7 !w-7 " + (layout === "cards" ? "!bg-accent-soft !text-accent" : "")}
              >
                <LayoutGrid size={15} />
              </button>
              <button
                type="button"
                aria-label="Listenansicht"
                aria-pressed={layout === "list"}
                onClick={() => setLayout("list")}
                className={iconBtn + " !h-7 !w-7 " + (layout === "list" ? "!bg-accent-soft !text-accent" : "")}
              >
                <List size={15} />
              </button>
            </div>
          </div>

          {layout === "cards" ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
              {pages.map((p) => (
                <PageCard key={p.id} page={p} />
              ))}
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-line bg-surface">
              {pages.map((p) => (
                <PageRow key={p.id} page={p} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
