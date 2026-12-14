import pc from "polygon-clipping";
import { add, arcPts, boxOfPts, curves, dist, dot, entBox, inPoly, intersect, mapEnt as mapEntGeom, mul, nearestOnCurve, norm, perp, polyArea, sub, translate, type Curve } from "./geom";
import { findRegion } from "./hatch";
import { eid, isGeo, type DimEnt, type DrawingDoc, type Ent, type Geo, type LineEnt, type P, type PolyEnt } from "./types";

// Teile: zusammenhängende Kontur (Linien, Polylinien, Bögen, die sich berühren) plus selbst gebildete Gruppen.
// Anhänge: Maße, Verbinder, Schraffuren, Hinweise usw., die am Teil hängen und mit ihm wandern.

const TOL = 0.01;

/** Strecken bzw. Bögen eines Objekts für Berührungstests */
const geoCurves = (e: Geo): Curve[] => curves(e);

const onCurve = (q: P, c: Curve, tol: number) => nearestOnCurve(c, q).d <= tol;

/** Endpunkte (und Ecken) eines Objekts */
function ends(e: Geo): P[] {
  if (e.t === "line") return [e.a, e.b];
  if (e.t === "poly") return e.pts;
  if (e.t === "circle") return [];
  return curves(e).flatMap((c) => (c.k === "a" ? [add(c.c, [c.r * Math.cos(c.a0), c.r * Math.sin(c.a0)]), add(c.c, [c.r * Math.cos(c.a1), c.r * Math.sin(c.a1)])] : []));
}

/** berühren sich zwei Objekte (gemeinsamer Punkt, Ende auf dem anderen, Schnitt) */
export function touches(a: Geo, b: Geo, tol = TOL): boolean {
  const ba = entBox(a);
  const bb = entBox(b);
  if (ba[0] > bb[2] + tol || bb[0] > ba[2] + tol || ba[1] > bb[3] + tol || bb[1] > ba[3] + tol) return false;
  const ca = geoCurves(a);
  const cb = geoCurves(b);
  for (const p of ends(a)) if (cb.some((c) => onCurve(p, c, tol))) return true;
  for (const p of ends(b)) if (ca.some((c) => onCurve(p, c, tol))) return true;
  // Kreis ohne Enden: berührt, wenn er eine andere Kante schneidet
  if (a.t === "circle" || b.t === "circle") for (const x of ca) for (const y of cb) if (intersect(x, y).length) return true;
  return false;
}

/** Alle Objekte des Teils, zu dem id gehört (Berührung und Gruppen) */
export function partOf(doc: DrawingDoc, id: string): Set<string> {
  const start = doc.ents.find((e) => e.id === id);
  const out = new Set<string>();
  if (!start) return out;
  if (!isGeo(start)) {
    out.add(id);
    if (start.g) for (const e of doc.ents) if (e.g === start.g) out.add(e.id);
    return out;
  }
  const geos = doc.ents.filter((e): e is Geo => isGeo(e) && e.lt !== "hilfs" && e.lt !== "mittel" && e.lt !== "zweipunkt");
  const byId = new Map(doc.ents.map((e) => [e.id, e]));
  const work = [start.id];
  out.add(start.id);
  while (work.length) {
    const cur = byId.get(work.pop()!)!;
    const add1 = (e: Ent) => {
      if (out.has(e.id)) return;
      out.add(e.id);
      work.push(e.id);
    };
    if (cur.g) for (const e of doc.ents) if (e.g === cur.g) add1(e);
    if (!isGeo(cur)) continue;
    for (const g of geos) if (!out.has(g.id) && touches(cur, g)) add1(g);
  }
  return out;
}

