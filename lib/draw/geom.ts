import type { Ent, Geo, P } from "./types";

export const TAU = Math.PI * 2;
export const EPS = 1e-9;

export const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]];
export const mul = (a: P, k: number): P => [a[0] * k, a[1] * k];
export const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1];
export const cross = (a: P, b: P) => a[0] * b[1] - a[1] * b[0];
export const len = (a: P) => Math.hypot(a[0], a[1]);
export const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const norm = (a: P): P => {
  const l = len(a);
  return l < EPS ? [0, 0] : [a[0] / l, a[1] / l];
};
export const perp = (a: P): P => [-a[1], a[0]];
export const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
export const polar = (c: P, r: number, a: number): P => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
export const angOf = (v: P) => Math.atan2(v[1], v[0]);
export const rot = (p: P, c: P, a: number): P => {
  const s = Math.sin(a);
  const k = Math.cos(a);
  const x = p[0] - c[0];
  const y = p[1] - c[1];
  return [c[0] + x * k - y * s, c[1] + x * s + y * k];
};
export const angN = (a: number) => {
  const r = a % TAU;
  return r < 0 ? r + TAU : r;
};
export const sweep = (a0: number, a1: number) => {
  const s = angN(a1 - a0);
  return s < EPS ? TAU : s;
};
export const onArc = (a: number, a0: number, a1: number, tol = 1e-7) => angN(a - a0) <= sweep(a0, a1) + tol;
export const same = (a: P, b: P, tol = 1e-6) => Math.abs(a[0] - b[0]) < tol && Math.abs(a[1] - b[1]) < tol;

export type Curve = { k: "s"; a: P; b: P } | { k: "a"; c: P; r: number; a0: number; a1: number; full: boolean };

export function curves(e: Geo): Curve[] {
  switch (e.t) {
    case "line":
      return [{ k: "s", a: e.a, b: e.b }];
    case "poly": {
      const out: Curve[] = [];
      for (let i = 0; i + 1 < e.pts.length; i++) out.push({ k: "s", a: e.pts[i]!, b: e.pts[i + 1]! });
      if (e.closed && e.pts.length > 2) out.push({ k: "s", a: e.pts[e.pts.length - 1]!, b: e.pts[0]! });
      return out;
    }
    case "circle":
      return [{ k: "a", c: e.c, r: e.r, a0: 0, a1: TAU, full: true }];
    case "arc":
      return [{ k: "a", c: e.c, r: e.r, a0: e.a0, a1: e.a1, full: false }];
  }
}

export function lineLine(a: P, b: P, c: P, d: P, infinite = false): P | null {
  const r = sub(b, a);
  const s = sub(d, c);
  const den = cross(r, s);
  if (Math.abs(den) < EPS) return null;
  const t = cross(sub(c, a), s) / den;
  const u = cross(sub(c, a), r) / den;
  if (!infinite && (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9)) return null;
  return add(a, mul(r, t));
}

function lineCircle(a: P, b: P, c: P, r: number, infinite = false): P[] {
  const d = sub(b, a);
  const f = sub(a, c);
  const A = dot(d, d);
  const B = 2 * dot(f, d);
  const C = dot(f, f) - r * r;
  let disc = B * B - 4 * A * C;
  if (A < EPS || disc < -1e-9) return [];
  disc = Math.max(0, disc);
  const sq = Math.sqrt(disc);
  const ts = disc < 1e-12 ? [-B / (2 * A)] : [(-B - sq) / (2 * A), (-B + sq) / (2 * A)];
  return ts.filter((t) => infinite || (t >= -1e-9 && t <= 1 + 1e-9)).map((t) => add(a, mul(d, t)));
}

function circleCircle(c1: P, r1: number, c2: P, r2: number): P[] {
  const d = dist(c1, c2);
  if (d < EPS || d > r1 + r2 + 1e-9 || d < Math.abs(r1 - r2) - 1e-9) return [];
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
  const p = add(c1, mul(sub(c2, c1), a / d));
  const o = mul(perp(norm(sub(c2, c1))), h);
  return h < 1e-9 ? [p] : [add(p, o), sub(p, o)];
}

const inArc = (c: Curve, p: P) => c.k !== "a" || c.full || onArc(angOf(sub(p, c.c)), c.a0, c.a1);

export function intersect(c1: Curve, c2: Curve, infinite = false): P[] {
  let pts: P[] = [];
  if (c1.k === "s" && c2.k === "s") {
    const p = lineLine(c1.a, c1.b, c2.a, c2.b, infinite);
    pts = p ? [p] : [];
  } else if (c1.k === "s" && c2.k === "a") pts = lineCircle(c1.a, c1.b, c2.c, c2.r, infinite).filter((p) => inArc(c2, p));
  else if (c1.k === "a" && c2.k === "s") pts = lineCircle(c2.a, c2.b, c1.c, c1.r, infinite).filter((p) => inArc(c1, p));
  else if (c1.k === "a" && c2.k === "a") pts = circleCircle(c1.c, c1.r, c2.c, c2.r).filter((p) => inArc(c1, p) && inArc(c2, p));
  return pts;
}

