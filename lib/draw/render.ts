import { add, angN, angOf, arcPts, dist, dot, fmtNum, inLoops, mid, mul, norm, onArc, perp, polar, rot, sub, sweep, TAU } from "./geom";
import { dashRuns, ISO_PATTERN } from "./dash";
import { hatchLines } from "./hatch";
import { coatLabel, coatShort, dowelThick, EDGE_D, edgeLabel, fastHole, isUmriss, fastLabel, mainLabel, panelFrame, type Frame } from "./material";
import { textStrokes, textWidth } from "./text";
import { BOM_COLS, BOM_HEAD, FORMATS, layerOf, type BomEnt, type DetailEnt, type DimEnt, type FastEnt, type GlueEnt, type GrainEnt, type HatchEnt, type HwEnt, type LeaderEnt, type PosEnt, type SurfEnt, type DrawingDoc, type Ent, type LayerId, type LineType, type P, type SectEnt, type Sheet } from "./types";

/** breaks: Punktindizes, an denen ein neuer Teilzug beginnt (gestrichelte Linien) */
export type Prim = { pts: number[]; w: number; dash?: number[]; breaks?: number[]; fill?: boolean; closed?: boolean; hl?: boolean; role?: LayerId };

export type Xf = { s: number; ox: number; oy: number; W: number; H: number };

export const FRAME = { left: 20, other: 10 };
export const TB = { w: 180, h: 31 };
/** Schriftfeld der Berufsschule: 2 Zeilen à 16 mm */
export const TB_SCHULE = { w: 180, h: 32 };
export const tbKind = (sh: Sheet) => sh.tb ?? "schule";
export const tbSize = (sh: Sheet) => (tbKind(sh) === "schule" ? TB_SCHULE : TB);

export function sheetSize(sh: Sheet): [number, number] {
  if (sh.format === "frei") return sh.size ?? [297, 210];
  const [a, b] = FORMATS[sh.format];
  return sh.orient === "quer" ? [b, a] : [a, b];
}

export const frameOn = (sh: Sheet) => sh.frame !== false;

export function sheetXf(sh: Sheet): Xf {
  const [W, H] = sheetSize(sh);
  const f = frameOn(sh);
  return { s: sh.scale[0] / sh.scale[1], ox: (f ? FRAME.left : 0) + (sh.off?.[0] ?? 0), oy: (f ? FRAME.other : 0) + (sh.off?.[1] ?? 0), W, H };
}

export const toPaper = (xf: Xf, p: P): P => [xf.ox + p[0] * xf.s, xf.H - (xf.oy + p[1] * xf.s)];
export const fromPaper = (xf: Xf, q: P): P => [(q[0] - xf.ox) / xf.s, (xf.H - q[1] - xf.oy) / xf.s];
const up = (xf: Xf, p: P): P => [xf.ox + p[0] * xf.s, xf.oy + p[1] * xf.s];

export function widths(g: number) {
  return { breit: g, sehrbreit: g * 2, schmal: g / 2, text: g <= 0.35 ? 2.5 : 3.5 };
}

export type Dash = { pat: readonly number[]; k: number };

export function lineStyle(lt: LineType, g: number, k = 1): { w: number; dash?: Dash } {
  const W = widths(g);
  const pat = lt === "verdeckt" || lt === "mittel" || lt === "zweipunkt" ? ISO_PATTERN[lt] : undefined;
  switch (lt) {
    case "breit":
      return { w: W.breit };
    case "sehrbreit":
      return { w: W.sehrbreit };
    case "hilfs":
      return { w: 0.13 };
    default:
      return { w: W.schmal, dash: pat ? { pat, k } : undefined };
  }
}

function seeded(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

export function wobble(pts: P[], seed: string, amp = 0.18, step = 1.6): P[] {
  const rnd = seeded(seed);
  const out: P[] = [];
  let ph = rnd() * 10;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const L = dist(a, b);
    const n = Math.max(1, Math.ceil(L / step));
    const nn = perp(norm(sub(b, a)));
    for (let j = 0; j < n; j++) {
      const t = j / n;
      const off = i === 0 && j === 0 ? 0 : Math.sin(ph) * amp * 0.6 + (rnd() - 0.5) * amp * 0.5;
      ph += 0.9 + rnd() * 0.5;
      out.push(add([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], mul(nn, off)));
    }
  }
  if (pts.length) out.push(pts[pts.length - 1]!);
  return out;
}

class Out {
  prims: Prim[] = [];
  /** eigene Ebene für Teile eines Objekts (Werkstoff-Hinweis, Furnier, Kante) */
  role: LayerId | undefined;
  constructor(public H: number, public slant = false) {}
  path(pts: P[], w: number, o?: { dash?: Dash; closed?: boolean; fill?: boolean }) {
    if (pts.length < 2) return;
    if (o?.dash) {
      const src = o.closed ? [...pts, pts[0]!] : pts;
      const parts = dashRuns(src, o.dash.pat, w, o.dash.k);
      const flat: number[] = [];
      const breaks: number[] = [];
      for (const part of parts) {
        if (flat.length) breaks.push(flat.length / 2);
        for (const [x, y] of part) flat.push(x, this.H - y);
      }
      if (flat.length >= 4) this.prims.push({ pts: flat, w, ...(breaks.length ? { breaks } : {}), ...(this.role ? { role: this.role } : {}) });
      return;
    }
    const flat: number[] = [];
    for (const [x, y] of pts) flat.push(x, this.H - y);
    this.prims.push({ pts: flat, w, ...(o?.closed ? { closed: true } : {}), ...(o?.fill ? { fill: true } : {}), ...(this.role ? { role: this.role } : {}) });
  }
  text(s: string, at: P, h: number, rotDeg: number, al: "l" | "c" | "r" = "l", valign: "base" | "mid" = "base") {
    if (!s) return;
    const { lines, width } = textStrokes(s, h, this.slant);
    const dx = al === "c" ? -width / 2 : al === "r" ? -width : 0;
    const dy = valign === "mid" ? -h / 2 : 0;
    const a = (rotDeg * Math.PI) / 180;
    for (const ln of lines) this.path(ln.map((p) => add(at, rot([p[0] + dx, p[1] + dy], [0, 0], a))), h / 10);
  }
  arrow(tip: P, dir: P, L: number) {
    const d = norm(dir);
    const n = perp(d);
    const h = L * Math.tan((15 * Math.PI) / 180);
    const base = sub(tip, mul(d, L));
    this.path([tip, add(base, mul(n, h)), sub(base, mul(n, h))], 0.05, { closed: true, fill: true });
  }
}

export const readable = (a: number) => {
  let d = ((a * 180) / Math.PI) % 360;
  if (d < 0) d += 360;
  if (d > 90.001 && d <= 270.001) d -= 180;
  if (d > 270) d -= 360;
  return d;
};

export function dimValue(e: DimEnt): number {
  return e.k === "ang" ? rawDim(e) : rawDim(e) / (e.scl ?? 1);
}

function rawDim(e: DimEnt): number {
  switch (e.k) {
    case "h":
      return Math.abs(e.b[0] - e.a[0]);
    case "v":
      return Math.abs(e.b[1] - e.a[1]);
    case "al":
      return dist(e.a, e.b);
    case "d":
      return 2 * dist(e.c ?? e.a, e.a);
    case "r":
      return dist(e.c ?? e.a, e.a);
    case "ang": {
      const s = angSector(e);
      return (s.sw * 180) / Math.PI;
    }
  }
}

export function angSector(e: DimEnt) {
  const c = e.c ?? e.a;
  const d1 = angOf(sub(e.a, c));
  const d2 = angOf(sub(e.b, c));
  const rays = [d1, d1 + Math.PI, d2, d2 + Math.PI].map(angN).sort((x, y) => x - y);
  const ao = angN(angOf(sub(e.o, c)));
  let start = rays[rays.length - 1]!;
  let end = rays[0]! + TAU;
  for (let i = 0; i < rays.length; i++) {
    const r0 = rays[i]!;
    const r1 = i + 1 < rays.length ? rays[i + 1]! : rays[0]! + TAU;
    const x = ao < r0 ? ao + TAU : ao;
    if (x >= r0 && x <= r1) {
      start = r0;
      end = r1;
      break;
    }
  }
  return { c, a0: angN(start), sw: end - start };
}

export function dimText(e: DimEnt, dec = 1): string {
  const v = dimValue(e);
  const val = e.k === "ang" ? fmtNum(v, Math.max(dec, 1)) + "°" : (e.k === "d" ? "Ø" : e.k === "r" ? "R" : "") + fmtNum(v, dec);
  if (e.txt === undefined || e.txt === "") return val;
  return e.txt.includes("<>") ? e.txt.replace("<>", val) : e.txt;
}

