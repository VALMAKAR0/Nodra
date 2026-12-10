import { cachedPrims, clusterAt } from "./ops";
import { dimText, drawArea, insideLabel, labelSlots, leaderBox, sheetXf } from "./render";
import { textWidth } from "./text";
import { inLoops } from "./geom";
import { dowelThick, isUmriss } from "./material";
import { layerOf, type DrawingDoc, type Ent, type P } from "./types";

// Hinweise automatisch frei legen: Hinweislinie und Text möglichst ohne Kreuzung mit Kanten, Schraffur und anderen Hinweisen
type Seg = [number, number, number, number];

const cross = (a: Seg, b: Seg) => {
  const d1 = (a[2] - a[0]) * (b[1] - a[1]) - (a[3] - a[1]) * (b[0] - a[0]);
  const d2 = (a[2] - a[0]) * (b[3] - a[1]) - (a[3] - a[1]) * (b[2] - a[0]);
  const d3 = (b[2] - b[0]) * (a[1] - b[1]) - (b[3] - b[1]) * (a[0] - b[0]);
  const d4 = (b[2] - b[0]) * (a[3] - b[1]) - (b[3] - b[1]) * (a[2] - b[0]);
  return d1 * d2 < 0 && d3 * d4 < 0;
};

function segInRect(s: Seg, r: [number, number, number, number]) {
  const inside = (x: number, y: number) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];
  if (inside(s[0], s[1]) || inside(s[2], s[3])) return true;
  if (Math.max(s[0], s[2]) < r[0] || Math.min(s[0], s[2]) > r[2] || Math.max(s[1], s[3]) < r[1] || Math.min(s[1], s[3]) > r[3]) return false;
  const e: Seg[] = [
    [r[0], r[1], r[2], r[1]],
    [r[2], r[1], r[2], r[3]],
    [r[2], r[3], r[0], r[3]],
    [r[0], r[3], r[0], r[1]],
  ];
  return e.some((x) => cross(s, x));
}

/** Hindernisse aller anderen Objekte in Blatt-mm (y nach oben) */
function obstacles(doc: DrawingDoc, skip: Set<string>): { segs: Seg[]; box: [number, number, number, number] }[] {
  const xf = sheetXf(doc.sheet);
  const out: { segs: Seg[]; box: [number, number, number, number] }[] = [];
  for (const e of doc.ents) {
    if (skip.has(e.id) || !doc.layers[layerOf(e)].visible) continue;
    for (const p of cachedPrims(e, xf, doc)) {
      const a = p.pts;
      const br = new Set(p.breaks ?? []);
      const segs: Seg[] = [];
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i + 3 < a.length; i += 2) {
        if (br.has(i / 2 + 1)) continue;
        const s: Seg = [a[i]!, xf.H - a[i + 1]!, a[i + 2]!, xf.H - a[i + 3]!];
        segs.push(s);
        x0 = Math.min(x0, s[0], s[2]); x1 = Math.max(x1, s[0], s[2]);
        y0 = Math.min(y0, s[1], s[3]); y1 = Math.max(y1, s[1], s[3]);
      }
      if (segs.length) out.push({ segs, box: [x0, y0, x1, y1] });
    }
  }
  return out;
}

function segDist(x: number, y: number, s: Seg) {
  const dx = s[2] - s[0], dy = s[3] - s[1];
  const L2 = dx * dx + dy * dy;
  const t = L2 < 1e-12 ? 0 : Math.max(0, Math.min(1, ((x - s[0]) * dx + (y - s[1]) * dy) / L2));
  return Math.hypot(x - s[0] - dx * t, y - s[1] - dy * t);
}

const hitBox = (b: [number, number, number, number], r: [number, number, number, number]) => b[0] <= r[2] && b[2] >= r[0] && b[1] <= r[3] && b[3] >= r[1];