/** Geschlossene Flächen eines Teils (Außenkontur und Löcher als Polygone) */
export function partArea(doc: DrawingDoc, ids: Set<string>, scale: number): P[][][] {
  const geos = doc.ents.filter((e): e is Geo => ids.has(e.id) && isGeo(e));
  if (!geos.length) return [];
  const sub1: DrawingDoc = { ...doc, ents: geos.map((g) => ({ ...g, lt: g.lt === "hilfs" ? "schmal" : g.lt })) };
  const eps = Math.max(0.02, 0.2 / scale);
  const faces: P[][][] = [];
  const seen = new Set<string>();
  // Zeitgrenze: bei sehr großen Teilen reichen die bis dahin gefundenen Flächen
  const t0 = Date.now();
  for (const g of geos) {
    if (Date.now() - t0 > 400) break;
    for (const c of geoCurves(g)) {
      const pts: [P, P] = c.k === "s" ? [c.a, c.b] : (() => {
        const ap = arcPts(c.c, c.r, c.a0, c.full ? c.a0 + Math.PI : c.a1, 0.05);
        return [ap[0]!, ap[Math.min(1, ap.length - 1)]!] as [P, P];
      })();
      const m: P = [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2];
      const n = perp(norm(sub(pts[1], pts[0])));
      for (const sgn of [1, -1]) {
        const seed = add(m, mul(n, eps * sgn));
        // liegt der Punkt schon in einer gefundenen Fläche, ist sie dieselbe
        if (faces.some((f) => inArea([f], seed, 0))) continue;
        const loops = findRegion(sub1, seed, scale);
        if (!loops || !loops.length) continue;
        const key = loops.map((l) => l.map((p) => p.map((v) => v.toFixed(3)).join(",")).sort()[0]).join("|") + ":" + loops[0]!.length;
        if (seen.has(key)) continue;
        seen.add(key);
        faces.push(loops.map((l) => close(l)));
      }
    }
  }
  if (!faces.length) return [];
  try {
    const u = pc.union(faces[0] as never, ...(faces.slice(1) as never[]));
    return u as unknown as P[][][];
  } catch {
    return faces;
  }
}

const close = (l: P[]): P[] => (l.length && dist(l[0]!, l[l.length - 1]!) > 1e-9 ? [...l, l[0]!] : l);

/** liegt der Punkt in einer Fläche des Teils oder auf seiner Kontur */
export function inArea(area: P[][][], q: P, tol = TOL): boolean {
  for (const poly of area) {
    const [outer, ...holes] = poly;
    if (!outer) continue;
    if (inPoly(q, outer) && !holes.some((h) => inPoly(q, h))) return true;
    for (const ring of poly) for (let i = 0; i + 1 < ring.length; i++) if (onCurve(q, { k: "s", a: ring[i]!, b: ring[i + 1]! }, tol)) return true;
  }
  return false;
}

const onGeo = (doc: DrawingDoc, ids: Set<string>, q: P, tol: number) =>
  doc.ents.some((e) => ids.has(e.id) && isGeo(e) && geoCurves(e).some((c) => onCurve(q, c, tol)));

export type Attach = { full: Set<string>; stretch: Map<string, ("a" | "b")[]> };