function renderDim(o: Out, xf: Xf, sh: Sheet, e: DimEnt) {
  const W = widths(sh.group);
  const st = sh.style;
  const th = e.h ?? st.textH;
  const thin = W.schmal;
  const slash = st.term === "slash";
  const dotT = st.term === "dot";
  const gap = st.extGap;
  const over = st.extOver;
  const AL = st.termLen;
  const label = dimText(e, st.dec);
  const tw = textWidth(label, th);
  const putText = (center: P, dirAng: number, side?: P) => {
    const deg = readable(dirAng);
    const r = (deg * Math.PI) / 180;
    const upv: P = [-Math.sin(r), Math.cos(r)];
    const sgn = side && dot(upv, side) < 0 ? -1 : 1;
    const base = add(center, mul(upv, sgn > 0 ? st.dimGap : -(st.dimGap + th)));
    o.text(label, base, th, deg, "c");
  };
  const term = (tip: P, inward: P, forceArrow = false) => {
    if (slash && !forceArrow) {
      const d = norm(inward);
      const s = rot(d, [0, 0], Math.PI / 4);
      const h = AL * 0.6;
      o.path([sub(tip, mul(s, h)), add(tip, mul(s, h))], W.breit * 0.7);
    } else if (dotT && !forceArrow) o.path(arcPts(tip, Math.max(0.35, AL * 0.2), 0, TAU, 0.02), 0.05, { closed: true, fill: true });
    else o.arrow(tip, mul(inward, -1), AL);
  };

  if (e.k === "h" || e.k === "v" || e.k === "al") {
    const A = up(xf, e.a);
    const B = up(xf, e.b);
    const O = up(xf, e.o);
    const u: P = e.k === "h" ? [1, 0] : e.k === "v" ? [0, 1] : norm(sub(B, A));
    if (u[0] === 0 && u[1] === 0) return;
    const n = perp(u);
    const A2 = add(A, mul(n, dot(sub(O, A), n)));
    const B2 = add(B, mul(n, dot(sub(O, B), n)));
    for (const [p, q] of [[A, A2], [B, B2]] as [P, P][]) {
      const v = sub(q, p);
      const L = Math.hypot(v[0], v[1]);
      if (L < 0.01) continue;
      const d = mul(v, 1 / L);
      const g0 = Math.min(gap, Math.max(0, L - 0.5));
      o.path([add(p, mul(d, g0)), add(q, mul(d, over))], thin);
    }
    const dl = sub(B2, A2);
    const L = Math.hypot(dl[0], dl[1]);
    if (L < 0.01) return;
    const d = mul(dl, 1 / L);
    const need = tw + (slash ? 2 : 2 * AL + 2);
    const outside = L < need;
    if (slash) {
      o.path([sub(A2, mul(d, over)), add(B2, mul(d, over))], thin);
      term(A2, d);
      term(B2, d);
    } else if (!outside) {
      o.path([A2, B2], thin);
      term(A2, d);
      term(B2, mul(d, -1));
    } else {
      o.path([sub(A2, mul(d, AL + 3)), add(B2, mul(d, AL + 3))], thin);
      term(A2, mul(d, -1));
      term(B2, d);
    }
    let center: P = add(A2, mul(d, L / 2));
    if (outside) center = add(B2, mul(d, (slash ? over : AL + 3) + tw / 2 + 1));
    putText(center, angOf(d));
    return;
  }

  if (e.k === "d" || e.k === "r") {
    const C = up(xf, e.c ?? e.a);
    const R = dist(e.c ?? e.a, e.a) * xf.s;
    const O = up(xf, e.o);
    let u = norm(sub(O, C));
    if (u[0] === 0 && u[1] === 0) u = [1, 0];
    const T = add(C, mul(u, R));
    const inside = dist(O, C) <= R + 0.01;
    const shelf = (tip: P, at: P, c: P) => {
      const dir = at[0] >= c[0] ? 1 : -1;
      const end: P = [at[0] + dir * (tw + 2), at[1]];
      o.path([tip, at, end], thin);
      o.arrow(tip, sub(tip, at), AL);
      o.text(label, [Math.min(at[0], end[0]) + 1, at[1] + st.dimGap], th, 0, "l");
    };
    if (e.k === "d") {
      const T2 = sub(C, mul(u, R));
      if (inside) {
        o.path([T2, T], thin);
        o.arrow(T, u, AL);
        o.arrow(T2, mul(u, -1), AL);
        putText(add(C, mul(u, Math.min(R * 0.5, dist(O, C)))), angOf(u));
      } else shelf(T, O, C);
    } else if (inside) {
      o.path([C, T], thin);
      o.arrow(T, u, AL);
      putText(add(C, mul(u, Math.max(tw / 2 + 0.5, Math.min(R - tw / 2 - AL, dist(O, C))))), angOf(u));
    } else shelf(T, O, C);
    return;
  }

  if (e.k === "ang") {
    const s = angSector(e);
    const C = up(xf, s.c);
    const R = dist(up(xf, e.o), C);
    if (R < 0.5) return;
    const pts = arcPts(C, R, s.a0, s.a0 + s.sw, 0.02);
    o.path(pts, thin);
    const e0 = polar(C, R, s.a0);
    const e1 = polar(C, R, s.a0 + s.sw);
    o.arrow(e0, [Math.sin(s.a0), -Math.cos(s.a0)], AL);
    o.arrow(e1, [-Math.sin(s.a0 + s.sw), Math.cos(s.a0 + s.sw)], AL);
    const legs: [P, number][] = [
      [up(xf, e.a), angOf(sub(e.a, s.c))],
      [up(xf, e.b), angOf(sub(e.b, s.c))],
    ];
    for (const ang of [s.a0, s.a0 + s.sw]) {
      let legLen = 0;
      for (const [p, a] of legs) if (Math.abs(angN(a - ang)) < 1e-6 || Math.abs(angN(a - ang) - TAU) < 1e-6) legLen = dist(p, C);
      if (R > legLen + 0.5) o.path([polar(C, legLen + (legLen > 0 ? gap : 0), ang), polar(C, R + over, ang)], thin);
    }
    const am = s.a0 + s.sw / 2;
    const mpt = polar(C, R, am);
    putText(mpt, am + Math.PI / 2, [Math.cos(am), Math.sin(am)]);
  }
}

function renderSect(o: Out, xf: Xf, sh: Sheet, e: SectEnt) {
  const W = widths(sh.group);
  const A = up(xf, e.a);
  const B = up(xf, e.b);
  const L = dist(A, B);
  if (L < 0.01) return;
  const u = norm(sub(B, A));
  const n = mul(perp(u), e.side);
  const end = Math.min(8, L / 2);
  o.path([A, add(A, mul(u, end))], W.breit);
  o.path([sub(B, mul(u, end)), B], W.breit);
  if (L > 2 * end + 1) o.path([add(A, mul(u, end)), sub(B, mul(u, end))], W.schmal, { dash: { pat: ISO_PATTERN.mittel, k: sh.style.dashScale } });
  const th = sh.style.viewH;
  // Pfeile zeigen in Blickrichtung auf die breiten Enden, Buchstaben stehen aufrecht vor den Enden
  for (const [p, sgn] of [[A, 1], [B, -1]] as [P, number][]) {
    const tip = add(p, mul(u, sgn * end * 0.45));
    const tail = sub(tip, mul(n, 7));
    o.path([tail, sub(tip, mul(n, 0.4))], W.schmal);
    o.arrow(tip, n, 2.5);
    const lab = sub(p, mul(u, sgn * (th * 0.55 + 1.5)));
    o.text(e.lab, lab, th, 0, "c", "mid");
  }
}

/** Linien außerhalb eines gedrehten Rechtecks behalten (Schraffur hinter Beschriftung aussparen) */
function cutBox(lines: P[][], c: P, ang: number, hw: number, hh: number): P[][] {
  const ca = Math.cos(-ang);
  const sa = Math.sin(-ang);
  const loc = (p: P): P => [(p[0] - c[0]) * ca - (p[1] - c[1]) * sa, (p[0] - c[0]) * sa + (p[1] - c[1]) * ca];
  const out: P[][] = [];
  for (const ln of lines) {
    let cur: P[] = [];
    for (let i = 0; i + 1 < ln.length; i++) {
      const A = ln[i]!;
      const B = ln[i + 1]!;
      const a = loc(A);
      const b = loc(B);
      const d: P = [b[0] - a[0], b[1] - a[1]];
      let t0 = 0;
      let t1 = 1;
      let inside = true;
      for (const [pp, q] of [[-d[0], a[0] + hw], [d[0], hw - a[0]], [-d[1], a[1] + hh], [d[1], hh - a[1]]] as [number, number][]) {
        if (Math.abs(pp) < 1e-12) {
          if (q < 0) inside = false;
        } else {
          const r = q / pp;
          if (pp < 0) t0 = Math.max(t0, r);
          else t1 = Math.min(t1, r);
        }
      }
      const lerp = (t: number): P => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
      if (!inside || t0 >= t1) {
        if (!cur.length) cur.push(A);
        cur.push(B);
        continue;
      }
      if (t0 > 1e-9) {
        if (!cur.length) cur.push(A);
        cur.push(lerp(t0));
      }
      if (cur.length > 1) out.push(cur);
      cur = [];
      if (t1 < 1 - 1e-9) cur.push(lerp(t1), B);
    }
    if (cur.length > 1) out.push(cur);
  }
  return out;
}

/** Hinweislinie: an Kante (Pfeil oder ohne), in Fläche (Punkt). Text mittig am Ende (ISO 128-22) oder auf einer Bezugslinie. */
function drawLeader(o: Out, sh: Sheet, A: P, B: P, s: string, end: "arrow" | "dot" | "none", dirX?: number, h?: number, edge = true) {
  const W = widths(sh.group);
  const st = sh.style;
  const th = h ?? st.noteH;
  const dir = dirX ?? (B[0] >= A[0] ? 1 : -1);
  const tw = textWidth(s, th);
  const term = end === "arrow" && edge && st.edgeTerm === "none" ? "none" : end;
  if (st.leadEnd === "linie") {
    const C: P = [B[0] + dir * (tw + 2), B[1]];
    o.path([A, B, C], W.schmal);
    o.text(s, [Math.min(B[0], C[0]) + 1, B[1] + st.noteGap], th, 0, "l");
  } else {
    // kurzes waagrechtes Stück, Text mittig dahinter
    const knee = Math.max(1, th * 0.6);
    const K: P = [B[0] + dir * knee, B[1]];
    o.path(dist(A, B) > 0.01 ? [A, B, K] : [B, K], W.schmal);
    o.text(s, [K[0] + dir * st.noteGap, B[1]], th, 0, dir > 0 ? "l" : "r", "mid");
  }
  if (dist(A, B) > 0.01) {
    if (term === "arrow") o.arrow(A, sub(A, B), st.termLen);
    if (term === "dot") o.path(arcPts(A, 0.6, 0, TAU, 0.02), 0.05, { closed: true, fill: true });
  }
}

