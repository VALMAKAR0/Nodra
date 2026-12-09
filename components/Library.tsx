"use client";

import {
  ArrowUpDown, Download, FileText, FileUp, LayoutGrid, List, MoreHorizontal, Network, PenLine, Plus, Ruler, Star, X,
} from "lucide-react";
import type { Page } from "@/lib/db";
import { toggleFavorite } from "@/lib/actions";
import { formatWhen } from "@/lib/format";
import { newPageAndOpen } from "@/lib/uiActions";
import { usePages, useWorkspaces } from "@/lib/hooks";
import { promptInstall, usePwa } from "@/lib/pwa";
import { useUi } from "@/store/ui";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { Planned } from "@/components/ui/Planned";
import { chip, iconBtn, primaryBtn } from "@/components/ui/styles";
import { PageThumb } from "@/components/PageThumb";
import { KindIcon } from "@/components/kindIcon";
import { thumbKind, usePageMenu } from "@/components/pageMenu";

const filters = ["Alle", "Seiten", "Freihand", "Zeichnungen", "Mindmaps"];

function FavButton({ page, className }: { page: Page; className: string }) {
  return (
    <button
      type="button"
      aria-label={page.favorite ? "Aus Favoriten entfernen" : "Zu Favoriten"}
      aria-pressed={page.favorite}
      title={page.favorite ? "Aus Favoriten entfernen" : "Zu Favoriten"}
      onClick={() => void toggleFavorite(page.id)}
      className={className}
    >
      <Star size={16} className={page.favorite ? "fill-accent text-accent" : ""} />
    </button>
  );
}

function PageCard({ page }: { page: Page }) {
  const open = useUi((s) => s.openPage);
  const menuFor = usePageMenu();
  return (
    <article className="group relative overflow-hidden rounded-xl border border-line bg-surface transition-shadow hover:shadow-[var(--shadow)]">
      <button type="button" onClick={() => open(page.id, page.kind)} className="block w-full text-left">
        <div className="aspect-[5/3] w-full overflow-hidden border-b border-line">
          <PageThumb kind={thumbKind(page)} src={page.kind === "drawing" ? page.thumb : undefined} />
        </div>
        <div className="space-y-1 p-3">
          <div className="flex items-center gap-2">
            <KindIcon kind={page.kind} size={15} className="shrink-0 text-accent" />
            <h3 className="truncate text-sm font-semibold">{page.title}</h3>
          </div>
          <p className="text-xs text-muted">{formatWhen(page.updated_at)}</p>
        </div>
      </button>
      <div className="absolute right-1.5 top-1.5 flex gap-1 rounded-lg bg-surface/90 p-0.5 opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:transition-opacity [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100 has-[[aria-expanded=true]]:opacity-100">
        <FavButton page={page} className={iconBtn + " !h-8 !w-8"} />
        <Menu label="Seitenmenü" className={iconBtn + " !h-8 !w-8"} trigger={<MoreHorizontal size={16} />} items={menuFor(page)} align="right" />
      </div>
    </article>
  );
}

function PageRow({ page }: { page: Page }) {
  const open = useUi((s) => s.openPage);
  const menuFor = usePageMenu();
  return (
    <div className="flex items-center gap-1 border-b border-line last:border-0 hover:bg-surface2">
      <button type="button" onClick={() => open(page.id, page.kind)} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left">
        <KindIcon kind={page.kind} className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{page.title}</span>
        <span className="hidden w-32 shrink-0 text-xs text-muted sm:block">{formatWhen(page.updated_at)}</span>
      </button>
      <FavButton page={page} className={iconBtn} />
      <Menu label="Seitenmenü" className={iconBtn + " mr-2"} trigger={<MoreHorizontal size={16} />} items={menuFor(page)} align="right" />
    </div>
  );
}

export function Library() {
  const layout = useUi((s) => s.layout);
  const setLayout = useUi((s) => s.setLayout);
  const setDialog = useUi((s) => s.setDialog);
  const installDismissed = useUi((s) => s.installDismissed);
  const dismissInstall = useUi((s) => s.dismissInstall);
  const pwa = usePwa();
  const { active } = useWorkspaces();
  const pages = usePages() ?? [];
  const byRecent = [...pages].sort((a, b) => b.updated_at - a.updated_at);

  const showInstall = !installDismissed && !pwa.installed && (pwa.event !== null || pwa.ios);

  const newItems: MenuItem[] = [
    { label: "Neue Seite", icon: FileText, onSelect: () => active && void newPageAndOpen(active.id) },
    { label: "Freihand-Seite", icon: PenLine, feature: "newFreehand" },
    { label: "Zeichnung", icon: Ruler, onSelect: () => active && void newPageAndOpen(active.id, "drawing", "Neue Zeichnung") },
    { label: "Mindmap", icon: Network, feature: "newMindmap" },
    { divider: true },
    { label: "Importieren", icon: FileUp, onSelect: () => setDialog("import") },
  ];

  const recent = byRecent.slice(0, 4);

  return (
    <div className="scroll-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight">Bibliothek</h1>
            <p className="mt-0.5 truncate text-sm text-muted">{active?.name}</p>
          </div>
          <Menu
            label="Neu"
            className={primaryBtn}
            trigger={<><Plus size={16} /> Neu</>}
            items={newItems}
            align="right"
          />
        </div>

        {showInstall && (
          <div className="mt-5 flex items-center gap-3 rounded-xl border border-line bg-accent-soft px-4 py-3">
            <Download size={18} className="shrink-0 text-accent" />
            <p className="flex-1 text-sm">
              {pwa.event
                ? "Nodra als App installieren, damit es wie eine eigene App startet."
                : "Zum Installieren: Teilen-Symbol tippen, dann „Zum Home-Bildschirm“."}
            </p>
            {pwa.event && (
              <button type="button" onClick={() => void promptInstall()} className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-contrast">
                Installieren
              </button>
            )}
            <button type="button" aria-label="Hinweis ausblenden" onClick={dismissInstall} className={iconBtn + " !h-8 !w-8"}>
              <X size={16} />
            </button>
          </div>
        )}

        {pages.length === 0 && (
          <div className="mt-8 rounded-xl border border-dashed border-line px-6 py-14 text-center">
            <p className="font-medium">Noch keine Seiten in diesem Workspace</p>
            <p className="mt-1 text-sm text-muted">Lege die erste Seite an, ihr Titel und ihre Reihenfolge werden lokal gespeichert.</p>
            <button type="button" className={primaryBtn + " mt-4"} onClick={() => active && void newPageAndOpen(active.id)}>
              <Plus size={16} /> Neue Seite
            </button>
          </div>
        )}

        {pages.length > 0 && (
          <>
        {pages.length > 4 && (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-semibold text-muted">Zuletzt geändert</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {recent.map((p) => (
              <PageCard key={p.id} page={p} />
            ))}
          </div>
        </section>
        )}

        <section className={pages.length > 4 ? "mt-10" : "mt-8"}>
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
              {byRecent.map((p) => (
                <PageCard key={p.id} page={p} />
              ))}
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-line bg-surface">
              {byRecent.map((p) => (
                <PageRow key={p.id} page={p} />
              ))}
            </div>
          )}
        </section>
          </>
        )}
      </div>
    </div>
  );
}
