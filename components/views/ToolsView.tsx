"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Calculator, Check, Copy, GraduationCap, Plus, Ruler, Scissors, Square, Triangle, X } from "lucide-react";
import { Select } from "@/components/ui/Select";
import { chip } from "@/components/ui/styles";
import {
  DENSITY, LEN_UNITS, cutsFromBoard, diagonal, divide, divideBack, fmt, gradeAvg, gradeNeeded, inchFraction, lengths, miter, plate, pythagoras, readNum, slope, squareCheck, stairs,
} from "@/lib/calc";

// Rechner für Werkstatt und Schule. Eingaben bleiben gespeichert, gerechnet wird beim Tippen.

const field = "h-10 w-full min-w-0 rounded-md border border-line bg-bg px-3 text-sm tabular-nums outline-none focus:border-accent [@media(pointer:coarse)]:h-11";

/** Eingaben je Rechner im Gerät merken */
function useFields<T extends Record<string, string>>(key: string, init: T): [T, (p: Partial<T>) => void, () => void] {
  const [v, setV] = useState<T>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem("nodra-calc-" + key) ?? "null") as Partial<T> | null;
      return raw && typeof raw === "object" ? { ...init, ...raw } : init;
    } catch {
      return init;
    }
  });
  const set = (p: Partial<T>) =>
    setV((o) => {
      const n = { ...o, ...p };
      try {
        localStorage.setItem("nodra-calc-" + key, JSON.stringify(n));
      } catch {}
      return n;
    });
  const reset = () => {
    setV(init);
    try {
      localStorage.removeItem("nodra-calc-" + key);
    } catch {}
  };
  return [v, set, reset];
}

function Num({ label, unit, value, onChange, hint, id }: { label: string; unit?: string; value: string; onChange: (s: string) => void; hint?: string; id: string }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 flex items-baseline justify-between gap-2 text-xs text-muted">
        <span>{label}</span>
        {hint && <span className="truncate text-[11px] opacity-80">{hint}</span>}
      </span>
      <span className="relative block">
        <input data-calc={id} inputMode="decimal" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} className={field + (unit ? " pr-11" : "")} aria-label={label} />
        {unit && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">{unit}</span>}
      </span>
    </label>
  );
}

function Out({ label, value, unit, big, id }: { label: string; value: string; unit?: string; big?: boolean; id?: string }) {
  return (
    <div className={"flex items-baseline justify-between gap-3 rounded-lg px-3 py-2 " + (big ? "bg-accent-soft" : "bg-surface2/60")}>
      <span className="text-sm text-muted">{label}</span>
      <span data-out={id} className={"tabular-nums " + (big ? "text-lg font-semibold text-accent" : "text-sm font-medium")}>
        {value}
        {unit && value !== "–" && <span className="ml-1 text-xs font-normal text-muted">{unit}</span>}
      </span>
    </div>
  );
}

function Card({ title, note, children, aside, onReset }: { title: string; note?: string; children: ReactNode; aside: ReactNode; onReset?: () => void }) {
  return (
    <section className="s-card !p-4 sm:!p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{title}</h2>
          {note && <p className="mt-0.5 text-xs text-muted">{note}</p>}
        </div>
        {onReset && (
          <button type="button" onClick={onReset} className="shrink-0 rounded-md px-2 py-1 text-xs text-muted hover:bg-surface2 hover:text-text">
            Zurücksetzen
          </button>
        )}
      </div>
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-2 content-start gap-3">{children}</div>
        <div className="flex flex-col content-start gap-1.5">{aside}</div>
      </div>
    </section>
  );
}

const n = (s: string) => readNum(s);
const dec = (v: number, d = 1) => fmt(v, d);