/** Ausdehnung eines Hinweistexts ab dem Knickpunkt (Blatt-mm, y nach oben) */
export function leaderBox(sh: Sheet, B: P, s: string, dir: number, h?: number): [number, number, number, number] {
  const st = sh.style;
  const th = h ?? st.noteH;
  const tw = textWidth(s, th);
  if (st.leadEnd === "linie") {
    const x0 = dir > 0 ? B[0] : B[0] - tw - 2;
    return [x0, B[1], x0 + tw + 2, B[1] + st.noteGap + th];
  }
  const knee = Math.max(1, th * 0.6) + st.noteGap;
  const x0 = dir > 0 ? B[0] : B[0] - knee - tw;
  return [x0, B[1] - th / 2, x0 + knee + tw, B[1] + th / 2];
}

function specialHatch(f: Frame, pat: "glas" | "daemm"): P[][] {
  const at = (u: number, v: number): P => [f.c[0] + f.u[0] * u + f.v[0] * v, f.c[1] + f.u[1] * u + f.v[1] * v];
  const hl = f.len / 2;
  const ht = f.thick / 2;
  const out: P[][] = [];
  if (pat === "glas") {
    const groups = Math.max(1, Math.round(f.len / 25));
    const step = f.len / groups;
    const sl = Math.min(f.thick * 0.6, 3);
    for (let gI = 0; gI < groups; gI++) {
      const u = -hl + step * (gI + 0.5);
      for (let k = -1; k <= 1; k++) out.push([at(u + k * 0.9 - sl / 2, -ht * 0.85), at(u + k * 0.9 + sl / 2, ht * 0.85)]);
    }
  } else {
    const inset = Math.min(0.4, ht * 0.15);
    const stp = Math.max(1, f.thick * 0.5);
    const pts: P[] = [];
    let up1 = false;
    for (let u = -hl; u <= hl + 1e-9; u += stp) {
      pts.push(at(Math.min(u, hl), up1 ? ht - inset : -ht + inset));
      up1 = !up1;
    }
    out.push(pts);
  }
  return out;
}

const down = (xf: Xf, q: P): P => [(q[0] - xf.ox) / xf.s, (q[1] - xf.oy) / xf.s];

type HatchLayout = {
  f: Frame;
  at: (u: number, v: number) => P;
  main: { text: string; th: number; inside: boolean; c: P; A?: P; B?: P; dir: number };
  coat?: { lines: [P, P][]; strips: { c: P; hw: number; hh: number }[]; A: P; B: P; dir: number; text: string; par?: { sg: number; u: number; text: string; faser: "laengs" | "quer" }[] };
  edges: { key: "e1" | "e2"; A: P; B: P; dir: number; text: string }[];
  /** gezeichnete Kanten: en Ende (+1/−1), dp Dicke auf dem Blatt, aussen angesetzt */
  edgeGeo: { en: number; dp: number; aussen: boolean; wood: boolean }[];
};

/** Lage aller Werkstoff-Hinweise auf dem Blatt (Blatt-mm, y nach oben). Verschobene Hinweise stehen in mat.lp (Modell-mm). */
function hatchLayout(xf: Xf, sh: Sheet, e: HatchEnt): HatchLayout | null {
  const m = e.mat;
  if (!m || m.label === "aus") return null;
  const loops = e.loops.map((l) => l.map((p) => up(xf, p)));
  const f = panelFrame(loops);
  if (!f) return null;
  const at = (u: number, v: number): P => [f.c[0] + f.u[0] * u + f.v[0] * v, f.c[1] + f.u[1] * u + f.v[1] * v];
  const hl = f.len / 2;
  const ht = f.thick / 2;
  const st = sh.style;
  const th0 = m.h ?? st.noteH;
  const thMat = m.h ?? st.matH;
  const off6 = st.noteOff;
  const side = m.lside === 2 ? -1 : 1;
  // Hinweise nach außen führen: bei stehenden Teilen zur Seite, sonst nach links
  const outDir = (sg: number) => (Math.abs(f.v[0]) > Math.abs(f.v[1]) ? Math.sign(f.v[0] * sg) || 1 : -1);
  const lp = m.lp ?? {};
  const text = mainLabel(m);
  const mfb = m.coat?.t === "mfb";
  const dirOf = (A: P, B: P, d: number) => (Math.abs(B[0] - A[0]) > 0.5 ? Math.sign(B[0] - A[0]) : d);
  const ed = m.edge;
  const edgeGeo: HatchLayout["edgeGeo"] = [];
  if (ed && ed.draw !== false) {
    const dp = Math.max((ed.d ?? EDGE_D[ed.t]) * xf.s, ed.t === "anleimer" ? 0.8 : 0.7);
    for (const en of ed.ends === 3 ? [1, -1] : [ed.ends === 1 ? 1 : -1])
      if (dp < f.len / 2) edgeGeo.push({ en, dp, aussen: ed.pos === "aussen", wood: ed.t === "anleimer" });
  }
  // Kurzzeichen in der Mitte der Platte ohne eingelassene Kanten
  const cutL = edgeGeo.find((g) => g.en === -1 && !g.aussen)?.dp ?? 0;
  const cutR = edgeGeo.find((g) => g.en === 1 && !g.aussen)?.dp ?? 0;
  const uMid = (cutL - cutR) / 2;
  const lenIn = f.len - cutL - cutR;
  let main: HatchLayout["main"];
  const thIn = Math.min(thMat, f.thick - (mfb ? 2.6 : 1.2));
  const fitsIn = thIn >= 1.4 && textWidth(text, thIn) <= lenIn - 4;
  if (lp.main) {
    const B = up(xf, lp.main);
    const inside = inLoops(B, loops) && fitsIn;
    if (inside) main = { text, th: thIn, inside, c: B, dir: 1 };
    else {
      const A = at(-hl * 0.35, 0);
      main = { text, th: th0, inside: false, c: B, A, B, dir: dirOf(A, B, -1) };
    }
  } else if (fitsIn) {
    const w = textWidth(text, thIn);
    main = { text, th: thIn, inside: true, c: at(uMid, 0), dir: 1 };
  } else {
    const A = at(-hl * 0.35, 0);
    const dx = outDir(side);
    const B = add(at(-hl * 0.35, side * (ht + off6)), [3 * dx, 0]);
    main = { text, th: th0, inside: false, c: B, A, B, dir: dx };
  }
  // äußeres Ende an einer Seite (mit angesetzter Kante)
  const outerU = (en: number) => en * hl + en * (edgeGeo.find((g) => g.en === en && g.aussen)?.dp ?? 0);
  let coat: HatchLayout["coat"];
  const c = m.coat;
  if (c && c.t !== "mfb") {
    const off = Math.min(st.coatOff, f.thick * 0.25);
    // Beschichtung beginnt an der Kante; überfurniert läuft sie über angesetzte Kanten mit
    const endSg = ed?.ends === 2 ? -1 : 1;
    const uEnd = c.over ? outerU(endSg) : endSg * hl;
    const full = c.len === "ganz" || st.coatLen <= 0;
    const uStart = full ? (c.over ? outerU(-endSg) : -endSg * hl) : uEnd - endSg * Math.min(st.coatLen, f.len - 2);
    const ua = Math.min(uStart, uEnd);
    const ub = Math.max(uStart, uEnd);
    const L = ub - ua;
    const u0 = (ua + ub) / 2;
    const sides = c.side === 3 ? [1, -1] : [c.side === 1 ? 1 : -1];
    const lines: [P, P][] = [];
    const strips: { c: P; hw: number; hh: number }[] = [];
    for (const sg of sides) {
      strips.push({ c: at(u0, sg * (ht - off / 2)), hw: L / 2, hh: off / 2 });
      lines.push([at(ua, sg * (ht - off)), at(ub, sg * (ht - off))]);
    }
    const sg0 = sides[0]!;
    const ua0 = full ? u0 - L / 4 : uEnd - endSg * L * 0.6;
    const A = at(ua0, sg0 * (ht - off));
    const dx = outDir(sg0);
    const B = lp.coat ? up(xf, lp.coat) : add(at(ua0, sg0 * (ht + off6)), [3 * dx, 0]);
    // Standard: Holzart und Dicke parallel neben der Beschichtung, mit Faserrichtung; verschoben oder gewählt: Hinweislinie
    const parallel = !lp.coat && c.note !== "hinweis";
    const Bg = parallel ? at(u0, sg0 * (ht + st.noteGap + th0 / 2)) : B;
    coat = { lines, strips, A, B: Bg, dir: lp.coat ? dirOf(A, B, dx) : dx, text: parallel ? coatShort(c) : coatLabel(c), ...(parallel ? { par: sides.map((sg) => ({ sg, u: u0, text: coatShort(c), faser: c.faser ?? "laengs" })) } : {}) };
  }
  const edges: HatchLayout["edges"] = [];
  if (ed && (ed.draw === false || ed.label)) {
    const txt = edgeLabel(ed);
    const ends = ed.ends === 3 ? [1, -1] : [ed.ends === 1 ? 1 : -1];
    for (const en of ends) {
      const key = en === 1 ? "e1" : "e2";
      const A = at(outerU(en), ht * 0.3);
      const q = lp[key];
      const B = q ? up(xf, q) : at(outerU(en) + en * off6, ht + off6 + 3);
      edges.push({ key, A, B, dir: dirOf(A, B, 1), text: txt });
    }
  }
  return { f, at, main, coat, edges, edgeGeo };
}