export function nearestOnCurve(c: Curve, p: P): { p: P; d: number } {
  if (c.k === "s") {
    const d = sub(c.b, c.a);
    const l2 = dot(d, d);
    const t = l2 < EPS ? 0 : Math.max(0, Math.min(1, dot(sub(p, c.a), d) / l2));
    const q = add(c.a, mul(d, t));
    return { p: q, d: dist(p, q) };
  }
  const a = angOf(sub(p, c.c));
  if (c.full || onArc(a, c.a0, c.a1)) {
    const q = polar(c.c, c.r, a);
    return { p: q, d: dist(p, q) };
  }
  const e0 = polar(c.c, c.r, c.a0);
  const e1 = polar(c.c, c.r, c.a1);
  return dist(p, e0) < dist(p, e1) ? { p: e0, d: dist(p, e0) } : { p: e1, d: dist(p, e1) };
}

export function segDist(p: P, a: P, b: P) {
  return nearestOnCurve({ k: "s", a, b }, p).d;
}

export function polyArea(pts: P[]) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

export function inPoly(p: P, pts: P[]) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i]!;
    const b = pts[j]!;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

export function inLoops(p: P, loops: P[][]) {
  let n = 0;
  for (const l of loops) if (inPoly(p, l)) n++;
  return n % 2 === 1;
}

export function arcPts(c: P, r: number, a0: number, a1: number, maxErr = 0.02): P[] {
  const sw = sweep(a0, a1);
  const step = r > maxErr ? 2 * Math.acos(Math.max(-1, 1 - maxErr / r)) : sw;
  const n = Math.max(2, Math.min(720, Math.ceil(sw / Math.max(step, 0.005))));
  const out: P[] = [];
  for (let i = 0; i <= n; i++) out.push(polar(c, r, a0 + (sw * i) / n));
  return out;
}

export type Box = [number, number, number, number];

export function boxOfPts(pts: P[]): Box {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of pts) {
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
}

export function keyPoints(e: Ent): P[] {
  switch (e.t) {
    case "line":
      return [e.a, e.b];
    case "poly":
      return e.pts;
    case "circle":
      return [e.c, [e.c[0] - e.r, e.c[1] - e.r], [e.c[0] + e.r, e.c[1] + e.r]];
    case "arc":
      return [e.c, ...arcPts(e.c, e.r, e.a0, e.a1, e.r / 50)];
    case "text":
      return [e.p];
    case "dim":
      return [e.a, e.b, e.o, ...(e.c ? [e.c] : [])];
    case "hatch":
      return e.loops.flat();
    case "sect":
      return [e.a, e.b];
    case "xline":
      return [e.p];
    case "leader":
      return [e.a, e.b];
    case "bom":
      return [e.p];
    case "pos":
      return [e.a, e.b];
    case "fast":
      return [e.a, e.b];
    case "grain":
      return [e.a, e.b];
    case "surf":
      return [e.p];
    case "glue":
      return [e.a, e.b, e.at];
    case "hw":
      return [e.p];
    case "detail":
      return [e.c, [e.c[0] - e.r, e.c[1] - e.r], [e.c[0] + e.r, e.c[1] + e.r]];
  }
}

export function entBox(e: Ent): Box {
  return boxOfPts(keyPoints(e));
}

