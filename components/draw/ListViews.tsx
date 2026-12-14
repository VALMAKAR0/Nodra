"use client";

import { useEffect, useState } from "react";
import { FileDown } from "lucide-react";
import { download } from "@/lib/draw/export";
import { fmtNum } from "@/lib/draw/geom";
import { cutRows, edgeRows, faserText, loadMatDb, matSums, matInfo, num, packPlates, saveMatDb, type Cut, type MatOverrides, type MatPlan } from "@/lib/draw/lists";
import { listPdf, type PdfSection } from "@/lib/export/listPdf";
import type { Book } from "@/lib/draw/types";

const chip = "inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-medium text-muted transition-colors hover:text-text disabled:opacity-40 [@media(pointer:coarse)]:h-10";
const field = "h-8 w-full rounded-md border border-line bg-surface px-2 text-right font-mono text-xs text-text outline-none focus:border-accent [@media(pointer:coarse)]:h-10";
const card = "rounded-xl border border-line p-3";
const Th = ({ children, r }: { children: string; r?: boolean }) => <th className={"px-1.5 pb-1 " + (r ? "text-right" : "text-left")}>{children}</th>;

/* ---------- gemeinsame Daten ---------- */

export type PlateOpts = { kerf: number; margin: number };
const POKEY = "nodra-plate-opts";
export const loadPlateOpts = (): PlateOpts => {
  try {
    return { kerf: 4, margin: 10, ...(JSON.parse(localStorage.getItem(POKEY) ?? "{}") as Partial<PlateOpts>) };
  } catch {
    return { kerf: 4, margin: 10 };
  }
};

export function useMatDb(): [MatOverrides, (label: string, patch: Partial<{ density: number; plate: [number, number]; price: number }> | null) => void] {
  const [db, setDb] = useState<MatOverrides>({});
  useEffect(() => setDb(loadMatDb()), []);
  const set = (label: string, patch: Partial<{ density: number; plate: [number, number]; price: number }> | null) => {
    const next = { ...db };
    if (patch === null) delete next[label];
    else next[label] = { ...next[label], ...patch };
    setDb(next);
    saveMatDb(next);
  };
  return [db, set];
}

export function usePlateOpts(): [PlateOpts, (p: Partial<PlateOpts>) => void] {
  const [o, setO] = useState<PlateOpts>({ kerf: 4, margin: 10 });
  useEffect(() => setO(loadPlateOpts()), []);
  return [
    o,
    (p) => {
      const n = { ...o, ...p };
      setO(n);
      try {
        localStorage.setItem(POKEY, JSON.stringify(n));
      } catch {}
    },
  ];
}

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Eine Platte mit ihren Teilen als SVG-Text (Beschriftung ist maskiert) */
export function plateSvg(plan: MatPlan, idx: number): { svg: string; w: number; h: number } {
  const [PL, PW] = plan.plate;
  const fs = PL / 70;
  const items = plan.plates[idx]!.items
    .map((i) => {
      const big = i.w > fs * 5 && i.h > fs * 3.2;
      const t1 = i.pos ? `<text x="${i.x + i.w / 2}" y="${i.y + i.h / 2 - (big ? fs * 0.3 : 0)}" font-size="${fs}" text-anchor="middle" dominant-baseline="middle" fill="#1a1a1f" font-family="sans-serif" font-weight="600">${esc(i.pos)}</text>` : "";
      const t2 = big ? `<text x="${i.x + i.w / 2}" y="${i.y + i.h / 2 + fs * 1.1}" font-size="${fs * 0.75}" text-anchor="middle" dominant-baseline="middle" fill="#55555f" font-family="sans-serif">${fmtNum(i.w, 0)} × ${fmtNum(i.h, 0)}</text>` : "";
      return `<rect x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" fill="#f1c27a" fill-opacity="0.55" stroke="#8a5a14" stroke-width="${fs / 8}"/>${t1}${t2}`;
    })
    .join("");
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PL} ${PW}"><rect width="${PL}" height="${PW}" fill="#fff" stroke="#333" stroke-width="${fs / 6}"/>${items}</svg>`, w: PL, h: PW };
}

/* ---------- Abschnitte (Anzeige und PDF) ---------- */

