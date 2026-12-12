"use client";

import { Select } from "@/components/ui/Select";
import { useMemo, useState, type ReactNode } from "react";
import { RotateCcw, X } from "lucide-react";
import { useBack } from "@/lib/back";
import { useDraw } from "@/components/draw/store";
import { primPath } from "@/lib/draw/export";
import { fmtNum, parseNum, polar } from "@/lib/draw/geom";
import { FAST_DEFAULT, FAST_KINDS, fastLabel, matHatch, panelFrame, type Mat } from "@/lib/draw/material";
import { cutPrims, dowelCuts, entPrims, sheetXf, widths, type Prim } from "@/lib/draw/render";
import { centerMark } from "@/lib/draw/ops";
import { eid, GROUPS, LINE_TYPES, styleFor, type Ent, type FastKind, type LineType, type P, type Sheet, type Style } from "@/lib/draw/types";

// DIN-Übersicht: alles, was Nodra zeichnen kann, mit der echten Engine gezeichnet und mit den Werten des Blatts

const rect = (x: number, y: number, w: number, h: number): P[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const poly = (pts: P[]): Ent => ({ id: eid(), t: "poly", pts, closed: true, lt: "breit" });

function matSample(mat: Mat, w = 60, h = 19, sheet: Sheet): Ent[] {
  const loop = rect(0, 0, w, h);
  const f = panelFrame([loop]);
  return [poly(loop), { id: eid(), t: "hatch", loops: [loop], mat, seed: [w / 2, h / 2], ...matHatch(mat, f, 1, sheet.style.hatchSp) }];
}

function Preview({ ents, sheet, h = 64 }: { ents: Ent[]; sheet: Sheet; h?: number }) {
  const prims = useMemo(() => {
    const xf = sheetXf(sheet);
    const cuts = dowelCuts({ v: 1, sheet, ents, layers: undefined as never });
    return ents.flatMap((e) => (e.t === "hatch" ? cutPrims(entPrims(e, xf, sheet), cuts) : entPrims(e, xf, sheet)));
  }, [ents, sheet]);
  const box = useMemo(() => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of prims)
      for (let i = 0; i + 1 < p.pts.length; i += 2) {
        x0 = Math.min(x0, p.pts[i]!); x1 = Math.max(x1, p.pts[i]!);
        y0 = Math.min(y0, p.pts[i + 1]!); y1 = Math.max(y1, p.pts[i + 1]!);
      }
    if (!Number.isFinite(x0)) return "0 0 10 10";
    const pad = 2;
    return `${x0 - pad} ${y0 - pad} ${x1 - x0 + pad * 2} ${y1 - y0 + pad * 2}`;
  }, [prims]);
  return (
    <svg viewBox={box} className="block w-full rounded-md bg-white" style={{ height: h }} preserveAspectRatio="xMidYMid meet" aria-hidden>
      {prims.map((p: Prim, i) =>
        p.fill ? (
          <path key={i} d={primPath(p)} fill="#111" stroke="#111" strokeWidth={p.w} />
        ) : (
          <path key={i} d={primPath(p)} fill="none" stroke="#111" strokeWidth={Math.max(p.w, 0.13)} strokeLinecap="round" strokeLinejoin="round" />
        ),
      )}
    </svg>
  );
}

type Key = keyof Style;

function NumIn({ label, k, style, set, unit = "mm" }: { label: string; k: Key; style: Style; set: (p: Partial<Style>) => void; unit?: string }) {
  const v = style[k] as number;
  return (
    <label className="flex items-center justify-between gap-2 text-xs text-muted">
      <span className="min-w-0">{label}</span>
      <span className="flex shrink-0 items-center gap-1">
        <input
          key={v}
          aria-label={label}
          data-style={k}
          inputMode="decimal"
          defaultValue={fmtNum(v, 2)}
          className="h-8 w-16 rounded-md border border-line bg-surface px-1.5 text-right font-mono text-xs text-text outline-none focus:border-accent [@media(pointer:coarse)]:h-10"
          onBlur={(e) => {
            const n = parseNum(e.target.value);
            if (n !== null && n >= 0 && n !== v) set({ [k]: n } as Partial<Style>);
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          }}
        />
        <span className="w-5">{unit}</span>
      </span>
    </label>
  );
}