function PlateTool() {
  const [f, set, reset] = useFields("platte", { l: "2800", b: "2070", d: "19", n: "1", mat: "Spanplatte", rho: "650", price: "", waste: "10" });
  const rho = f.mat === "eigen" ? n(f.rho) : (DENSITY.find((x) => x[0] === f.mat)?.[1] ?? NaN);
  const r = plate({ l: n(f.l), b: n(f.b), d: n(f.d), n: n(f.n), rho, price: n(f.price), waste: n(f.waste) });
  return (
    <Card
      title="Platte oder Brett"
      note="Fläche, Volumen, Gewicht und Kosten. Maße in mm."
      onReset={reset}
      aside={
        <>
          <Out id="area-one" label="Fläche je Stück" value={dec(r.areaOne, 3)} unit="m²" />
          <Out id="area" label="Fläche gesamt" value={dec(r.area, 3)} unit="m²" big />
          <Out id="vol" label="Volumen" value={dec(r.vol, 4)} unit="m³" />
          <Out id="kg" label="Gewicht gesamt" value={dec(r.kg, 1)} unit="kg" big />
          <Out id="cost" label={`Kosten (mit ${dec(n(f.waste) || 0, 0)} % Zuschlag)`} value={dec(r.cost, 2)} unit="€" />
        </>
      }
    >
      <Num id="l" label="Länge" unit="mm" value={f.l} onChange={(v) => set({ l: v })} />
      <Num id="b" label="Breite" unit="mm" value={f.b} onChange={(v) => set({ b: v })} />
      <Num id="d" label="Dicke" unit="mm" value={f.d} onChange={(v) => set({ d: v })} />
      <Num id="n" label="Anzahl" value={f.n} onChange={(v) => set({ n: v })} />
      <label className="block min-w-0">
        <span className="mb-1 block text-xs text-muted">Werkstoff</span>
        <Select aria-label="Werkstoff" className={field} value={f.mat} onChange={(e) => set({ mat: e.target.value })}>
          {DENSITY.map(([k, v]) => (
            <option key={k} value={k}>
              {k} ({v} kg/m³)
            </option>
          ))}
          <option value="eigen">Eigene Dichte …</option>
        </Select>
      </label>
      {f.mat === "eigen" ? <Num id="rho" label="Dichte" unit="kg/m³" value={f.rho} onChange={(v) => set({ rho: v })} /> : <Num id="waste" label="Verschnitt-Zuschlag" unit="%" value={f.waste} onChange={(v) => set({ waste: v })} />}
      <Num id="price" label="Preis je m²" unit="€" hint="optional" value={f.price} onChange={(v) => set({ price: v })} />
      {f.mat === "eigen" && <Num id="waste" label="Verschnitt-Zuschlag" unit="%" value={f.waste} onChange={(v) => set({ waste: v })} />}
    </Card>
  );
}

function DivideTool() {
  const [f, set, reset] = useFields("teilen", { total: "900", n: "2", gap: "3", edge: "2", back: "0", part: "446,5" });
  const back = f.back === "1";
  const r = divide({ total: n(f.total), n: n(f.n), gap: n(f.gap), edge: n(f.edge) });
  const tot = divideBack(n(f.part), n(f.n), n(f.gap), n(f.edge));
  return (
    <Card
      title="Gleichmäßig teilen"
      note="Türen, Schubladen oder Fächer in einem Maß: Fugen und Rand sind schon abgezogen."
      onReset={reset}
      aside={
        back ? (
          <>
            <Out id="total" label="Gesamtmaß" value={dec(tot, 2)} unit="mm" big />
            <Out id="count" label="Teile" value={dec(n(f.n), 0)} />
          </>
        ) : (
          <>
            <Out id="part" label={`Maß je Teil (${dec(n(f.n), 0)} ×)`} value={dec(r.part, 2)} unit="mm" big />
            <Out id="gaps" label="Fugen zusammen" value={dec(n(f.gap) * (n(f.n) - 1) + 2 * n(f.edge), 1)} unit="mm" />
            <Out id="check" label="Probe (Teile + Fugen + Rand)" value={dec(r.check, 2)} unit="mm" />
          </>
        )
      }
    >
      <div className="col-span-2 flex gap-1.5" role="radiogroup" aria-label="Richtung">
        {[["0", "Gesamtmaß → Teile"], ["1", "Teile → Gesamtmaß"]].map(([k, l]) => (
          <button key={k} type="button" role="radio" aria-checked={f.back === k} onClick={() => set({ back: k })} className={chip + " shrink-0" + (f.back === k ? " !border-accent !bg-accent-soft !text-accent" : "")}>
            {l}
          </button>
        ))}
      </div>
      {back ? <Num id="part" label="Maß je Teil" unit="mm" value={f.part} onChange={(v) => set({ part: v })} /> : <Num id="total" label="Gesamtmaß" unit="mm" value={f.total} onChange={(v) => set({ total: v })} />}
      <Num id="n" label="Anzahl Teile" value={f.n} onChange={(v) => set({ n: v })} />
      <Num id="gap" label="Fuge dazwischen" unit="mm" value={f.gap} onChange={(v) => set({ gap: v })} />
      <Num id="edge" label="Rand je Seite" unit="mm" value={f.edge} onChange={(v) => set({ edge: v })} />
    </Card>
  );
}