export type Ctx = { cuts: Cut[]; open: string[][]; rows: string[][]; db: MatOverrides; opts: PlateOpts };

export function plans(cuts: Cut[], db: MatOverrides, opts: PlateOpts): { plans: MatPlan[]; noPlate: string[] } {
  const mats = [...new Set(cuts.map((c) => c.mat))];
  const noPlate: string[] = [];
  const out: MatPlan[] = [];
  for (const m of mats) {
    const info = matInfo(m, db);
    if (!info.plate) {
      noPlate.push(m);
      continue;
    }
    out.push(packPlates(cuts, m, info.plate, opts));
  }
  return { plans: out, noPlate };
}

export function sections(ctx: Ctx, which: ("liste" | "zuschnitt" | "material" | "kanten" | "platten")[]): PdfSection[] {
  const { cuts, rows, db, opts } = ctx;
  const out: PdfSection[] = [];
  if (which.includes("liste"))
    out.push({
      title: "Stückliste",
      head: ["Pos.", "Menge", "Benennung", "Werkstoff", "Maße L × B × D"],
      rows: rows.filter((r) => r.slice(1).some((x) => x.trim())),
      right: [1],
    });
  if (which.includes("zuschnitt"))
    out.push({
      title: "Zuschnittliste",
      head: ["Pos.", "Menge", "Benennung", "Werkstoff", "Länge", "Breite", "Dicke", "Faser", "Kanten"],
      rows: cuts.map((c) => [c.pos, String(c.n), c.name, c.mat, num(c.l), num(c.b), num(c.d), faserText(c.faser), c.kante]),
      right: [1, 4, 5, 6],
    });
  if (which.includes("material")) {
    const sums = matSums(cuts, db);
    out.push({
      title: "Material, Gewicht und Kosten",
      note: "Gewicht aus Volumen und Dichte. Kosten anteilig nach Fläche, ohne Verschnitt; mit Verschnitt siehe Plattenaufteilung.",
      head: ["Werkstoff", "Teile", "Fläche m²", "Dichte kg/m³", "Gewicht kg", "Preis €", "Kosten €"],
      rows: sums.map((s) => [s.mat || "ohne Werkstoff", String(s.pieces), fmtNum(s.area, 2), s.info.density ? fmtNum(s.info.density, 0) : "–", s.info.density ? fmtNum(s.weight, 1) : "–", s.info.price ? fmtNum(s.info.price, 2) : "–", s.cost !== null ? fmtNum(s.cost, 2) : "–"]),
      right: [1, 2, 3, 4, 5, 6],
    });
  }
  if (which.includes("kanten")) {
    const e = edgeRows(cuts);
    out.push({
      title: "Kanten",
      note: "Nach den in der Zeichnung angegebenen Kanten. Eine Kante am Schnittende läuft über die Breite des Teils.",
      head: ["Kante", "Stück", "Länge m"],
      rows: e.perArt.map((a) => [a.art, String(a.stuecke), fmtNum(a.meter, 2)]),
      right: [1, 2],
    });
    if (e.rows.length)
      out.push({
        title: "Kanten je Teil",
        head: ["Pos.", "Benennung", "Kante", "Seiten", "Länge m"],
        rows: e.rows.map((r) => [r.pos, r.name, r.art, String(r.seiten), r.meter === null ? "–" : fmtNum(r.meter, 2)]),
        right: [3, 4],
      });
  }
  if (which.includes("platten")) {
    const { plans: ps, noPlate } = plans(cuts, db, opts);
    out.push({
      title: "Plattenaufteilung",
      note: `Sägeschnitt ${opts.kerf} mm, Rand ${opts.margin} mm. Faser längs liegt entlang der langen Plattenseite. Ein Vorschlag nach dem Streifenverfahren, kein Optimum.${noPlate.length ? ` Ohne Plattenformat: ${noPlate.join(", ")}.` : ""}`,
      head: ["Werkstoff", "Format mm", "Teile", "Platten", "Ausnutzung", "Kosten €"],
      rows: ps.map((p) => {
        const price = matInfo(p.mat, db).price;
        return [p.mat || "ohne Werkstoff", `${p.plate[0]} × ${p.plate[1]}`, String(p.pieces), String(p.plates.length), `${fmtNum(p.usage * 100, 0)} %`, price ? fmtNum(price * p.plates.length, 2) : "–"];
      }),
      right: [2, 3, 4, 5],
      svgs: ps.flatMap((p) => p.plates.map((_, i) => ({ ...plateSvg(p, i), caption: `${p.mat || "ohne Werkstoff"}, Platte ${i + 1} von ${p.plates.length}` }))),
    });
  }
  return out;
}

