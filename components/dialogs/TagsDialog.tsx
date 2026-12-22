"use client";

import { useMemo, useState } from "react";
import { ArrowDownAZ, ArrowDownWideNarrow, Check, Hash, Merge, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { SuggestInput } from "@/components/ui/SuggestInput";
import { ghostBtn, iconBtn } from "@/components/ui/styles";
import { tagStyle, useAllTags, useTagColors, useWorkspaces } from "@/lib/hooks";
import { inkOn } from "@/lib/color";
import { ColorPanel, MoreColors } from "@/components/ui/ColorPicker";
import { TAG_COLORS, cleanTag, colorOf, createTag, deleteTag, renameTag, setTagColor, validTag } from "@/lib/tags";
import { useUi } from "@/store/ui";

type Edit = { tag: string; kind: "rename" | "color" | "delete"; val: string };

export function TagsDialog() {
  const setDialog = useUi((s) => s.setDialog);
  const setTag = useUi((s) => s.setTag);
  const { active } = useWorkspaces();
  const tags = useAllTags();
  const colors = useTagColors();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"anzahl" | "name">(() => {
    try {
      return localStorage.getItem("nodra-tag-sort") === "name" ? "name" : "anzahl";
    } catch {
      return "anzahl";
    }
  });
  const [edit, setEdit] = useState<Edit | null>(null);
  // offene Farbauswahl: "" = beim neuen Tag, sonst der Name des Tags
  const [more, setMore] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [neu, setNeu] = useState("");
  const [neuColor, setNeuColor] = useState<string | null>(null);
  const neuClean = cleanTag(neu);
  const neuBad = neuClean !== "" && !validTag(neuClean);
  const neuDup = neuClean !== "" && tags.some((t) => t.tag.toLowerCase() === neuClean.toLowerCase());

  const list = useMemo(() => {
    const f = q.trim().replace(/^#/, "").toLowerCase();
    const l = tags.filter((t) => !f || t.tag.toLowerCase().includes(f));
    return sort === "name" ? [...l].sort((a, b) => a.tag.localeCompare(b.tag, "de")) : l;
  }, [tags, q, sort]);

  const switchSort = () => {
    const s = sort === "name" ? "anzahl" : "name";
    setSort(s);
    try {
      localStorage.setItem("nodra-tag-sort", s);
    } catch {}
  };

  const run = async (fn: () => Promise<number | void>, msg: (n: number) => string) => {
    if (!active) return;
    setBusy(true);
    try {
      const n = (await fn()) ?? 0;
      setNote(msg(n));
      setEdit(null);
    } finally {
      setBusy(false);
    }
  };

  const target = edit?.kind === "rename" ? cleanTag(edit.val) : "";
  const into = edit?.kind === "rename" ? tags.find((t) => t.tag.toLowerCase() === target.toLowerCase() && t.tag.toLowerCase() !== edit.tag.toLowerCase()) : undefined;
  const bad = edit?.kind === "rename" && target !== "" && !validTag(target);

  return (
    <Dialog title="Tags verwalten" onClose={() => setDialog(null)} footer={<button type="button" className={ghostBtn} onClick={() => setDialog(null)}>Fertig</button>}>
      <form
        className="mb-4 rounded-xl border border-line bg-surface2/60 p-3"
        data-testid="tag-new"
        onSubmit={(e) => {
          e.preventDefault();
          if (!neuClean || neuBad || neuDup) return;
          void createTag(neuClean, neuColor).then(() => {
            setNote(`#${neuClean} angelegt. Unter dem Seitentitel lässt er sich jetzt auswählen.`);
            setNeu("");
            setNeuColor(null);
          });
        }}
      >
        <p className="mb-2 text-xs font-medium text-muted">Neuer Tag</p>
        <div className="flex items-center gap-2">
          <label className="flex h-9 flex-1 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 focus-within:border-accent [@media(pointer:coarse)]:h-11">
            <Hash size={14} className="text-muted" />
            <input value={neu} onChange={(e) => setNeu(e.target.value)} placeholder="zum Beispiel lernfeld-6" aria-label="Name des neuen Tags" data-testid="tag-new-input" className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
          </label>
          <button type="submit" disabled={!neuClean || neuBad || neuDup} data-testid="tag-new-ok" className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-3 text-sm font-medium text-accent-contrast disabled:opacity-40 [@media(pointer:coarse)]:h-11">
            <Plus size={15} /> Anlegen
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {TAG_COLORS.map((col) => (
            <button
              key={col}
              type="button"
              aria-label={`Farbe ${col} für neuen Tag`}
              aria-pressed={neuColor === col}
              onClick={() => setNeuColor(neuColor === col ? null : col)}
              className="flex h-6 w-6 items-center justify-center rounded-full ring-offset-2 ring-offset-surface aria-pressed:ring-2 aria-pressed:ring-text [@media(pointer:coarse)]:h-8 [@media(pointer:coarse)]:w-8"
              style={{ background: col }}
            >
              {neuColor === col && <Check size={12} style={{ color: inkOn(col) }} />}
            </button>
          ))}
          <MoreColors open={more === ""} onToggle={() => setMore(more === "" ? null : "")} value={neuColor} presets={TAG_COLORS} className="h-6 w-6 rounded-full ring-offset-2 ring-offset-surface [@media(pointer:coarse)]:h-8 [@media(pointer:coarse)]:w-8" />
          {(neuBad || neuDup) && <span className="ml-1 text-xs text-danger">{neuDup ? "Gibt es schon." : "Nur Buchstaben, Zahlen, - und _, vorne ein Buchstabe."}</span>}
        </div>
        {more === "" && (
          <div className="mt-2">
            <ColorPanel value={neuColor ?? TAG_COLORS[0]!} onChange={setNeuColor} onClose={() => setMore(null)} />
          </div>
        )}
      </form>
      <div className="flex items-center gap-2">
        <label className="flex h-9 flex-1 items-center gap-2 rounded-md border border-line bg-surface px-2.5 focus-within:border-accent [@media(pointer:coarse)]:h-11">
          <Search size={15} className="text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tag suchen" aria-label="Tag suchen" data-testid="tags-search" className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
          {q && (
            <button type="button" aria-label="Suche leeren" onClick={() => setQ("")} className="text-muted">
              <X size={14} />
            </button>
          )}
        </label>
        <button type="button" data-testid="tags-sort" onClick={switchSort} className={ghostBtn + " !px-2.5"} title="Sortierung wechseln">
          {sort === "name" ? <ArrowDownAZ size={16} /> : <ArrowDownWideNarrow size={16} />}
          {sort === "name" ? "Name" : "Anzahl"}
        </button>
      </div>
      {note && <p className="mt-2 text-xs text-muted" role="status">{note}</p>}

      <ul className="mt-3 flex flex-col gap-1.5" data-testid="tags-list">
        {list.map((t) => {
          const c = colorOf(colors, t.tag);
          const open = edit?.tag === t.tag ? edit : null;
          return (
            <li key={t.tag} className="rounded-lg border border-line bg-surface py-1.5 pl-1 pr-1.5" style={{ borderLeft: `3px solid ${c ?? "var(--line)"}` }} data-tag={t.tag}>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label={`Farbe für #${t.tag}`}
                  title="Farbe"
                  onClick={() => setEdit(open?.kind === "color" ? null : { tag: t.tag, kind: "color", val: "" })}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md hover:bg-surface2 [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10"
                >
                  <span className="h-3.5 w-3.5 rounded-full border border-line" style={{ background: c ?? "var(--accent)" , opacity: c ? 1 : 0.35 }} />
                </button>
                <button
                  type="button"
                  className="min-w-0 flex-1 truncate rounded-full border border-transparent px-2.5 py-0.5 text-left text-sm font-medium"
                  style={tagStyle(c)}
                  title={`Seiten mit #${t.tag} zeigen`}
                  onClick={() => {
                    setDialog(null);
                    setTag(t.tag);
                  }}
                >
                  #{t.tag}
                </button>
                <span className="shrink-0 text-xs tabular-nums text-muted">{t.n === 0 ? "noch keine Seite" : t.n === 1 ? "1 Seite" : `${t.n} Seiten`}</span>
                <button type="button" aria-label={`#${t.tag} umbenennen`} title="Umbenennen oder zusammenführen" className={iconBtn} onClick={() => setEdit(open?.kind === "rename" ? null : { tag: t.tag, kind: "rename", val: t.tag })}>
                  <Pencil size={15} />
                </button>
                <button type="button" aria-label={`#${t.tag} löschen`} title="Löschen" className={iconBtn + " hover:!text-danger"} onClick={() => setEdit(open?.kind === "delete" ? null : { tag: t.tag, kind: "delete", val: "" })}>
                  <Trash2 size={15} />
                </button>
              </div>

              {open?.kind === "color" && (
                <div className="mt-2 flex flex-wrap gap-1.5 pl-10" data-testid="tag-colors">
                  {TAG_COLORS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      aria-label={`Farbe ${col}`}
                      aria-pressed={c === col}
                      onClick={() => void setTagColor(t.tag, col).then(() => setEdit(null))}
                      className="flex h-7 w-7 items-center justify-center rounded-full ring-offset-2 ring-offset-surface aria-pressed:ring-2 aria-pressed:ring-text [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:w-9"
                      style={{ background: col }}
                    >
                      {c === col && <Check size={14} style={{ color: inkOn(col) }} />}
                    </button>
                  ))}
                  <MoreColors open={more === t.tag} onToggle={() => setMore(more === t.tag ? null : t.tag)} value={c} presets={TAG_COLORS} className="h-7 w-7 rounded-full ring-offset-2 ring-offset-surface [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:w-9" />
                  <button type="button" onClick={() => void setTagColor(t.tag, null).then(() => setEdit(null))} className={ghostBtn + " !h-7 !px-2.5 !py-0 text-xs [@media(pointer:coarse)]:!h-9"}>
                    Standard
                  </button>
                  {more === t.tag && <ColorPanel value={c ?? TAG_COLORS[0]!} onChange={(col) => void setTagColor(t.tag, col)} onClose={() => setMore(null)} />}
                </div>
              )}

              {open?.kind === "rename" && (
                <form
                  className="mt-2 pl-10"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!target || bad || target === t.tag) return setEdit(null);
                    void run(() => renameTag(active!.id, t.tag, target), (n) => (into ? `#${t.tag} ist jetzt in #${into.tag} zusammengeführt (${n} Seiten).` : `#${t.tag} heißt jetzt #${target} (${n} Seiten).`));
                  }}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted">#</span>
                    <SuggestInput
                      autoFocus
                      wrapClass="min-w-0 flex-1"
                      data-testid="tag-rename-input"
                      value={open.val}
                      onChange={(v) => setEdit({ ...open, val: v })}
                      suggestions={tags.filter((x) => x.tag !== t.tag).map((x) => ({ value: x.tag, hint: x.n ? `${x.n}` : undefined }))}
                      onPick={(v) => setEdit({ ...open, val: v })}
                      onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), setEdit(null))}
                      className="h-9 w-full rounded-md border border-line bg-surface px-2.5 text-sm outline-none focus:border-accent [@media(pointer:coarse)]:h-11"
                    />
                    <button type="submit" disabled={busy || bad} data-testid="tag-rename-ok" className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-3 text-sm font-medium text-accent-contrast disabled:opacity-50 [@media(pointer:coarse)]:h-11">
                      {into ? <Merge size={15} /> : <Check size={15} />}
                      {into ? "Zusammenführen" : "Umbenennen"}
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-muted">
                    {bad
                      ? "Ein Tag beginnt mit einem Buchstaben und enthält nur Buchstaben, Zahlen, - und _."
                      : into
                        ? `#${into.tag} gibt es schon. Alle Seiten mit #${t.tag} bekommen #${into.tag}, auch im Text.`
                        : "Ändert den Tag auf allen Seiten, auch #wörter im Text."}
                  </p>
                </form>
              )}

              {open?.kind === "delete" && (
                <div className="mt-2 flex flex-wrap items-center gap-2 pl-10">
                  <p className="min-w-0 flex-1 text-xs text-muted">Entfernt #{t.tag} von {t.n === 1 ? "einer Seite" : `${t.n} Seiten`}. Im Text bleibt das Wort stehen, nur ohne #.</p>
                  <button type="button" className={ghostBtn + " !py-1.5"} onClick={() => setEdit(null)}>Nein</button>
                  <button
                    type="button"
                    data-testid="tag-delete-ok"
                    disabled={busy}
                    className="inline-flex items-center justify-center rounded-md bg-danger px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
                    onClick={() =>
                      void run(async () => {
                        const n = await deleteTag(active!.id, t.tag);
                        if (useUi.getState().tag?.toLowerCase() === t.tag.toLowerCase()) setTag(null);
                        return n;
                      }, (n) => `#${t.tag} entfernt (${n} Seiten).`)
                    }
                  >
                    Löschen
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!list.length && <p className="py-6 text-center text-sm text-muted">{tags.length ? "Kein Tag passt zur Suche." : "Noch keine Tags. Vergib sie unter dem Seitentitel oder mit #wort im Text."}</p>}
    </Dialog>
  );
}
