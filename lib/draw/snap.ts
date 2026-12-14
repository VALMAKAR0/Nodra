import { add, angOf, curves, dist, dot, entBox, intersect, mul, nearestOnCurve, norm, onArc, polar, sub, type Curve } from "./geom";
import { isGeo, layerOf, type DrawingDoc, type Ent, type P } from "./types";

export type SnapKind = "end" | "mid" | "cen" | "int" | "quad" | "perp" | "tan" | "near" | "grid" | "track" | "ortho" | "polar" | "free";

export type SnapSettings = {
  end: boolean;
  mid: boolean;
  cen: boolean;
  int: boolean;
  quad: boolean;
  perp: boolean;
  tan: boolean;
  near: boolean;
  grid: boolean;
  ortho: boolean;
  polar: boolean;
  track: boolean;
  on: boolean;
  radius: "s" | "m" | "l";
  polarStep: number;
  /** Stand der Standardwerte */
  v?: number;
};

export const defaultSnap = (): SnapSettings => ({
  end: true,
  mid: true,
  cen: true,
  int: true,
  quad: true,
  perp: true,
  tan: true,
  near: true,
  grid: false,
  ortho: false,
  polar: true,
  track: true,
  on: true,
  radius: "m",
  polarStep: 15,
  v: 2,
});

export type Hint = { a: P; b: P; label: string };
export type SnapResult = { p: P; kind: SnapKind; guides: [P, P][]; hints?: Hint[]; label?: string };

const PRIO: Record<SnapKind, number> = { end: 0, int: 0, cen: 1, mid: 1, quad: 1, perp: 2, tan: 2, near: 4, track: 5, ortho: 5, polar: 5, grid: 6, free: 9 };

const XL = 1e5;

function entCurves(e: Ent): Curve[] {
  if (isGeo(e)) return curves(e);
  if (e.t === "xline") {
    const d: P = [Math.cos(e.ang), Math.sin(e.ang)];
    return [{ k: "s", a: add(e.p, mul(d, -XL)), b: add(e.p, mul(d, XL)) }];
  }
  return [];
}

export function snapPoints(doc: DrawingDoc, exclude?: Set<string>): P[] {
  const out: P[] = [];
  for (const e of doc.ents) {
    if (exclude?.has(e.id) || !doc.layers[layerOf(e)].visible || !isGeo(e)) continue;
    if (e.t === "line") out.push(e.a, e.b);
    else if (e.t === "poly") out.push(...e.pts);
    else if (e.t === "circle") out.push(e.c);
    else out.push(e.c, polar(e.c, e.r, e.a0), polar(e.c, e.r, e.a1));
  }
  return out;
}