export async function savePdf(title: string, secs: PdfSection[], name: string) {
  await download(await listPdf(title, secs), name);
}

export function PdfButton({ title, secs, name, disabled }: { title: string; secs: () => PdfSection[]; name: string; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      data-testid="list-pdf"
      className={chip}
      disabled={disabled || busy}
      onClick={async () => {
        setBusy(true);
        try {
          await savePdf(title, secs(), name);
        } finally {
          setBusy(false);
        }
      }}
    >
      <FileDown size={14} /> {busy ? "PDF wird erstellt …" : "PDF"}
    </button>
  );
}

/* ---------- Ansichten ---------- */

export function MaterialView({ ctx, setDb, pdf }: { ctx: Ctx; setDb: ReturnType<typeof useMatDb>[1]; pdf: () => PdfSection[] }) {
  const sums = matSums(ctx.cuts, ctx.db);
  const numIn = (v: number | undefined) => (v === undefined || Number.isNaN(v) ? "" : String(v).replace(".", ","));
  const parse = (t: string) => {
    const n = Number(t.replace(",", "."));
    return t.trim() && Number.isFinite(n) && n >= 0 ? n : undefined;
  };
  return (
    <div data-testid="mat-view">
      <h3 className="mb-1 text-sm font-semibold">Material, Gewicht und Kosten</h3>
      <p className="mb-3 text-xs text-muted">Dichte und Plattenformat kennt Nodra für die üblichen Werkstoffe und lassen sich je Angabe überschreiben. Der Preis ist dein eigener: je Platte bei Plattenwerkstoffen, sonst je m³. Die Werte bleiben auf diesem Gerät.</p>
      {sums.length === 0 && <p className="rounded-lg border border-line px-3 py-4 text-sm text-muted">Noch keine Teile mit Maßen. In der Stückliste „Aus Zeichnung füllen“.</p>}
      <div className="space-y-3">
        {sums.map((s) => {
          const own = ctx.db[s.mat] ?? {};
          const plateBased = !!s.info.plate;
          return (
            <div key={s.mat} className={card} data-testid="mat-card">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-sm font-medium">{s.mat || "ohne Werkstoff"}</p>
                <p className="text-xs text-muted">{s.pieces} {s.pieces === 1 ? "Teil" : "Teile"} · {fmtNum(s.area, 2)} m²</p>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <label className="text-[11px] text-muted">
                  Dichte kg/m³
                  <input className={field} inputMode="decimal" aria-label={`Dichte ${s.mat}`} defaultValue={numIn(own.density ?? (s.info.density || undefined))} onBlur={(e) => setDb(s.mat, { density: parse(e.target.value) })} />
                </label>
                <label className="text-[11px] text-muted">
                  Platte Länge mm
                  <input className={field} inputMode="numeric" aria-label={`Plattenlänge ${s.mat}`} defaultValue={numIn(s.info.plate?.[0])} placeholder="–" onBlur={(e) => { const l = parse(e.target.value); if (l) setDb(s.mat, { plate: [l, s.info.plate?.[1] ?? l] }); }} />
                </label>
                <label className="text-[11px] text-muted">
                  Platte Breite mm
                  <input className={field} inputMode="numeric" aria-label={`Plattenbreite ${s.mat}`} defaultValue={numIn(s.info.plate?.[1])} placeholder="–" onBlur={(e) => { const b = parse(e.target.value); if (b) setDb(s.mat, { plate: [s.info.plate?.[0] ?? b, b] }); }} />
                </label>
                <label className="text-[11px] text-muted">
                  {plateBased ? "Preis € je Platte" : "Preis € je m³"}
                  <input className={field} inputMode="decimal" aria-label={`Preis ${s.mat}`} defaultValue={numIn(s.info.price)} placeholder="–" onBlur={(e) => setDb(s.mat, { price: parse(e.target.value) })} />
                </label>
              </div>
              <p className="mt-2 flex flex-wrap gap-x-4 text-xs text-muted">
                <span>Volumen {fmtNum(s.volume, 3)} m³</span>
                <span data-testid="mat-weight">Gewicht {s.info.density ? `${fmtNum(s.weight, 1)} kg` : "unbekannt (Dichte eintragen)"}</span>
                <span>Kosten {s.cost !== null ? `${fmtNum(s.cost, 2)} € (anteilig)` : "–"}</span>
              </p>
            </div>
          );
        })}
      </div>
      {sums.length > 0 && (
        <p className="mt-3 text-xs text-muted" data-testid="mat-total">
          Gesamtgewicht {fmtNum(sums.reduce((a, s) => a + s.weight, 0), 1)} kg
          {sums.some((s) => s.cost !== null) && <> · Material anteilig {fmtNum(sums.reduce((a, s) => a + (s.cost ?? 0), 0), 2)} €</>}
        </p>
      )}
      <div className="mt-3"><PdfButton title="Material" secs={pdf} name="material.pdf" disabled={!sums.length} /></div>
    </div>
  );
}

