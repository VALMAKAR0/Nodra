"use client";

import { Lock, Smartphone, Sparkles, Tablet } from "lucide-react";
import type { StartPrefs } from "@/lib/startPrefs";

// Kleine bewegte Vorschauen für die Einstellungen. Sie nutzen die echten Farben und Rundungen der App,
// ändern sich also sofort mit der Auswahl. Bei „Animationen aus“ stehen sie still.

function Stage({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div role="img" aria-label={label} className={"nd-demo " + className}>
      {children}
    </div>
  );
}

/** Die App im Kleinen: Leiste, Kopf, Karten */
export function AppDemo() {
  return (
    <Stage label="Vorschau: so sieht die App gerade aus" className="flex h-44 gap-2 !bg-bg p-2">
      <div className="flex w-1/4 flex-col gap-1.5 rounded-[var(--r-lg)] bg-chrome p-2">
        <span className="h-2 w-10 rounded-full bg-text/80" />
        <span className="mt-1 h-4 rounded-full bg-surface2" />
        {["#4f7cff", "#c4861c", "#139e8b"].map((c) => (
          <span key={c} className="flex items-center gap-1.5 px-1">
            <span className="h-2 w-2 rounded-[3px]" style={{ background: c }} />
            <span className="h-1.5 flex-1 rounded-full bg-muted/50" />
          </span>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="font-display text-base font-semibold leading-none">Guten Morgen</span>
          <span className="rounded-full bg-accent px-3 py-1 text-[11px] font-semibold text-accent-contrast">Neu</span>
        </div>
        <div className="flex gap-1.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className="h-7 w-7 rounded-[var(--r-md)] bg-chrome" />
          ))}
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-3 gap-2">
          {[0, 1, 2].map((i) => (
            <span key={i} className="nd-demo-card flex flex-col justify-end gap-1 rounded-[var(--r-lg)] bg-chrome p-2" style={{ animationDelay: `${i * 0.18}s` }}>
              <span className="mb-auto h-full max-h-9 rounded-[var(--r-md)] bg-surface2" />
              <span className="h-1.5 w-4/5 rounded-full bg-text/70" />
              <span className="h-1.5 w-1/2 rounded-full bg-accent" />
            </span>
          ))}
        </div>
      </div>
    </Stage>
  );
}

/** Aufbau der Startseite: ausgeschaltete Blöcke klappen weg */
export function StartDemo({ prefs }: { prefs: StartPrefs }) {
  const block = (on: boolean, children: React.ReactNode) => (
    <div className="nd-fold" data-open={on}>
      <div className="min-h-0 overflow-hidden">
        <div className="pt-2">{children}</div>
      </div>
    </div>
  );
  const bar = "rounded-[var(--r-md)] bg-chrome";
  return (
    <Stage label="Vorschau der Startseite" className="!bg-bg p-3">
      <span className="block h-2.5 w-32 rounded-full bg-text/80" />
      {block(prefs.quick, <div className="flex gap-2">{[0, 1, 2, 3, 4, 5].map((i) => <span key={i} className={bar + " h-8 w-8"} />)}</div>)}
      {block(
        prefs.resume,
        <div className="grid grid-cols-[1.6fr_1fr_1fr] gap-2">
          {[0, 1, 2].map((i) => (
            <span key={i} className={bar + " flex h-14 items-end p-2"}>
              <span className="h-1.5 w-3/5 rounded-full bg-muted/60" />
            </span>
          ))}
        </div>,
      )}
      {block(
        prefs.areas,
        <div className="grid grid-cols-3 gap-2">
          {["#4f7cff", "#c4861c", "#139e8b"].map((c) => (
            <span key={c} className={bar + " flex h-8 items-center gap-2 px-2"}>
              <span className="h-4 w-4 rounded-md" style={{ background: c }} />
              <span className="h-1.5 flex-1 rounded-full bg-muted/50" />
            </span>
          ))}
        </div>,
      )}
      <div className="grid grid-cols-2 gap-x-2">
        {block(prefs.tasks, <span className={bar + " flex h-12 flex-col justify-center gap-2 px-2"}><span className="h-1.5 w-4/5 rounded-full bg-muted/60" /><span className="h-1.5 w-3/5 rounded-full bg-muted/60" /></span>)}
        {block(prefs.termine || prefs.favorites, <span className={bar + " flex h-12 flex-col justify-center gap-2 px-2"}>{prefs.termine && <span className="h-1.5 w-3/4 rounded-full bg-accent" />}{prefs.favorites && <span className="h-1.5 w-1/2 rounded-full bg-muted/60" />}</span>)}
      </div>
    </Stage>
  );
}