/** Neue Lage der Hinweise eines Objekts (Werkstoff-Schraffur oder Verbinder) */
export function autoPlace(doc: DrawingDoc, e: Ent, taken: [number, number, number, number][] = []): Ent {
  const slots = labelSlots(e, doc.sheet);
  if (!slots.length && !(e.t === "hatch" && e.mat)) return e;
  const xf = sheetXf(doc.sheet);
  const obs = obstacles(doc, new Set([e.id]));
  // eigener Verbinder (Umriss, Achse) zählt als Hindernis, sein Hinweis nicht
  if (e.t === "fast" && e.view !== "bohrung") {
    const A: P = [xf.ox + e.a[0] * xf.s, xf.oy + e.a[1] * xf.s];
    const B: P = [xf.ox + e.b[0] * xf.s, xf.oy + e.b[1] * xf.s];
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    if (L > 0.05) {
      const u: P = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
      const n: P = [-u[1], u[0]];
      const r = isUmriss(e) ? (dowelThick(e) / 2) * xf.s : 0.3;
      const ext = (isUmriss(e) ? Math.max(0, e.luft ?? 1) * xf.s : 0) + doc.sheet.style.fastPre;
      const p0: P = [A[0] - u[0] * ext, A[1] - u[1] * ext];
      const p1: P = [B[0] + u[0] * ext, B[1] + u[1] * ext];
      const c = (p: P, k: number): P => [p[0] + n[0] * r * k, p[1] + n[1] * r * k];
      const segs: Seg[] = [
        [p0[0], p0[1], p1[0], p1[1]],
        [...c(p0, 1), ...c(p1, 1)] as Seg,
        [...c(p0, -1), ...c(p1, -1)] as Seg,
      ];
      const xs = segs.flatMap((q) => [q[0], q[2]]);
      const ys = segs.flatMap((q) => [q[1], q[3]]);
      obs.push({ segs, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] });
    }
  }
  const area = drawArea(doc.sheet);
  const own = e.t === "hatch" ? e.loops.map((l) => l.map((p) => [xf.ox + p[0] * xf.s, xf.oy + p[1] * xf.s] as P)) : null;
  const result: Record<string, P> = {};
  const placed = taken.slice();
  for (const sl of slots) {
    let best: { B: P; dir: number; cost: number } | null = null;
    for (const d of [8, 12, 17, 24, 32, 42]) {
      for (let k = 0; k < 16; k++) {
        const ang = (k / 16) * Math.PI * 2;
        const B: P = [sl.A[0] + Math.cos(ang) * d, sl.A[1] + Math.sin(ang) * d];
        const dir = Math.cos(ang) >= -0.15 ? 1 : -1;
        const box = leaderBox(doc.sheet, B, sl.text, dir, sl.th);
        const rb: [number, number, number, number] = [box[0] - 1, box[1] - 1, box[2] + 1, box[3] + 1];
        let cost = d * 0.2 + (dir < 0 ? 0.5 : 0);
        if (rb[0] < area.x0 || rb[2] > area.x1 || rb[1] < area.y0 || rb[3] > area.y1) cost += 500;
        const lead: Seg = [sl.A[0], sl.A[1], B[0], B[1]];
        const lb: [number, number, number, number] = [Math.min(lead[0], lead[2]), Math.min(lead[1], lead[3]), Math.max(lead[0], lead[2]), Math.max(lead[1], lead[3])];
        for (const o of obs) {
          const inLead = hitBox(o.box, lb);
          const inBox = hitBox(o.box, rb);
          if (!inLead && !inBox) continue;
          for (const s of o.segs) {
            if (inLead) {
              if (cross(lead, s)) cost += 4;
              // Hinweislinie darf nicht auf einer Kante entlanglaufen
              for (let q = 0.25; q < 1; q += 0.25) if (segDist(lead[0] + (lead[2] - lead[0]) * q, lead[1] + (lead[3] - lead[1]) * q, s) < 0.4) cost += 6;
            }
            if (inBox && segInRect(s, rb)) cost += 12;
          }
        }
        for (const t of placed) if (hitBox(t, rb)) cost += 60;
        if (own) {
          const c: P = [(rb[0] + rb[2]) / 2, (rb[1] + rb[3]) / 2];
          for (const q of [c, [rb[0], rb[1]], [rb[2], rb[1]], [rb[0], rb[3]], [rb[2], rb[3]]] as P[]) if (inLoops(q, own)) cost += 40;
        }
        if (!best || cost < best.cost) best = { B, dir, cost };
      }
    }
    if (!best) continue;
    result[sl.key] = [(best.B[0] - xf.ox) / xf.s, (best.B[1] - xf.oy) / xf.s];
    placed.push(leaderBox(doc.sheet, best.B, sl.text, best.dir, sl.th));
  }
  // Kurzzeichen in der Fläche: freie Stelle entlang der Platte suchen (z. B. neben einem Dübel)
  if (e.t === "hatch" && e.mat && !slots.some((x) => x.key === "main")) {
    const ins = insideSpot(doc, e, obs);
    if (ins) result.main = ins;
  }
  if (e.t === "fast") return result.lp ? { ...e, lp: result.lp } : e;
  if (e.t === "hatch" && e.mat) return { ...e, mat: { ...e.mat, lp: { ...(e.mat.lp ?? {}), ...result } } };
  return e;
}