export function EdgesView({ ctx, pdf }: { ctx: Ctx; pdf: () => PdfSection[] }) {
  const e = edgeRows(ctx.cuts);
  const csv = () => {
    const q = (x: string) => (/[;"\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x);
    const lines = [["Pos.", "Benennung", "Kante", "Seiten", "Länge m"], ...e.rows.map((r) => [r.pos, r.name, r.art, String(r.seiten), r.meter === null ? "–" : fmtNum(r.meter, 2)])].map((r) => r.map(q).join(";"));
    void download(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }), "kanten.csv");
  };
  return (
    <div data-testid="edge-view">
      <h3 className="mb-1 text-sm font-semibold">Kantenliste</h3>
      <p className="mb-3 text-xs text-muted">Nach den Kanten, die in der Zeichnung am Werkstoff angegeben sind. Eine Kante am Schnittende läuft über die Breite des Teils, „beide Enden“ zählt doppelt. Ohne Breite in der Stückliste lässt sich die Länge nicht angeben.</p>
      {e.rows.length === 0 ? (
        <p className="rounded-lg border border-line px-3 py-4 text-sm text-muted">Noch keine Kanten. Beim Werkstoff unter „Kante“ Anleimer, ABS oder Ähnliches wählen und die Stückliste füllen.</p>
      ) : (
        <>
          <div className={card}>
            <p className="mb-1 text-xs font-medium">Gesamt je Kantenart</p>
            {e.perArt.map((a) => (
              <p key={a.art} className="flex justify-between gap-3 text-sm" data-testid="edge-art">
                <span>{a.art}</span>
                <span className="font-mono text-xs">{a.stuecke} Stück · {fmtNum(a.meter, 2)} m</span>
              </p>
            ))}
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[420px] border-collapse text-sm">
              <thead><tr className="text-xs font-medium text-muted"><Th>Pos.</Th><Th>Benennung</Th><Th>Kante</Th><Th r>Seiten</Th><Th r>Länge m</Th></tr></thead>
              <tbody>
                {e.rows.map((r, i) => (
                  <tr key={i} className="border-t border-line">
                    <td className="px-1.5 py-1.5 font-mono text-xs">{r.pos}</td>
                    <td className="px-1.5 py-1.5">{r.name}</td>
                    <td className="px-1.5 py-1.5 text-xs">{r.art}</td>
                    <td className="px-1.5 py-1.5 text-right">{r.seiten}</td>
                    <td className="px-1.5 py-1.5 text-right font-mono text-xs">{r.meter === null ? "–" : fmtNum(r.meter, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {e.unknown > 0 && <p className="mt-2 text-xs text-muted">{e.unknown} {e.unknown === 1 ? "Teil hat" : "Teile haben"} keine Breite, die Länge fehlt.</p>}
        </>
      )}
      <div className="mt-3 flex gap-2">
        <button type="button" data-testid="edge-csv" className={chip} onClick={csv} disabled={!e.rows.length}>CSV</button>
        <PdfButton title="Kanten" secs={pdf} name="kanten.pdf" disabled={!e.rows.length} />
      </div>
    </div>
  );
}

export function PlatesView({ ctx, setOpts, pdf }: { ctx: Ctx; setOpts: (p: Partial<PlateOpts>) => void; pdf: () => PdfSection[] }) {
  const { plans: ps, noPlate } = plans(ctx.cuts, ctx.db, ctx.opts);
  const k = (t: string, fb: number) => {
    const n = Number(t.replace(",", "."));
    return Number.isFinite(n) && n >= 0 ? n : fb;
  };
  return (
    <div data-testid="plates-view">
      <h3 className="mb-1 text-sm font-semibold">Plattenaufteilung</h3>
      <p className="mb-3 text-xs text-muted">Ein Vorschlag, wie die Teile auf die Platten kommen (Streifenverfahren, kein Optimum). Faser längs liegt entlang der langen Plattenseite, Teile ohne Faser dürfen gedreht werden. Das Plattenformat steht unter „Material“.</p>
      <div className="mb-3 grid grid-cols-2 gap-2">
        <label className="text-[11px] text-muted">
          Sägeschnitt mm
          <input className={field} inputMode="decimal" aria-label="Sägeschnitt" defaultValue={String(ctx.opts.kerf)} onBlur={(e) => setOpts({ kerf: k(e.target.value, 4) })} />
        </label>
        <label className="text-[11px] text-muted">
          Rand (Besäumen) mm
          <input className={field} inputMode="decimal" aria-label="Rand" defaultValue={String(ctx.opts.margin)} onBlur={(e) => setOpts({ margin: k(e.target.value, 10) })} />
        </label>
      </div>
      {ps.length === 0 && <p className="rounded-lg border border-line px-3 py-4 text-sm text-muted">Noch keine Teile mit Länge und Breite.</p>}
      <div className="space-y-4">
        {ps.map((p) => {
          const price = matInfo(p.mat, ctx.db).price;
          return (
            <div key={p.mat} className={card} data-testid="plan-card">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p className="text-sm font-medium">{p.mat || "ohne Werkstoff"}</p>
                <p className="text-xs text-muted">{p.plate[0]} × {p.plate[1]} mm</p>
              </div>
              <p className="mt-1 text-sm" data-testid="plan-sum">
                <b>{p.plates.length}</b> {p.plates.length === 1 ? "Platte" : "Platten"}, Ausnutzung {fmtNum(p.usage * 100, 0)} %{price ? ` · ${fmtNum(price * p.plates.length, 2)} € mit Verschnitt` : ""}
              </p>
              {p.misfits.length > 0 && <p className="mt-1 text-xs text-danger">{p.misfits.map((m) => `Pos. ${m.pos || "?"}`).join(", ")}: nicht platzierbar (größer als die Platte oder ohne Breite).</p>}
              <div className="mt-2 grid gap-3 md:grid-cols-1">
                {p.plates.map((_, i) => (
                  <figure key={i}>
                    <figcaption className="mb-1 text-[11px] text-muted">Platte {i + 1} von {p.plates.length}</figcaption>
                    <div data-testid="plate-svg" className="overflow-hidden rounded-md border border-line [&>svg]:block [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: plateSvg(p, i).svg }} />
                  </figure>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {noPlate.length > 0 && <p className="mt-3 text-xs text-muted">Kein Plattenformat bekannt für: {noPlate.map((m) => m || "ohne Werkstoff").join(", ")}. Unter „Material“ eintragen.</p>}
      <div className="mt-3"><PdfButton title="Plattenaufteilung" secs={pdf} name="plattenaufteilung.pdf" disabled={!ps.length} /></div>
    </div>
  );
}

export function useCtx(rows: string[][], book: Book): Ctx & { setDb: ReturnType<typeof useMatDb>[1]; setOpts: (p: Partial<PlateOpts>) => void } {
  const [db, setDb] = useMatDb();
  const [opts, setOpts] = usePlateOpts();
  const { cuts, open } = cutRows(rows, book);
  return { cuts, open, rows, db, opts, setDb, setOpts };
}
