import { arcPts, curves, dist, inPoly, intersect, polyArea, rot, type Curve } from "./geom";
import { isGeo, layerOf, type DrawingDoc, type P } from "./types";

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

export function hatchLines(loops: P[][], angDeg: number, sp: number, free: boolean, seed: string): P[][] {
  if (!loops.length || sp <= 0.2) return [];
  const a = (angDeg * Math.PI) / 180;
  const r = loops.map((l) => l.map((p) => rot(p, [0, 0], -a)));
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const l of r) for (const p of l) {
    if (p[1] < y0) y0 = p[1];
    if (p[1] > y1) y1 = p[1];
  }
  const out: P[][] = [];
  const rnd = seeded(seed);
  const start = Math.ceil(y0 / sp) * sp;
  let count = 0;
  for (let y = start; y <= y1 && count < 4000; y += sp, count++) {
    const yy = Math.abs(y - y0) < 1e-6 ? y + 1e-4 : Math.abs(y - y1) < 1e-6 ? y - 1e-4 : y;
    const xs: number[] = [];
    for (const l of r) {
      for (let i = 0; i < l.length; i++) {
        const p = l[i]!;
        const q = l[(i + 1) % l.length]!;
        if (p[1] > yy !== q[1] > yy) xs.push(p[0] + ((yy - p[1]) * (q[0] - p[0])) / (q[1] - p[1]));
      }
    }
    xs.sort((m, n) => m - n);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const xa = xs[i]!;
      const xb = xs[i + 1]!;
      if (xb - xa < 0.05) continue;
      let pts: P[] = [
        [xa, yy],
        [xb, yy],
      ];
      if (free) {
        const L = xb - xa;
        const n = Math.max(2, Math.ceil(L / 2.5));
        const amp = Math.min(0.1, sp * 0.035);
        let ph = rnd() * 6;
        const tilt = (rnd() - 0.5) * 0.18;
        pts = [];
        for (let j = 0; j <= n; j++) {
          const t = j / n;
          const edge = j === 0 || j === n ? 0 : 1;
          ph += 0.35 + rnd() * 0.3;
          pts.push([xa + L * t, yy + edge * (Math.sin(ph) * amp + (rnd() - 0.5) * amp * 0.4 + tilt * Math.min(t, 1 - t))]);
        }
      }
      out.push(pts.map((p) => rot(p, [0, 0], a)));
    }
  }
  return out;
}

type Seg = [P, P];

const BOUNDARY = new Set(["breit", "sehrbreit", "schmal", "freihand"]);