/** Was am Teil hängt: ganz mitwandern (full) oder nur ein Maßende (stretch) */
export function attachments(doc: DrawingDoc, ids: Set<string>, scale: number, area?: P[][][]): Attach {
  const tol = Math.max(TOL, 0.05 / scale);
  const full = new Set<string>();
  const stretch = new Map<string, ("a" | "b")[]>();
  let ar = area;
  const inside = (q: P) => {
    if (onGeo(doc, ids, q, tol)) return true;
    ar ??= partArea(doc, ids, scale);
    return inArea(ar, q, tol);
  };
  for (const e of doc.ents) {
    if (ids.has(e.id) || isGeo(e)) continue;
    switch (e.t) {
      case "dim": {
        if (e.k === "d" || e.k === "r") {
          if (inside(e.c ?? e.a)) full.add(e.id);
          break;
        }
        if (e.k === "ang") {
          if (onGeo(doc, ids, e.a, tol) && onGeo(doc, ids, e.b, tol)) full.add(e.id);
          break;
        }
        const ia = onGeo(doc, ids, e.a, tol);
        const ib = onGeo(doc, ids, e.b, tol);
        if (ia && ib) full.add(e.id);
        else if (ia || ib) stretch.set(e.id, ia ? ["a"] : ["b"]);
        break;
      }
      case "hatch": {
        const q = e.seed ?? e.loops[0]?.[0];
        if (q && inside(q)) full.add(e.id);
        break;
      }
      case "fast":
      case "pos":
      case "grain":
      case "leader":
        if (inside(e.a)) full.add(e.id);
        break;
      case "surf":
      case "hw":
        if (inside(e.p)) full.add(e.id);
        break;
      case "glue":
        if (inside(e.at)) full.add(e.id);
        break;
      case "text":
        if (inside(e.p)) full.add(e.id);
        break;
      case "sect": {
        const m: P = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2];
        if (inside(m)) full.add(e.id);
        break;
      }
      default:
        break;
    }
  }
  return { full, stretch };
}

/** Objekte verschieben; Anhänge wandern mit, Maße zwischen zwei Teilen dehnen sich */
export function moveWith(doc: DrawingDoc, ids: Set<string>, d: P, scale: number): Ent[] {
  return applyMove(doc, ids, attachments(doc, ids, scale), d);
}

/** Verschieben mit vorher berechneten Anhängen (beim Ziehen nur einmal rechnen) */
export function applyMove(doc: DrawingDoc, ids: Set<string>, att: Attach, d: P): Ent[] {
  const out: Ent[] = [];
  for (const e of doc.ents) {
    if (ids.has(e.id) || att.full.has(e.id)) out.push(translate(e, d));
    else if (att.stretch.has(e.id) && e.t === "dim") {
      const ks = att.stretch.get(e.id)!;
      const ne: DimEnt = { ...e };
      for (const k of ks) ne[k] = add(e[k], d);
      out.push(ne);
    }
  }
  return out;
}

/** Bezugspunkte einer Auswahl: Rahmen (9 Punkte) und benannte Punkte einer Linie oder Polylinie */
export type Ref = { key: string; label: string; p: P };

export function refPoints(ents: Ent[]): Ref[] {
  const out: Ref[] = [];
  if (ents.length === 1) {
    const e = ents[0]!;
    if (e.t === "line") out.push({ key: "A", label: "A", p: e.a }, { key: "B", label: "B", p: e.b });
    else if (e.t === "poly") e.pts.forEach((p, i) => out.push({ key: "P" + (i + 1), label: pointName(i), p }));
    else if (e.t === "circle" || e.t === "arc") out.push({ key: "M", label: "Mitte", p: e.c });
  }
  const b = boxOfEnts(ents);
  if (b) {
    const [x0, y0, x1, y1] = b;
    const xm = (x0 + x1) / 2;
    const ym = (y0 + y1) / 2;
    out.push(
      { key: "lo", label: "↖", p: [x0, y1] }, { key: "mo", label: "↑", p: [xm, y1] }, { key: "ro", label: "↗", p: [x1, y1] },
      { key: "lm", label: "←", p: [x0, ym] }, { key: "mm", label: "·", p: [xm, ym] }, { key: "rm", label: "→", p: [x1, ym] },
      { key: "lu", label: "↙", p: [x0, y0] }, { key: "mu", label: "↓", p: [xm, y0] }, { key: "ru", label: "↘", p: [x1, y0] },
    );
  }
  return out;
}

export const pointName = (i: number) => String.fromCharCode(65 + (i % 26)) + (i >= 26 ? String(Math.floor(i / 26)) : "");