type Row = { name: string; norm: string; note?: string; ents: Ent[]; h?: number };
type Sec = { id: string; title: string; norm: string; keys: [Key, string, string?][]; rows: Row[] };

const DASH_NOTE: Partial<Record<LineType, string>> = {
  verdeckt: "Strich 12 d, Lücke 3 d",
  mittel: "Strich 24 d, Lücke 3 d, Punkt, Lücke 3 d",
  zweipunkt: "Strich 24 d, zwei Punkte",
  freihand: "schmal, freihändig",
  hilfs: "wird nicht gedruckt",
};

function sections(sh: Sheet): Sec[] {
  const W = widths(sh.group);
  const fmt = (x: number) => fmtNum(x, 2);
  const lines: Row[] = LINE_TYPES.map((l) => ({
    name: l.label,
    norm: "DIN EN ISO 128-20",
    note: `${l.hint} · ${l.id === "breit" ? fmt(W.breit) : l.id === "sehrbreit" ? fmt(W.sehrbreit) : l.id === "hilfs" ? "0,13" : fmt(W.schmal)} mm${DASH_NOTE[l.id] ? " · " + DASH_NOTE[l.id] : ""}`,
    ents: [{ id: eid(), t: "line", a: [0, 0], b: [80, 0], lt: l.id }],
    h: 28,
  }));
  const r40 = rect(0, 0, 40, 20);
  const circ: Ent = { id: eid(), t: "circle", c: [0, 0], r: 10, lt: "breit" };
  const arc: Ent = { id: eid(), t: "arc", c: [0, 0], r: 12, a0: 0, a1: Math.PI / 2, lt: "breit" };
  const dims: Row[] = [
    { name: "Längenmaß", norm: sh.norm === "din919" ? "DIN 919-1 / DIN 406" : "DIN 406", note: "Maßhilfslinie abgesetzt, Maßzahl über der Maßlinie", ents: [poly(r40), { id: eid(), t: "dim", k: "h", a: [0, 0], b: [40, 0], o: [20, -sh.style.dimFirst] }, { id: eid(), t: "dim", k: "v", a: [40, 0], b: [40, 20], o: [40 + sh.style.dimFirst, 10] }], h: 96 },
    { name: "Durchmesser", norm: "DIN 406-11", note: "Ø vorangestellt, Pfeile", ents: [circ, { id: eid(), t: "dim", k: "d", a: polar([0, 0], 10, Math.PI / 4), b: polar([0, 0], 10, Math.PI / 4), c: [0, 0], o: [18, 16] }], h: 80 },
    { name: "Radius", norm: "DIN 406-11", note: "R vorangestellt", ents: [arc, { id: eid(), t: "dim", k: "r", a: polar([0, 0], 12, Math.PI / 4), b: polar([0, 0], 12, Math.PI / 4), c: [0, 0], o: [4, 4] }], h: 80 },
    { name: "Winkel", norm: "DIN 406-11", ents: [{ id: eid(), t: "line", a: [0, 0], b: [40, 0], lt: "breit" }, { id: eid(), t: "line", a: [0, 0], b: [28, 28], lt: "breit" }, { id: eid(), t: "dim", k: "ang", a: [40, 0], b: [28, 28], c: [0, 0], o: [26, 11] }], h: 80 },
    { name: "Hinweislinie an Kante", norm: "DIN 919-1", note: "endet mit Pfeil an der Kante", ents: [poly(r40), { id: eid(), t: "leader", a: [40, 14], b: [52, 26], s: "gefast", end: "arrow" }], h: 72 },
    { name: "Hinweislinie in Fläche", norm: "DIN 919-1", note: "endet mit Punkt in der Fläche", ents: [poly(r40), { id: eid(), t: "leader", a: [20, 10], b: [52, 26], s: "Kiefer massiv", end: "dot" }], h: 72 },
  ];
  const text: Row[] = [
    { name: "Normschrift", norm: "DIN EN ISO 3098-1, Form B", note: "Strichbreite h/10, Zeichenabstand 0,2 h", ents: [{ id: eid(), t: "text", p: [0, 0], s: "Normschrift ABC abc 0123 ÄÖÜ Ø ±", h: sh.style.textDef, rot: 0, al: "l" }], h: 40 },
    { name: "Ansichtsname", norm: "DIN ISO 5456", ents: [{ id: eid(), t: "text", p: [0, 0], s: "Schnitt A–A", h: sh.style.viewH, rot: 0, al: "l" }], h: 40 },
  ];
  const pats: Row[] = [
    { name: "Vollholz quer (Hirnholz)", norm: "DIN 919-1", note: "Freihand, 45°", ents: matSample({ kind: "vollholz", code: "KI", faser: "quer" }, 40, 30, sh), h: 88 },
    { name: "Vollholz längs", norm: "DIN 919-1", note: "parallel zur Faser", ents: matSample({ kind: "vollholz", code: "EI", faser: "laengs" }, 80, 24, sh), h: 76 },
    { name: "Spanplatte", norm: "DIN 919-1", note: "quer zur Platte, Abstand ½ Dicke", ents: matSample({ kind: "platte", code: "P2", thick: 19 }, 80, 19, sh), h: 64 },
    { name: "Melamin beschichtet (MFB)", norm: "DIN 919-1", note: "Begleitlinien am Kurzzeichen", ents: matSample({ kind: "platte", code: "P2", thick: 19, coat: { t: "mfb", side: 3 } }, 80, 19, sh), h: 64 },
    { name: "Furnier beidseitig", norm: "DIN 919-1", note: `Linie ${fmt(sh.style.coatOff)} mm unter der Oberfläche, ${sh.style.coatLen > 0 ? fmt(sh.style.coatLen) + " mm ab der Kante" : "ganze Länge"}`, ents: matSample({ kind: "platte", code: "P2", thick: 19, coat: { t: "furnier", art: "EI", side: 3 } }, 90, 19, sh), h: 96 },
    { name: "Anleimer", norm: "DIN 919-1", note: "Vollholz im Umriss, Hirnholz-Schraffur", ents: matSample({ kind: "platte", code: "P2", thick: 19, edge: { t: "anleimer", art: "BU", d: 5, ends: 3 } }, 90, 19, sh), h: 96 },
    { name: "ABS-Kante", norm: "DIN 919-1", ents: matSample({ kind: "platte", code: "P2", thick: 19, edge: { t: "abs", d: 2, ends: 1 } }, 90, 19, sh), h: 96 },
    { name: "Tischlerplatte", norm: "DIN 919-1", note: "Mittellage als Pfeil (längs) oder Kreuz", ents: matSample({ kind: "platte", code: "ST", thick: 19, kern: "laengs" }, 80, 19, sh), h: 64 },
    { name: "Glas", norm: "vereinfacht", ents: matSample({ kind: "sonst", code: "ESG", thick: 8 }, 80, 8, sh), h: 56 },
    { name: "Metall, Kunststoff", norm: "DIN ISO 128-50", note: "gerade 45°", ents: matSample({ kind: "sonst", code: "Stahl", thick: 10 }, 60, 10, sh), h: 56 },
    { name: "Dämmstoff", norm: "vereinfacht", ents: matSample({ kind: "sonst", code: "Dämmstoff", thick: 40 }, 80, 30, sh), h: 72 },
  ];
  const fast: Row[] = FAST_KINDS.map(([k, l]) => {
    const f = { ...FAST_DEFAULT[k as FastKind], kind: k as FastKind } as Extract<Ent, { t: "fast" }>;
    const L = f.L ?? 30;
    const bohr = f.view === "bohrung";
    const ent: Ent = bohr ? { ...f, id: eid(), t: "fast", a: [0, 0], b: [0, 0], L } : { ...f, id: eid(), t: "fast", a: [0, 0], b: [0, -L], L };
    // Zusammenhang: zwei Bretter am Stoß bzw. Platte in der Draufsicht
    const t1 = Math.max(10, Math.round(L / 2));
    const ctx: Ent[] = bohr ? [poly(rect(-40, -25, 80, 50))] : [poly(rect(-30, -t1, 60, t1)), poly(rect(-30, -L - 12, 60, L + 12 - t1))];
    return { name: l, norm: fastLabel({ ...f, L }).match(/DIN [0-9]+( [AB]\b)?/)?.[0] ?? "Herstellerangabe", note: fastLabel({ ...f, L }), ents: [...ctx, ent], h: 110 };
  });
  const sym: Row[] = [
    { name: "Oberfläche, mit Abtrag", norm: "DIN EN ISO 1302", ents: [{ id: eid(), t: "line", a: [-15, 0], b: [15, 0], lt: "breit" }, { id: eid(), t: "surf", p: [0, 0], ang: Math.PI / 2, kind: "abtrag", s: "geschliffen" }], h: 64 },
    { name: "Oberfläche, ohne Abtrag", norm: "DIN EN ISO 1302", ents: [{ id: eid(), t: "line", a: [-15, 0], b: [15, 0], lt: "breit" }, { id: eid(), t: "surf", p: [0, 0], ang: Math.PI / 2, kind: "auftrag", s: "lackiert" }], h: 64 },
    { name: "Furnierrichtung", norm: "DIN 919-1", note: "Sichtseite Volllinie, Rückseite Strichlinie", ents: [poly(rect(0, 0, 60, 30)), { id: eid(), t: "grain", a: [10, 15], b: [50, 15], face: "oben" }], h: 72 },
    { name: "Positionsnummer", norm: "DIN ISO 6433", ents: [poly(r40), { id: eid(), t: "pos", a: [20, 10], b: [52, 26], n: 1 }], h: 72 },
    { name: "Schnittverlauf", norm: "DIN ISO 128-40", note: "breite Enden, Pfeile in Blickrichtung", ents: [poly(rect(0, 0, 60, 30)), { id: eid(), t: "sect", a: [-6, 15], b: [66, 15], lab: "A", side: 1 }], h: 80 },
    { name: "Mittellinienkreuz", norm: "DIN EN ISO 128-20", note: `${fmt(sh.style.cmarkOver)} mm über den Rand`, ents: [circ, ...centerMark(circ, 1, sh.style.cmarkOver)], h: 72 },
  ];
  return [
    { id: "linien", title: "Linien", norm: "DIN EN ISO 128-20, Liniengruppe " + fmt(sh.group), keys: [["dashScale", "Strichlängen ×", ""]], rows: lines },
    { id: "masse", title: "Bemaßung", norm: sh.norm === "din919" ? "DIN 919-1 (Holz)" : "DIN 406", keys: [["textH", "Maßzahl-Höhe"], ["termLen", "Maßbegrenzung, Größe"], ["dimGap", "Abstand Maßzahl"], ["extGap", "Maßhilfslinie abgesetzt"], ["extOver", "Maßhilfslinie Überstand"], ["dimFirst", "Erste Maßlinie"], ["dimNext", "Weitere Maßlinien"], ["noteH", "Hinweistext"], ["noteGap", "Abstand Hinweistext"]], rows: dims },
    { id: "schrift", title: "Schrift", norm: "DIN EN ISO 3098", keys: [["textDef", "Texthöhe"], ["viewH", "Ansichtsname"], ["tbH", "Schriftfeld Werte"], ["tbTitleH", "Schriftfeld Benennung"]], rows: text },
    { id: "werkstoffe", title: "Werkstoffe und Schraffur", norm: "DIN 919-1", keys: [["hatchSp", "Schraffurabstand"], ["matH", "Kurzzeichen"], ["coatLen", "Furnierlinie Länge (0 = ganz)"], ["coatOff", "Furnierlinie unter Oberfläche"], ["noteOff", "Abstand der Hinweise"]], rows: pats },
    { id: "verbinder", title: "Verbindungsmittel", norm: "DIN 919-1", keys: [["fastPre", "Vorlauf vor dem Werkstück"]], rows: fast },
    { id: "symbole", title: "Symbole", norm: "DIN EN ISO 1302, DIN ISO 6433", keys: [["posH", "Positionsnummer"], ["cmarkOver", "Mittellinien Überstand"]], rows: sym },
  ];
}