function insideSpot(doc: DrawingDoc, e: Extract<Ent, { t: "hatch" }>, obs: { segs: Seg[]; box: [number, number, number, number] }[]): P | null {
  const info = insideLabel(e, doc.sheet);
  if (!info) return null;
  const xf = sheetXf(doc.sheet);
  const score = (c: P) => {
    const hw = info.w / 2 + 1.8;
    const hh = info.th / 2 + 0.9;
    // gedrehtes Rechteck als Hülle prüfen
    const corners: P[] = [
      [c[0] + info.u[0] * hw + info.v[0] * hh, c[1] + info.u[1] * hw + info.v[1] * hh],
      [c[0] - info.u[0] * hw + info.v[0] * hh, c[1] - info.u[1] * hw + info.v[1] * hh],
      [c[0] - info.u[0] * hw - info.v[0] * hh, c[1] - info.u[1] * hw - info.v[1] * hh],
      [c[0] + info.u[0] * hw - info.v[0] * hh, c[1] + info.u[1] * hw - info.v[1] * hh],
    ];
    const rb: [number, number, number, number] = [Math.min(...corners.map((q) => q[0])), Math.min(...corners.map((q) => q[1])), Math.max(...corners.map((q) => q[0])), Math.max(...corners.map((q) => q[1]))];
    let n = 0;
    const edges: Seg[] = corners.map((q, i) => [q[0], q[1], corners[(i + 1) % 4]![0], corners[(i + 1) % 4]![1]]);
    for (const o of obs) {
      if (!hitBox(o.box, rb)) continue;
      for (const s of o.segs) {
        const inside = (x: number, y: number) => {
          const dx = x - c[0], dy = y - c[1];
          return Math.abs(dx * info.u[0] + dy * info.u[1]) <= hw && Math.abs(dx * info.v[0] + dy * info.v[1]) <= hh;
        };
        if (inside(s[0], s[1]) || inside(s[2], s[3]) || edges.some((g) => cross(g, s))) n++;
      }
    }
    return n;
  };
  const base = score(info.c);
  if (base === 0) return null;
  let best: { c: P; n: number; d: number } | null = null;
  for (let k = -8; k <= 8; k++) {
    const t = (k / 8) * Math.max(0, info.room / 2);
    const c: P = [info.c[0] + info.u[0] * t, info.c[1] + info.u[1] * t];
    const n = score(c);
    if (!best || n < best.n || (n === best.n && Math.abs(t) < best.d)) best = { c, n, d: Math.abs(t) };
  }
  if (!best || best.n >= base) return null;
  return [(best.c[0] - xf.ox) / xf.s, (best.c[1] - xf.oy) / xf.s];
}

/** Alle Hinweise einer Zeichnung nacheinander neu legen */
export function autoPlaceAll(doc: DrawingDoc): Ent[] {
  let cur = doc;
  const out: Ent[] = [];
  for (const e of doc.ents) {
    if (!labelSlots(e, doc.sheet).length && !(e.t === "hatch" && e.mat)) continue;
    const base = e.t === "hatch" && e.mat ? { ...e, mat: { ...e.mat, lp: undefined } } : e.t === "fast" ? { ...e, lp: undefined } : e;
    const n = autoPlace(cur, base);
    out.push(n);
    cur = { ...cur, ents: cur.ents.map((x) => (x.id === n.id ? n : x)) };
  }
  return out;
}

// Maße ordnen (DIN 406-11): Maßlinien außerhalb der Ansicht, erste im Abstand dimFirst, jede weitere dimNext weiter außen.
// Kürzere Maße innen, Maßketten (gleiche Lage, keine Überlappung) bleiben in einer Reihe.
type LinDim = Extract<Ent, { t: "dim" }> & { k: "h" | "v" };

