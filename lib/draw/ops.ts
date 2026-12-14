import { add, angN, angOf, cross, curves, dist, dot, inLoops, intersect, lineLine, mul, nearestOnCurve, norm, perp, polar, sub, sweep, TAU, type Curve } from "./geom";
import { cutPrims, dowelCuts, entPrims, sheetXf, type CutRect, type Prim, type Xf } from "./render";
import { textStrokes } from "./text";
import { eid, isGeo, layerOf, layerOpen, type ArcEnt, type DrawingDoc, type Ent, type Geo, type LineEnt, type P } from "./types";

const primCache = new WeakMap<Ent, { key: string; prims: Prim[] }>();

const styleKeys = new WeakMap<object, string>();
const styleKey = (st: object) => {
  let k = styleKeys.get(st);
  if (!k) styleKeys.set(st, (k = JSON.stringify(st)));
  return k;
};

const cutCache = new WeakMap<Ent[], { sig: string; rects: CutRect[] }>();
function cutsOf(doc: DrawingDoc) {
  let c = cutCache.get(doc.ents);
  if (!c) {
    const rects = dowelCuts(doc);
    c = { sig: rects.map((r) => `${r.c[0].toFixed(3)},${r.c[1].toFixed(3)},${r.u[0].toFixed(4)},${r.hl.toFixed(3)},${r.hw.toFixed(3)}`).join(";"), rects };
    cutCache.set(doc.ents, c);
  }
  return c;
}

export function cachedPrims(e: Ent, xf: Xf, doc: DrawingDoc): Prim[] {
  // Stil gehört in den Schlüssel, sonst bleiben Maße nach „Größen und Abstände“ alt
  const cuts = e.t === "hatch" ? cutsOf(doc) : null;
  const key = `${xf.s}|${xf.W}|${xf.H}|${xf.ox}|${xf.oy}|${doc.sheet.group}|${doc.sheet.norm}|${styleKey(doc.sheet.style)}${cuts ? "|" + cuts.sig : ""}`;
  const c = primCache.get(e);
  if (c && c.key === key) return c.prims;
  let prims = entPrims(e, xf, doc.sheet);
  if (cuts && cuts.rects.length) prims = cutPrims(prims, cuts.rects);
  primCache.set(e, { key, prims });
  return prims;
}

