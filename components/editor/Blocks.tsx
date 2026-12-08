"use client";

import { useState, type ReactNode } from "react";
import { ChevronRight, GripVertical, Info, Square, SquareCheck } from "lucide-react";
import type { FeatureKey } from "@/lib/plannedFeatures";
import { useUi } from "@/store/ui";
import { Planned } from "@/components/ui/Planned";
import { DrawingArt, FreehandArt, MindmapArt } from "@/components/editor/BlockArt";

export function BlockRow({ children, active }: { children: ReactNode; active?: boolean }) {
  return (
    <div className={"group relative -mx-2 rounded-lg px-2 py-1 sm:-ml-9 sm:pl-9 " + (active ? "ring-2 ring-accent/60" : "")}>
      <Planned
        k="blockHandle"
        label="Block verschieben und bearbeiten"
        className="absolute left-1 top-2 hidden h-7 w-6 items-center justify-center rounded text-muted opacity-0 transition-opacity hover:bg-surface2 group-hover:opacity-100 focus-visible:opacity-100 sm:flex"
      >
        <GripVertical size={16} />
      </Planned>
      {children}
    </div>
  );
}

function Text({ k = "editorText", className, children }: { k?: FeatureKey; className?: string; children: ReactNode }) {
  return (
    <Planned as="div" k={k} className={"cursor-text rounded-md outline-offset-2 " + (className ?? "")}>
      {children}
    </Planned>
  );
}

function BlockLabel({ k, icon, children }: { k: FeatureKey; icon: ReactNode; children: string }) {
  return (
    <Planned k={k} className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent">
      {icon} {children}
    </Planned>
  );
}

const canvas =
  "block w-full overflow-hidden rounded-xl border border-line bg-paper text-left transition-shadow hover:shadow-[var(--shadow)]";

export function SampleBlocks() {
  const mode = useUi((s) => s.mode);
  const setMode = useUi((s) => s.setMode);
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-2">
      <BlockRow>
        <Text className="text-xl font-semibold tracking-tight">
          <h2>Verbindungen im Möbelbau</h2>
        </Text>
      </BlockRow>

      <BlockRow>
        <Text className="leading-7">
          <p>
            Eine Zinkenverbindung hält Ecken auch ohne Beschlag. Mehr zur Belastung steht in{" "}
            <Planned k="internalLink" className="rounded bg-accent-soft px-1.5 font-medium text-accent">
              [[Lernzettel Statik]]
            </Planned>
            . Die Kraft verteilt sich über viele Leimflächen.
          </p>
        </Text>
      </BlockRow>

      <BlockRow>
        <Planned as="div" k="insertFormula" className="cursor-pointer rounded-lg border border-line bg-surface px-4 py-3 text-center font-serif text-lg italic">
          σ = F / A
        </Planned>
      </BlockRow>

      <BlockRow>
        <Planned as="div" k="insertCallout" className="flex cursor-pointer gap-3 rounded-lg bg-accent-soft px-4 py-3">
          <Info size={18} className="mt-0.5 shrink-0 text-accent" />
          <p className="text-sm leading-6">Hirnholz nimmt kaum Leim an. Die Fläche an den Zinken liegt deshalb längs zur Faser.</p>
        </Planned>
      </BlockRow>

      <BlockRow>
        <ul className="space-y-1">
          {[
            ["Zinkenabstand anreißen", true],
            ["Zinken aussägen", false],
            ["Probe zusammenstecken", false],
          ].map(([t, done]) => (
            <li key={String(t)}>
              <Planned k="listCheck" className="flex items-center gap-2.5 py-0.5 text-left">
                {done ? <SquareCheck size={18} className="text-accent" /> : <Square size={18} className="text-muted" />}
                <span className={done ? "text-muted line-through" : ""}>{String(t)}</span>
              </Planned>
            </li>
          ))}
        </ul>
      </BlockRow>

      <BlockRow>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex items-center gap-1.5 font-medium">
          <ChevronRight size={17} className={"transition-transform " + (open ? "rotate-90" : "")} /> Lösungsweg anzeigen
        </button>
        {open && <p className="ml-6 mt-1 text-sm leading-6 text-muted">Zinkenbreite = Brettdicke, jeweils an der Kante gemessen. Alle Maße in mm.</p>}
      </BlockRow>

      <BlockRow>
        <Planned as="div" k="insertTable" className="cursor-pointer overflow-hidden rounded-lg border border-line text-sm">
          <table className="w-full">
            <thead className="bg-surface2 text-left text-xs text-muted">
              <tr>
                <th className="px-3 py-2 font-medium">Verbindung</th>
                <th className="px-3 py-2 font-medium">Einsatz</th>
                <th className="px-3 py-2 font-medium">Aufwand</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["Zinken", "Schubkästen", "hoch"],
                ["Dübel", "Rahmen", "mittel"],
                ["Fräsnut", "Rückwand", "niedrig"],
              ].map((r) => (
                <tr key={r[0]} className="border-t border-line">
                  {r.map((c) => (
                    <td key={c} className="px-3 py-2">{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Planned>
      </BlockRow>

      <BlockRow>
        <Planned as="div" k="insertCodeBlock" className="cursor-pointer rounded-lg bg-surface2 px-4 py-3 font-mono text-[13px] leading-6">
          <code>
            zinken_breite = brett_dicke
            <br />
            anzahl = floor(brett_breite / (2 * zinken_breite))
          </code>
        </Planned>
      </BlockRow>

      <BlockRow>
        <Planned as="div" k="insertQuote" className="cursor-pointer border-l-4 border-accent pl-4 italic text-muted">
          „Gute Verbindungen sieht man nicht, man spürt sie nur nicht.“
        </Planned>
      </BlockRow>

      <BlockRow active={mode === "freihand"}>
        <BlockLabel k="freehandBlock" icon={<span aria-hidden="true">✎</span>}>Freihand-Fläche</BlockLabel>
        <button type="button" className={canvas} onClick={() => setMode("freihand")} aria-label="Freihand-Fläche, Klick öffnet das Freihand-Menü">
          <FreehandArt />
        </button>
      </BlockRow>

      <BlockRow>
        <BlockLabel k="mindmapBlock" icon={<span aria-hidden="true">◎</span>}>Mindmap</BlockLabel>
        <Planned as="div" k="mindmapBlock" className={canvas + " cursor-pointer"}>
          <MindmapArt />
        </Planned>
      </BlockRow>

      <BlockRow active={mode === "zeichnen"}>
        <BlockLabel k="drawingBlock" icon={<span aria-hidden="true">▭</span>}>Zeichenblatt A4, 1:10</BlockLabel>
        <button type="button" className={canvas} onClick={() => setMode("zeichnen")} aria-label="Zeichenblatt, Klick öffnet das Zeichnen-Menü">
          <DrawingArt />
        </button>
      </BlockRow>

      <div className="pt-2">
        <Planned k="slashMenu" className="inline-flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-muted hover:bg-surface2 hover:text-text">
          <span className="rounded border border-line px-1.5 font-mono text-xs">/</span> Block hinzufügen
        </Planned>
      </div>
    </div>
  );
}