/** Hinweise mit Hinweislinie, die automatisch platziert werden können (Blatt-mm, y nach oben) */
export type LabelSlot = { key: string; A: P; text: string; th: number };

export function labelSlots(e: Ent, sh: Sheet): LabelSlot[] {
  const xf = sheetXf(sh);
  if (e.t === "fast") {
    const text = fastLabel(e);
    const th = e.h ?? sh.style.noteH;
    const A = up(xf, e.a);
    if (e.view === "bohrung") {
      const r = (fastHole(e) / 2) * xf.s;
      return [{ key: "lp", A: add(A, [r * 0.7, r * 0.7]), text, th }];
    }
    const B = up(xf, e.b);
    return [{ key: "lp", A: add(A, mul(sub(B, A), 0.3)), text, th }];
  }
  if (e.t !== "hatch" || !e.mat) return [];
  const L = hatchLayout(xf, sh, { ...e, mat: { ...e.mat, lp: undefined } });
  if (!L) return [];
  const th = e.mat.h ?? sh.style.noteH;
  const out: LabelSlot[] = [];
  if (!L.main.inside && L.main.A) out.push({ key: "main", A: L.main.A, text: L.main.text, th: L.main.th });
  if (L.coat && !L.coat.par) out.push({ key: "coat", A: L.coat.A, text: L.coat.text, th });
  for (const x of L.edges) out.push({ key: x.key, A: x.A, text: x.text, th });
  return out;
}

/** Kurzzeichen in der Fläche: Mitte, Richtung, Textbreite und Spielraum entlang der Platte (Blatt-mm, y nach oben) */
export function insideLabel(e: Ent, sh: Sheet): { c: P; u: P; v: P; w: number; th: number; room: number } | null {
  if (e.t !== "hatch" || !e.mat) return null;
  const xf = sheetXf(sh);
  const L = hatchLayout(xf, sh, { ...e, mat: { ...e.mat, lp: undefined } });
  if (!L || !L.main.inside) return null;
  const f = L.f;
  const deg = readable(Math.atan2(f.u[1], f.u[0]));
  const r = (deg * Math.PI) / 180;
  const u: P = [Math.cos(r), Math.sin(r)];
  const w = textWidth(L.main.text, L.main.th);
  return { c: L.main.c, u, v: perp(u), w, th: L.main.th, room: Math.max(0, f.len - w - 4) };
}

/** Griffe für verschiebbare Werkstoff-Hinweise, in Modell-mm */
export function hatchLabelGrips(e: HatchEnt, sh: Sheet): { key: string; p: P }[] {
  const xf = sheetXf(sh);
  const L = hatchLayout(xf, sh, e);
  if (!L) return [];
  const out = [{ key: "lp:main", p: down(xf, L.main.c) }];
  if (L.coat) out.push({ key: "lp:coat", p: down(xf, L.coat.B) });
  for (const x of L.edges) out.push({ key: "lp:" + x.key, p: down(xf, x.B) });
  return out;
}

function renderHatch(o: Out, xf: Xf, sh: Sheet, e: HatchEnt) {
  const W = widths(sh.group);
  const loops = e.loops.map((l) => l.map((p) => up(xf, p)));
  const special = e.pat === "glas" || e.pat === "daemm";
  const fs = special ? panelFrame(loops) : null;
  let lines = special && fs ? specialHatch(fs, e.pat as "glas" | "daemm") : hatchLines(loops, e.ang, e.sp, e.free, e.id);
  const L = hatchLayout(xf, sh, e);
  const m = e.mat;
  if (!L || !m) {
    for (const ln of lines) o.path(ln, W.schmal);
    return;
  }
  const { f, at } = L;
  const hl = f.len / 2;
  const ht = f.thick / 2;
  const angU = Math.atan2(f.u[1], f.u[0]);
  const tdeg = L.main.inside ? readable(angU) : 0;
  const trad = (tdeg * Math.PI) / 180;
  const mn = L.main;
  const w = textWidth(mn.text, mn.th);
  const mfbLines = (c: P) => {
    if (m.coat?.t !== "mfb") return;
    const tu: P = [Math.cos(trad), Math.sin(trad)];
    const tv: P = [-tu[1], tu[0]];
    const sides = m.coat.side;
    for (const sg of sides === 3 ? [1, -1] : [sides === 1 ? 1 : -1]) {
      const sgn = dot(tv, f.v) >= 0 ? sg : -sg;
      const mid = add(c, mul(tv, sgn * (mn.inside ? Math.min(mn.th / 2 + 0.6, ht - 0.45) : mn.th / 2 + 0.6)));
      o.path([add(mid, mul(tu, -w / 2)), add(mid, mul(tu, w / 2))], W.schmal);
    }
  };
  o.role = "werkstoff";
  if (mn.inside) {
    lines = cutBox(lines, mn.c, trad, w / 2 + 1.2, mn.th / 2 + 0.9);
    o.text(mn.text, mn.c, mn.th, tdeg, "c", "mid");
    mfbLines(mn.c);
  } else if (mn.A && mn.B) {
    drawLeader(o, sh, mn.A, mn.B, mn.text, "dot", mn.dir, mn.th);
    mfbLines([mn.dir < 0 ? mn.B[0] - 1 - w / 2 - 1 : mn.B[0] + 1 + w / 2, mn.B[1] + 0.8 + mn.th / 2]);
  }
  // Kanten einzeichnen: innen Trennlinie im Umriss, außen angesetzter Streifen; Anleimer mit Hirnholz-Schraffur
  o.role = "anleimer";
  for (const g of L.edgeGeo) {
    const uIn = g.aussen ? g.en * hl : g.en * (hl - g.dp);
    const uOut = g.aussen ? g.en * (hl + g.dp) : g.en * hl;
    if (!g.aussen) lines = cutBox(lines, at((uIn + uOut) / 2, 0), angU, g.dp / 2, ht + 0.5);
    o.path([at(uIn, -ht), at(uIn, ht)], W.breit);
    if (g.aussen) o.path([at(uIn, ht), at(uOut, ht), at(uOut, -ht), at(uIn, -ht)], W.breit);
    if (g.wood) {
      const rect = [at(uIn, -ht), at(uOut, -ht), at(uOut, ht), at(uIn, ht)];
      for (const ln of hatchLines([rect], (angU * 180) / Math.PI + 45, Math.max(0.8, Math.min(sh.style.hatchSp, g.dp / 2)), true, e.id + g.en)) o.path(ln, W.schmal);
    }
  }
  o.role = "furnier";
  if (L.coat) {
    for (const st of L.coat.strips) lines = cutBox(lines, st.c, angU, st.hw, st.hh);
    for (const ln of L.coat.lines) o.path(ln, W.schmal);
    if (L.coat.par) {
      const th = m.h ?? sh.style.noteH;
      const deg = readable(angU);
      const tr = (deg * Math.PI) / 180;
      const tu: P = [Math.cos(tr), Math.sin(tr)];
      for (const pc of L.coat.par) {
        const tw = textWidth(pc.text, th);
        const sym = pc.faser === "quer" ? th * 0.8 : th * 2.6;
        const total = tw + 1.2 + sym;
        // außen neben der Oberfläche, Mitte auf der Linie
        const base = at(pc.u, pc.sg * (ht + sh.style.noteGap + th / 2));
        const start = add(base, mul(tu, -total / 2));
        o.text(pc.text, add(start, mul(tu, tw / 2)), th, deg, "c", "mid");
        const sc = add(start, mul(tu, tw + 1.2 + sym / 2));
        if (pc.faser === "quer") {
          const r = th * 0.35;
          o.path([add(sc, [-r, -r]), add(sc, [r, r])], W.schmal);
          o.path([add(sc, [-r, r]), add(sc, [r, -r])], W.schmal);
        } else {
          const a = add(sc, mul(tu, -sym / 2));
          const b = add(sc, mul(tu, sym / 2));
          o.path([a, b], W.schmal);
          o.arrow(b, tu, Math.min(1.6, sym / 3));
          o.arrow(a, mul(tu, -1), Math.min(1.6, sym / 3));
        }
      }
    } else drawLeader(o, sh, L.coat.A, L.coat.B, L.coat.text, "none", L.coat.dir, m.h);
  }
  o.role = undefined;
  for (const ln of lines) o.path(ln, W.schmal);
  // Mittellage bei Tischler- und Stäbchenplatte: Kreuz (Hirnholz) oder Pfeil (längs)
  if ((m.code === "ST" || m.code === "STAE") && m.kern) {
    const s = f.thick * 0.25;
    const c = at(hl * 0.55, 0);
    if (m.kern === "quer") {
      o.path([add(c, [-s, -s]), add(c, [s, s])], W.schmal);
      o.path([add(c, [-s, s]), add(c, [s, -s])], W.schmal);
    } else {
      const Lk = Math.min(f.len * 0.15, 8);
      const a = add(c, mul(f.u, -Lk / 2));
      const b = add(c, mul(f.u, Lk / 2));
      o.path([a, b], W.schmal);
      o.arrow(b, f.u, Math.min(2, Lk / 3));
    }
  }
  o.role = "anleimer";
  for (const x of L.edges) drawLeader(o, sh, x.A, x.B, x.text, "arrow", x.dir, m.h);
  o.role = undefined;
}