export function boxOfEnts(ents: Ent[]): [number, number, number, number] | null {
  const geo = ents.filter(isGeo);
  const use = geo.length ? geo : ents;
  if (!use.length) return null;
  const pts: P[] = use.flatMap((e) => {
    const b = entBox(e);
    return [[b[0], b[1]], [b[2], b[3]]] as P[];
  });
  const b = boxOfPts(pts);
  return [b[0], b[1], b[2], b[3]];
}

// ——— Flächen verknüpfen (wie Vectorworks) ———

export type BoolOp = "union" | "subtract" | "intersect";

/** Polygone (Ring-Listen) als geschlossene Polylinien */
export function areaToPolys(area: P[][][], lt: Geo["lt"]): PolyEnt[] {
  const out: PolyEnt[] = [];
  for (const poly of area)
    for (const ring of poly) {
      let pts = ring.slice();
      if (pts.length > 1 && dist(pts[0]!, pts[pts.length - 1]!) < 1e-9) pts = pts.slice(0, -1);
      pts = simplify(pts);
      if (pts.length >= 3) out.push({ id: eid(), t: "poly", pts, closed: true, lt });
    }
  return out;
}

/** Punkte auf einer Geraden zwischen zwei Nachbarn entfernen */
function simplify(pts: P[]): P[] {
  const out: P[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n]!;
    const b = pts[i]!;
    const c = pts[(i + 1) % n]!;
    const u = sub(b, a);
    const v = sub(c, b);
    const cr = u[0] * v[1] - u[1] * v[0];
    if (Math.abs(cr) < 1e-9 * Math.max(1, Math.hypot(...u) * Math.hypot(...v)) && dot(u, v) > 0) continue;
    if (dist(a, b) < 1e-9) continue;
    out.push(b);
  }
  return out;
}

export type BoolResult = { add: Ent[]; remove: string[]; msg?: string };

/**
 * Teile verknüpfen. groups: je Teil die Objekt-Ids, in Zeichenreihenfolge (das letzte liegt oben).
 * union: alles wird ein Teil. subtract: das oberste Teil schneidet aus allen darunter. intersect: nur die Überlappung bleibt.
 */
export function boolParts(doc: DrawingDoc, groups: Set<string>[], op: BoolOp, scale: number, keepTop = true): BoolResult {
  if (groups.length < 2) return { add: [], remove: [], msg: "Mindestens zwei Teile wählen." };
  const areas = groups.map((g) => partArea(doc, g, scale));
  if (areas.some((a) => !a.length)) return { add: [], remove: [], msg: "Jedes Teil braucht eine geschlossene Kontur." };
  const lt = (doc.ents.find((e) => groups[0]!.has(e.id) && isGeo(e)) as Geo | undefined)?.lt ?? "breit";
  const geoIds = (g: Set<string>) => [...g].filter((id) => isGeo(doc.ents.find((e) => e.id === id)!));
  try {
    if (op === "union") {
      const r = pc.union(areas[0] as never, ...(areas.slice(1) as never[])) as unknown as P[][][];
      if (r.length > 1) return { add: [], remove: [], msg: "Die Teile berühren sich nicht, es gäbe keine gemeinsame Fläche." };
      return { add: areaToPolys(r, lt), remove: groups.flatMap(geoIds) };
    }
    if (op === "intersect") {
      const r = pc.intersection(areas[0] as never, ...(areas.slice(1) as never[])) as unknown as P[][][];
      if (!r.length) return { add: [], remove: [], msg: "Die Teile überlappen sich nicht." };
      return { add: areaToPolys(r, lt), remove: groups.flatMap(geoIds) };
    }
    const top = areas[areas.length - 1]!;
    const add1: Ent[] = [];
    const rm: string[] = [];
    let hit = false;
    for (let i = 0; i < areas.length - 1; i++) {
      const r = pc.difference(areas[i] as never, top as never) as unknown as P[][][];
      const a0 = areas[i]!.reduce((s, p) => s + ringsArea(p), 0);
      const a1 = r.reduce((s, p) => s + ringsArea(p), 0);
      if (Math.abs(a0 - a1) < 1e-6) continue;
      hit = true;
      const ltI = (doc.ents.find((e) => groups[i]!.has(e.id) && isGeo(e)) as Geo | undefined)?.lt ?? lt;
      add1.push(...areaToPolys(r, ltI));
      rm.push(...geoIds(groups[i]!));
    }
    if (!hit) return { add: [], remove: [], msg: "Das obere Teil überlappt kein anderes." };
    if (!keepTop) rm.push(...geoIds(groups[groups.length - 1]!));
    return { add: add1, remove: rm };
  } catch {
    return { add: [], remove: [], msg: "Die Flächen ließen sich nicht verknüpfen." };
  }
}