function AngleTool() {
  const [f, set, reset] = useFields("winkel", { n: "4", w: "800", h: "600", d1: "1000", d2: "1001,5", a: "3", b: "4", c: "", rise: "100", run: "1000" });
  const m = miter(n(f.n));
  const sq = squareCheck(n(f.w), n(f.h), n(f.d1), n(f.d2));
  const py = pythagoras(n(f.a), n(f.b), n(f.c));
  const sl = slope(n(f.rise), n(f.run));
  const good = sq.diff <= 1;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card
        title="Gehrung"
        note="Sägewinkel für einen Rahmen mit n Ecken."
        onReset={reset}
        aside={
          <>
            <Out id="saw" label="Sägewinkel je Teil" value={dec(m.saw, 2)} unit="°" big />
            <Out id="inner" label="Innenwinkel der Ecke" value={dec(m.inner, 2)} unit="°" />
          </>
        }
      >
        <Num id="miter-n" label="Ecken (4 = Rahmen)" value={f.n} onChange={(v) => set({ n: v })} />
      </Card>
      <Card
        title="Rechtwinklig?"
        note="Beide Diagonalen messen: sind sie gleich lang, ist der Rahmen rechtwinklig."
        aside={
          <>
            <Out id="expect" label="Soll-Diagonale" value={dec(sq.expect, 1)} unit="mm" />
            <Out id="diff" label="Unterschied der Diagonalen" value={dec(sq.diff, 1)} unit="mm" big />
            <p data-out="square-verdict" className={"rounded-lg px-3 py-2 text-sm " + (Number.isFinite(sq.diff) ? (good ? "bg-accent-soft text-accent" : "bg-danger/15 text-danger") : "text-muted")}>
              {Number.isFinite(sq.diff) ? (good ? "Rechtwinklig (bis 1 mm)." : `Schief, etwa ${dec(sq.off, 2)}°. Kurze Diagonale spannen, die lange nachgeben.`) : "Maße eingeben."}
            </p>
          </>
        }
      >
        <Num id="w" label="Breite" unit="mm" value={f.w} onChange={(v) => set({ w: v })} />
        <Num id="h" label="Höhe" unit="mm" value={f.h} onChange={(v) => set({ h: v })} />
        <Num id="d1" label="Diagonale 1" unit="mm" value={f.d1} onChange={(v) => set({ d1: v })} />
        <Num id="d2" label="Diagonale 2" unit="mm" value={f.d2} onChange={(v) => set({ d2: v })} />
      </Card>
      <Card
        title="Dreieck (Pythagoras)"
        note="Zwei Seiten eintragen, die dritte bleibt leer."
        aside={
          py ? (
            <>
              <Out id="py-a" label="Kathete a" value={dec(py.a, 2)} unit="mm" />
              <Out id="py-b" label="Kathete b" value={dec(py.b, 2)} unit="mm" />
              <Out id="py-c" label="Hypotenuse c" value={dec(py.c, 2)} unit="mm" big />
              <Out id="diag" label="Diagonale eines Rechtecks a × b" value={dec(diagonal(py.a, py.b), 2)} unit="mm" />
            </>
          ) : (
            <p className="rounded-lg bg-surface2/60 px-3 py-2 text-sm text-muted">Genau zwei Seiten eintragen. Die Hypotenuse c muss die längste sein.</p>
          )
        }
      >
        <Num id="a" label="Kathete a" unit="mm" value={f.a} onChange={(v) => set({ a: v })} />
        <Num id="b" label="Kathete b" unit="mm" value={f.b} onChange={(v) => set({ b: v })} />
        <Num id="c" label="Hypotenuse c" unit="mm" value={f.c} onChange={(v) => set({ c: v })} />
      </Card>
      <Card
        title="Steigung und Winkel"
        note="Höhe und Länge → Winkel, Prozent, Verhältnis."
        aside={
          <>
            <Out id="angle" label="Winkel" value={dec(sl.angle, 2)} unit="°" big />
            <Out id="percent" label="Steigung" value={dec(sl.percent, 1)} unit="%" />
            <Out id="ratio" label="Verhältnis" value={Number.isFinite(sl.ratio) ? `1 : ${dec(sl.ratio, 1)}` : "–"} />
          </>
        }
      >
        <Num id="rise" label="Höhe" unit="mm" value={f.rise} onChange={(v) => set({ rise: v })} />
        <Num id="run" label="Länge" unit="mm" value={f.run} onChange={(v) => set({ run: v })} />
      </Card>
    </div>
  );
}