/** Positionsnummer: Hinweislinie mit Punkt im Teil, Nummer im Kreis (DIN ISO 6433) */
function renderPos(o: Out, xf: Xf, sh: Sheet, e: PosEnt) {
  const W = widths(sh.group);
  const A = up(xf, e.a);
  const B = up(xf, e.b);
  const th = e.h ?? sh.style.posH;
  const r = th * 0.95;
  const d = dist(A, B);
  if (d > r + 0.3) o.path([A, add(B, mul(norm(sub(A, B)), r))], W.schmal);
  o.path(arcPts(A, 0.6, 0, TAU, 0.02), 0.05, { closed: true, fill: true });
  o.path(arcPts(B, r, 0, TAU, 0.02), W.schmal, { closed: true });
  o.text(String(e.n), B, th, 0, "c", "mid");
}

/** Lage der Bohrungen eines Bohrbilds (Blatt-mm) */
function fastCenters(A: P, B: P, n: number): P[] {
  if (n <= 1 || dist(A, B) < 1e-9) return [A];
  const out: P[] = [];
  for (let i = 0; i < n; i++) out.push([A[0] + ((B[0] - A[0]) * i) / (n - 1), A[1] + ((B[1] - A[1]) * i) / (n - 1)]);
  return out;
}

/**
 * Verbindungsmittel nach DIN 919: in der Achse als Strichpunktlinie, die kurz vor dem Werkstück beginnt und so lang ist wie das Teil.
 * Im Bohrbild (Draufsicht) als Kreis mit Mittellinienkreuz, Reihen mit gleichem Abstand.
 */
function fastLabelAt(xf: Xf, sh: Sheet, e: FastEnt): P {
  const st = sh.style;
  const A = up(xf, e.a);
  if (e.lp) return up(xf, e.lp);
  if (e.view === "bohrung") {
    const r = (fastHole(e) / 2) * xf.s;
    return add(A, [r + st.noteOff, r + st.noteOff]);
  }
  const B = up(xf, e.b);
  const u = dist(A, B) > 1e-9 ? norm(sub(B, A)) : ([1, 0] as P);
  return add(A, add(mul(u, -(st.noteOff + 2)), mul(perp(u), st.noteOff)));
}

/** Knickpunkt des Verbinder-Hinweises in Modell-mm (für den Griff) */
export function fastLabelPoint(e: FastEnt, sh: Sheet): P {
  const xf = sheetXf(sh);
  return down(xf, fastLabelAt(xf, sh, e));
}

function renderFast(o: Out, xf: Xf, sh: Sheet, e: FastEnt) {
  const W = widths(sh.group);
  const st = sh.style;
  const A = up(xf, e.a);
  const B = up(xf, e.b);
  const text = fastLabel(e);
  const th = e.h ?? st.noteH;
  const dash = { pat: ISO_PATTERN.mittel, k: st.dashScale };
  if (e.view === "bohrung") {
    const r = (fastHole(e) / 2) * xf.s;
    const cs = fastCenters(A, B, Math.max(1, e.n ?? 1));
    const ov = st.cmarkOver;
    for (const c of cs) {
      o.path(arcPts(c, r, 0, TAU, 0.02), W.breit, { closed: true });
      const ext = r + ov;
      o.path([add(c, [-ext, 0]), add(c, [ext, 0])], W.schmal, { dash });
      o.path([add(c, [0, -ext]), add(c, [0, ext])], W.schmal, { dash });
    }
    if (cs.length > 1) o.path([cs[0]!, cs[cs.length - 1]!], W.schmal, { dash });
    const c0 = cs[0]!;
    const Lp = fastLabelAt(xf, sh, e);
    const tip = add(c0, mul(norm(sub(Lp, c0)), r));
    drawLeader(o, sh, tip, Lp, text, "arrow", Lp[0] >= c0[0] ? 1 : -1, th);
    return;
  }
  if (dist(A, B) < 0.05) return;
  const u = norm(sub(B, A));
  if (isUmriss(e)) {
    // Dübel im Schnitt: Umriss (nicht geschnitten), Bohrung um die Luft länger, Mittellinie durchgehend
    const r = (dowelThick(e) / 2) * xf.s;
    const lu = Math.max(0, e.luft ?? 1) * xf.s;
    const n = perp(u);
    const A0 = sub(A, mul(u, lu));
    const B0 = add(B, mul(u, lu));
    o.path([add(A0, mul(n, r)), add(B0, mul(n, r)), sub(B0, mul(n, r)), sub(A0, mul(n, r))], W.breit, { closed: true });
    if (lu > 0.05) {
      o.path([add(A, mul(n, r)), sub(A, mul(n, r))], W.breit);
      o.path([add(B, mul(n, r)), sub(B, mul(n, r))], W.breit);
    }
    const ov = st.fastPre;
    o.path([sub(A0, mul(u, ov)), add(B0, mul(u, ov))], W.schmal, { dash });
  } else o.path([sub(A, mul(u, st.fastPre)), B], W.schmal, { dash });
  // Hinweislinie beginnt im ersten Drittel (nicht auf der Fuge), Text außerhalb
  const M = add(A, mul(sub(B, A), 0.3));
  const Lp = fastLabelAt(xf, sh, e);
  drawLeader(o, sh, M, Lp, text, "none", Lp[0] >= M[0] ? 1 : -1, th);
}

/** Oberflächenzeichen nach DIN EN ISO 1302: H1 = 1,4 h, langer Schenkel etwa doppelt so lang, 60° */
function renderSurf(o: Out, xf: Xf, sh: Sheet, e: SurfEnt) {
  const W = widths(sh.group);
  const h = e.h ?? sh.style.noteH;
  const P0 = up(xf, e.p);
  const n: P = [Math.cos(e.ang), Math.sin(e.ang)];
  const t: P = [n[1], -n[0]];
  const at = (x: number, y: number): P => add(P0, add(mul(t, x), mul(n, y)));
  const H1 = 1.4 * h;
  const H2 = 2.1 * H1;
  const s60 = Math.tan(Math.PI / 6);
  const left = at(-H1 * s60, H1);
  const right = at(H2 * s60, H2);
  o.path([left, at(0, 0), right], W.schmal);
  if (e.kind === "abtrag") o.path([left, at(H1 * s60, H1)], W.schmal);
  if (e.kind === "auftrag") {
    const c = 0.62 * H1;
    o.path(arcPts(at(0, c), c * 0.5, 0, TAU, 0.02), W.schmal, { closed: true });
  }
  if (e.s) {
    const tw = textWidth(e.s, h);
    o.path([right, at(H2 * s60 + tw + 1, H2)], W.schmal);
    const deg = readable(Math.atan2(t[1], t[0]));
    const flip = Math.abs(deg - (Math.atan2(t[1], t[0]) * 180) / Math.PI) > 1;
    const base = at(H2 * s60 + 0.5 + (flip ? tw : 0), H2 + sh.style.noteGap * (flip ? -1 : 1) - (flip ? h : 0));
    o.text(e.s, base, h, deg, "l");
  }
}

/** Furnier- bzw. Faserrichtung in der Ansicht: Doppelpfeil, Rückseite gestrichelt */
function renderGrain(o: Out, xf: Xf, sh: Sheet, e: GrainEnt) {
  const W = widths(sh.group);
  const A = up(xf, e.a);
  const B = up(xf, e.b);
  const L = dist(A, B);
  if (L < 1) return;
  const u = norm(sub(B, A));
  const al = Math.min(3, L / 4);
  const dash = e.face === "unten" ? { dash: { pat: ISO_PATTERN.verdeckt, k: sh.style.dashScale } } : {};
  const style = e.style ?? "doppel";
  if (style === "faser") {
    // Faserverlauf: drei Striche in Faserrichtung, der mittlere länger
    const n = perp(u);
    const g = Math.min(1.6, L / 6);
    const c = mid(A, B);
    o.path([A, B], W.schmal, dash);
    for (const sg of [-1, 1]) {
      const off = mul(n, sg * g);
      o.path([add(sub(c, mul(u, L * 0.3)), off), add(add(c, mul(u, L * 0.3)), off)], W.schmal, dash);
    }
  } else if (style === "kreuz") {
    // Hirnholz: Kreuz, Kantenlänge = Strecke A–B
    const c = mid(A, B);
    const h = L / 2 / Math.SQRT2;
    o.path([add(c, [-h, -h]), add(c, [h, h])], W.schmal);
    o.path([add(c, [-h, h]), add(c, [h, -h])], W.schmal);
  } else {
    o.path([A, B], W.schmal, dash);
    o.arrow(B, u, al);
    if (style === "doppel") o.arrow(A, mul(u, -1), al);
  }
  if (e.s) {
    const deg = readable(Math.atan2(u[1], u[0]));
    const n = perp([Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)]);
    o.text(e.s, add(mid(A, B), mul(n, 1.2)), e.h ?? sh.style.noteH, deg, "c");
  }
}

function renderLeader(o: Out, xf: Xf, sh: Sheet, e: LeaderEnt) {
  const A = up(xf, e.a);
  const B = up(xf, e.b);
  drawLeader(o, sh, A, B, e.s, e.end, B[0] >= A[0] ? 1 : -1, e.h, false);
}

export const BOM_ROW = 7;