const ringsArea = (poly: P[][]) => poly.reduce((s, r, i) => s + (i === 0 ? 1 : -1) * Math.abs(polyArea(r)), 0);

/** Teile einer Auswahl, in Zeichenreihenfolge (Teil mit dem spätesten Objekt zuletzt) */
export function selParts(doc: DrawingDoc, sel: string[]): Set<string>[] {
  const done = new Set<string>();
  const parts: { ids: Set<string>; last: number }[] = [];
  const idx = new Map(doc.ents.map((e, i) => [e.id, i]));
  for (const id of sel) {
    const e = doc.ents.find((x) => x.id === id);
    if (!e || !isGeo(e) || done.has(id)) continue;
    const p = partOf(doc, id);
    for (const x of p) done.add(x);
    parts.push({ ids: p, last: Math.max(...[...p].map((x) => idx.get(x) ?? 0)) });
  }
  return parts.sort((a, b) => a.last - b.last).map((p) => p.ids);
}

/** Nut ins Teil: Rechteck an der Kante (Breite entlang, Tiefe hinein), aus dem Teil ausgeschnitten */
export function grooveRect(edgeA: P, edgeB: P, at: P, width: number, depth: number, area: P[][][]): P[] | null {
  const u = norm(sub(edgeB, edgeA));
  let n = perp(u);
  const t = dot(sub(at, edgeA), u);
  const c = add(edgeA, mul(u, t));
  const probe = add(c, mul(n, Math.max(0.05, depth / 4)));
  if (!inArea(area, probe, 0)) n = mul(n, -1);
  const h = width / 2;
  const o = 0.001;
  const p0 = add(add(c, mul(u, -h)), mul(n, -o));
  const p1 = add(add(c, mul(u, h)), mul(n, -o));
  const p2 = add(p1, mul(n, depth + o));
  const p3 = add(p0, mul(n, depth + o));
  return [p0, p1, p2, p3, p0];
}

// ——— Unterbrechung: Stück zwischen zwei Punkten herausnehmen, auf Wunsch das Teil kürzen ———

export type GapResult = { add: Ent[]; remove: string[]; update: Ent[] };