/** Lose Ordner sortieren sich in zwei Bereiche */
export function OrderDemo() {
  const chips = [
    ["TIFL", "0%", "0px"],
    ["WK", "0%", "26px"],
    ["Kunden", "100%", "0px"],
  ] as const;
  return (
    <Stage label="So funktioniert es: Ordner wandern in Bereiche" className="grid h-36 grid-cols-2 gap-3 p-3">
      {(
        [
          ["Berufsschule", "#4f7cff"],
          ["Werkstatt", "#c4861c"],
        ] as const
      ).map(([n, c]) => (
        <div key={n} className="rounded-[var(--r-lg)] bg-chrome p-2.5">
          <span className="flex items-center gap-2 text-xs font-semibold">
            <span className="h-3 w-3 rounded" style={{ background: c }} />
            {n}
          </span>
        </div>
      ))}
      {chips.map(([n, col, top], i) => (
        <span
          key={n}
          className="nd-demo-drop absolute rounded-full bg-surface2 px-3 py-0.5 text-xs shadow-[var(--shadow-soft)]"
          style={{ left: col === "0%" ? "1.4rem" : "calc(50% + 0.8rem)", top: `calc(3rem + ${top})`, animationDelay: `${i * 0.5}s` }}
        >
          {n}
        </span>
      ))}
    </Stage>
  );
}

/** Tastenkürzel: drücken und das Wort wird fett */
export function KeysDemo() {
  const key = "nd-demo-key inline-flex h-11 min-w-11 items-center justify-center rounded-xl bg-surface2 px-3 font-mono text-sm shadow-[0_3px_0_var(--line)]";
  return (
    <Stage label="So funktioniert es: Taste drücken, Text wird fett" className="flex h-24 items-center justify-center gap-3">
      <span className={key}>Strg</span>
      <span className={key} style={{ animationDelay: "0.15s" }}>B</span>
      <span className="mx-2 h-px w-8 bg-line" />
      <span className="nd-demo-bold text-lg">Leimfuge</span>
    </Stage>
  );
}

/** KI: Text markieren, Zusammenfassung erscheint */
export function AiDemo() {
  return (
    <Stage label="So funktioniert es: markieren, fragen, Antwort bekommen" className="grid h-32 grid-cols-[1fr_auto_1fr] items-center gap-3 px-4">
      <div className="space-y-2">
        {[100, 88, 94, 60].map((w, i) => (
          <span key={i} className="nd-demo-mark block h-2 rounded-full bg-muted/45" style={{ width: `${w}%`, animationDelay: `${i * 0.12}s` }} />
        ))}
      </div>
      <span className="nd-demo-spark inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-accent text-accent-contrast">
        <Sparkles size={20} />
      </span>
      <div className="space-y-2">
        {[80, 95, 55].map((w, i) => (
          <span key={i} className="nd-demo-write block h-2 rounded-full bg-accent" style={{ width: `${w}%`, animationDelay: `${1.6 + i * 0.3}s` }} />
        ))}
      </div>
    </Stage>
  );
}

/** Daten: verschlüsselt zwischen den Geräten */
export function SyncDemo() {
  return (
    <Stage label="So funktioniert es: verschlüsselt zwischen Tablet und Handy" className="flex h-28 items-center justify-center gap-4">
      <Tablet size={44} strokeWidth={1.4} />
      <span className="relative h-8 w-40">
        <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
        {[0, 1, 2].map((i) => (
          <span key={i} className="nd-demo-dot absolute top-1/2 -mt-1 h-2 w-2 rounded-full bg-accent" style={{ animationDelay: `${i * 0.7}s` }} />
        ))}
        <span className="absolute left-1/2 top-1/2 inline-flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-surface2">
          <Lock size={14} />
        </span>
      </span>
      <Smartphone size={36} strokeWidth={1.4} />
    </Stage>
  );
}