function renderBom(o: Out, xf: Xf, sh: Sheet, e: BomEnt) {
  const W = widths(sh.group);
  const [x0, y0] = up(xf, e.p);
  const total = BOM_COLS.reduce((a, b) => a + b, 0);
  const n = e.rows.length + 1;
  const H = n * BOM_ROW;
  o.path([[x0, y0], [x0 + total, y0], [x0 + total, y0 + H], [x0, y0 + H]], W.breit, { closed: true });
  for (let i = 1; i < n; i++) o.path([[x0, y0 + i * BOM_ROW], [x0 + total, y0 + i * BOM_ROW]], i === 1 ? W.breit : W.schmal);
  let x = x0;
  for (let c = 0; c < BOM_COLS.length - 1; c++) {
    x += BOM_COLS[c]!;
    o.path([[x, y0], [x, y0 + H]], W.schmal);
  }
  const cell = (s: string, c: number, r: number, h: number) => {
    const cx = x0 + BOM_COLS.slice(0, c).reduce((a, b) => a + b, 0);
    const w = BOM_COLS[c]! - 2;
    const hh = fitH(s, w, h);
    o.text(fit(s, w, h), [cx + 1, y0 + r * BOM_ROW + (BOM_ROW - hh) / 2], hh, 0, "l");
  };
  BOM_HEAD.forEach((s, c) => cell(s, c, 0, 2.5));
  e.rows.forEach((row, r) => row.forEach((s, c) => c < BOM_COLS.length && cell(s, c, r + 1, 3.5)));
}

function renderText(o: Out, xf: Xf, e: Extract<Ent, { t: "text" }>) {
  o.text(e.s, up(xf, e.p), e.h, e.rot, e.al);
}

function clipLine(p: P, d: P, W: number, H: number): [P, P] | null {
  let t0 = -1e9;
  let t1 = 1e9;
  const lim: [number, number, number][] = [
    [-d[0], p[0], 0],
    [d[0], W - p[0], 0],
    [-d[1], p[1], 0],
    [d[1], H - p[1], 0],
  ];
  for (const [pp, q] of lim) {
    if (Math.abs(pp) < 1e-12) {
      if (q < 0) return null;
    } else {
      const r = q / pp;
      if (pp < 0) t0 = Math.max(t0, r);
      else t1 = Math.min(t1, r);
    }
  }
  if (t0 > t1) return null;
  return [add(p, mul(d, t0)), add(p, mul(d, t1))];
}

/** Ausschnitt (Blatt-mm wie die Prims): Mitte, Richtung, halbe Länge und Breite */
export type CutRect = { c: P; u: P; hl: number; hw: number };

/** Bohrungen der Dübel als Ausschnitte für die Schraffur (Blattkoordinaten der Prims) */
export function dowelCuts(doc: DrawingDoc): CutRect[] {
  const xf = sheetXf(doc.sheet);
  const out: CutRect[] = [];
  for (const e of doc.ents) {
    if (e.t !== "fast" || !isUmriss(e)) continue;
    const A = toPaper(xf, e.a);
    const B = toPaper(xf, e.b);
    const L = dist(A, B);
    if (L < 0.05) continue;
    const lu = Math.max(0, e.luft ?? 1) * xf.s;
    out.push({ c: mid(A, B), u: norm(sub(B, A)), hl: L / 2 + lu, hw: (dowelThick(e) / 2) * xf.s });
  }
  return out;
}

/** Teile der Prims innerhalb der Rechtecke entfernen */
export function cutPrims(prims: Prim[], rects: CutRect[]): Prim[] {
  if (!rects.length) return prims;
  const out: Prim[] = [];
  for (const p of prims) {
    // nur das Schraffurmuster wird ausgespart, Hinweise und Kanten bleiben
    if (p.fill || p.role) {
      out.push(p);
      continue;
    }
    const a = p.pts;
    const br = new Set(p.breaks ?? []);
    let cur: number[] = [];
    const flush = () => {
      if (cur.length >= 4) out.push({ pts: cur, w: p.w });
      cur = [];
    };
    const n = a.length / 2;
    const segs = p.closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % n;
      if (br.has(j) && j !== 0) {
        flush();
        continue;
      }
      let parts: [number, number][] = [[0, 1]];
      const P0: P = [a[2 * i]!, a[2 * i + 1]!];
      const P1: P = [a[2 * j]!, a[2 * j + 1]!];
      for (const r of rects) {
        const v: P = [-r.u[1], r.u[0]];
        const l0 = [dot(sub(P0, r.c), r.u), dot(sub(P0, r.c), v)];
        const l1 = [dot(sub(P1, r.c), r.u), dot(sub(P1, r.c), v)];
        let t0 = 0;
        let t1 = 1;
        let hit = true;
        const clip = (p0: number, d: number, lo: number, hi: number) => {
          if (Math.abs(d) < 1e-12) {
            if (p0 < lo || p0 > hi) hit = false;
            return;
          }
          let ta = (lo - p0) / d;
          let tb = (hi - p0) / d;
          if (ta > tb) [ta, tb] = [tb, ta];
          t0 = Math.max(t0, ta);
          t1 = Math.min(t1, tb);
        };
        clip(l0[0]!, l1[0]! - l0[0]!, -r.hl, r.hl);
        clip(l0[1]!, l1[1]! - l0[1]!, -r.hw, r.hw);
        if (!hit || t1 <= t0) continue;
        parts = parts.flatMap(([s0, s1]) => {
          const res: [number, number][] = [];
          if (t0 > s0) res.push([s0, Math.min(s1, t0)]);
          if (t1 < s1) res.push([Math.max(s0, t1), s1]);
          return res.filter(([x, y]) => y - x > 1e-6);
        });
      }
      const pt = (t: number) => [P0[0] + (P1[0] - P0[0]) * t, P0[1] + (P1[1] - P0[1]) * t];
      for (let k = 0; k < parts.length; k++) {
        const [s0, s1] = parts[k]!;
        const q0 = pt(s0);
        const q1 = pt(s1);
        const last = cur.length ? [cur[cur.length - 2]!, cur[cur.length - 1]!] : null;
        if (!last || Math.hypot(last[0]! - q0[0]!, last[1]! - q0[1]!) > 1e-6) {
          flush();
          cur.push(q0[0]!, q0[1]!);
        }
        cur.push(q1[0]!, q1[1]!);
        if (s1 < 1 - 1e-6) flush();
      }
      if (!parts.length) flush();
    }
    flush();
  }
  return out;
}

export function entPrims(e: Ent, xf: Xf, sh: Sheet): Prim[] {
  const o = new Out(xf.H, !!sh.style.slant);
  const g = sh.group;
  switch (e.t) {
    case "line":
    case "poly":
    case "circle":
    case "arc": {
      const st = lineStyle(e.lt, g, sh.style.dashScale);
      let pts: P[] =
        e.t === "line" ? [e.a, e.b] : e.t === "poly" ? (e.closed ? [...e.pts, e.pts[0]!] : e.pts) : e.t === "circle" ? arcPts(e.c, e.r, 0, TAU, 0.02 / xf.s) : arcPts(e.c, e.r, e.a0, e.a1, 0.02 / xf.s);
      pts = pts.map((p) => up(xf, p));
      if (e.lt === "freihand") pts = wobble(pts, e.id, 0.35, 2.2);
      o.path(pts, st.w, { dash: st.dash });
      break;
    }
    case "xline": {
      const p = up(xf, e.p);
      const c = clipLine(p, [Math.cos(e.ang), Math.sin(e.ang)], xf.W, xf.H);
      if (c) o.path(c, 0.13);
      break;
    }
    case "text":
      renderText(o, xf, e);
      break;
    case "dim":
      renderDim(o, xf, sh, e);
      break;
    case "sect":
      renderSect(o, xf, sh, e);
      break;
    case "leader":
      renderLeader(o, xf, sh, e);
      break;
    case "bom":
      renderBom(o, xf, sh, e);
      break;
    case "hatch":
      renderHatch(o, xf, sh, e);
      break;
    case "pos":
      renderPos(o, xf, sh, e);
      break;
    case "fast":
      renderFast(o, xf, sh, e);
      break;
    case "grain":
      renderGrain(o, xf, sh, e);
      break;
    case "surf":
      renderSurf(o, xf, sh, e);
      break;
    case "glue":
      renderGlue(o, xf, sh, e);
      break;
    case "hw":
      renderHw(o, xf, sh, e);
      break;
    case "detail":
      renderDetail(o, xf, sh, e);
      break;
  }
  return o.prims;
}

/** Verklebung (DIN 919): kurze Freihandlinien quer zur Fuge, voll 4 Striche, teilweise dicht über die Strecke */
function renderGlue(o: Out, xf: Xf, sh: Sheet, e: GlueEnt) {
  const W = widths(sh.group);
  const A = up(xf, e.a);
  const B = up(xf, e.b);
  const u = dist(A, B) > 1e-6 ? norm(sub(B, A)) : ([1, 0] as P);
  const n = perp(u);
  const half = 2;
  const stroke = (c: P, k: number) => o.path(wobble([sub(c, mul(n, half)), add(c, mul(n, half))], e.id + k, 0.12, 0.8), W.schmal);
  let center: P;
  if (e.kind === "teil") {
    const L = dist(A, B);
    const sp = 0.8;
    const cnt = Math.max(2, Math.round(L / sp) + 1);
    for (let i = 0; i < cnt; i++) stroke(add(A, mul(u, (L * i) / (cnt - 1))), i);
    center = mid(A, B);
  } else {
    const C = up(xf, e.at);
    const sp = 0.9;
    for (let i = 0; i < 4; i++) stroke(add(C, mul(u, (i - 1.5) * sp)), i);
    center = C;
  }
  if (e.s) {
    const L = e.lp ? up(xf, e.lp) : add(center, [6, -7]);
    drawLeader(o, sh, add(center, mul(n, L[1] > center[1] ? half : -half)), L, e.s, "none", L[0] >= center[0] ? 1 : -1, e.h);
  }
}

