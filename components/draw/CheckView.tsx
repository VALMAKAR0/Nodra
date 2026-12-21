"use client";

import { useMemo } from "react";
import { AlertTriangle, CheckCircle2, Crosshair, Info } from "lucide-react";
import { useDraw } from "@/components/draw/store";
import { checkBook, type Finding } from "@/lib/draw/check";
import { sheetXf, toPaper } from "@/lib/draw/render";

/** Prüfer-Ergebnis zur aktuellen Zeichnung: gleiche Datenbasis wie die Listen, nur lesend */
export function useFindings(): Finding[] {
  const bookFn = useDraw((s) => s.book);
  const doc = useDraw((s) => s.doc);
  const sheets = useDraw((s) => s.sheets);
  return useMemo(() => checkBook(bookFn()), [bookFn, doc, sheets]);
}

/** Springt zum Fund: Blatt wechseln, Objekte wählen, Stelle in die Mitte holen */
function show(f: Finding) {
  const st = useDraw.getState();
  if (f.sheet !== st.active) st.switchSheet(f.sheet);
  window.setTimeout(() => {
    const s = useDraw.getState();
    const el = document.querySelector<HTMLElement>("[data-testid=draw-canvas]");
    const patch: Partial<typeof s> = { sel: f.ents, tool: "select" };
    if (el && f.at && el.clientWidth > 0) {
      const xf = sheetXf(s.doc.sheet);
      const [px, py] = toPaper(xf, f.at);
      const z = Math.max(s.view.z, 3);
      patch.view = { z, x: el.clientWidth / 2 - px * z, y: el.clientHeight / 2 - py * z };
    }
    s.set(patch);
  }, f.sheet !== st.active ? 120 : 0);
}

export function CheckView() {
  const finds = useFindings();
  const sheets = useDraw((s) => s.sheets);
  const bySheet = useMemo(() => {
    const m = new Map<number, Finding[]>();
    for (const f of finds) m.set(f.sheet, [...(m.get(f.sheet) ?? []), f]);
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [finds]);
  const wichtig = finds.filter((f) => f.level === "wichtig").length;
  const empty = finds.length === 0;
  return (
    <div data-testid="check-view">
      <h3 className="mb-1 text-sm font-semibold">Zeichnung prüfen</h3>
      <p className="mb-3 text-xs text-muted">
        Der Prüfer schaut nur nach und ändert nichts: fehlende Maße, Schriftfeld, Maßketten, doppelte Linien, Teile ohne Nummer. Nicht alles ist ein Fehler – bei Unterbrechungen und Halbdarstellung sind überschriebene Maßzahlen gewollt.
      </p>
      {empty ? (
        <div data-testid="check-ok" className="flex items-center gap-2 rounded-lg border border-line px-3 py-4 text-sm">
          <CheckCircle2 size={18} className="shrink-0 text-accent" /> Nichts aufgefallen.
        </div>
      ) : (
        <>
          <p data-testid="check-summary" className="mb-3 text-xs font-medium">
            {finds.length} {finds.length === 1 ? "Hinweis" : "Hinweise"}
            {wichtig > 0 && <span className="text-danger"> · {wichtig} wichtig</span>}
          </p>
          <div className="space-y-4">
            {bySheet.map(([i, list]) => (
              <section key={i} aria-label={sheets[i]?.name || `Blatt ${i + 1}`}>
                {sheets.length > 1 && <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">{sheets[i]?.name || `Blatt ${i + 1}`}</h4>}
                <ul className="space-y-1.5">
                  {[...list].sort((a, b) => (a.level === b.level ? 0 : a.level === "wichtig" ? -1 : 1)).map((f) => (
                    <li key={f.id} data-finding={f.code} data-level={f.level} className="flex items-start gap-2.5 rounded-lg border border-line px-3 py-2">
                      {f.level === "wichtig" ? <AlertTriangle size={16} className="mt-0.5 shrink-0 text-danger" /> : <Info size={16} className="mt-0.5 shrink-0 text-muted" />}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm">{f.text}</p>
                        {f.tip && <p className="mt-0.5 text-xs text-muted">{f.tip}</p>}
                      </div>
                      {(f.ents.length > 0 || f.at) && (
                        <button
                          type="button"
                          aria-label="Zeigen"
                          title="Auf dem Blatt zeigen"
                          onClick={() => show(f)}
                          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-line px-2 text-xs text-muted transition-colors hover:border-accent hover:text-text [@media(pointer:coarse)]:h-10"
                        >
                          <Crosshair size={14} /> Zeigen
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
