import type { P } from "./types";

// Linienarten nach DIN EN ISO 128-20, Längen als Vielfache der Linienbreite d
// Muster beginnt immer mit dem langen Strich: [Strich, Lücke, Punkt/Strich, Lücke, ...]
export const ISO_PATTERN = {
  verdeckt: [12, 3],
  mittel: [24, 3, 0.5, 3],
  zweipunkt: [24, 3, 0.5, 3, 0.5, 3],
} as const;

const len = (a: P, b: P) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Teilt an Ecken (> 25°) in Läufe, damit Ecken immer im Strich liegen */
function runs(pts: P[]): { pts: P[]; closed: boolean }[] {
  const out: { pts: P[]; closed: boolean }[] = [];
  let cur: P[] = [pts[0]!];
  for (let i = 1; i < pts.length; i++) {
    cur.push(pts[i]!);
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const c = pts[i + 1];
    if (!c) break;
    const u = [b[0] - a[0], b[1] - a[1]];
    const v = [c[0] - b[0], c[1] - b[1]];
    const lu = Math.hypot(u[0]!, u[1]!);
    const lv = Math.hypot(v[0]!, v[1]!);
    if (lu < 1e-9 || lv < 1e-9) continue;
    const cos = (u[0]! * v[0]! + u[1]! * v[1]!) / (lu * lv);
    if (cos < Math.cos((25 * Math.PI) / 180)) {
      out.push({ pts: cur, closed: false });
      cur = [b];
    }
  }
  if (cur.length > 1) out.push({ pts: cur, closed: false });
  if (out.length === 1) {
    const r = out[0]!;
    const f = r.pts[0]!;
    const l = r.pts[r.pts.length - 1]!;
    if (r.pts.length > 3 && len(f, l) < 1e-6) r.closed = true;
  }
  return out;
}

function slicer(pts: P[]) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + len(pts[i - 1]!, pts[i]!));
  const at = (t: number): P => {
    let i = 1;
    while (i < pts.length - 1 && cum[i]! < t) i++;
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const L = cum[i]! - cum[i - 1]!;
    const k = L > 1e-12 ? (t - cum[i - 1]!) / L : 0;
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  };
  const slice = (t0: number, t1: number): P[] => {
    const o: P[] = [at(t0)];
    for (let i = 1; i < pts.length - 1; i++) if (cum[i]! > t0 && cum[i]! < t1) o.push(pts[i]!);
    o.push(at(t1));
    return o;
  };
  return { total: cum[cum.length - 1]!, slice };
}

/**
 * Zerlegt einen Linienzug in Striche nach Norm: jeder Lauf beginnt und endet mit einem langen Strich,
 * die langen Striche werden gleichmäßig gestreckt, Lücken und Punkte bleiben gleich.
 * Bei gerader Anzahl Perioden liegt die Mitte im Strich (Mittellinien kreuzen sich im Strich).
 */
export function dashRuns(pts: P[], pattern: readonly number[], d: number, k = 1): P[][] {
  if (pts.length < 2) return [];
  const pat = pattern.map((x) => x * d * k);
  const D = pat[0]!;
  const rest = pat.slice(1);
  const R = rest.reduce((a, b) => a + b, 0);
  const P0 = D + R;
  const out: P[][] = [];
  const cap = d / 2;
  for (const run of runs(pts)) {
    const { total: L, slice } = slicer(run.pts);
    if (L < 1e-6) continue;
    let n: number;
    let Dn: number;
    if (run.closed) {
      n = Math.max(1, Math.round(L / P0));
      Dn = L / n - R;
      if (Dn < D * 0.4) {
        out.push(run.pts);
        continue;
      }
    } else {
      const raw = (L - D) / P0;
      const fit = (m: number) => (L - m * R) / (m + 1);
      // gerade Anzahl bevorzugen: dann liegt die Mitte im Strich (Kreuzungen von Mittellinien)
      const evens = [Math.floor(raw / 2) * 2, Math.ceil(raw / 2) * 2].filter((m) => m >= 0 && fit(m) >= D * 0.5 && fit(m) <= D * 2.4);
      evens.sort((a, b) => Math.abs(a - raw) - Math.abs(b - raw));
      if (evens.length) n = evens[0]!;
      else {
        n = Math.max(0, Math.round(raw));
        while (n > 0 && fit(n) < D * 0.35) n--;
      }
      Dn = fit(n);
      if (n === 0) {
        out.push(run.pts);
        continue;
      }
    }
    // Abschnitte erzeugen; runde Kappen ragen d/2 über, deshalb innen um d/2 kürzen
    let t = 0;
    const periods = run.closed ? n : n + 1;
    for (let i = 0; i < periods; i++) {
      const a = t + (run.closed || i > 0 ? cap : 0);
      const b = t + Dn - (run.closed || i < periods - 1 ? cap : 0);
      if (b - a > 1e-4) out.push(slice(a, Math.min(L, b)));
      else out.push(slice(t + Dn / 2 - 1e-4, t + Dn / 2 + 1e-4));
      t += Dn;
      if (!run.closed && i === periods - 1) break;
      for (let j = 0; j < rest.length; j++) {
        const s = rest[j]!;
        if (j % 2 === 1) {
          // Punkt oder kurzer Strich
          const a2 = t + cap;
          const b2 = t + s - cap;
          if (b2 - a2 > 1e-4) out.push(slice(a2, b2));
          else out.push(slice(Math.min(L, t + s / 2) - 1e-4, Math.min(L, t + s / 2) + 1e-4));
        }
        t += s;
      }
    }
  }
  return out;
}