export function gapCut(doc: DrawingDoc, ids: Set<string>, p1: P, p2: P, shorten: boolean, keepPaper: number, scale: number): GapResult | null {
  const L = dist(p1, p2);
  if (L < 1e-6) return null;
  const u = norm(sub(p2, p1));
  const t = (q: P) => dot(sub(q, p1), u);
  const keep = shorten ? Math.min(L, keepPaper / scale) : L;
  const shift = L - keep;
  const lo = 0;
  const hi = L;
  const rm: string[] = [];
  const add1: Ent[] = [];
  const upd: Ent[] = [];
  const mv = (q: P): P => (shorten && t(q) >= hi - 1e-9 ? add(q, mul(u, -shift)) : q);
  for (const e of doc.ents) {
    if (!ids.has(e.id) || !isGeo(e)) continue;
    if (e.t === "circle" || e.t === "arc") {
      const b = entBox(e);
      const ts = [t([b[0], b[1]]), t([b[2], b[3]]), t([b[0], b[3]]), t([b[2], b[1]])];
      if (Math.min(...ts) > lo && Math.max(...ts) < hi) rm.push(e.id);
      else if (shorten && Math.min(...ts) >= hi) upd.push(translate(e, mul(u, -shift)));
      continue;
    }
    const segs: [P, P][] = e.t === "line" ? [[e.a, e.b]] : curves(e).map((c) => [(c as { a: P }).a, (c as { b: P }).b]);
    const pieces: [P, P][] = [];
    let changed = false;
    for (const [a, b] of segs) {
      const ta = t(a);
      const tb = t(b);
      const lowEnd = Math.min(ta, tb);
      const highEnd = Math.max(ta, tb);
      if (highEnd <= lo + 1e-9 || lowEnd >= hi - 1e-9) {
        const na = mv(a);
        const nb = mv(b);
        if (na !== a || nb !== b) changed = true;
        pieces.push([na, nb]);
        continue;
      }
      changed = true;
      if (Math.abs(tb - ta) < 1e-12) continue; // liegt quer im Band: entfällt
      const at = (tt: number): P => add(a, mul(sub(b, a), (tt - ta) / (tb - ta)));
      if (lowEnd < lo - 1e-9) {
        const q = at(lo);
        pieces.push(ta < tb ? [a, q] : [q, b]);
      }
      if (highEnd > hi + 1e-9) {
        const q = at(hi);
        pieces.push(ta < tb ? [mv(q), mv(b)] : [mv(a), mv(q)]);
      }
    }
    if (!changed) continue;
    rm.push(e.id);
    for (const [a, b] of pieces) if (dist(a, b) > 1e-6) add1.push({ id: eid(), t: "line", a, b, lt: e.lt } as LineEnt);
  }
  if (!rm.length && !upd.length) return null;
  // Maße über die Lücke behalten ihre echte Länge als Maßzahl
  for (const e of doc.ents) {
    if (e.t !== "dim" || e.k === "ang" || e.k === "d" || e.k === "r") continue;
    const ta = t(e.a);
    const tb = t(e.b);
    const crosses = Math.min(ta, tb) <= lo + 1e-6 && Math.max(ta, tb) >= hi - 1e-6;
    if (shorten && crosses) {
      const val = dimLength(e);
      const fix = e.txt ?? fmtDim(val);
      upd.push({ ...e, a: mv(e.a), b: mv(e.b), o: e.o, txt: fix });
    } else if (shorten && (ta >= hi || tb >= hi)) {
      upd.push({ ...e, a: mv(e.a), b: mv(e.b), o: Math.min(ta, tb) >= hi ? mv(e.o) : e.o });
    }
  }
  if (shorten)
    for (const e of doc.ents) {
      if (ids.has(e.id) || isGeo(e) || e.t === "dim") continue;
      const k = e.t === "text" || e.t === "surf" || e.t === "bom" || e.t === "xline" || e.t === "hw" ? e.p : e.t === "hatch" ? (e.seed ?? e.loops[0]?.[0]) : e.t === "detail" ? e.c : e.t === "glue" ? e.at : e.a;
      if (k && t(k) >= hi) upd.push(translate(e, mul(u, -shift)));
    }
  return { add: add1, remove: rm, update: upd };
}

function dimLength(e: DimEnt): number {
  const s = e.scl ?? 1;
  if (e.k === "h") return Math.abs(e.b[0] - e.a[0]) / s;
  if (e.k === "v") return Math.abs(e.b[1] - e.a[1]) / s;
  return dist(e.a, e.b) / s;
}

const fmtDim = (v: number) => {
  const r = Math.round(v * 10) / 10;
  return Number.isInteger(r) ? String(r) : String(r).replace(".", ",");
};

// ——— Einzelheit: Ausschnitt im Kreis vergrößert (in anderem Maßstab) an anderer Stelle ———