export function NormOverview({ onClose }: { onClose: () => void }) {
  const doc = useDraw((s) => s.doc);
  const commit = useDraw((s) => s.commit);
  const [tab, setTab] = useState("linien");
  useBack(true, () => {
    onClose();
    return true;
  });
  const sheet: Sheet = useMemo(() => ({ ...doc.sheet, scale: [1, 1], format: "frei", size: [600, 600], frame: false, titleBlock: false }), [doc.sheet]);
  const secs = useMemo(() => sections(sheet), [sheet]);
  const cur = secs.find((x) => x.id === tab) ?? secs[0]!;
  const st = doc.sheet.style;
  const set = (p: Partial<Style>) => commit({ ...doc, sheet: { ...doc.sheet, style: { ...st, ...p } } });
  const norm = styleFor(doc.sheet.norm, doc.sheet.group);
  const extra: Key[] = cur.id === "masse" ? ["term", "leadEnd", "edgeTerm"] : cur.id === "schrift" ? ["slant"] : [];
  const allKeys = [...cur.keys.map(([k]) => k), ...extra];
  const reset = () => set(Object.fromEntries(allKeys.map((k) => [k, norm[k]])) as Partial<Style>);
  const changed = allKeys.some((k) => st[k] !== norm[k]);
  const Group = (
    <label className="flex items-center justify-between gap-2 text-xs text-muted">
      Liniengruppe
      <Select aria-label="Liniengruppe" className="h-8 rounded-md border border-line bg-surface px-1 text-xs text-text [@media(pointer:coarse)]:h-10" value={doc.sheet.group} onChange={(e) => commit({ ...doc, sheet: { ...doc.sheet, group: Number(e.target.value) } })}>
        {GROUPS.map((g) => (
          <option key={g} value={g}>
            {fmtNum(g, 2)}
          </option>
        ))}
      </Select>
    </label>
  );
  const box = (children: ReactNode) => <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface2/50 p-3">{children}</div>;
  return (
    <div className="fixed inset-0 z-[95] flex items-stretch justify-center bg-black/40 sm:p-4" onPointerDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="DIN-Übersicht" data-testid="norm-overview" className="flex w-full max-w-5xl flex-col overflow-hidden bg-surface text-text shadow-[var(--shadow)] sm:rounded-xl">
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-3">
          <h2 className="flex-1 text-sm font-semibold">DIN-Übersicht</h2>
          <span className="hidden text-xs text-muted sm:inline">Werte gelten für dieses Blatt</span>
          <button type="button" aria-label="Schließen" onClick={onClose} className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-surface2 hover:text-text [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11">
            <X size={18} />
          </button>
        </div>
        <div role="tablist" className="scroll-thin flex shrink-0 gap-1 overflow-x-auto border-b border-line px-2 py-1.5">
          {secs.map((x) => (
            <button key={x.id} type="button" role="tab" data-norm-tab={x.id} aria-selected={tab === x.id} onClick={() => setTab(x.id)} className={"h-8 shrink-0 rounded-full px-3 text-[13px] font-medium [@media(pointer:coarse)]:h-10 " + (tab === x.id ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface2 hover:text-text")}>
              {x.title}
            </button>
          ))}
        </div>
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-3">
            <p className="mb-2 text-xs text-muted">{cur.norm}. Gezeichnet mit den Werten dieses Blatts im Maßstab 1:1.</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {cur.rows.map((r, i) => (
                <div key={i} data-norm-row={r.name} className="rounded-lg border border-line p-2">
                  <Preview ents={r.ents} sheet={sheet} h={r.h} />
                  <div className="mt-1.5 flex items-baseline justify-between gap-2">
                    <span className="text-sm font-medium">{r.name}</span>
                    <span className="shrink-0 text-[11px] text-accent">{r.norm}</span>
                  </div>
                  {r.note && <p className="text-xs text-muted">{r.note}</p>}
                </div>
              ))}
            </div>
          </div>
          <aside className="scroll-thin shrink-0 overflow-y-auto border-t border-line p-3 md:w-72 md:border-l md:border-t-0">
            {box(
              <>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Werte</p>
                {cur.id === "linien" && Group}
                {cur.keys.map(([k, l, u]) => (
                  <NumIn key={k} label={l} k={k} style={st} set={set} unit={u ?? "mm"} />
                ))}
                {cur.id === "masse" && (
                  <label className="flex items-center justify-between gap-2 text-xs text-muted">
                    Maßbegrenzung
                    <Select aria-label="Maßbegrenzung" className="h-8 rounded-md border border-line bg-surface px-1 text-xs text-text [@media(pointer:coarse)]:h-10" value={st.term} onChange={(e) => set({ term: e.target.value as Style["term"] })}>
                      <option value="slash">Schrägstrich</option>
                      <option value="arrow">Pfeil</option>
                      <option value="dot">Punkt</option>
                    </Select>
                  </label>
                )}
                {cur.id === "masse" && (
                  <>
                    <label className="flex items-center justify-between gap-2 text-xs text-muted">
                      Hinweistext
                      <Select aria-label="Hinweistext" data-style="leadEnd" className="h-8 rounded-md border border-line bg-surface px-1 text-xs text-text [@media(pointer:coarse)]:h-10" value={st.leadEnd} onChange={(e) => set({ leadEnd: e.target.value as Style["leadEnd"] })}>
                        <option value="mitte">mittig am Ende</option>
                        <option value="linie">auf Bezugslinie</option>
                      </Select>
                    </label>
                    <label className="flex items-center justify-between gap-2 text-xs text-muted">
                      Hinweislinie an Kante
                      <Select aria-label="Hinweislinie an Kante" data-style="edgeTerm" className="h-8 rounded-md border border-line bg-surface px-1 text-xs text-text [@media(pointer:coarse)]:h-10" value={st.edgeTerm} onChange={(e) => set({ edgeTerm: e.target.value as Style["edgeTerm"] })}>
                        <option value="none">ohne Zeichen</option>
                        <option value="arrow">mit Pfeil</option>
                      </Select>
                    </label>
                  </>
                )}
                {cur.id === "schrift" && (
                  <label className="flex items-center justify-between gap-2 text-xs text-muted">
                    Schrift kursiv (15°)
                    <input type="checkbox" className="h-4 w-4 accent-[var(--color-accent)]" checked={st.slant} onChange={(e) => set({ slant: e.target.checked })} />
                  </label>
                )}
                <button type="button" disabled={!changed} onClick={reset} className="mt-1 inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-line text-xs text-muted hover:text-text disabled:opacity-40 [@media(pointer:coarse)]:h-10">
                  <RotateCcw size={13} /> Auf Norm zurücksetzen
                </button>
              </>,
            )}
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Wo die Norm nicht öffentlich vorlag (DIN 919-1), folgt die Darstellung frei zugänglichen Lehrunterlagen. Größen und Abstände lassen sich hier anpassen, „Auf Norm zurücksetzen“ stellt die Standardwerte wieder her.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