function StairTool() {
  const [f, set, reset] = useFields("treppe", { rise: "2750", target: "175" });
  const s = stairs({ rise: n(f.rise), target: n(f.target) });
  return (
    <Card
      title="Treppe"
      note="Steigung aus der Geschosshöhe, Auftritt nach der Schrittmaßregel (2 × Steigung + Auftritt = 630 mm)."
      onReset={reset}
      aside={
        s ? (
          <>
            <Out id="steps" label="Steigungen" value={String(s.n)} big />
            <Out id="riser" label="Steigung je Stufe" value={dec(s.riser, 1)} unit="mm" big />
            <Out id="tread" label="Auftritt" value={dec(s.tread, 1)} unit="mm" />
            <Out id="angle" label="Neigungswinkel" value={dec(s.angle, 1)} unit="°" />
            <Out id="run" label={`Lauflänge (${s.n - 1} Auftritte)`} value={dec(s.run / 1000, 2)} unit="m" />
            <p className="px-1 text-xs text-muted">{s.riser >= 140 && s.riser <= 200 ? "Bequemer Bereich (Steigung 14 bis 20 cm)." : "Außerhalb des üblichen Bereichs (14 bis 20 cm): Wunsch-Steigung anpassen."}</p>
          </>
        ) : (
          <p className="rounded-lg bg-surface2/60 px-3 py-2 text-sm text-muted">Geschosshöhe und Wunsch-Steigung eintragen.</p>
        )
      }
    >
      <Num id="rise" label="Geschosshöhe (Oberkante bis Oberkante)" unit="mm" value={f.rise} onChange={(v) => set({ rise: v })} />
      <Num id="target" label="Wunsch-Steigung" unit="mm" hint="meist 170 bis 190" value={f.target} onChange={(v) => set({ target: v })} />
    </Card>
  );
}