/** Einzelheit: Kreis (Volllinie schmal) um die Stelle, Buchstabe außen */
function renderDetail(o: Out, xf: Xf, sh: Sheet, e: DetailEnt) {
  const W = widths(sh.group);
  const C = up(xf, e.c);
  const r = e.r * xf.s;
  if (r < 0.5) return;
  o.path(arcPts(C, r, 0, TAU, 0.05), W.schmal, { closed: true });
  const th = sh.style.viewH;
  const a = Math.PI / 4;
  o.text(e.lab, add(C, [Math.cos(a) * (r + 1.2), Math.sin(a) * (r + 1.2)]), th, 0, "l");
}

/** Beschläge vereinfacht (Ansicht bzw. Schnitt), Maße in mm am Werkstück */
function renderHw(o: Out, xf: Xf, sh: Sheet, e: HwEnt) {
  const W = widths(sh.group);
  const s = xf.s;
  const ca = Math.cos(e.ang);
  const sa = Math.sin(e.ang);
  const fy = e.flip ? -1 : 1;
  // lokale Koordinaten: x entlang der Kante, y von der Kante ins Teil
  const L = (x: number, y: number): P => up(xf, [e.p[0] + x * ca - y * fy * sa, e.p[1] + x * sa + y * fy * ca]);
  const ring = (cx: number, cy: number, r: number, w = W.schmal, dash?: boolean) =>
    o.path(arcPts([0, 0], r, 0, TAU, 0.05 / s).map(([x, y]) => L(cx + x, cy + y)), w, { closed: true, ...(dash ? { dash: { pat: ISO_PATTERN.verdeckt, k: sh.style.dashScale } } : {}) });
  const cross = (cx: number, cy: number, r: number) => {
    const over = Math.max(r + 2 / s, r * 1.15);
    o.path([L(cx - over, cy), L(cx + over, cy)], W.schmal, { dash: { pat: ISO_PATTERN.mittel, k: sh.style.dashScale } });
    o.path([L(cx, cy - over), L(cx, cy + over)], W.schmal, { dash: { pat: ISO_PATTERN.mittel, k: sh.style.dashScale } });
  };
  const rect = (x0: number, y0: number, x1: number, y1: number, w = W.schmal, dash?: boolean) =>
    o.path([L(x0, y0), L(x1, y0), L(x1, y1), L(x0, y1)], w, { closed: true, ...(dash ? { dash: { pat: ISO_PATTERN.verdeckt, k: sh.style.dashScale } } : {}) });
  let label = e.s;
  let anchor: P = L(0, 0);
  switch (e.kind) {
    case "topf_a": {
      // Topf Ø35, Mitte = Bohrabstand + 17,5 von der Kante; Dübellöcher Ø8 im Abstand 45, 9,5 weiter innen
      const d = e.w ?? 35;
      ring(0, 0, d / 2);
      cross(0, 0, d / 2);
      for (const x of [-22.5, 22.5]) ring(x, 9.5, 4);
      label ??= `Topfscharnier Ø${fmtNum(d, 1)}`;
      anchor = L(0, d / 2);
      break;
    }
    case "topf_s": {
      // Schnitt durch die Tür: Topfbohrung Ø35 × 13 tief ab Innenseite
      const d = e.w ?? 35;
      const t = e.L ?? 13;
      rect(-d / 2, 0, d / 2, t, W.breit);
      o.path([L(0, -3), L(0, t + 3)], W.schmal, { dash: { pat: ISO_PATTERN.mittel, k: sh.style.dashScale } });
      label ??= `Topfbohrung Ø${fmtNum(d, 1)} × ${fmtNum(t, 1)}`;
      anchor = L(d / 2, t / 2);
      break;
    }
    case "knopf": {
      const d = e.w ?? 30;
      ring(0, 0, d / 2, W.breit);
      cross(0, 0, d / 2);
      label ??= `Knopf Ø${fmtNum(d, 1)}`;
      anchor = L(d / 2 * 0.7, d / 2 * 0.7);
      break;
    }
    case "buegel": {
      // Bügelgriff: Lochabstand LA, Griff 10 breit, Enden rund
      const la = e.L ?? 128;
      const w = e.w ?? 10;
      const len = la + 2 * w;
      const r = w / 2;
      const pts: P[] = [];
      for (const p of arcPts([len / 2 - r, 0], r, -Math.PI / 2, Math.PI / 2, 0.05 / s)) pts.push(L(p[0], p[1]));
      for (const p of arcPts([-len / 2 + r, 0], r, Math.PI / 2, (3 * Math.PI) / 2, 0.05 / s)) pts.push(L(p[0], p[1]));
      o.path(pts, W.breit, { closed: true });
      for (const x of [-la / 2, la / 2]) cross(x, 0, 2);
      o.path([L(-len / 2 - 2 / s, 0), L(len / 2 + 2 / s, 0)], W.schmal, { dash: { pat: ISO_PATTERN.mittel, k: sh.style.dashScale } });
      label ??= `Bügelgriff, Lochabstand ${fmtNum(la, 1)}`;
      anchor = L(0, r);
      break;
    }
    case "leiste": {
      const len = e.L ?? 300;
      const w = e.w ?? 20;
      rect(-len / 2, 0, len / 2, w, W.breit);
      label ??= `Griffleiste ${fmtNum(len, 1)}`;
      anchor = L(0, w);
      break;
    }
    case "schloss": {
      // Aufschraubschloss: Schlüsselloch im Dornmaß von der Kante, Schlosskasten verdeckt
      const dm = e.L ?? 20;
      const bw = e.w ?? 50;
      rect(-bw / 2, -6, bw / 2, dm + 14, W.schmal, true);
      ring(0, dm, 4.5, W.breit);
      o.path([L(-1.6, dm + 3.8), L(-1.6, dm + 10), L(1.6, dm + 10), L(1.6, dm + 3.8)], W.breit);
      cross(0, dm, 4.5);
      label ??= `Aufschraubschloss, Dornmaß ${fmtNum(dm, 1)}`;
      anchor = L(4.5, dm);
      break;
    }
  }
  if (label) {
    const T = e.lp ? up(xf, e.lp) : add(anchor, [8, 9]);
    drawLeader(o, sh, anchor, T, label, "dot", T[0] >= anchor[0] ? 1 : -1, e.h);
  }
}

export type TitleField = { key: "title" | "number" | "name" | "org" | "date" | "material" | "sheet" | "scale" | "checked"; label: string; r: [number, number, number, number]; h: number };

/** Felder des Schriftfelds in Blatt-mm (y nach unten), zum direkten Bearbeiten */
export function titleFields(sh: Sheet): TitleField[] {
  if (!frameOn(sh) || !sh.titleBlock) return [];
  const [Wd, Ht] = sheetSize(sh);
  const T = tbSize(sh);
  const x0 = FRAME.left;
  const y0 = FRAME.other;
  const x1 = Wd - FRAME.other;
  const y1 = Ht - FRAME.other;
  const k = Math.min(1, (x1 - x0) / T.w, (y1 - y0) / (T.h * 2));
  const ox = x1 - T.w * k;
  const oy = Ht - y0 - T.h * k;
  const cell = (key: TitleField["key"], label: string, lx: number, ly: number, w: number, hh: number, th: number): TitleField => ({
    key,
    label,
    r: [ox + lx * k, oy + (T.h - ly - hh) * k, ox + (lx + w) * k, oy + (T.h - ly) * k],
    h: th * k,
  });
  const hv = Math.min(sh.style.tbH, 6);
  if (tbKind(sh) === "schule") {
    const S = SCHULE;
    return [
      cell("title", "Benennung", 0, 16, S.c1, 16, Math.min(sh.style.tbTitleH, 8)),
      cell("material", "Werkstoff / Bezeichnung", S.c1, 16, S.c2 - S.c1, 16, hv),
      cell("number", "Nr.", S.c2, 16, T.w - S.c2, 16, hv),
      cell("scale", "Maßstab", 0, 0, S.r1, 16, hv),
      cell("checked", "Geprüft", S.r1, 0, S.r2 - S.r1, 16, hv),
      cell("date", "Datum", S.r2, 0, S.c1 - S.r2, 16, hv),
      cell("name", "Gezeichnet", S.c1, 0, S.c2 - S.c1, 16, hv),
      cell("org", "Klasse", S.c2, 0, T.w - S.c2, 16, hv),
    ];
  }
  return [
    cell("name", "Name", 0, 0, 50, 9, hv),
    cell("org", "Klasse / Firma", 50, 0, 50, 9, hv),
    cell("date", "Datum", 100, 0, 30, 9, hv),
    cell("scale", "Maßstab", 130, 0, 25, 9, hv),
    cell("sheet", "Blatt", 155, 0, 25, 9, hv),
    cell("title", "Benennung", 0, 9, 180, 13, Math.min(sh.style.tbTitleH, 10)),
    cell("material", "Werkstoff", 0, 22, 90, 9, Math.min(sh.style.tbH, 6.5)),
    cell("number", "Zeichnungsnummer", 90, 22, 90, 9, Math.min(sh.style.tbH, 6.5)),
  ];
}