function segDistP(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 < 1e-12 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

function primDist(prims: Prim[], q: P) {
  let best = Infinity;
  for (const p of prims) {
    const a = p.pts;
    for (let i = 0; i + 3 < a.length; i += 2) best = Math.min(best, segDistP(q[0], q[1], a[i]!, a[i + 1]!, a[i + 2]!, a[i + 3]!));
    if (p.closed && a.length >= 4) best = Math.min(best, segDistP(q[0], q[1], a[a.length - 2]!, a[a.length - 1]!, a[0]!, a[1]!));
  }
  return best;
}

export function hitTest(doc: DrawingDoc, m: P, tolModel: number, filter?: (e: Ent) => boolean): Ent | null {
  const xf = sheetXf(doc.sheet);
  const q: P = [xf.ox + m[0] * xf.s, xf.H - (xf.oy + m[1] * xf.s)];
  const tolP = tolModel * xf.s;
  let best: Ent | null = null;
  let bd = Infinity;
  let hatch: Ent | null = null;
  for (let i = doc.ents.length - 1; i >= 0; i--) {
    const e = doc.ents[i]!;
    if (!layerOpen(doc, e) || (filter && !filter(e))) continue;
    if (e.t === "hatch") {
      if (!hatch && inLoops(m, e.loops)) hatch = e;
      continue;
    }
    let d: number;
    if (isGeo(e)) d = Math.min(...curves(e).map((c) => nearestOnCurve(c, m).d)) * xf.s;
    else if (e.t === "xline") d = Math.abs(dot(sub(m, e.p), [-Math.sin(e.ang), Math.cos(e.ang)])) * xf.s;
    else d = primDist(cachedPrims(e, xf, doc), q);
    if (e.t === "text") {
      const { width } = textStrokes(e.s, e.h);
      const a = (-e.rot * Math.PI) / 180;
      const base = [xf.ox + e.p[0] * xf.s, xf.oy + e.p[1] * xf.s];
      const v = [q[0] - base[0]!, xf.H - q[1] - base[1]!];
      const lx = v[0]! * Math.cos(a) - v[1]! * Math.sin(a);
      const ly = v[0]! * Math.sin(a) + v[1]! * Math.cos(a);
      const off = e.al === "c" ? -width / 2 : e.al === "r" ? -width : 0;
      if (lx >= off - tolP && lx <= off + width + tolP && ly >= -tolP && ly <= e.h + tolP) d = 0;
    }
    if (d <= tolP && d < bd) {
      bd = d;
      best = e;
    }
  }
  return best ?? hatch;
}

function segRect(ax: number, ay: number, bx: number, by: number, r: [number, number, number, number]) {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dy = by - ay;
  const chk = (p: number, q: number) => {
    if (Math.abs(p) < 1e-12) return q >= 0;
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
    return true;
  };
  return chk(-dx, ax - r[0]) && chk(dx, r[2] - ax) && chk(-dy, ay - r[1]) && chk(dy, r[3] - ay);
}

export function boxSelect(doc: DrawingDoc, r: [number, number, number, number], crossing: boolean): string[] {
  const xf = sheetXf(doc.sheet);
  const ids: string[] = [];
  for (const e of doc.ents) {
    if (!layerOpen(doc, e)) continue;
    const prims = cachedPrims(e, xf, doc);
    let allIn = true;
    let any = false;
    for (const p of prims) {
      const a = p.pts;
      for (let i = 0; i + 1 < a.length; i += 2) {
        const inside = a[i]! >= r[0] && a[i]! <= r[2] && a[i + 1]! >= r[1] && a[i + 1]! <= r[3];
        if (!inside) allIn = false;
        else any = true;
      }
      if (crossing && !any) for (let i = 0; i + 3 < a.length; i += 2) if (segRect(a[i]!, a[i + 1]!, a[i + 2]!, a[i + 3]!, r)) any = true;
    }
    if (prims.length && (crossing ? any : allIn)) ids.push(e.id);
  }
  return ids;
}

function inPolyXY(x: number, y: number, poly: number[]) {
  let c = false;
  const n = poly.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[2 * i]!, yi = poly[2 * i + 1]!, xj = poly[2 * j]!, yj = poly[2 * j + 1]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

function segSeg(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number) {
  const d1 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d2 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  const d3 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  const d4 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** Freihand-Auswahl (Lasso), poly in Blatt-mm wie die Prims; touch: Berühren reicht */
export function lassoSelect(doc: DrawingDoc, poly: number[], touch: boolean): string[] {
  if (poly.length < 6) return [];
  const xf = sheetXf(doc.sheet);
  const ids: string[] = [];
  const n = poly.length / 2;
  for (const e of doc.ents) {
    if (!layerOpen(doc, e)) continue;
    const prims = cachedPrims(e, xf, doc);
    let allIn = true;
    let any = false;
    for (const p of prims) {
      const a = p.pts;
      for (let i = 0; i + 1 < a.length; i += 2) {
        if (inPolyXY(a[i]!, a[i + 1]!, poly)) any = true;
        else allIn = false;
      }
      if (touch && !any)
        for (let i = 0; i + 3 < a.length && !any; i += 2)
          for (let k = 0; k < n; k++) {
            const k2 = (k + 1) % n;
            if (segSeg(a[i]!, a[i + 1]!, a[i + 2]!, a[i + 3]!, poly[2 * k]!, poly[2 * k + 1]!, poly[2 * k2]!, poly[2 * k2 + 1]!)) {
              any = true;
              break;
            }
          }
    }
    if (prims.length && (touch ? any : allIn)) ids.push(e.id);
  }
  return ids;
}

function cutters(doc: DrawingDoc, skip: string): Curve[] {
  const out: Curve[] = [];
  for (const e of doc.ents) {
    if (e.id === skip || !doc.layers[layerOf(e)].visible) continue;
    if (isGeo(e)) out.push(...curves(e));
    else if (e.t === "xline") {
      const d: P = [Math.cos(e.ang), Math.sin(e.ang)];
      out.push({ k: "s", a: add(e.p, mul(d, -1e5)), b: add(e.p, mul(d, 1e5)) });
    }
  }
  return out;
}

export function explode(e: Geo): Geo[] {
  if (e.t !== "poly") return [e];
  return curves(e).map((c) => ({ id: eid(), t: "line", a: (c as { a: P }).a, b: (c as { b: P }).b, lt: e.lt }) as LineEnt);
}

export function trim(doc: DrawingDoc, target: Ent, q: P): { remove: string; add: Ent[] } | null {
  if (!isGeo(target)) return null;
  const cs = cutters(doc, target.id);
  if (target.t === "poly") {
    const parts = explode(target);
    let bi = 0;
    let bd = Infinity;
    parts.forEach((p, i) => {
      const d = nearestOnCurve(curves(p)[0]!, q).d;
      if (d < bd) {
        bd = d;
        bi = i;
      }
    });
    const tmp: DrawingDoc = { ...doc, ents: [...doc.ents.filter((x) => x.id !== target.id), ...parts] };
    const r = trim(tmp, parts[bi]!, q);
    const rest = parts.filter((_, i) => i !== bi);
    return { remove: target.id, add: [...rest, ...(r ? r.add : [parts[bi]!])] };
  }
  if (target.t === "line") {
    const c: Curve = { k: "s", a: target.a, b: target.b };
    const d = sub(target.b, target.a);
    const l2 = dot(d, d);
    if (l2 < 1e-12) return { remove: target.id, add: [] };
    const ts = cs.flatMap((k) => intersect(c, k)).map((p) => dot(sub(p, target.a), d) / l2).filter((t) => t > 1e-6 && t < 1 - 1e-6);
    const tq = dot(sub(q, target.a), d) / l2;
    let lo = 0;
    let hi = 1;
    for (const t of ts) {
      if (t < tq && t > lo) lo = t;
      if (t > tq && t < hi) hi = t;
    }
    const out: Ent[] = [];
    if (lo > 1e-6) out.push({ ...target, id: eid(), b: add(target.a, mul(d, lo)) });
    if (hi < 1 - 1e-6) out.push({ ...target, id: eid(), a: add(target.a, mul(d, hi)) });
    return { remove: target.id, add: out };
  }
  const C = target.c;
  const full = target.t === "circle";
  const a0 = full ? 0 : target.a0;
  const sw = full ? TAU : sweep(target.a0, target.a1);
  const curve: Curve = full ? { k: "a", c: C, r: target.r, a0: 0, a1: TAU, full: true } : { k: "a", c: C, r: target.r, a0: target.a0, a1: target.a1, full: false };
  const angs = cs
    .flatMap((k) => intersect(curve, k))
    .map((p) => angN(angOf(sub(p, C)) - a0))
    .filter((t) => t > 1e-7 && (full || t < sw - 1e-7));
  const uniq = [...new Set(angs.map((x) => Math.round(x * 1e9) / 1e9))].sort((x, y) => x - y);
  const tq = angN(angOf(sub(q, C)) - a0);
  if (full) {
    if (uniq.length < 2) return { remove: target.id, add: [] };
    let lo = uniq[uniq.length - 1]! - TAU;
    let hi = uniq[0]!;
    for (let i = 0; i < uniq.length; i++) {
      const s = uniq[i]!;
      const e = i + 1 < uniq.length ? uniq[i + 1]! : uniq[0]! + TAU;
      const t = tq < s ? tq + TAU : tq;
      if (t >= s && t <= e) {
        lo = s;
        hi = e;
        break;
      }
    }
    const arc: ArcEnt = { id: eid(), t: "arc", c: C, r: target.r, a0: angN(a0 + hi), a1: angN(a0 + lo), lt: target.lt };
    return { remove: target.id, add: [arc] };
  }
  let lo = 0;
  let hi = sw;
  for (const t of uniq) {
    if (t < tq && t > lo) lo = t;
    if (t > tq && t < hi) hi = t;
  }
  const out: Ent[] = [];
  if (lo > 1e-6) out.push({ ...target, id: eid(), a1: angN(a0 + lo) });
  if (hi < sw - 1e-6) out.push({ ...target, id: eid(), a0: angN(a0 + hi) });
  return { remove: target.id, add: out };
}

export function extend(doc: DrawingDoc, target: Ent, q: P): Ent | null {
  if (target.t !== "line") return null;
  const atB = dist(q, target.b) < dist(q, target.a);
  const from = atB ? target.b : target.a;
  const other = atB ? target.a : target.b;
  const d = norm(sub(from, other));
  const ray: Curve = { k: "s", a: add(from, mul(d, 1e-6)), b: add(from, mul(d, 1e5)) };
  let best: P | null = null;
  let bd = Infinity;
  for (const c of cutters(doc, target.id)) for (const p of intersect(ray, c)) {
    const t = dist(from, p);
    if (t > 1e-6 && t < bd) {
      bd = t;
      best = p;
    }
  }
  if (!best) return null;
  return atB ? { ...target, b: best } : { ...target, a: best };
}

export function offset(e: Ent, dval: number, side: P): Ent | null {
  if (e.t === "line") {
    const n = perp(norm(sub(e.b, e.a)));
    const s = dot(sub(side, e.a), n) >= 0 ? 1 : -1;
    const o = mul(n, s * dval);
    return { ...e, id: eid(), a: add(e.a, o), b: add(e.b, o) };
  }
  if (e.t === "circle" || e.t === "arc") {
    const out = dist(side, e.c) > e.r;
    const r = out ? e.r + dval : e.r - dval;
    if (r <= 1e-6) return null;
    return { ...e, id: eid(), r };
  }
  if (e.t === "poly") {
    const n = e.pts.length;
    if (n < 2) return null;
    const segs: [P, P][] = [];
    for (let i = 0; i + 1 < n; i++) segs.push([e.pts[i]!, e.pts[i + 1]!]);
    if (e.closed) segs.push([e.pts[n - 1]!, e.pts[0]!]);
    let bi = 0;
    let bd = Infinity;
    segs.forEach(([a, b], i) => {
      const d = nearestOnCurve({ k: "s", a, b }, side).d;
      if (d < bd) {
        bd = d;
        bi = i;
      }
    });
    const [sa, sb] = segs[bi]!;
    const s = dot(sub(side, sa), perp(norm(sub(sb, sa)))) >= 0 ? 1 : -1;
    const off = segs.map(([a, b]) => {
      const o = mul(perp(norm(sub(b, a))), s * dval);
      return [add(a, o), add(b, o)] as [P, P];
    });
    const pts: P[] = [];
    const m = off.length;
    for (let i = 0; i < n; i++) {
      const prev = e.closed ? off[(i - 1 + m) % m] : off[i - 1];
      const next = off[i] ?? null;
      if (prev && next) pts.push(lineLine(prev[0], prev[1], next[0], next[1], true) ?? next[0]);
      else if (next) pts.push(next[0]);
      else if (prev) pts.push(prev[1]);
    }
    return { ...e, id: eid(), pts };
  }
  return null;
}

export function corner(l1: LineEnt, q1: P, l2: LineEnt, q2: P, r: number, mode: "fillet" | "chamfer"): Ent[] | string {
  const X = lineLine(l1.a, l1.b, l2.a, l2.b, true);
  if (!X) return "Die Linien sind parallel.";
  const far = (l: LineEnt, q: P) => {
    const da = dot(sub(l.a, X), sub(q, X));
    const db = dot(sub(l.b, X), sub(q, X));
    return da >= db ? l.a : l.b;
  };
  const E1 = far(l1, q1);
  const E2 = far(l2, q2);
  const u1 = norm(sub(E1, X));
  const u2 = norm(sub(E2, X));
  if (r <= 1e-9) return [{ ...l1, a: E1, b: X }, { ...l2, a: E2, b: X }];
  const th = Math.acos(Math.max(-1, Math.min(1, dot(u1, u2))));
  if (th < 1e-6 || Math.abs(th - Math.PI) < 1e-6) return "Die Linien bilden keine Ecke.";
  const t = mode === "fillet" ? r / Math.tan(th / 2) : r;
  if (t > dist(E1, X) + 1e-9 || t > dist(E2, X) + 1e-9) return mode === "fillet" ? "Der Radius ist zu groß für diese Linien." : "Die Fase ist zu groß für diese Linien.";
  const T1 = add(X, mul(u1, t));
  const T2 = add(X, mul(u2, t));
  const out: Ent[] = [
    { ...l1, a: E1, b: T1 },
    { ...l2, a: E2, b: T2 },
  ];
  if (mode === "chamfer") out.push({ id: eid(), t: "line", a: T1, b: T2, lt: l1.lt, ch: true });
  else {
    const bis = norm(add(u1, u2));
    const C = add(X, mul(bis, r / Math.sin(th / 2)));
    let a1 = angOf(sub(T1, C));
    let a2 = angOf(sub(T2, C));
    if (sweep(a1, a2) > Math.PI) [a1, a2] = [a2, a1];
    out.push({ id: eid(), t: "arc", c: C, r, a0: angN(a1), a1: angN(a2), lt: l1.lt });
  }
  return out;
}

export function centerMark(e: Ent, s: number, over = 3): Ent[] {
  if (e.t !== "circle" && e.t !== "arc") return [];
  const ext = e.r + over / s;
  const c = e.c;
  return [
    { id: eid(), t: "line", a: [c[0] - ext, c[1]], b: [c[0] + ext, c[1]], lt: "mittel" },
    { id: eid(), t: "line", a: [c[0], c[1] - ext], b: [c[0], c[1] + ext], lt: "mittel" },
  ];
}

export function nextLetter(doc: DrawingDoc) {
  const used = new Set(doc.ents.filter((e) => e.t === "sect").map((e) => (e as { lab: string }).lab));
  for (const ch of "ABCDEFGHJKLMNPQRSTUVWXYZ") if (!used.has(ch)) return ch;
  return "A";
}

export function nearestEndOnCurve(e: Geo, q: P): P {
  const pts: P[] = e.t === "line" ? [e.a, e.b] : e.t === "poly" ? e.pts : e.t === "arc" ? [polar(e.c, e.r, e.a0), polar(e.c, e.r, e.a1)] : [e.c];
  return pts.reduce((b, p) => (dist(p, q) < dist(b, q) ? p : b), pts[0]!);
}

/** Bogen bis zur nächsten Kante verlängern, am Ende, das dem Tipp näher ist */
export function extendArc(doc: DrawingDoc, target: ArcEnt, q: P): ArcEnt | null {
  const pa0 = polar(target.c, target.r, target.a0);
  const pa1 = polar(target.c, target.r, target.a1);
  const atEnd = dist(q, pa1) <= dist(q, pa0);
  const full: Curve = { k: "a", c: target.c, r: target.r, a0: 0, a1: TAU, full: true };
  const sw = sweep(target.a0, target.a1);
  let best = Infinity;
  for (const c of cutters(doc, target.id)) for (const p of intersect(full, c)) {
    const ang = angOf(sub(p, target.c));
    const d = atEnd ? angN(ang - target.a1) : angN(target.a0 - ang);
    if (d > 1e-7 && d < TAU - sw - 1e-7 && d < best) best = d;
  }
  if (!Number.isFinite(best)) return null;
  return atEnd ? { ...target, a1: angN(target.a1 + best) } : { ...target, a0: angN(target.a0 - best) };
}

type Round = LineEnt | ArcEnt | Extract<Ent, { t: "circle" }>;

/** Abrunden mit Bögen und Kreisen: Mittelpunkt aus den um r versetzten Kurven */
export function filletCurved(e1: Round, q1: P, e2: Round, q2: P, r: number): Ent[] | string {
  if (r <= 1e-9) return "Für Bögen einen Radius größer 0 eingeben.";
  const offs = (e: Round): Curve[] => {
    if (e.t === "line") {
      const n = perp(norm(sub(e.b, e.a)));
      return [1, -1].map((s) => ({ k: "s", a: add(e.a, mul(n, s * r)), b: add(e.b, mul(n, s * r)) }) as Curve);
    }
    return [e.r + r, e.r - r].filter((x) => x > 1e-9).map((x) => ({ k: "a", c: e.c, r: x, a0: 0, a1: TAU, full: true }) as Curve);
  };
  const foot = (e: Round, C: P): P => {
    if (e.t === "line") {
      const d = sub(e.b, e.a);
      return add(e.a, mul(d, dot(sub(C, e.a), d) / dot(d, d)));
    }
    return polar(e.c, e.r, angOf(sub(C, e.c)));
  };
  let best: { C: P; T1: P; T2: P; score: number } | null = null;
  for (const a of offs(e1)) for (const b of offs(e2)) for (const C of intersect(a, b, true)) {
    const T1 = foot(e1, C);
    const T2 = foot(e2, C);
    const score = dist(T1, q1) + dist(T2, q2);
    if (!best || score < best.score) best = { C, T1, T2, score };
  }
  if (!best) return "Der Radius passt hier nicht.";
  const { C, T1, T2 } = best;
  const cut = (e: Round, T: P, q: P): Ent => {
    if (e.t === "line") {
      const keep = dot(sub(e.a, T), sub(q, T)) >= dot(sub(e.b, T), sub(q, T)) ? e.a : e.b;
      return { ...e, a: keep, b: T };
    }
    if (e.t === "circle") return e;
    const tT = angOf(sub(T, e.c));
    const tq = angOf(sub(q, e.c));
    return angN(tq - tT) < Math.PI ? { ...e, a0: angN(tT) } : { ...e, a1: angN(tT) };
  };
  let a = angOf(sub(T1, C));
  let b = angOf(sub(T2, C));
  if (sweep(a, b) > Math.PI) [a, b] = [b, a];
  const arc: ArcEnt = { id: eid(), t: "arc", c: C, r, a0: angN(a), a1: angN(b), lt: e1.lt };
  return [cut(e1, T1, q1), cut(e2, T2, q2), arc];
}

const VIEW_SKIP = new Set(["dim", "text", "leader", "bom", "sect", "xline", "pos", "fast", "grain"]);

/** Zusammenhängende Ansicht um einen Punkt (Kanten, deren Umrisse sich berühren) */
export function clusterAt(doc: DrawingDoc, p: P, scale: number): Set<string> {
  const ents = doc.ents.filter((e) => !VIEW_SKIP.has(e.t) && isGeo(e));
  const boxes = ents.map(entBoxLocal);
  const gap = 0.5 / scale;
  let seed = -1;
  let best = Infinity;
  boxes.forEach((b, i) => {
    const dx = Math.max(b[0] - p[0], 0, p[0] - b[2]);
    const dy = Math.max(b[1] - p[1], 0, p[1] - b[3]);
    const d = Math.hypot(dx, dy);
    if (d < best) {
      best = d;
      seed = i;
    }
  });
  const out = new Set<string>();
  if (seed < 0 || best > 2 / scale) return out;
  const inC = new Set([seed]);
  let grown = true;
  while (grown) {
    grown = false;
    boxes.forEach((b, i) => {
      if (inC.has(i)) return;
      for (const j of inC) {
        const c = boxes[j]!;
        if (b[0] <= c[2] + gap && b[2] >= c[0] - gap && b[1] <= c[3] + gap && b[3] >= c[1] - gap) {
          inC.add(i);
          grown = true;
          break;
        }
      }
    });
  }
  for (const i of inC) out.add(ents[i]!.id);
  // zusammengefügte Objekte gehören ganz dazu
  const gs = new Set(ents.filter((e) => out.has(e.id) && e.g).map((e) => e.g));
  if (gs.size) for (const e of doc.ents) if (e.g && gs.has(e.g) && isGeo(e)) out.add(e.id);
  return out;
}

function entBoxLocal(e: Ent): [number, number, number, number] {
  const pts: P[] = e.t === "line" ? [e.a, e.b] : e.t === "poly" ? e.pts : e.t === "circle" || e.t === "arc" ? [[e.c[0] - e.r, e.c[1] - e.r], [e.c[0] + e.r, e.c[1] + e.r]] : [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return [x0, y0, x1, y1];
}

export type DriveResult = { ents: Ent[]; segs: [P, P][]; pts: P[]; circles: { c: P; r: number }[] };

/**
 * Maß ändert das Teil: verschiebt alle Eckpunkte der Ansicht, die auf der bewegten Maßgrenze liegen
 * (Strecken wie in CAD). side „b“ bewegt die zweite Maßgrenze, „a“ die erste.
 */
export function dimDrive(doc: DrawingDoc, dim: Extract<Ent, { t: "dim" }>, value: number | null, side: "a" | "b", scale: number): DriveResult | null {
  const tol = Math.max(1e-6, 0.05 / scale);
  const scl = dim.scl ?? 1;
  if (dim.k === "d" || dim.k === "r") {
    const c = dim.c ?? dim.a;
    const r0 = dist(c, dim.a);
    const tgt = doc.ents.find((e) => (e.t === "circle" || e.t === "arc") && dist(e.c, c) < tol && Math.abs(e.r - r0) < tol);
    if (!tgt || (tgt.t !== "circle" && tgt.t !== "arc")) return null;
    const r1 = value === null ? r0 : (dim.k === "d" ? value / 2 : value) * scl;
    if (r1 <= 1e-9) return null;
    if (tgt.t === "arc" && value !== null && Math.abs(r1 - r0) > 1e-9) {
      const rf = refillet(doc, tgt, r1);
      if (Array.isArray(rf)) return { ents: rf, segs: [], pts: [], circles: [] };
    }
    const k = r1 / r0;
    const na: P = [c[0] + (dim.a[0] - c[0]) * k, c[1] + (dim.a[1] - c[1]) * k];
    return { ents: [{ ...tgt, r: r1 }, { ...dim, a: na, b: na }], segs: [], pts: [], circles: [{ c, r: r1 }] };
  }
  if (dim.k === "ang") return null;
  const u: P = dim.k === "h" ? [1, 0] : dim.k === "v" ? [0, 1] : norm(sub(dim.b, dim.a));
  const coord = (p: P) => dot(sub(p, dim.a), u);
  const mv = side === "b" ? dim.b : dim.a;
  const fx = side === "b" ? dim.a : dim.b;
  const T = coord(mv);
  const old = Math.abs(T - coord(fx));
  const want = value === null ? old : value * scl;
  if (want <= 1e-9) return null;
  const sgn = T >= coord(fx) ? 1 : -1;
  const delta = coord(fx) + sgn * want - T;
  const d: P = mul(u, delta);
  const ids = clusterAt(doc, mv, scale);
  const on = (p: P) => Math.abs(coord(p) - T) < tol;
  const move = (p: P): P => (on(p) ? add(p, d) : p);
  const segs: [P, P][] = [];
  const pts: P[] = [];
  const out: Ent[] = [];
  for (const e of doc.ents) {
    if (ids.has(e.id)) {
      if (e.t === "line") {
        if (on(e.a) || on(e.b)) {
          out.push({ ...e, a: move(e.a), b: move(e.b) });
          segs.push([e.a, e.b]);
        }
      } else if (e.t === "poly") {
        if (e.pts.some(on)) {
          out.push({ ...e, pts: e.pts.map(move) });
          const n = e.pts.length;
          for (let i = 0; i < n; i++) {
            const j = i + 1 < n ? i + 1 : e.closed ? 0 : -1;
            if (j >= 0 && (on(e.pts[i]!) || on(e.pts[j]!))) segs.push([e.pts[i]!, e.pts[j]!]);
          }
        }
      } else if ((e.t === "circle" || e.t === "arc") && on(e.c)) {
        out.push({ ...e, c: add(e.c, d) });
        pts.push(e.c);
      }
      if (e.t === "line" || e.t === "poly") for (const p of e.t === "line" ? [e.a, e.b] : e.pts) if (on(p)) pts.push(p);
    } else if (e.t === "dim" && e.k !== "ang" && e.id !== dim.id && (on(e.a) || on(e.b))) {
      out.push({ ...e, a: move(e.a), b: move(e.b) });
    }
  }
  out.push({ ...dim, ...(side === "b" ? { b: add(dim.b, d) } : { a: add(dim.a, d) }), ...(dim.k === "al" ? {} : {}) });
  return { ents: out, segs, pts, circles: [] };
}

const JOIN_TOL = 0.01;

const arcEnds = (e: ArcEnt): [P, P] => [polar(e.c, e.r, e.a0), polar(e.c, e.r, e.a1)];

/** Linien, die an den Enden einer Abrundung tangential anschließen */
export function filletNeighbours(doc: DrawingDoc, arc: ArcEnt): [LineEnt, LineEnt] | null {
  const ends = arcEnds(arc);
  const found: LineEnt[] = [];
  for (const P0 of ends) {
    const rad = norm(sub(P0, arc.c));
    const l = doc.ents.find(
      (e): e is LineEnt =>
        e.t === "line" &&
        !found.includes(e) &&
        (dist(e.a, P0) < JOIN_TOL || dist(e.b, P0) < JOIN_TOL) &&
        Math.abs(dot(norm(sub(e.b, e.a)), rad)) < 1e-3,
    );
    if (!l) return null;
    found.push(l);
  }
  return [found[0]!, found[1]!];
}

/** Radius einer Abrundung ändern: Bogen bleibt tangential an beiden Kanten, die Kanten werden gekürzt oder verlängert */
export function refillet(doc: DrawingDoc, arc: ArcEnt, r: number): Ent[] | string | null {
  const nb = filletNeighbours(doc, arc);
  if (!nb) return null;
  const [l1, l2] = nb;
  const [P0, P1] = arcEnds(arc);
  const farOf = (l: LineEnt, p: P) => (dist(l.a, p) < JOIN_TOL ? l.b : l.a);
  const res = corner(l1, farOf(l1, P0), l2, farOf(l2, P1), r, "fillet");
  if (typeof res === "string") return res;
  const out = res.map((x) => (x.t === "arc" ? { ...arc, c: x.c, r: x.r, a0: x.a0, a1: x.a1 } : x));
  // Maße, die am Bogen hängen, wandern mit
  for (const e of doc.ents) {
    if (e.t !== "dim" || (e.k !== "r" && e.k !== "d")) continue;
    const c = e.c ?? e.a;
    if (dist(c, arc.c) > JOIN_TOL || Math.abs(dist(c, e.a) - arc.r) > JOIN_TOL) continue;
    const nc = (out.find((x) => x.id === arc.id) as ArcEnt).c;
    const na = add(nc, mul(norm(sub(e.a, c)), r));
    out.push({ ...e, ...(e.c ? { c: nc } : {}), a: na, b: e.k === "r" ? na : e.b });
  }
  return out;
}

type Move = { from: P; d: P };

/**
 * Länge oder Winkel einer Kante geändert: angeschlossene Kanten folgen.
 * Bei reiner Längenänderung wird gestreckt wie in CAD: Kanten quer zur Bewegung wandern mit, parallele werden länger oder kürzer.
 * Bei Winkeländerung ziehen nur die anschließenden Endpunkte nach.
 */
export function followConnected(doc: DrawingDoc, moves: Move[], skip: string, pinned: P[], stretch: boolean): Ent[] {
  const near = (a: P, b: P) => dist(a, b) < JOIN_TOL;
  const isPinned = (p: P) => pinned.some((q) => near(p, q));
  const done = new Map<string, Ent>();
  const queue: Move[] = moves.filter((m) => Math.hypot(m.d[0], m.d[1]) > 1e-9);
  const all: Move[] = [...queue];
  let guard = 0;
  while (queue.length && guard++ < 500) {
    const { from, d } = queue.shift()!;
    const dn = norm(d);
    for (const e0 of doc.ents) {
      if (e0.id === skip) continue;
      if (e0.t === "line") {
        const e = (done.get(e0.id) as LineEnt | undefined) ?? e0;
        const atA = near(e0.a, from);
        const atB = near(e0.b, from);
        if (!atA && !atB) continue;
        if (done.has(e0.id)) {
          // schon verschoben: nur noch den zweiten Endpunkt nachziehen, falls er noch am alten Ort liegt
          if (atA && near(e.a, e0.a)) done.set(e0.id, { ...e, a: add(e.a, d) });
          if (atB && near(e.b, e0.b)) done.set(e0.id, { ...e, b: add(e.b, d) });
          continue;
        }
        const u = norm(sub(e0.b, e0.a));
        const other = atA ? e0.b : e0.a;
        const parallel = Math.abs(cross(u, dn)) < 1e-4;
        if (!stretch || parallel || isPinned(other)) {
          done.set(e0.id, atA ? { ...e0, a: add(e0.a, d) } : { ...e0, b: add(e0.b, d) });
        } else {
          done.set(e0.id, { ...e0, a: add(e0.a, d), b: add(e0.b, d) });
          const m = { from: other, d };
          queue.push(m);
          all.push(m);
        }
      } else if (e0.t === "arc" && !done.has(e0.id)) {
        const [P0, P1] = arcEnds(e0);
        const at0 = near(P0, from);
        const at1 = near(P1, from);
        if (!at0 && !at1) continue;
        const other = at0 ? P1 : P0;
        if (!stretch || isPinned(other)) continue;
        done.set(e0.id, { ...e0, c: add(e0.c, d) });
        const m = { from: other, d };
        queue.push(m);
        all.push(m);
      } else if (e0.t === "poly") {
        if (!e0.pts.some((p) => near(p, from))) continue;
        const e = (done.get(e0.id) as typeof e0 | undefined) ?? e0;
        done.set(e0.id, { ...e, pts: e.pts.map((p, i) => (near(e0.pts[i]!, from) ? add(p, d) : p)) });
      }
    }
  }
  // Maße an bewegten Punkten nachziehen
  for (const e of doc.ents) {
    if (e.t !== "dim" || e.k === "ang" || e.k === "r" || e.k === "d") continue;
    const ma = all.find((m) => near(m.from, e.a));
    const mb = all.find((m) => near(m.from, e.b));
    if (ma || mb) done.set(e.id, { ...e, a: ma ? add(e.a, ma.d) : e.a, b: mb ? add(e.b, mb.d) : e.b });
  }
  return [...done.values()];
}

/** Kanten, die an einem Punkt anschließen (für die Vorschau) */
export function joinedSegs(doc: DrawingDoc, p: P, skip: string): [P, P][] {
  const out: [P, P][] = [];
  for (const e of doc.ents) {
    if (e.id === skip) continue;
    if (e.t === "line" && (dist(e.a, p) < JOIN_TOL || dist(e.b, p) < JOIN_TOL)) out.push([e.a, e.b]);
  }
  return out;
}

/**
 * Neue Linie liegt ganz auf einer vorhandenen (gleiche Richtung, beide Enden auf ihr): die vorhandene Linie wird an den Enden der
 * neuen in Stücke geteilt, statt dass zwei Linien ineinander liegen. Es entsteht eine Abzweigung (Knoten) an diesem Punkt.
 * Das Stück, das der neuen Linie entspricht, behält ihre Eigenschaften, die übrigen Stücke die der alten Linie.
 * Gibt null zurück, wenn nichts zu teilen ist (die Linie liegt nicht auf einer anderen oder deckt sie genau).
 */
export function splitOverlap(doc: DrawingDoc, ne: LineEnt): { add: LineEnt[]; remove: string[] } | null {
  const len = dist(ne.a, ne.b);
  if (len < 1e-9) return null;
  for (const L of doc.ents) {
    if (L.t !== "line" || L.id === ne.id) continue;
    const ll = dist(L.a, L.b);
    if (ll < 1e-9) continue;
    const u = norm(sub(L.b, L.a));
    // beide Enden der neuen Linie müssen auf der Geraden der alten liegen und zwischen ihren Enden
    const par = (p: P) => dot(sub(p, L.a), u);
    const off = (p: P) => Math.abs(cross(sub(p, L.a), u));
    if (off(ne.a) > JOIN_TOL || off(ne.b) > JOIN_TOL) continue;
    const ta = par(ne.a);
    const tb = par(ne.b);
    if (Math.min(ta, tb) < -JOIN_TOL || Math.max(ta, tb) > ll + JOIN_TOL) continue;
    const cuts = [ta, tb].filter((t) => t > JOIN_TOL && t < ll - JOIN_TOL).sort((x, y) => x - y);
    if (!cuts.length) continue;
    const stops = [0, ...cuts.filter((t, i) => i === 0 || t - cuts[i - 1]! > JOIN_TOL), ll];
    const at = (t: number): P => (t <= 0 ? L.a : t >= ll ? L.b : add(L.a, mul(u, t)));
    const out: LineEnt[] = [];
    for (let i = 0; i + 1 < stops.length; i++) {
      const a = at(stops[i]!);
      const b = at(stops[i + 1]!);
      const same = (dist(a, ne.a) < JOIN_TOL && dist(b, ne.b) < JOIN_TOL) || (dist(a, ne.b) < JOIN_TOL && dist(b, ne.a) < JOIN_TOL);
      // br: Abzweigung, die Stücke bleiben getrennt und werden nicht wieder zu einer Linie verbunden
      if (same) out.push({ ...ne, a, b, br: true });
      else out.push({ ...L, id: out.length === 0 ? L.id : eid(), a, b, br: true });
    }
    // das Stück der neuen Linie, das schon in einem alten Stück steckt, gibt es nur einmal
    return { add: out, remove: [L.id] };
  }
  return null;
}

/** Linie in n gleich lange Linien teilen; die erste behält die Kennung, die Stücke bleiben getrennt (br) */
export function divideLine(l: LineEnt, n: number): LineEnt[] {
  const k = Math.max(2, Math.min(200, Math.round(n)));
  const out: LineEnt[] = [];
  for (let i = 0; i < k; i++) {
    const at = (t: number): P => (t <= 0 ? l.a : t >= 1 ? l.b : [l.a[0] + (l.b[0] - l.a[0]) * t, l.a[1] + (l.b[1] - l.a[1]) * t]);
    out.push({ ...l, id: i === 0 ? l.id : eid(), a: at(i / k), b: at((i + 1) / k), br: true });
  }
  return out;
}