function CutTool() {
  const [f, set, reset] = useFields("zuschnitt", { board: "2400", part: "500", kerf: "3" });
  const r = cutsFromBoard({ board: n(f.board), part: n(f.part), kerf: n(f.kerf) || 0 });
  return (
    <Card
      title="Zuschnitt aus einem Brett"
      note="Wie viele Teile gehen aus einer Länge, wenn die Säge Material frisst."
      onReset={reset}
      aside={
        <>
          <Out id="cuts" label="Teile" value={String(r.n)} big />
          <Out id="rest" label="Rest" value={dec(r.rest, 1)} unit="mm" />
          <Out id="sum" label="Sägeschnitte" value={String(Math.max(0, r.n - (r.rest > 0.001 ? 0 : 1)))} />
        </>
      }
    >
      <Num id="board" label="Brettlänge" unit="mm" value={f.board} onChange={(v) => set({ board: v })} />
      <Num id="part" label="Teillänge" unit="mm" value={f.part} onChange={(v) => set({ part: v })} />
      <Num id="kerf" label="Schnittfuge" unit="mm" hint="Kreissäge ca. 3" value={f.kerf} onChange={(v) => set({ kerf: v })} />
    </Card>
  );
}

function ConvertTool() {
  const [f, set, reset] = useFields("umrechnen", { v: "1", unit: "in" });
  const all = lengths(n(f.v), f.unit);
  const [copied, setCopied] = useState("");
  const copy = (k: string, text: string) => {
    void navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(k);
    window.setTimeout(() => setCopied(""), 1200);
  };
  return (
    <Card
      title="Längen umrechnen"
      note="Millimeter, Zentimeter, Meter, Zoll und Fuß. Antippen kopiert den Wert."
      onReset={reset}
      aside={
        <>
          {LEN_UNITS.filter(([k]) => k !== f.unit).map(([k, label]) => {
            const val = dec(all[k]!, k === "m" ? 4 : 3);
            return (
              <button key={k} type="button" onClick={() => copy(k, val)} className="flex items-baseline justify-between gap-3 rounded-lg bg-surface2/60 px-3 py-2 text-left transition-colors hover:bg-surface2">
                <span className="text-sm text-muted">{label}</span>
                <span className="flex items-center gap-1.5 text-sm font-medium tabular-nums">
                  <span data-out={"len-" + k}>{val}</span>
                  {copied === k ? <Check size={13} className="text-accent" /> : <Copy size={13} className="text-muted" />}
                </span>
              </button>
            );
          })}
          <Out id="fraction" label="Zoll als Bruch (1/16)" value={inchFraction(all.in!)} />
        </>
      }
    >
      <Num id="v" label="Wert" value={f.v} onChange={(v) => set({ v })} />
      <label className="block min-w-0">
        <span className="mb-1 block text-xs text-muted">Einheit</span>
        <Select aria-label="Einheit" className={field} value={f.unit} onChange={(e) => set({ unit: e.target.value })}>
          {LEN_UNITS.map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </Select>
      </label>
    </Card>
  );
}

type GradeRow = { id: number; name: string; note: string; weight: string };
function GradeTool() {
  const saved = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("nodra-calc-noten") ?? "null") as { rows?: GradeRow[]; target?: string; nextW?: string } | null;
    } catch {
      return null;
    }
  }, []);
  const [rows, setRows] = useState<GradeRow[]>(
    saved?.rows?.length
      ? saved.rows
      : [
          { id: 1, name: "Klassenarbeit", note: "2", weight: "2" },
          { id: 2, name: "Mitarbeit", note: "3", weight: "1" },
        ],
  );
  const [target, setTarget] = useState(saved?.target ?? "2,5");
  const [nextW, setNextW] = useState(saved?.nextW ?? "2");
  useEffect(() => {
    try {
      localStorage.setItem("nodra-calc-noten", JSON.stringify({ rows, target, nextW }));
    } catch {}
  }, [rows, target, nextW]);
  const list = useMemo(() => rows.map((r) => ({ note: n(r.note), weight: n(r.weight) })), [rows]);
  const avg = gradeAvg(list);
  const need = gradeNeeded(list, n(target), n(nextW));
  const upd = (id: number, p: Partial<GradeRow>) => setRows((o) => o.map((r) => (r.id === id ? { ...r, ...p } : r)));
  return (
    <Card
      title="Notenschnitt"
      note="Noten mit Gewicht eintragen (zum Beispiel Klassenarbeit 2, Mitarbeit 1)."
      aside={
        <>
          <Out id="avg" label="Durchschnitt" value={dec(avg, 2)} big />
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Num id="target" label="Zielschnitt" value={target} onChange={setTarget} />
            <Num id="next-w" label="Gewicht der nächsten" value={nextW} onChange={setNextW} />
          </div>
          <Out id="need" label="Dafür nötig in der nächsten" value={Number.isFinite(need) ? dec(need, 1) : "nicht möglich"} big />
        </>
      }
    >
      <div className="col-span-2 space-y-2">
        {rows.map((r, i) => (
          <div key={r.id} className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_2.25rem] items-center gap-2">
            <input aria-label={`Name ${i + 1}`} value={r.name} onChange={(e) => upd(r.id, { name: e.target.value })} className={field} placeholder="Name" />
            <input aria-label={`Note ${i + 1}`} data-calc={"note-" + i} inputMode="decimal" value={r.note} onChange={(e) => upd(r.id, { note: e.target.value })} className={field + " text-center"} placeholder="Note" />
            <input aria-label={`Gewicht ${i + 1}`} data-calc={"weight-" + i} inputMode="decimal" value={r.weight} onChange={(e) => upd(r.id, { weight: e.target.value })} className={field + " text-center"} placeholder="×" />
            <button type="button" aria-label={`Zeile ${i + 1} entfernen`} onClick={() => setRows((o) => o.filter((x) => x.id !== r.id))} className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-surface2 hover:text-text">
              <X size={15} />
            </button>
          </div>
        ))}
        <button type="button" onClick={() => setRows((o) => [...o, { id: Math.max(0, ...o.map((x) => x.id)) + 1, name: "", note: "", weight: "1" }])} className={chip + " !py-1.5"}>
          <Plus size={13} /> Note hinzufügen
        </button>
      </div>
    </Card>
  );
}

