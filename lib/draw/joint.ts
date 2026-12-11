import { add, boxOfPts, dist, dot, inLoops, mul, perp, sub } from "./geom";
import { findRegion } from "./hatch";
import { DOWEL_KINDS, FAST_SIZES } from "./material";
import type { DrawingDoc, FastEnt, FastKind, HatchEnt, P } from "./types";

// Fugen erkennen: die Kante, an der zwei Teile aneinanderstoßen, und Verbinder passend dazu setzen

export type Part = { loops: P[][]; hatch?: HatchEnt };
export type Joint = { a: P; b: P; u: P; n: P; p1: Part; p2: Part; e1: number; e2: number };

const segsOf = (loops: P[][]) => loops.flatMap((l) => l.map((p, i) => [p, l[(i + 1) % l.length]!] as [P, P]));

function partAt(doc: DrawingDoc, q: P, scale: number, hatched: boolean): Part | null {
  const h = [...doc.ents].reverse().find((e): e is HatchEnt => e.t === "hatch" && !!e.mat && inLoops(q, e.loops));
  if (h) return { loops: h.loops, hatch: h };
  if (hatched) return null;
  const loops = findRegion(doc, q, scale);
  return loops ? { loops } : null;
}

/** Abstand vom Punkt c in Richtung d bis zum Rand des Teils */
function extent(part: Part, c: P, d: P): number {
  let best = Infinity;
  for (const [a, b] of segsOf(part.loops)) {
    const e = sub(b, a);
    const den = d[0] * e[1] - d[1] * e[0];
    if (Math.abs(den) < 1e-12) continue;
    const w = sub(a, c);
    const t = (w[0] * e[1] - w[1] * e[0]) / den;
    const s = (w[0] * d[1] - w[1] * d[0]) / den;
    if (t > 1e-6 && s >= -1e-9 && s <= 1 + 1e-9) best = Math.min(best, t);
  }
  return best;
}

/** Bereich der Fuge auf der Linie (Projektion t entlang u) */
function onLine(part: Part, o: P, u: P, tol: number): [number, number][] {
  const out: [number, number][] = [];
  const n = perp(u);
  for (const [a, b] of segsOf(part.loops)) {
    if (Math.abs(dot(sub(a, o), n)) > tol || Math.abs(dot(sub(b, o), n)) > tol) continue;
    const ta = dot(sub(a, o), u), tb = dot(sub(b, o), u);
    if (Math.abs(ta - tb) > 1e-9) out.push([Math.min(ta, tb), Math.max(ta, tb)]);
  }
  return out;
}

export function findJoint(doc: DrawingDoc, p: P, scale: number, tolModel: number): Joint | null {
  const hatched = doc.ents.some((e) => e.t === "hatch" && !!e.mat);
  // nächste Kante: aus Werkstoff-Schraffuren, sonst aus allen Linien
  const segs: [P, P][] = [];
  if (hatched) for (const e of doc.ents) if (e.t === "hatch" && e.mat) segs.push(...segsOf(e.loops));
  for (const e of doc.ents) {
    if (e.t === "line" && (e.lt === "breit" || e.lt === "schmal" || e.lt === "sehrbreit")) segs.push([e.a, e.b]);
    else if (e.t === "poly" && (e.lt === "breit" || e.lt === "schmal" || e.lt === "sehrbreit")) for (let i = 0; i + 1 < e.pts.length + (e.closed ? 1 : 0); i++) segs.push([e.pts[i]!, e.pts[(i + 1) % e.pts.length]!]);
  }
  let best: { a: P; b: P; q: P; d: number } | null = null;
  for (const [a, b] of segs) {
    const ab = sub(b, a);
    const l2 = dot(ab, ab);
    if (l2 < 1e-12) continue;
    const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2));
    const q = add(a, mul(ab, t));
    const d = dist(p, q);
    if (d <= tolModel && (!best || d < best.d)) best = { a, b, q, d };
  }
  if (!best) return null;
  const L = dist(best.a, best.b);
  const u: P = [(best.b[0] - best.a[0]) / L, (best.b[1] - best.a[1]) / L];
  const n = perp(u);
  const eps = Math.min(0.2, tolModel / 4);
  const p1 = partAt(doc, add(best.q, mul(n, -eps)), scale, hatched);
  const p2 = partAt(doc, add(best.q, mul(n, eps)), scale, hatched);
  if (!p1 || !p2 || (p1.hatch && p1.hatch === p2.hatch)) return null;
  // gemeinsamer Abschnitt auf der Linie, der die Tippstelle enthält
  const tolL = Math.max(1e-4, eps / 4);
  const r1 = onLine(p1, best.q, u, tolL), r2 = onLine(p2, best.q, u, tolL);
  let lo = -Infinity, hi = Infinity;
  const hit = (rs: [number, number][]) => rs.filter(([x, y]) => x <= 1e-6 && y >= -1e-6);
  const h1 = hit(r1), h2 = hit(r2);
  if (!h1.length || !h2.length) return null;
  // zusammenhängende Abschnitte verbinden
  const span = (rs: [number, number][], seed: [number, number]) => {
    let [x, y] = seed;
    let grew = true;
    while (grew) {
      grew = false;
      for (const [a, b] of rs) if (a <= y + 1e-6 && b >= x - 1e-6 && (a < x - 1e-9 || b > y + 1e-9)) (x = Math.min(x, a)), (y = Math.max(y, b)), (grew = true);
    }
    return [x, y] as const;
  };
  const s1 = span(r1, h1[0]!), s2 = span(r2, h2[0]!);
  lo = Math.max(s1[0], s2[0]);
  hi = Math.min(s1[1], s2[1]);
  if (hi - lo < 1e-3) return null;
  const a = add(best.q, mul(u, lo)), b = add(best.q, mul(u, hi));
  const c = add(best.q, mul(u, (lo + hi) / 2));
  return { a, b, u, n, p1, p2, e1: extent(p1, c, mul(n, -1)), e2: extent(p2, c, n) };
}