export function findRegion(doc: DrawingDoc, p: P, scale: number): P[][] | null {
  const maxErr = 0.05 / scale;
  const segs: Seg[] = [];
  for (const e of doc.ents) {
    if (!isGeo(e) || !BOUNDARY.has(e.lt) || !doc.layers[layerOf(e)].visible) continue;
    for (const c of curves(e)) {
      if (c.k === "s") segs.push([c.a, c.b]);
      else {
        const pts = arcPts(c.c, c.r, c.a0, c.full ? c.a0 + Math.PI * 2 : c.a1, maxErr);
        for (let i = 0; i + 1 < pts.length; i++) segs.push([pts[i]!, pts[i + 1]!]);
      }
    }
  }
  if (!segs.length || segs.length > 20000) return null;
  const tol = Math.max(1e-6, 1e-4 / Math.max(scale, 1e-3));
  const boxes = segs.map(([a, b]) => [Math.min(a[0], b[0]) - tol, Math.min(a[1], b[1]) - tol, Math.max(a[0], b[0]) + tol, Math.max(a[1], b[1]) + tol]);
  const cuts: number[][] = segs.map(() => [0, 1]);
  const order = segs.map((_, i) => i).sort((i, j) => boxes[i]![0]! - boxes[j]![0]!);
  for (let ii = 0; ii < order.length; ii++) {
    const i = order[ii]!;
    const bi = boxes[i]!;
    for (let jj = ii + 1; jj < order.length; jj++) {
      const j = order[jj]!;
      const bj = boxes[j]!;
      if (bj[0]! > bi[2]!) break;
      if (bj[1]! > bi[3]! || bj[3]! < bi[1]!) continue;
      const si = segs[i]!;
      const sj = segs[j]!;
      const ci: Curve = { k: "s", a: si[0], b: si[1] };
      const cj: Curve = { k: "s", a: sj[0], b: sj[1] };
      for (const q of intersect(ci, cj)) {
        cuts[i]!.push(tParam(si, q));
        cuts[j]!.push(tParam(sj, q));
      }
      for (const [sa, sb, idx] of [[si, sj, j], [sj, si, i]] as [Seg, Seg, number][]) {
        for (const end of sa) {
          if (pointSegDist(end, sb) < tol * 4) cuts[idx]!.push(tParam(sb, end));
        }
      }
    }
  }
  const keyOf = (q: P) => `${Math.round(q[0] / tol)}|${Math.round(q[1] / tol)}`;
  const verts: P[] = [];
  const vIndex = new Map<string, number>();
  const vid = (q: P) => {
    const k = keyOf(q);
    let v = vIndex.get(k);
    if (v === undefined) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const k2 = `${Math.round(q[0] / tol) + dx!}|${Math.round(q[1] / tol) + dy!}`;
        const v2 = vIndex.get(k2);
        if (v2 !== undefined) {
          vIndex.set(k, v2);
          return v2;
        }
      }
      v = verts.length;
      verts.push(q);
      vIndex.set(k, v);
    }
    return v;
  };
  const edgeSet = new Set<string>();
  const adj: number[][] = [];
  const addEdge = (u: number, v: number) => {
    if (u === v) return;
    const k = u < v ? `${u}-${v}` : `${v}-${u}`;
    if (edgeSet.has(k)) return;
    edgeSet.add(k);
    (adj[u] ??= []).push(v);
    (adj[v] ??= []).push(u);
  };
  segs.forEach((s, i) => {
    const ts = [...new Set(cuts[i]!.map((t) => Math.round(Math.max(0, Math.min(1, t)) * 1e9) / 1e9))].sort((a, b) => a - b);
    let prev = vid(s[0]);
    for (let k = 1; k < ts.length; k++) {
      const t = ts[k]!;
      const q: P = [s[0][0] + (s[1][0] - s[0][0]) * t, s[0][1] + (s[1][1] - s[0][1]) * t];
      const v = vid(q);
      addEdge(prev, v);
      prev = v;
    }
  });
  const deg = verts.map((_, i) => (adj[i] ?? []).length);
  const alive = new Set(edgeSet);
  const stack = deg.map((d, i) => (d === 1 ? i : -1)).filter((i) => i >= 0);
  while (stack.length) {
    const u = stack.pop()!;
    if (deg[u] !== 1) continue;
    for (const v of adj[u] ?? []) {
      const k = u < v ? `${u}-${v}` : `${v}-${u}`;
      if (!alive.has(k)) continue;
      alive.delete(k);
      deg[u]!--;
      deg[v]!--;
      if (deg[v] === 1) stack.push(v);
    }
  }
  const out: number[][] = verts.map(() => []);
  for (const k of alive) {
    const [u, v] = k.split("-").map(Number) as [number, number];
    out[u]!.push(v);
    out[v]!.push(u);
  }
  const angle = (u: number, v: number) => Math.atan2(verts[v]![1] - verts[u]![1], verts[v]![0] - verts[u]![0]);
  for (let u = 0; u < out.length; u++) out[u]!.sort((a, b) => angle(u, a) - angle(u, b));
  const used = new Set<string>();
  const faces: number[][] = [];
  for (let u = 0; u < out.length; u++) {
    for (const v0 of out[u]!) {
      if (used.has(`${u}>${v0}`)) continue;
      const face: number[] = [];
      let a = u;
      let b = v0;
      let guard = 0;
      while (!used.has(`${a}>${b}`) && guard++ < 100000) {
        used.add(`${a}>${b}`);
        face.push(a);
        const list = out[b]!;
        const i = list.indexOf(a);
        const next = list[(i - 1 + list.length) % list.length]!;
        a = b;
        b = next;
      }
      if (face.length >= 3) faces.push(face);
    }
  }
  const comp = new Array<number>(verts.length).fill(-1);
  let nc = 0;
  for (let s = 0; s < verts.length; s++) {
    if (comp[s] !== -1 || !out[s]!.length) continue;
    const st = [s];
    comp[s] = nc;
    while (st.length) {
      const u = st.pop()!;
      for (const v of out[u]!) if (comp[v] === -1) {
        comp[v] = nc;
        st.push(v);
      }
    }
    nc++;
  }
  const polys = faces.map((f) => {
    const pts = f.map((i) => verts[i]!);
    return { pts, area: polyArea(pts), comp: comp[f[0]!]! };
  });
  let best: (typeof polys)[number] | null = null;
  for (const f of polys) if (f.area > 1e-9 && inPoly(p, f.pts) && (!best || f.area < best.area)) best = f;
  if (!best) return null;
  const outers = polys.filter((f) => f.area < -1e-9 && f.comp !== best!.comp);
  const holes = outers.filter((f) => inPoly(f.pts[0]!, best!.pts) && !inPoly(p, f.pts) && Math.abs(f.area) < best!.area);
  const top = holes.filter((h) => !holes.some((o) => o !== h && Math.abs(o.area) > Math.abs(h.area) && inPoly(h.pts[0]!, o.pts)));
  return [best.pts, ...top.map((h) => h.pts)];
}

function tParam(s: Seg, q: P) {
  const dx = s[1][0] - s[0][0];
  const dy = s[1][1] - s[0][1];
  const l2 = dx * dx + dy * dy;
  return l2 < 1e-18 ? 0 : ((q[0] - s[0][0]) * dx + (q[1] - s[0][1]) * dy) / l2;
}

function pointSegDist(p: P, s: Seg) {
  const t = Math.max(0, Math.min(1, tParam(s, p)));
  return dist(p, [s[0][0] + (s[1][0] - s[0][0]) * t, s[0][1] + (s[1][1] - s[0][1]) * t]);
}

export function werkstoffParams(loops: P[][], scale: number): { ang: number; sp: number } {
  const pts = loops[0] ?? [];
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of pts) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  const w = x1 - x0;
  const h = y1 - y0;
  const thick = Math.min(w, h) * scale;
  return { ang: w >= h ? 90 : 0, sp: Math.max(1.5, Math.min(8, thick / 2)) };
}