const circPoly = (c: P, r: number): P[] => {
  const out: P[] = [];
  for (let i = 0; i < 96; i++) out.push([c[0] + r * Math.cos((i / 96) * Math.PI * 2), c[1] + r * Math.sin((i / 96) * Math.PI * 2)]);
  out.push(out[0]!);
  return out;
};

/** Strecke a–b auf den Kreis beschneiden */
function clipSeg(a: P, b: P, c: P, r: number): [P, P] | null {
  const d = sub(b, a);
  const f = sub(a, c);
  const A = dot(d, d);
  if (A < 1e-12) return null;
  const B = 2 * dot(f, d);
  const C = dot(f, f) - r * r;
  const disc = B * B - 4 * A * C;
  if (disc <= 0) return null;
  const sq = Math.sqrt(disc);
  const t0 = Math.max(0, (-B - sq) / (2 * A));
  const t1 = Math.min(1, (-B + sq) / (2 * A));
  if (t1 <= t0) return null;
  return [add(a, mul(d, t0)), add(a, mul(d, t1))];
}

/** Kopie des Kreisinhalts, um k vergrößert, mit der Mitte nach to verschoben. Maße behalten ihre Werte. */
export function detailCopy(doc: DrawingDoc, c: P, r: number, k: number, to: P): Ent[] {
  const out: Ent[] = [];
  const inC = (q: P) => dist(q, c) <= r + 1e-9;
  const tf = (e: Ent): Ent => {
    const m = mapEntLocal(e, (p) => add(to, mul(sub(p, c), k)));
    return { ...m, id: eid() };
  };
  for (const e of doc.ents) {
    if (e.t === "line") {
      const s = clipSeg(e.a, e.b, c, r);
      if (s) out.push(tf({ ...e, a: s[0], b: s[1] }));
    } else if (e.t === "poly") {
      const n = e.pts.length;
      for (let i = 0; i < n - (e.closed ? 0 : 1); i++) {
        const s = clipSeg(e.pts[i]!, e.pts[(i + 1) % n]!, c, r);
        if (s) out.push(tf({ id: e.id, t: "line", a: s[0], b: s[1], lt: e.lt } as LineEnt));
      }
    } else if (e.t === "circle" || e.t === "arc") {
      if (dist(e.c, c) + e.r <= r * 1.5 || inC(e.c)) {
        const m = tf(e) as typeof e;
        out.push({ ...m, r: e.r * k });
      }
    } else if (e.t === "hatch") {
      try {
        const cut = pc.intersection(e.loops.map((l) => [...l, l[0]!]) as never, [circPoly(c, r)] as never) as unknown as P[][][];
        const loops = cut.flatMap((poly) => poly.map((ring) => ring.slice(0, -1)));
        if (loops.length) {
          const h = tf({ ...e, loops, seed: undefined }) as typeof e;
          out.push(h.mat ? { ...h, mat: { ...h.mat, lp: undefined, label: "aus" } } : h);
        }
      } catch {}
    } else if (e.t === "dim") {
      if (e.k !== "ang" && inC(e.a) && inC(e.b)) {
        const m = tf(e) as typeof e;
        out.push(e.k === "d" || e.k === "r" ? m : { ...m, scl: (e.scl ?? 1) * k });
      }
    } else if (e.t === "text" || e.t === "surf") {
      if (inC(e.p)) out.push(tf(e));
    } else if (e.t === "glue") {
      if (inC(e.at)) out.push(tf(e));
    } else if (e.t === "grain") {
      if (inC(e.a) && inC(e.b)) out.push(tf(e));
    }
  }
  return out;
}

/** Punkte abbilden (ohne Größen zu ändern), wie mapEnt aus geom, hier nur für die Einzelheit */
function mapEntLocal(e: Ent, f: (p: P) => P): Ent {
  return mapEntGeom(e, f, (a) => a, false);
}
