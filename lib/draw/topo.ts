import { cross, dist, dot, lineLine, norm, polar, sub } from "./geom";
import { filletNeighbours } from "./ops";
import { eid, type DrawingDoc, type Ent, type LineEnt, type P } from "./types";

// Topologie der Kanten: Ecken wiederherstellen, Linien verbinden und an Abzweigen teilen
const TOL = 0.01;
const near = (a: P, b: P) => dist(a, b) < TOL;
const len = (l: LineEnt) => dist(l.a, l.b);

const beyond = (X: P, at: P, far: P) => dot(sub(X, at), sub(at, far)) > -1e-9;

/** Gelöschte Abrundung oder Fase: die beiden Kanten wieder bis zur Ecke führen. Gibt geänderte Linien zurück. */
export function healCorners(doc: DrawingDoc, removed: Set<string>): LineEnt[] {
  const out = new Map<string, LineEnt>();
  const cur = (l: LineEnt) => out.get(l.id) ?? l;
  for (const e of doc.ents) {
    if (!removed.has(e.id)) continue;
    let pair: [LineEnt, P, LineEnt, P] | null = null;
    if (e.t === "arc") {
      const nb = filletNeighbours(doc, e);
      if (nb && !removed.has(nb[0].id) && !removed.has(nb[1].id)) {
        const ends: [P, P] = [polar(e.c, e.r, e.a0), polar(e.c, e.r, e.a1)];
        const at = (l: LineEnt): P => (ends.some((p) => near(p, l.a)) ? l.a : l.b);
        pair = [nb[0], at(nb[0]), nb[1], at(nb[1])];
      }
    } else if (e.t === "line") pair = chamferPair(doc, e, removed);
    if (!pair) continue;
    const [l1, p1, l2, p2] = pair;
    const X = lineLine(l1.a, l1.b, l2.a, l2.b, true);
    if (!X) continue;
    const far1 = near(l1.a, p1) ? l1.b : l1.a;
    const far2 = near(l2.a, p2) ? l2.b : l2.a;
    if (!beyond(X, p1, far1) || !beyond(X, p2, far2)) continue;
    const c1 = cur(l1);
    const c2 = cur(l2);
    out.set(l1.id, near(c1.a, p1) ? { ...c1, a: X } : { ...c1, b: X });
    out.set(l2.id, near(c2.a, p2) ? { ...c2, a: X } : { ...c2, b: X });
  }
  return [...out.values()];
}

/** Fase: Linie, an deren Enden je genau eine andere Linie anschließt, die sich verlängert hinter ihr treffen */
function chamferPair(doc: DrawingDoc, c: LineEnt, removed: Set<string>): [LineEnt, P, LineEnt, P] | null {
  const u = norm(sub(c.b, c.a));
  const at = (p: P) => {
    const ls = doc.ents.filter((x): x is LineEnt => x.t === "line" && x.id !== c.id && !removed.has(x.id) && (near(x.a, p) || near(x.b, p)));
    const others = doc.ents.filter((x) => x.id !== c.id && !removed.has(x.id) && ((x.t === "arc" && (near(polar(x.c, x.r, x.a0), p) || near(polar(x.c, x.r, x.a1), p))) || (x.t === "poly" && x.pts.some((q) => near(q, p)))));
    if (ls.length !== 1 || others.length) return null;
    const l = ls[0]!;
    if (Math.abs(cross(norm(sub(l.b, l.a)), u)) < 1e-4) return null;
    return l;
  };
  const l1 = at(c.a);
  const l2 = at(c.b);
  if (!l1 || !l2 || l1.id === l2.id) return null;
  if (!c.ch) {
    // ohne Merkmal nur gleichschenklige Fasen (so legt Nodra sie an)
    const X = lineLine(l1.a, l1.b, l2.a, l2.b, true);
    if (!X) return null;
    const d1 = dist(X, c.a);
    const d2 = dist(X, c.b);
    if (Math.abs(d1 - d2) > Math.max(1e-3, 0.01 * Math.max(d1, d2))) return null;
  }
  return [l1, c.a, l2, c.b];
}

type Opts = { join: boolean; split: boolean; cross?: boolean };