export function arrangeDims(doc: DrawingDoc, only?: Set<string>): Ent[] {
  const s = doc.sheet.scale[0] / doc.sheet.scale[1];
  const st = doc.sheet.style;
  const dims = doc.ents.filter((e): e is LinDim => e.t === "dim" && (e.k === "h" || e.k === "v"));
  type Item = { e: LinDim; ax: 0 | 1; side: 1 | -1; edge: number; lo: number; hi: number; view: string; off: number };
  const items: Item[] = [];
  const viewCache = new Map<string, { key: string; box: [number, number, number, number] } | null>();
  const viewOf = (p: P) => {
    const k = `${p[0].toFixed(3)},${p[1].toFixed(3)}`;
    if (!viewCache.has(k)) {
      const ids = clusterAt(doc, p, s);
      if (!ids.size) viewCache.set(k, null);
      else {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const e of doc.ents) {
          if (!ids.has(e.id)) continue;
          const pts: P[] = e.t === "line" ? [e.a, e.b] : e.t === "poly" ? e.pts : e.t === "circle" || e.t === "arc" ? [[e.c[0] - e.r, e.c[1] - e.r], [e.c[0] + e.r, e.c[1] + e.r]] : [];
          for (const [x, y] of pts) {
            x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
          }
        }
        viewCache.set(k, { key: [...ids].sort()[0]!, box: [x0, y0, x1, y1] });
      }
    }
    return viewCache.get(k)!;
  };
  for (const e of dims) {
    const ax = e.k === "h" ? 1 : 0; // Achse, auf der die Maßlinie verschoben wird
    const al = ax === 1 ? 0 : 1;
    const v = viewOf(e.a) ?? viewOf(e.b);
    const box = v?.box ?? [Math.min(e.a[0], e.b[0]), Math.min(e.a[1], e.b[1]), Math.max(e.a[0], e.b[0]), Math.max(e.a[1], e.b[1])];
    const lo = ax === 1 ? box[1] : box[0];
    const hi = ax === 1 ? box[3] : box[2];
    const o = e.o[ax];
    // Maße, die bewusst in der Ansicht stehen, bleiben
    if (o > lo + 1e-6 && o < hi - 1e-6) continue;
    const side = o >= hi - 1e-6 ? 1 : -1;
    items.push({ e, ax, side, edge: side > 0 ? hi : lo, lo: Math.min(e.a[al], e.b[al]), hi: Math.max(e.a[al], e.b[al]), view: v?.key ?? e.id, off: Math.abs(o - (side > 0 ? hi : lo)) });
  }
  const groups = new Map<string, Item[]>();
  for (const it of items) {
    const k = `${it.view}|${it.e.k}|${it.side}`;
    groups.set(k, [...(groups.get(k) ?? []), it]);
  }
  const out: Ent[] = [];
  const first = st.dimFirst / s;
  const next = st.dimNext / s;
  for (const g of groups.values()) {
    if (only && !g.some((it) => only.has(it.e.id))) continue;
    // Ketten: gleiche Lage, Abschnitte berühren sich höchstens
    const chains: { its: Item[]; lo: number; hi: number; len: number }[] = [];
    const byOff = [...g].sort((a, b) => a.off - b.off);
    for (const it of byOff) {
      const c = chains.find((c) => Math.abs(c.its[0]!.off - it.off) < 0.5 / s && c.its.every((x) => it.hi <= x.lo + 1e-6 || it.lo >= x.hi - 1e-6));
      if (c) {
        c.its.push(it);
        c.lo = Math.min(c.lo, it.lo);
        c.hi = Math.max(c.hi, it.hi);
      } else chains.push({ its: [it], lo: it.lo, hi: it.hi, len: 0 });
    }
    for (const c of chains) c.len = c.hi - c.lo;
    // bei Gleichstand: vorhandene vor neuen (only), Ketten vor Einzelmaßen, dann wie bisher von innen nach außen
    const fresh = (c: (typeof chains)[number]) => (only && c.its.every((it) => only.has(it.e.id)) ? 1 : 0);
    chains.sort((a, b) => (Math.abs(a.len - b.len) > 1e-6 ? a.len - b.len : 0) || b.its.length - a.its.length || fresh(a) - fresh(b) || a.its[0]!.off - b.its[0]!.off);
    // Platz für außen stehende Maßzahlen kurzer Maße
    const reach = (c: (typeof chains)[number]) => {
      let lo = c.lo, hi = c.hi;
      for (const it of c.its) {
        const th = it.e.h ?? st.textH;
        const need = (textWidth(dimText(it.e, st.dec), th) + (st.term === "slash" ? 2 : 2 * st.termLen + 2)) / s;
        if (it.hi - it.lo < need) hi = Math.max(hi, it.hi + (st.termLen + 4) / s + textWidth(dimText(it.e, st.dec), th) / s);
      }
      return [lo - 0.5 / s, hi + 0.5 / s] as const;
    };
    const rows: (readonly [number, number])[][] = [];
    for (const c of chains) {
      const r = reach(c);
      let i = rows.findIndex((row) => row.every(([a, b]) => r[1] <= a || r[0] >= b));
      if (i < 0) {
        rows.push([]);
        i = rows.length - 1;
      }
      rows[i]!.push(r);
      for (const it of c.its) {
        const target = it.edge + it.side * (first + i * next);
        if (Math.abs(it.e.o[it.ax] - target) < 1e-6) continue;
        const o: P = [...it.e.o];
        o[it.ax] = target;
        out.push({ ...it.e, o });
      }
    }
  }
  return out;
}

/** Gleiche Längenmaße (gleiche Art, gleiche Endpunkte) mehrfach vorhanden */
export function duplicateDims(doc: DrawingDoc): string[] {
  const seen = new Map<string, string>();
  const dup: string[] = [];
  const k = (p: P) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`;
  for (const e of doc.ents) {
    if (e.t !== "dim" || (e.k !== "h" && e.k !== "v" && e.k !== "al")) continue;
    const key = [e.k, ...[k(e.a), k(e.b)].sort(), e.txt ?? ""].join("|");
    if (seen.has(key)) dup.push(e.id);
    else seen.set(key, e.id);
  }
  return dup;
}