/** Spalten des Berufsschul-Schriftfelds (mm ab links): obere Zeile c1, c2; untere zusätzlich r1, r2 */
const SCHULE = { c1: 88, c2: 151, r1: 29, r2: 62 };

/** Schriftfeld der Berufsschule: oben Benennung | Werkstoff | Nr., unten Maßstab | Geprüft | Datum | Gezeichnet | Klasse */
function schuleBlock(sh: Sheet, ot: Out, W: ReturnType<typeof widths>, scaleTxt: string) {
  const T = TB_SCHULE;
  const S = SCHULE;
  const f = sh.fields;
  const thin = W.schmal;
  ot.path([[0, 0], [T.w, 0], [T.w, T.h], [0, T.h]], W.breit, { closed: true });
  ot.path([[0, 16], [T.w, 16]], thin);
  for (const c of [S.c1, S.c2]) ot.path([[c, 0], [c, T.h]], thin);
  for (const c of [S.r1, S.r2]) ot.path([[c, 0], [c, 16]], thin);
  const lh = 2.2;
  const labC = (s: string, x0: number, x1: number) => ot.text(s, [(x0 + x1) / 2, 16 - 1.6 - lh], lh, 0, "c");
  const hv = Math.min(sh.style.tbH, 5);
  const valC = (s: string, x0: number, x1: number) => {
    const w = x1 - x0 - 3;
    const h = fitH(s, w, hv);
    ot.text(fit(s, w, hv), [(x0 + x1) / 2, (16 - 1.6 - lh - h) / 2], h, 0, "c");
  };
  const row2: [string, string, number, number][] = [
    ["Maßstab", scaleTxt, 0, S.r1],
    ["Geprüft", f.checked ?? "", S.r1, S.r2],
    ["Datum", f.date, S.r2, S.c1],
    ["Gezeichnet", f.name, S.c1, S.c2],
    ["Klasse", f.org, S.c2, T.w],
  ];
  for (const [l, v, a, b] of row2) {
    labC(l, a, b);
    if (v) valC(v, a, b);
  }
  ot.text("Nr.", [S.c2 + 1.2, T.h - 1.4 - 1.8], 1.8, 0, "l");
  const ht = Math.min(sh.style.tbTitleH, 8);
  if (f.title) ot.text(fit(f.title, S.c1 - 3, ht), [1.5, 16 + (16 - fitH(f.title, S.c1 - 3, ht)) / 2], fitH(f.title, S.c1 - 3, ht), 0, "l");
  if (f.material) {
    const h = fitH(f.material, S.c2 - S.c1 - 3, hv);
    ot.text(fit(f.material, S.c2 - S.c1 - 3, hv), [S.c1 + 1.5, 16 + (16 - h) / 2], h, 0, "l");
  }
  if (f.number) {
    const h = fitH(f.number, T.w - S.c2 - 3, hv);
    ot.text(fit(f.number, T.w - S.c2 - 3, hv), [(S.c2 + T.w) / 2, 16 + (16 - 3.4 - h) / 2], h, 0, "c");
  }
}

export function frameLines(sh: Sheet, sheetLabel = "", scaleOver?: string): Prim[] {
  const scaleTxt = scaleOver ?? `${fmtNum(sh.scale[0], 2)}:${fmtNum(sh.scale[1], 2)}`;
  const [Wd, Ht] = sheetSize(sh);
  const W = widths(sh.group);
  const o = new Out(Ht, !!sh.style.slant);
  if (!frameOn(sh)) return o.prims;
  const x0 = FRAME.left;
  const y0 = FRAME.other;
  const x1 = Wd - FRAME.other;
  const y1 = Ht - FRAME.other;
  o.path([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], Math.max(0.7, W.breit), { closed: true });
  if (!sh.titleBlock) return o.prims;
  const Tz = tbSize(sh);
  if (tbKind(sh) === "schule") {
    const ot = new Out(Tz.h, !!sh.style.slant);
    schuleBlock(sh, ot, W, scaleTxt);
    const k = Math.min(1, (x1 - x0) / Tz.w, (y1 - y0) / (Tz.h * 2));
    for (const p of ot.prims) {
      const a = p.pts;
      for (let i = 0; i + 1 < a.length; i += 2) {
        a[i] = x1 - Tz.w * k + a[i]! * k;
        a[i + 1] = Ht - y0 - Tz.h * k + a[i + 1]! * k;
      }
      o.prims.push(p);
    }
    return o.prims;
  }
  const ot = new Out(TB.h, !!sh.style.slant);
  const tx = 0;
  const ty = 0;
  const f = sh.fields;
  const thinW = W.schmal;
  ot.path([[tx, ty], [TB.w, ty], [TB.w, ty + TB.h], [tx, ty + TB.h]], W.breit, { closed: true });
  const r1 = ty + 9;
  const r2 = ty + 22;
  ot.path([[tx, r1], [TB.w, r1]], thinW);
  ot.path([[tx, r2], [TB.w, r2]], thinW);
  const cols = [50, 100, 130, 155];
  for (const c of cols) ot.path([[tx + c, ty], [tx + c, r1]], thinW);
  ot.path([[tx + 90, r2], [tx + 90, ty + TB.h]], thinW);
  const lab = (s: string, x: number, yTop: number) => ot.text(s, [x + 1.2, yTop - 2.6], 1.8, 0, "l");
  const val = (s: string, x: number, yBot: number, h = 3.5) => ot.text(s, [x + 1.5, yBot + 1.6], h, 0, "l");
  const cells: [string, string, number, number][] = [
    ["Name", f.name, 0, 50],
    ["Klasse / Firma", f.org, 50, 50],
    ["Datum", f.date, 100, 30],
    ["Maßstab", scaleTxt, 130, 25],
    ["Blatt", f.sheet || sheetLabel, 155, 25],
  ];
  for (const [l, v, x, w] of cells) {
    lab(l, tx + x, r1);
    const hv = Math.min(sh.style.tbH, 6);
    ot.text(fit(v, w - 3, hv), [tx + x + 1.5, ty + 1.6], fitH(v, w - 3, hv), 0, "l");
  }
  const ht = Math.min(sh.style.tbTitleH, 10);
  const hv = Math.min(sh.style.tbH, 6.5);
  lab("Benennung", tx, r2);
  ot.text(fit(f.title, TB.w - 3, ht), [tx + 1.5, r1 + (13 - ht) / 2], fitH(f.title, TB.w - 3, ht), 0, "l");
  lab("Werkstoff", tx, ty + TB.h);
  val(fit(f.material, 87, hv), tx, r2, fitH(f.material, 87, hv));
  lab("Zeichnungsnummer", tx + 90, ty + TB.h);
  val(fit(f.number, 87, hv), tx + 90, r2, fitH(f.number, 87, hv));
  const k = Math.min(1, (x1 - x0) / TB.w, (y1 - y0) / (TB.h * 2));
  for (const p of ot.prims) {
    const a = p.pts;
    for (let i = 0; i + 1 < a.length; i += 2) {
      a[i] = x1 - TB.w * k + a[i]! * k;
      a[i + 1] = Ht - y0 - TB.h * k + a[i + 1]! * k;
    }
    o.prims.push(p);
  }
  return o.prims;
}

const fitH = (s: string, w: number, h: number) => {
  const tw = textWidth(s, h);
  return tw <= w ? h : Math.max(1.8, (h * w) / tw);
};
const fit = (s: string, w: number, h: number) => (textWidth(s, fitH(s, w, h)) <= w + 0.01 ? s : s.slice(0, Math.max(1, Math.floor(s.length * (w / textWidth(s, fitH(s, w, h)))))));

function entGroups(doc: DrawingDoc, mode: "print" | "screen"): { layer: LayerId | "frame"; id?: string; prims: Prim[] }[] {
  const xf = sheetXf(doc.sheet);
  const out: { layer: LayerId | "frame"; id?: string; prims: Prim[] }[] = [];
  const cuts = dowelCuts(doc);
  const shown = (l: LayerId) => {
    const st = doc.layers[l];
    return !!st && st.visible && (mode !== "print" || st.print);
  };
  for (const e of doc.ents) {
    const ly = layerOf(e);
    let pr = entPrims(e, xf, doc.sheet);
    if (pr.some((q) => q.role)) pr = pr.filter((q) => shown(q.role ?? ly));
    else if (!shown(ly)) continue;
    if (!pr.length) continue;
    out.push({ layer: ly, id: e.id, prims: e.t === "hatch" && cuts.length ? cutPrims(pr, cuts) : pr });
  }
  return out;
}

export function docPrims(doc: DrawingDoc, mode: "print" | "screen", sheetLabel = ""): { layer: LayerId | "frame"; id?: string; prims: Prim[] }[] {
  const out: { layer: LayerId | "frame"; id?: string; prims: Prim[] }[] = [{ layer: "frame", prims: frameLines(doc.sheet, sheetLabel, doc.scaleTxt) }];
  out.push(...entGroups(doc, mode));
  for (const w of doc.with ?? []) out.push(...entGroups(w, mode));
  return out;
}

export function drawArea(sh: Sheet) {
  const [W, H] = sheetSize(sh);
  if (!frameOn(sh)) return { x0: 0, y0: 0, x1: W, y1: H };
  const Tz = tbSize(sh);
  const k = Math.min(1, (W - FRAME.left - FRAME.other) / Tz.w);
  return { x0: FRAME.left, y0: FRAME.other + (sh.titleBlock ? Tz.h * k : 0), x1: W - FRAME.other, y1: H - FRAME.other };
}

export { onArc, sweep };