export type JointPlan = { a: P; b: P; L: number; place: "mitte" | "ende"; warn: string[]; note: string };

const nearestSize = (sizes: number[] | undefined, want: number, max: number, cur?: number) => {
  const ok = (sizes ?? []).filter((s) => s <= max + 1e-9);
  if (!ok.length) return Math.max(1, Math.floor(max));
  if (cur && ok.includes(cur)) return cur;
  return ok.reduce((m, s) => (Math.abs(s - want) < Math.abs(m - want) ? s : m), ok[0]!);
};

/** Längs- oder Hirnholz: Achse parallel zur Faser eines Vollholz-Teils (Faser in Schnittrichtung) */
function intoEndGrain(part: Part, axis: P): boolean {
  const m = part.hatch?.mat;
  if (!m || m.kind !== "vollholz" || m.faser === "quer") return false;
  const pts = part.loops[0] ?? [];
  const [x0, y0, x1, y1] = boxOfPts(pts);
  const long: P = x1 - x0 >= y1 - y0 ? [1, 0] : [0, 1];
  return Math.abs(dot(long, axis)) > 0.8;
}

/**
 * Verbinder an der Fuge. Verdeckte (Dübel, Domino, Flachdübel): Achse quer durch die Fuge, in beide Teile, mittig auf der Fuge.
 * Einseitige (Schraube, Nagel, Konfirmat): von außen durch das dünnere Teil ins andere, nicht durch.
 */
export function planJoint(j: Joint, kind: FastKind, cur: { L?: number; d?: number; flip?: boolean }, at?: P): JointPlan | null {
  const len = dist(j.a, j.b);
  let c: P = add(j.a, mul(j.u, len / 2));
  let note = "mittig auf der Fuge";
  if (at) {
    const t = Math.max(0, Math.min(len, dot(sub(at, j.a), j.u)));
    c = add(j.a, mul(j.u, t));
    note = "an der getippten Stelle";
  }
  const warn: string[] = [];
  const d = cur.d ?? 8;
  if (len < d + 2) warn.push(`Die Fuge ist nur ${fmt(len)} mm breit, der Verbinder (Ø ${fmt(d)}) passt kaum.`);
  const sizes = FAST_SIZES[kind]?.L;
  if (DOWEL_KINDS.includes(kind)) {
    // Bohrtiefe: dünnes Teil höchstens 2/3 der Dicke, dickes Teil bis kurz vor den Rand
    const max = (e: number) => (e < 40 ? Math.max(0, e - Math.max(4, e / 3)) : e - 5);
    const m1 = max(j.e1), m2 = max(j.e2);
    if (kind === "flach") {
      const L = Math.min(cur.L ?? 20, 2 * Math.min(m1, m2, 12));
      return { a: add(c, mul(j.n, -L / 2)), b: add(c, mul(j.n, L / 2)), L, place: "mitte", warn, note };
    }
    const L = nearestSize(sizes, 40, m1 + m2, cur.L && cur.L <= m1 + m2 ? cur.L : undefined);
    let d1 = Math.min(m1, L / 2), d2 = L - d1;
    if (d2 > m2) (d2 = m2), (d1 = L - d2);
    if (d1 > m1 + 1e-6) warn.push("Der Dübel ist für diese Teile zu lang.");
    const place = Math.abs(d1 - d2) < 0.01 ? "mitte" : "ende";
    return { a: add(c, mul(j.n, -d1)), b: add(c, mul(j.n, d2)), L, place, warn, note };
  }
  if (kind === "schraube" || kind === "nagel" || kind === "konfirmat") {
    // durch das dünnere Teil (oder umgedreht)
    let from = j.e1 <= j.e2 ? 1 : 2;
    if (cur.flip) from = from === 1 ? 2 : 1;
    const eA = from === 1 ? j.e1 : j.e2, eB = from === 1 ? j.e2 : j.e1;
    const dir = from === 1 ? j.n : mul(j.n, -1);
    const into = from === 1 ? j.p2 : j.p1;
    const max = eA + eB - 3;
    const want = kind === "konfirmat" ? 50 : kind === "nagel" ? eA * 3 : eA * 2.5;
    // eigene Länge nur, wenn sie mindestens so tief wie das erste Teil dick ist ins zweite greift
    const keep = cur.L && cur.L <= max && cur.L - eA >= Math.min(eA, eB - 3) ? cur.L : undefined;
    const L = nearestSize(sizes, want, max, keep);
    if (eA + 1e-6 >= L) warn.push("Der Verbinder ist kürzer als das Teil, durch das er geht.");
    if (eB < 12) warn.push(`Das zweite Teil ist nur ${fmt(eB)} mm tief, da hält kaum etwas.`);
    if (intoEndGrain(into, dir)) warn.push("Die Schraube geht ins Hirnholz, dort hält sie schlecht. Besser Dübel oder quer zur Faser.");
    const a = sub(c, mul(dir, eA));
    return { a, b: add(a, mul(dir, L)), L, place: "ende", warn, note: note + (from === 1 ? "" : "") };
  }
  return null;
}

export const JOINT_KINDS: FastKind[] = ["duebel", "domino", "flach", "schraube", "nagel", "konfirmat"];

const fmt = (v: number) => (Math.round(v * 10) / 10).toString().replace(".", ",");

export type { FastEnt };
