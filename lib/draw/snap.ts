import { add, angOf, curves, dist, dot, entBox, intersect, mul, nearestOnCurve, norm, onArc, polar, sub, type Curve } from "./geom";
import { isGeo, layerOf, type DrawingDoc, type Ent, type P } from "./types";

export type SnapKind = "end" | "mid" | "cen" | "int" | "quad" | "perp" | "near" | "grid" | "track" | "ortho" | "polar" | "free";

export type SnapSettings = {
  end: boolean;
  mid: boolean;
  cen: boolean;
  int: boolean;
  quad: boolean;
  perp: boolean;
  near: boolean;
  grid: boolean;
  ortho: boolean;
  polar: boolean;
  track: boolean;
};

export const defaultSnap = (): SnapSettings => ({
  end: true,
  mid: true,
  cen: true,
  int: true,
  quad: true,
  perp: true,
  near: false,
  grid: false,
  ortho: false,
  polar: true,
  track: true,
});

export type SnapResult = { p: P; kind: SnapKind; guides: [P, P][] };

const PRIO: Record<SnapKind, number> = { end: 0, int: 0, cen: 1, mid: 1, quad: 1, perp: 2, near: 4, track: 5, ortho: 5, polar: 5, grid: 6, free: 9 };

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

export function snap(doc: DrawingDoc, raw: P, tol: number, st: SnapSettings, opts: { from?: P | null; grid: number; exclude?: Set<string>; noObj?: boolean; dir?: boolean }): SnapResult {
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
    if (st.near) for (const { c } of near) consider(nearestOnCurve(c, raw).p, "near");
    if (cands.length) {
      cands.sort((a, b) => PRIO[a.kind] - PRIO[b.kind] || a.d - b.d);
      const best = cands[0]!;
      return { p: best.p, kind: best.kind, guides: [] };
    }
  }

  let p: P = raw;
  let kind: SnapKind = "free";
  const guides: [P, P][] = [];
  let ray: { o: P; d: P } | null = null;
  const from = opts.from;
  if (from && opts.dir !== false && dist(from, raw) > 1e-9) {
    if (st.ortho) {
      const dx = Math.abs(raw[0] - from[0]);
      const dy = Math.abs(raw[1] - from[1]);
      ray = { o: from, d: dx >= dy ? [1, 0] : [0, 1] };
      kind = "ortho";
    } else if (st.polar) {
      const a = angOf(sub(raw, from));
      const step = Math.PI / 12;
      const k = Math.round(a / step) * step;
      if (Math.abs(a - k) < (3.5 * Math.PI) / 180) {
        ray = { o: from, d: [Math.cos(k), Math.sin(k)] };
        kind = "polar";
      }
    }
    if (ray) {
      const t = dot(sub(raw, ray.o), ray.d);
      p = add(ray.o, mul(ray.d, t));
    }
  }
  let lockX = false;
  let lockY = false;
  if (st.track && !opts.noObj) {
    const pts = snapPoints(doc, opts.exclude);
    let bx: P | null = null;
    let by: P | null = null;
    for (const q of pts) {
      if (from && dist(q, from) < 1e-9) continue;
      const dx = Math.abs(q[0] - p[0]);
      const dy = Math.abs(q[1] - p[1]);
      if (dx < tol && (!bx || dx < Math.abs(bx[0] - p[0]))) bx = q;
      if (dy < tol && (!by || dy < Math.abs(by[1] - p[1]))) by = q;
    }
    if (ray) {
      const vertical = Math.abs(ray.d[0]) < 1e-9;
      const horizontal = Math.abs(ray.d[1]) < 1e-9;
      if (bx && !vertical) {
        const t = (bx[0] - ray.o[0]) / ray.d[0];
        p = add(ray.o, mul(ray.d, t));
        if (horizontal) p = [bx[0], ray.o[1]];
        guides.push([bx, p]);
        kind = "track";
        lockX = lockY = true;
      } else if (by && !horizontal) {
        const t = (by[1] - ray.o[1]) / ray.d[1];
        p = add(ray.o, mul(ray.d, t));
        if (vertical) p = [ray.o[0], by[1]];
        guides.push([by, p]);
        kind = "track";
        lockX = lockY = true;
      }
    } else {
      if (bx) {
        p = [bx[0], p[1]];
        lockX = true;
      }
      if (by) {
        p = [p[0], by[1]];
        lockY = true;
      }
      if (bx) guides.push([bx, p]);
      if (by) guides.push([by, p]);
      if (bx || by) kind = "track";
    }
  }
  if (st.grid && opts.grid > 0 && !(lockX && lockY)) {
    const g = opts.grid;
    const r = (v: number) => Math.round(v / g) * g;
    if (ray) {
      if (Math.abs(ray.d[1]) < 1e-9) p = [r(p[0]), ray.o[1]];
      else if (Math.abs(ray.d[0]) < 1e-9) p = [ray.o[0], r(p[1])];
      else p = add(ray.o, mul(norm(sub(p, ray.o)), r(dist(ray.o, p))));
    } else p = [lockX ? p[0] : r(p[0]), lockY ? p[1] : r(p[1])];
    if (kind === "free") kind = "grid";
  }
  return { p, kind, guides };
}

export const SNAP_LABEL: Record<SnapKind, string> = {
  end: "Endpunkt",
  mid: "Mitte",
  cen: "Mittelpunkt",
  int: "Schnittpunkt",
  quad: "Quadrant",
  perp: "Lot",
  near: "Auf Objekt",
  grid: "Raster",
  track: "Spur",
  ortho: "Ortho",
  polar: "Winkel",
  free: "",
};