export function snap(doc: DrawingDoc, raw: P, tol: number, st: SnapSettings, opts: { from?: P | null; grid: number; exclude?: Set<string>; noObj?: boolean; dir?: boolean; acq?: P[]; alignTol?: number }): SnapResult {
  if (!st.on) return { p: raw, kind: "free", guides: [] };
  type Cand = { p: P; kind: SnapKind; d: number };
  const cands: Cand[] = [];
  const near: { e: Ent; c: Curve; d: number }[] = [];
  const consider = (p: P, kind: SnapKind) => {
    const d = dist(p, raw);
    if (d <= tol) cands.push({ p, kind, d });
  };
  if (!opts.noObj) {
    for (const e of doc.ents) {
      if (opts.exclude?.has(e.id) || !doc.layers[layerOf(e)].visible) continue;
      if (!isGeo(e) && e.t !== "xline") continue;
      if (isGeo(e)) {
        const b = entBox(e);
        const pad = tol * 1.5;
        if (raw[0] < b[0] - pad || raw[0] > b[2] + pad || raw[1] < b[1] - pad || raw[1] > b[3] + pad) {
          if (!(e.t === "circle" || e.t === "arc")) continue;
          if (dist(raw, e.c) > e.r + pad) continue;
        }
      }
      for (const c of entCurves(e)) {
        const n = nearestOnCurve(c, raw);
        if (n.d <= tol * 2) near.push({ e, c, d: n.d });
      }
      if (e.t === "line") {
        if (st.end) {
          consider(e.a, "end");
          consider(e.b, "end");
        }
        if (st.mid) consider([(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2], "mid");
      } else if (e.t === "poly") {
        const n = e.pts.length;
        for (let i = 0; i < n; i++) {
          if (st.end) consider(e.pts[i]!, "end");
          const j = i + 1 < n ? i + 1 : e.closed ? 0 : -1;
          if (st.mid && j >= 0) consider([(e.pts[i]![0] + e.pts[j]![0]) / 2, (e.pts[i]![1] + e.pts[j]![1]) / 2], "mid");
        }
        // Rechteck: auch die Mitte der Fläche
        if (st.mid && e.closed && n === 4) consider([(e.pts[0]![0] + e.pts[2]![0]) / 2, (e.pts[0]![1] + e.pts[2]![1]) / 2], "mid");
      } else if (e.t === "circle" || e.t === "arc") {
        if (st.cen) consider(e.c, "cen");
        if (st.quad) for (let q = 0; q < 4; q++) {
          const a = (q * Math.PI) / 2;
          if (e.t === "circle" || onArc(a, e.a0, e.a1)) consider(polar(e.c, e.r, a), "quad");
        }
        if (e.t === "arc") {
          if (st.end) {
            consider(polar(e.c, e.r, e.a0), "end");
            consider(polar(e.c, e.r, e.a1), "end");
          }
          if (st.mid) {
            const sw = ((e.a1 - e.a0) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) || Math.PI * 2;
            consider(polar(e.c, e.r, e.a0 + sw / 2), "mid");
          }
        }
      }
    }
    if (st.int && near.length > 1) {
      const nn = near.sort((a, b) => a.d - b.d).slice(0, 24);
      for (let i = 0; i < nn.length; i++) for (let j = i + 1; j < nn.length; j++) {
        if (nn[i]!.c === nn[j]!.c) continue;
        for (const p of intersect(nn[i]!.c, nn[j]!.c)) consider(p, "int");
      }
    }
    if (st.perp && opts.from) {
      for (const { c } of near) {
        let foot: P | null = null;
        if (c.k === "s") {
          const d = sub(c.b, c.a);
          const l2 = dot(d, d);
          if (l2 > 1e-12) {
            const t = dot(sub(opts.from, c.a), d) / l2;
            if (t >= -1e-9 && t <= 1 + 1e-9) foot = add(c.a, mul(d, t));
          }
        } else {
          const a = angOf(sub(opts.from, c.c));
          if (c.full || onArc(a, c.a0, c.a1)) foot = polar(c.c, c.r, a);
        }
        if (foot && dist(foot, opts.from) > 1e-6) consider(foot, "perp");
      }
    }
    // Tangente vom letzten Punkt an Kreis oder Bogen
    if (st.tan !== false && opts.from) {
      const F = opts.from;
      for (const { c } of near) {
        if (c.k !== "a") continue;
        const d = dist(F, c.c);
        if (d <= c.r + 1e-9) continue;
        const base = angOf(sub(F, c.c));
        const al = Math.acos(c.r / d);
        for (const a of [base + al, base - al]) if (c.full || onArc(a, c.a0, c.a1)) consider(polar(c.c, c.r, a), "tan");
      }
    }
    if (st.near) for (const { c } of near) consider(nearestOnCurve(c, raw).p, "near");
    if (cands.length) {
      cands.sort((a, b) => PRIO[a.kind] - PRIO[b.kind] || a.d - b.d);
      const best = cands[0]!;
      return { p: best.p, kind: best.kind, guides: [] };
    }
  }

  return align(raw, st, opts, tol);
}

type Line = { o: P; d: P; label: string; src: P };

function align(raw: P, st: SnapSettings, opts: { from?: P | null; grid: number; dir?: boolean; acq?: P[]; alignTol?: number }, tol: number): SnapResult {
  const at = opts.alignTol ?? tol * 0.6;
  const from = opts.from && opts.dir !== false ? opts.from : null;
  // Raster an: auf Führungslinien die Länge in Rasterschritten einrasten
  const g = st.grid && opts.grid > 0 ? opts.grid : 0;
  const q = (t: number) => (g ? Math.round(t / g) * g : t);
  const lines: Line[] = [];
  const hints: Hint[] = [];
  let p: P = raw;
  let kind: SnapKind = "free";
  let label = "";
  if (from && st.ortho && dist(from, raw) > 1e-9) {
    const h = Math.abs(raw[0] - from[0]) >= Math.abs(raw[1] - from[1]);
    const d: P = h ? [1, 0] : [0, 1];
    p = add(from, mul(d, q(dot(sub(raw, from), d))));
    kind = "ortho";
    label = h ? "Ortho waagrecht" : "Ortho senkrecht";
    hints.push({ a: from, b: p, label: "" });
    if (st.track) {
      for (const c of opts.acq ?? []) {
        if (dist(c, from) < 1e-9) continue;
        const dd = h ? Math.abs(p[0] - c[0]) : Math.abs(p[1] - c[1]);
        if (dd < at) {
          p = h ? [c[0], from[1]] : [from[0], c[1]];
          kind = "track";
          label = h ? "Ortho, senkrecht über Punkt" : "Ortho, waagrecht zu Punkt";
          hints.push({ a: c, b: p, label: "" });
          break;
        }
      }
    }
    return { p, kind, guides: [], hints, label };
  }
  if (st.track) {
    for (const c of opts.acq ?? []) {
      lines.push({ o: c, d: [1, 0], label: "waagrecht zum Punkt", src: c });
      lines.push({ o: c, d: [0, 1], label: "senkrecht zum Punkt", src: c });
    }
  }
  if (from && st.polar && dist(from, raw) > 1e-9) {
    const step = ((st.polarStep || 15) * Math.PI) / 180;
    const a = angOf(sub(raw, from));
    const k = Math.round(a / step) * step;
    let deg = Math.round((k * 180) / Math.PI) % 360;
    if (deg < 0) deg += 360;
    lines.push({ o: from, d: [Math.cos(k), Math.sin(k)], label: deg === 0 || deg === 180 ? "waagrecht" : deg === 90 || deg === 270 ? "senkrecht" : `${deg}°`, src: from });
  }
  const near = lines
    .map((l) => {
      const t = dot(sub(raw, l.o), l.d);
      const pt = add(l.o, mul(l.d, t));
      return { l, q: add(l.o, mul(l.d, q(t))), d: dist(pt, raw), t };
    })
    .filter((x) => x.d < at)
    .sort((a, b) => a.d - b.d);
  if (near.length) {
    const a = near[0]!;
    let hit: { p: P; label: string; extra?: typeof a } | null = null;
    for (const b of near.slice(1)) {
      const cr = a.l.d[0] * b.l.d[1] - a.l.d[1] * b.l.d[0];
      if (Math.abs(cr) < 1e-9) continue;
      const w = sub(b.l.o, a.l.o);
      const t = (w[0] * b.l.d[1] - w[1] * b.l.d[0]) / cr;
      const x = add(a.l.o, mul(a.l.d, t));
      if (dist(x, raw) < at * 1.5) {
        hit = { p: x, label: "Schnitt der Spuren", extra: b };
        break;
      }
    }
    if (hit) {
      p = hit.p;
      label = hit.label;
      hints.push({ a: a.l.src, b: p, label: "" }, { a: hit.extra!.l.src, b: p, label: "" });
    } else {
      p = a.q;
      label = a.l.label;
      hints.push({ a: a.l.src, b: p, label: "" });
    }
    kind = "track";
    return { p, kind, guides: [], hints, label };
  }
  if (g) {
    p = [Math.round(p[0] / g) * g, Math.round(p[1] / g) * g];
    kind = "grid";
  }
  return { p, kind, guides: [], hints, label };
}

export const SNAP_LABEL: Record<SnapKind, string> = {
  end: "Endpunkt",
  mid: "Mitte",
  cen: "Mittelpunkt",
  int: "Schnittpunkt",
  quad: "Quadrant",
  perp: "Lot",
  tan: "Tangente",
  near: "Auf Linie",
  grid: "Raster",
  track: "Spur",
  ortho: "Ortho",
  polar: "Winkel",
  free: "",
};

/** Fangpunkte (Enden, Mitten, Kreismitten, Quadranten) im Fenster, für die Lupe: so sieht man, wo man einrasten kann */
export function anchorPoints(doc: DrawingDoc, win: [number, number, number, number], st: SnapSettings): { p: P; kind: SnapKind }[] {
  const out: { p: P; kind: SnapKind }[] = [];
  const inside = (p: P) => p[0] >= win[0] && p[0] <= win[2] && p[1] >= win[1] && p[1] <= win[3];
  const put = (p: P, kind: SnapKind) => {
    if (out.length < 200 && inside(p)) out.push({ p, kind });
  };
  const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  for (const e of doc.ents) {
    if (!isGeo(e) || !doc.layers[layerOf(e)].visible) continue;
    const b = entBox(e);
    if (b[0] > win[2] || b[2] < win[0] || b[1] > win[3] || b[3] < win[1]) continue;
    if (e.t === "line") {
      if (st.end) {
        put(e.a, "end");
        put(e.b, "end");
      }
      if (st.mid) put(mid(e.a, e.b), "mid");
    } else if (e.t === "poly") {
      const n = e.pts.length;
      for (let i = 0; i < n; i++) {
        if (st.end) put(e.pts[i]!, "end");
        const j = i + 1 < n ? i + 1 : e.closed ? 0 : -1;
        if (st.mid && j >= 0) put(mid(e.pts[i]!, e.pts[j]!), "mid");
      }
      if (st.mid && e.closed && n === 4) put(mid(e.pts[0]!, e.pts[2]!), "mid");
    } else if (e.t === "circle" || e.t === "arc") {
      if (st.cen) put(e.c, "cen");
      if (st.quad)
        for (let q = 0; q < 4; q++) {
          const a = (q * Math.PI) / 2;
          if (e.t === "circle" || onArc(a, e.a0, e.a1)) put(polar(e.c, e.r, a), "quad");
        }
      if (e.t === "arc") {
        if (st.end) {
          put(polar(e.c, e.r, e.a0), "end");
          put(polar(e.c, e.r, e.a1), "end");
        }
        if (st.mid) {
          const sw = (((e.a1 - e.a0) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) || Math.PI * 2;
          put(polar(e.c, e.r, e.a0 + sw / 2), "mid");
        }
      }
    }
  }
  return out;
}