export function mapEnt(e: Ent, f: (p: P) => P, angF: (a: number) => number, mirror: boolean): Ent {
  switch (e.t) {
    case "line":
      return { ...e, a: f(e.a), b: f(e.b) };
    case "poly":
      return { ...e, pts: e.pts.map(f) };
    case "circle":
      return { ...e, c: f(e.c) };
    case "arc": {
      const a0 = angF(e.a0);
      const a1 = angF(e.a1);
      return mirror ? { ...e, c: f(e.c), a0: angN(a1), a1: angN(a0) } : { ...e, c: f(e.c), a0: angN(a0), a1: angN(a1) };
    }
    case "text": {
      const r = angF((e.rot * Math.PI) / 180);
      let deg = ((r * 180) / Math.PI) % 360;
      if (deg < 0) deg += 360;
      if (mirror && deg > 90 && deg <= 270) deg = (deg + 180) % 360;
      return { ...e, p: f(e.p), rot: Math.round(deg * 1000) / 1000 };
    }
    case "dim":
      return { ...e, a: f(e.a), b: f(e.b), o: f(e.o), ...(e.c ? { c: f(e.c) } : {}) };
    case "hatch": {
      const lp = e.mat?.lp;
      const mlp = lp ? Object.fromEntries(Object.entries(lp).map(([k, v]) => [k, v ? f(v) : v])) : undefined;
      return {
        ...e,
        loops: e.loops.map((l) => l.map(f)),
        ang: ((angF((e.ang * Math.PI) / 180) * 180) / Math.PI + 360) % 180,
        ...(e.seed ? { seed: f(e.seed) } : {}),
        ...(e.mat ? { mat: { ...e.mat, ...(mlp ? { lp: mlp } : {}) } } : {}),
      };
    }
    case "sect":
      return { ...e, a: f(e.a), b: f(e.b), side: mirror ? ((-e.side) as 1 | -1) : e.side };
    case "xline":
      return { ...e, p: f(e.p), ang: angN(angF(e.ang)) % Math.PI };
    case "leader":
      return { ...e, a: f(e.a), b: f(e.b) };
    case "bom":
      return { ...e, p: f(e.p) };
    case "pos":
      return { ...e, a: f(e.a), b: f(e.b) };
    case "fast":
      return { ...e, a: f(e.a), b: f(e.b), ...(e.lp ? { lp: f(e.lp) } : {}) };
    case "grain":
      return { ...e, a: f(e.a), b: f(e.b) };
    case "surf": {
      const q = f(e.p);
      const t = f([e.p[0] + Math.cos(e.ang), e.p[1] + Math.sin(e.ang)]);
      return { ...e, p: q, ang: Math.atan2(t[1] - q[1], t[0] - q[0]) };
    }
    case "glue":
      return { ...e, a: f(e.a), b: f(e.b), at: f(e.at), ...(e.lp ? { lp: f(e.lp) } : {}) };
    case "hw": {
      const q = f(e.p);
      const t = f([e.p[0] + Math.cos(e.ang), e.p[1] + Math.sin(e.ang)]);
      return { ...e, p: q, ang: Math.atan2(t[1] - q[1], t[0] - q[0]), ...(mirror ? { flip: !e.flip } : {}), ...(e.lp ? { lp: f(e.lp) } : {}) };
    }
    case "detail": {
      const c = f(e.c);
      const q = f([e.c[0] + e.r, e.c[1]]);
      return { ...e, c, r: Math.hypot(q[0] - c[0], q[1] - c[1]) };
    }
  }
}

export function scaleEnt(e: Ent, c: P, k: number): Ent {
  const f = (p: P): P => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k];
  const m = mapEnt(e, f, (a) => a, false);
  if (m.t === "circle" || m.t === "arc") return { ...m, r: m.r * k };
  if (m.t === "dim" && m.k !== "ang") return { ...m, scl: (m.scl ?? 1) * k };
  return m;
}

export const translate = (e: Ent, d: P) => mapEnt(e, (p) => add(p, d), (a) => a, false);
export const rotate = (e: Ent, c: P, a: number) => mapEnt(e, (p) => rot(p, c, a), (x) => x + a, false);
export function mirror(e: Ent, a: P, b: P): Ent {
  const ax = angOf(sub(b, a));
  const f = (p: P): P => {
    const d = sub(p, a);
    const u: P = [Math.cos(ax), Math.sin(ax)];
    const proj = mul(u, dot(d, u));
    return add(a, sub(mul(proj, 2), d));
  };
  const e2 = mapEnt(e, f, (x) => 2 * ax - x, true);
  if (e2.t === "dim" && (e2.k === "h" || e2.k === "v")) {
    const h = Math.abs(Math.cos(ax)) < 1e-9 || Math.abs(Math.sin(ax)) < 1e-9;
    if (!h) return { ...e2, k: "al" };
  }
  return e2;
}

export function geoLength(e: Geo) {
  return curves(e).reduce((s, c) => s + (c.k === "s" ? dist(c.a, c.b) : c.r * (c.full ? TAU : sweep(c.a0, c.a1))), 0);
}

export function fmtNum(v: number, dec = 1) {
  const f = 10 ** dec;
  let r = Math.round(v * f) / f;
  if (Object.is(r, -0)) r = 0;
  return String(r).replace(".", ",");
}

export function parseNum(s: string): number | null {
  const t = s.trim().replace(",", ".");
  if (!t) return null;
  if (!/^[-+]?(\d+\.?\d*|\.\d+)([*/][-+]?(\d+\.?\d*|\.\d+))*$/.test(t)) {
    const v = Number(t);
    return Number.isFinite(v) ? v : null;
  }
  const parts = t.split(/([*/])/);
  let v = Number(parts[0]);
  for (let i = 1; i < parts.length; i += 2) {
    const n = Number(parts[i + 1]);
    v = parts[i] === "*" ? v * n : v / n;
  }
  return Number.isFinite(v) ? v : null;
}
