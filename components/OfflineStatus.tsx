"use client";

import { useEffect, useRef, useState } from "react";
import { CloudOff, HardDrive, Wifi, WifiOff } from "lucide-react";
import { useOnline, useOfflineReady } from "@/lib/online";
import { useBack } from "@/lib/back";

/** Anzeige in der Statusleiste: online/offline und ob die App ohne Netz startet */
export function OfflineStatus() {
  const on = useOnline();
  const ready = useOfflineReady();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useBack(open, () => {
    setOpen(false);
    return true;
  });
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);
  const readyText = ready === "native" ? "Die App liegt komplett auf dem Gerät." : ready === "ready" ? "Die App ist für den Start ohne Netz gespeichert." : ready === "dev" ? "Entwicklungsmodus: Offline-Start ist hier aus." : "Die App wird noch für den Start ohne Netz gespeichert.";
  return (
    <div ref={ref} className="relative">
      <button type="button" data-testid="offline-status" data-online={on} onClick={() => setOpen((x) => !x)} className={"flex items-center gap-1 hover:text-text " + (on ? "" : "font-medium text-amber-600 dark:text-amber-400")}>
        {on ? <Wifi size={13} /> : <WifiOff size={13} />} {on ? "Online" : "Offline"}
      </button>
      {open && (
        <div role="dialog" aria-label="Verbindung" className="absolute bottom-full right-0 z-40 mb-2 w-72 rounded-xl border border-line bg-surface p-3 text-xs leading-relaxed text-text shadow-[var(--shadow)]">
          <p className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold">
            {on ? <Wifi size={15} /> : <CloudOff size={15} />} {on ? "Mit dem Internet verbunden" : "Kein Internet"}
          </p>
          <p className="text-muted">Nodra speichert alles auf diesem Gerät. Schreiben, Zeichnen, Suchen, Ordner und Sichern gehen auch ohne Netz.</p>
          <p className="mt-1.5 text-muted">Ohne Netz pausieren nur: die Suche nach Updates und später die KI.</p>
          <p className="mt-2 flex items-center gap-1.5" data-testid="offline-ready">
            <HardDrive size={13} className={ready === "pending" ? "text-muted" : "text-emerald-600 dark:text-emerald-400"} /> {readyText}
          </p>
        </div>
      )}
    </div>
  );
}

/** Kurzer Hinweis, wenn die Verbindung wegbricht oder zurückkommt */
export function OnlineToast() {
  const on = useOnline();
  const prev = useRef(on);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (prev.current === on) return;
    prev.current = on;
    setMsg(on ? "Wieder online" : "Offline – Nodra arbeitet lokal weiter");
    const t = setTimeout(() => setMsg(null), 3500);
    return () => clearTimeout(t);
  }, [on]);
  if (!msg) return null;
  return (
    <div role="status" data-testid="online-toast" className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--sab)+16px)] z-[120] flex justify-center">
      <span className={"flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium shadow-lg " + (on ? "bg-emerald-600 text-white" : "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900")}>
        {on ? <Wifi size={15} /> : <WifiOff size={15} />} {msg}
      </span>
    </div>
  );
}