const TOOLS: { id: string; label: string; icon: typeof Calculator; view: () => ReactNode }[] = [
  { id: "platte", label: "Platte", icon: Square, view: () => <PlateTool /> },
  { id: "teilen", label: "Teilen", icon: Ruler, view: () => <DivideTool /> },
  { id: "winkel", label: "Winkel", icon: Triangle, view: () => <AngleTool /> },
  { id: "treppe", label: "Treppe", icon: Triangle, view: () => <StairTool /> },
  { id: "zuschnitt", label: "Zuschnitt", icon: Scissors, view: () => <CutTool /> },
  { id: "umrechnen", label: "Umrechnen", icon: Ruler, view: () => <ConvertTool /> },
  { id: "noten", label: "Noten", icon: GraduationCap, view: () => <GradeTool /> },
];

export function ToolsView() {
  const [tab, setTab] = useState(() => {
    try {
      const t = localStorage.getItem("nodra-calc-tab");
      return t && TOOLS.some((x) => x.id === t) ? t : "platte";
    } catch {
      return "platte";
    }
  });
  const pick = (id: string) => {
    setTab(id);
    try {
      localStorage.setItem("nodra-calc-tab", id);
    } catch {}
  };
  const cur = TOOLS.find((x) => x.id === tab) ?? TOOLS[0]!;
  return (
    <div className="scroll-thin h-full overflow-y-auto" data-testid="tools-view">
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-8 sm:py-8">
        <div className="mb-5 flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <Calculator size={20} />
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Rechner</h1>
            <p className="text-sm text-muted">Für Werkstatt und Schule. Eingaben bleiben gespeichert.</p>
          </div>
        </div>
        <div className="no-scrollbar -mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Rechner">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              data-tool={t.id}
              aria-selected={tab === t.id}
              onClick={() => pick(t.id)}
              className={chip + " shrink-0 !py-1.5" + (tab === t.id ? " !border-accent !bg-accent-soft !text-accent" : "")}
            >
              <t.icon size={13} /> {t.label}
            </button>
          ))}
        </div>
        <div key={cur.id} className="pop" role="tabpanel">
          {cur.view()}
        </div>
      </div>
    </div>
  );
}
