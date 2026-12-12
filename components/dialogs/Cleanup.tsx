"use client";

import { useEffect, useRef, useState, type PointerEvent as RPE } from "react";
import { Check, File as FileIcon, Image as ImageIcon, Trash2 } from "lucide-react";
import { deleteAttachments, formatBytes, unusedAttachments, watchAttachmentUrl, type Unused } from "@/lib/attachments";

/** Vorschau der ungenutzten Anhänge: je Eintrag nach links wischen = löschen, nach rechts = behalten */
export function CleanupPanel({ onDone }: { onDone: (n: number) => void }) {
  const [list, setList] = useState<Unused[] | null>(null);
  const [keep, setKeep] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void unusedAttachments().then(setList);
  }, []);
  if (!list) return <p className="py-2 text-sm text-muted">Suche ungenutzte Anhänge …</p>;
  if (!list.length)
    return (
      <p className="py-2 text-sm text-muted" data-testid="cleanup-empty">
        Nichts Ungenutztes gefunden.
      </p>
    );
  const del = list.filter((a) => !keep.has(a.id));
  const size = del.reduce((s, a) => s + a.size, 0);
  const set = (id: string, k: boolean) =>
    setKeep((o) => {
      const n = new Set(o);
      if (k) n.add(id);
      else n.delete(id);
      return n;
    });
  return (
    <div className="mt-2 rounded-xl border border-line" data-testid="cleanup">
      <p className="border-b border-line px-3 py-2 text-xs text-muted">Nach links wischen löscht, nach rechts behält. Antippen wechselt.</p>
      <ul className="max-h-80 divide-y divide-line overflow-y-auto overflow-x-hidden">
        {list.map((a) => (
          <SwipeRow key={a.id} a={a} keep={keep.has(a.id)} onSet={(k) => set(a.id, k)} />
        ))}
      </ul>
      <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-2">
        <span className="text-xs text-muted">
          {del.length} von {list.length} löschen · {formatBytes(size)}
        </span>
        <button
          type="button"
          data-testid="cleanup-run"
          disabled={!del.length || busy}
          onClick={async () => {
            setBusy(true);
            const n = await deleteAttachments(del.map((a) => a.id));
            setBusy(false);
            onDone(n);
          }}
          className="inline-flex items-center gap-1.5 rounded-md bg-danger px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
        >
          <Trash2 size={13} /> Löschen
        </button>
      </div>
    </div>
  );
}

function SwipeRow({ a, keep, onSet }: { a: Unused; keep: boolean; onSet: (k: boolean) => void }) {
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const moved = useRef(false);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => (a.mime.startsWith("image/") ? watchAttachmentUrl(a.id, setUrl) : undefined), [a.id, a.mime]);
  const down = (e: RPE<HTMLLIElement>) => {
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    moved.current = false;
  };
  const move = (e: RPE<HTMLLIElement>) => {
    const s = start.current;
    if (!s) return;
    const x = e.clientX - s.x;
    if (!moved.current && Math.abs(x) > 8 && Math.abs(x) > Math.abs(e.clientY - s.y)) {
      moved.current = true;
      (e.currentTarget as HTMLElement).setPointerCapture(s.id);
    }
    if (moved.current) setDx(Math.max(-120, Math.min(120, x)));
  };
  const up = () => {
    if (moved.current) {
      if (dx < -60) onSet(false);
      else if (dx > 60) onSet(true);
    } else if (start.current) onSet(!keep);
    start.current = null;
    setDx(0);
  };
  return (
    <li
      data-cleanup={a.id}
      data-keep={keep ? "1" : "0"}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => {
        start.current = null;
        setDx(0);
      }}
      className="relative touch-pan-y select-none"
    >
      <div className={"absolute inset-0 flex items-center px-4 text-xs font-medium text-white " + (dx < 0 ? "justify-end bg-danger" : "justify-start bg-[#16a34a]")}>
        {dx < 0 ? "Löschen" : dx > 0 ? "Behalten" : ""}
      </div>
      <div style={{ transform: `translateX(${dx}px)`, transition: dx ? "none" : "transform .18s" }} className={"relative flex items-center gap-3 bg-surface px-3 py-2 " + (keep ? "" : "")}>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-surface2">
          {url ? <img src={url} alt="" className="h-full w-full object-cover" draggable={false} /> : a.mime.startsWith("image/") ? <ImageIcon size={16} className="text-muted" /> : <FileIcon size={16} className="text-muted" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className={"truncate text-sm " + (keep ? "text-text" : "text-muted line-through")}>{a.name}</p>
          <p className="truncate text-xs text-muted">
            {formatBytes(a.size)} · {a.origin}
          </p>
        </div>
        <span className={"inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] " + (keep ? "bg-[#16a34a]/15 text-[#16a34a]" : "bg-danger/15 text-danger")}>
          {keep ? <Check size={11} /> : <Trash2 size={11} />}
          {keep ? "Bleibt" : "Weg"}
        </span>
      </div>
    </li>
  );
}