/** Maß-, Mittel- und Hilfslinien werden an Kreuzungen nicht geteilt */
const EXEMPT = new Set(["mittel", "zweipunkt", "hilfs"]);
const passes = (l: LineEnt, X: P) => {
  const d = sub(l.b, l.a);
  const L2 = dot(d, d);
  if (L2 < 1e-12) return false;
  const t = dot(sub(X, l.a), d) / L2;
  // nicht an den Enden: sonst entstehen winzige Stücke, die als Punkte auf dem Blatt stehen
  if (near(l.a, X) || near(l.b, X)) return false;
  return t > 1e-6 && t < 1 - 1e-6 && dist([l.a[0] + d[0] * t, l.a[1] + d[1] * t], X) < TOL;
};

/**
 * Nach einer Änderung: Linien gleicher Art, die in einer Flucht aneinanderstoßen, werden eine Linie.
 * Endet eine Linie mitten auf einer anderen gleicher Art, wird diese dort geteilt.
 * Geprüft wird nur um die Punkte, die sich geändert haben.
 */
export function normalizeLines(prev: DrawingDoc, next: DrawingDoc, o: Opts): DrawingDoc {
  if ((!o.join && !o.split && !o.cross) || prev === next) return next;
  const before = new Map(prev.ents.map((e) => [e.id, e]));
  const nextIds = new Set(next.ents.map((e) => e.id));
  const spots: P[] = [];
  for (const e of next.ents) if (e.t === "line" && before.get(e.id) !== e) spots.push(e.a, e.b);
  for (const e of prev.ents) if (e.t === "line" && !nextIds.has(e.id)) spots.push(e.a, e.b);
  for (const e of next.ents) {
    const b = before.get(e.id);
    if (e.t === "line" && b && b.t === "line" && b !== e) spots.push(b.a, b.b);
  }
  // Rechtecke (Polylinien) und Bögen, die verschoben, geändert oder gelöscht wurden: alte und neue Eckpunkte prüfen,
  // damit Linien, die an der alten Ecke geteilt waren, wieder zusammenwachsen
  const corners = (e: Ent): P[] => (e.t === "poly" ? e.pts : e.t === "arc" ? [polar(e.c, e.r, e.a0), polar(e.c, e.r, e.a1)] : []);
  for (const e of next.ents) {
    const b = before.get(e.id);
    if ((e.t === "poly" || e.t === "arc") && b !== e) {
      spots.push(...corners(e));
      if (b) spots.push(...corners(b));
    }
  }
  for (const e of prev.ents) if ((e.t === "poly" || e.t === "arc") && !nextIds.has(e.id)) spots.push(...corners(e));
  if (o.cross) {
    const lines = next.ents.filter((e): e is LineEnt => e.t === "line" && !EXEMPT.has(e.lt));
    for (const c of lines) {
      if (before.get(c.id) === c) continue;
      for (const l of lines) {
        if (l.id === c.id) continue;
        const X = lineLine(c.a, c.b, l.a, l.b);
        if (X && (passes(c, X) || passes(l, X))) spots.push(X);
      }
    }
    // gelöschte Linie: Stücke, die an ihr geteilt waren, wieder verbinden
    for (const e of prev.ents) {
      if (e.t !== "line" || nextIds.has(e.id)) continue;
      for (const l of lines) for (const q of [l.a, l.b]) if (passes(e, q)) spots.push(q);
    }
    // bewegte Linie: Stücke, die an ihrer alten Lage geteilt waren und nun nirgends mehr anstoßen, wieder verbinden
    for (const c of next.ents) {
      const old = before.get(c.id);
      if (c.t !== "line" || !old || old.t !== "line" || old === c || EXEMPT.has(old.lt)) continue;
      for (const l of lines) {
        if (l.id === c.id) continue;
        for (const q of [l.a, l.b]) if (passes(old, q) && !passes(c, q) && !near(c.a, q) && !near(c.b, q)) spots.push(q);
      }
    }
  }
  if (!spots.length) return next;
  let ents = next.ents.slice();
  const prevIds = new Set(prev.ents.map((e) => e.id));
  let guard = 0;
  let work = spots.slice();
  // Zeitgrenze: auf schwachen Geräten lieber unvollständig aufräumen als hängen
  const t0 = Date.now();
  while (work.length && guard++ < 400) {
    if ((guard & 15) === 0 && Date.now() - t0 > 300) break;
    const X = work.pop()!;
    if (o.cross) {
      const at = ents.filter((e): e is LineEnt => e.t === "line" && !EXEMPT.has(e.lt) && (near(e.a, X) || near(e.b, X) || passes(e, X)));
      const host = at.length >= 2 ? at.find((l) => passes(l, X)) : undefined;
      if (host) {
        const a: LineEnt = { ...host, b: X };
        const b: LineEnt = { ...host, id: eid(), a: X };
        delete b.ch;
        ents = ents.flatMap((e) => (e.id === host.id ? [a, b] : [e]));
        work.push(X);
        continue;
      }
    }
    if (o.split) {
      const enders = ents.filter((e): e is LineEnt => e.t === "line" && (near(e.a, X) || near(e.b, X)));
      for (const host of ents) {
        if (host.t !== "line" || near(host.a, X) || near(host.b, X)) continue;
        if (!enders.some((e) => e.lt === host.lt)) continue;
        const d = sub(host.b, host.a);
        const L2 = dot(d, d);
        if (L2 < 1e-12) continue;
        const t = dot(sub(X, host.a), d) / L2;
        if (t <= 1e-6 || t >= 1 - 1e-6) continue;
        const foot: P = [host.a[0] + d[0] * t, host.a[1] + d[1] * t];
        if (dist(foot, X) > TOL) continue;
        const a: LineEnt = { ...host, b: X };
        const b: LineEnt = { ...host, id: eid(), a: X };
        delete b.ch;
        ents = ents.flatMap((e) => (e.id === host.id ? [a, b] : [e]));
        work.push(X);
        break;
      }
    }
    if (o.join) {
      const at = ents.filter((e): e is LineEnt => e.t === "line" && len(e) >= TOL && (near(e.a, X) || near(e.b, X)));
      if (at.length !== 2) continue;
      const [l1, l2] = at as [LineEnt, LineEnt];
      if (l1.lt !== l2.lt || l1.ch || l2.ch || l1.br || l2.br) continue;
      // keine weiteren Kanten an diesem Punkt (Bogen, Polylinie, Linie mitten durch)
      const busy = ents.some((e) => {
        if (e.id === l1.id || e.id === l2.id) return false;
        if (e.t === "arc") return near(polar(e.c, e.r, e.a0), X) || near(polar(e.c, e.r, e.a1), X);
        if (e.t === "poly") return e.pts.some((q) => near(q, X));
        if (e.t === "line") {
          const d = sub(e.b, e.a);
          const L2 = dot(d, d);
          if (L2 < 1e-12) return false;
          const t = dot(sub(X, e.a), d) / L2;
          return t > 0 && t < 1 && dist([e.a[0] + d[0] * t, e.a[1] + d[1] * t], X) < TOL;
        }
        return false;
      });
      if (busy) continue;
      const f1 = near(l1.a, X) ? l1.b : l1.a;
      const f2 = near(l2.a, X) ? l2.b : l2.a;
      const u1 = norm(sub(X, f1));
      const u2 = norm(sub(f2, X));
      if (len(l1) < TOL || len(l2) < TOL) continue;
      if (Math.abs(cross(u1, u2)) > 1e-5 || dot(u1, u2) <= 0) continue;
      const keep = prevIds.has(l1.id) || !prevIds.has(l2.id) ? l1 : l2;
      const gone = keep === l1 ? l2 : l1;
      // Richtung der bleibenden Linie behalten
      const merged: LineEnt = near(keep.a, X) ? { ...keep, a: keep === l1 ? f2 : f1 } : { ...keep, b: keep === l1 ? f2 : f1 };
      ents = ents.filter((e) => e.id !== gone.id).map((e) => (e.id === keep.id ? merged : e));
    }
  }
  // Linien ohne Länge, die hier neu entstanden sind, gibt es nicht (sie wären nur Punkte)
  if (ents.some((e) => e.t === "line" && len(e) < TOL && !prevIds.has(e.id))) ents = ents.filter((e) => !(e.t === "line" && len(e) < TOL && !prevIds.has(e.id)));
  return ents === next.ents ? next : { ...next, ents };
}

