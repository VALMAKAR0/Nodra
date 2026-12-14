// Ausfüllen auf Bildern: Striche, Formen und Textfelder in eigener Ebene, Koordinaten auf 1000 Einheiten Bildbreite.
// Das Bild selbst bleibt unverändert.

export type AnnStroke = { t: "s"; c: string; w: number; pts: [number, number][]; /** Deckkraft (Marker) */ o?: number };
export type AnnText = { t: "x"; x: number; y: number; s: string; c: string; h: number; /** fett */ b?: boolean };
/** Linie oder Pfeil von a nach b */
export type AnnLine = { t: "l"; c: string; w: number; a: [number, number]; b: [number, number]; ar?: boolean };
/** Rechteck (r) oder Ellipse (e) in der Box x, y, bw, bh */
export type AnnBox = { t: "r" | "e"; c: string; w: number; x: number; y: number; bw: number; bh: number; /** leicht gefüllt */ f?: boolean };
export type AnnItem = AnnStroke | AnnText | AnnLine | AnnBox;
export type Ann = { v: 1; items: AnnItem[] };

export const ANN_W = 1000;
const FONT = "'Instrument Sans', system-ui, sans-serif";

export function parseAnn(raw: unknown): Ann | null {
  if (!raw || typeof raw !== "string") return null;
  try {
    const a = JSON.parse(raw) as Ann;
    return a && Array.isArray(a.items) && a.items.length ? a : null;
  } catch {
    return null;
  }
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const strokePath = (pts: [number, number][]) => {
  if (!pts.length) return "";
  if (pts.length === 1) return `M${pts[0]![0]} ${pts[0]![1]}l0.01 0`;
  let d = `M${pts[0]![0].toFixed(1)} ${pts[0]![1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i]![0] + pts[i + 1]![0]) / 2;
    const my = (pts[i]![1] + pts[i + 1]![1]) / 2;
    d += `Q${pts[i]![0].toFixed(1)} ${pts[i]![1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  const l = pts[pts.length - 1]!;
  return d + `L${l[0].toFixed(1)} ${l[1].toFixed(1)}`;
};

/** Pfeilspitze: zwei kurze Striche am Ende */
export function arrowHead(a: [number, number], b: [number, number], w: number): string {
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const len = Math.max(14, w * 4.5);
  const p = (d: number): string => `${(b[0] - len * Math.cos(ang + d)).toFixed(1)} ${(b[1] - len * Math.sin(ang + d)).toFixed(1)}`;
  return `M${p(0.45)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}L${p(-0.45)}`;
}

export const normBox = (x: number, y: number, bw: number, bh: number) => ({ x: bw < 0 ? x + bw : x, y: bh < 0 ? y + bh : y, bw: Math.abs(bw), bh: Math.abs(bh) });

const stroke = (c: string, w: number, extra = "") => `fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}`;

/** SVG-Text eines Elements */
export function itemSvg(it: AnnItem): string {
  if (it.t === "x") {
    return it.s
      .split("\n")
      .map((ln, i) => `<text x="${it.x}" y="${it.y + i * it.h * 1.25}" font-size="${it.h}"${it.b ? ' font-weight="700"' : ""} fill="${it.c}" font-family="${FONT}" dominant-baseline="hanging">${esc(ln)}</text>`)
      .join("");
  }
  if (it.t === "s") return `<path d="${strokePath(it.pts)}" ${stroke(it.c, it.w, it.o && it.o < 1 ? ` stroke-opacity="${it.o}"` : "")}/>`;
  if (it.t === "l") return `<path d="M${it.a[0]} ${it.a[1]}L${it.b[0]} ${it.b[1]}${it.ar ? arrowHead(it.a, it.b, it.w) : ""}" ${stroke(it.c, it.w)}/>`;
  const b = normBox(it.x, it.y, it.bw, it.bh);
  const fill = it.f ? ` fill="${it.c}" fill-opacity="0.12"` : "";
  if (it.t === "r") return `<rect x="${b.x}" y="${b.y}" width="${b.bw}" height="${b.bh}" rx="2" ${stroke(it.c, it.w)}${fill}/>`;
  return `<ellipse cx="${b.x + b.bw / 2}" cy="${b.y + b.bh / 2}" rx="${b.bw / 2}" ry="${b.bh / 2}" ${stroke(it.c, it.w)}${fill}/>`;
}

/** SVG-Inhalt der Ebene (ohne äußeres svg), Höhe h in Einheiten */
export function annSvgInner(a: Ann): string {
  return a.items.map(itemSvg).join("");
}

let meas: CanvasRenderingContext2D | null = null;
/** Breite einer Textzeile in Einheiten (gemessen, sonst geschätzt) */
export function textWidth(s: string, h: number, bold?: boolean): number {
  try {
    meas ??= document.createElement("canvas").getContext("2d");
    if (meas) {
      meas.font = `${bold ? "700 " : ""}${h}px ${FONT}`;
      return meas.measureText(s).width;
    }
  } catch {}
  return s.length * h * 0.55;
}

/** Rahmen eines Elements (für Auswahl und Treffer) */
export function itemBox(it: AnnItem): { x: number; y: number; w: number; h: number } {
  if (it.t === "x") {
    const lines = it.s.split("\n");
    return { x: it.x, y: it.y, w: Math.max(it.h * 0.6, ...lines.map((l) => textWidth(l, it.h, it.b))), h: lines.length * it.h * 1.25 };
  }
  if (it.t === "s") {
    const xs = it.pts.map((p) => p[0]);
    const ys = it.pts.map((p) => p[1]);
    const pad = it.w / 2;
    const x = Math.min(...xs) - pad;
    const y = Math.min(...ys) - pad;
    return { x, y, w: Math.max(...xs) + pad - x, h: Math.max(...ys) + pad - y };
  }
  if (it.t === "l") {
    const x = Math.min(it.a[0], it.b[0]);
    const y = Math.min(it.a[1], it.b[1]);
    return { x, y, w: Math.abs(it.a[0] - it.b[0]), h: Math.abs(it.a[1] - it.b[1]) };
  }
  const b = normBox(it.x, it.y, it.bw, it.bh);
  return { x: b.x, y: b.y, w: b.bw, h: b.bh };
}

const dist = (p: [number, number], a: [number, number], b: [number, number]) => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
};

/** Trifft der Punkt das Element? tol = Toleranz in Einheiten (Finger brauchen mehr) */
export function hitItem(it: AnnItem, p: [number, number], tol: number): boolean {
  if (it.t === "x") {
    const b = itemBox(it);
    return p[0] >= b.x - tol && p[0] <= b.x + b.w + tol && p[1] >= b.y - tol && p[1] <= b.y + b.h + tol;
  }
  if (it.t === "s") {
    const t = Math.max(tol, it.w / 2 + tol / 2);
    if (it.pts.length === 1) return Math.hypot(it.pts[0]![0] - p[0], it.pts[0]![1] - p[1]) < t + it.w;
    for (let i = 1; i < it.pts.length; i++) if (dist(p, it.pts[i - 1]!, it.pts[i]!) < t) return true;
    return false;
  }
  if (it.t === "l") return dist(p, it.a, it.b) < Math.max(tol, it.w / 2 + tol / 2);
  const b = normBox(it.x, it.y, it.bw, it.bh);
  const t = Math.max(tol, it.w / 2 + tol / 2);
  if (it.t === "r") {
    const inside = p[0] >= b.x - t && p[0] <= b.x + b.bw + t && p[1] >= b.y - t && p[1] <= b.y + b.bh + t;
    if (!inside) return false;
    if (it.f) return true;
    return p[0] < b.x + t || p[0] > b.x + b.bw - t || p[1] < b.y + t || p[1] > b.y + b.bh - t;
  }
  // Ellipse: Abstand zur Linie über die normierte Länge
  const rx = Math.max(1, b.bw / 2);
  const ry = Math.max(1, b.bh / 2);
  const nx = (p[0] - (b.x + rx)) / rx;
  const ny = (p[1] - (b.y + ry)) / ry;
  const d = Math.hypot(nx, ny);
  if (it.f) return d <= 1 + t / Math.min(rx, ry);
  return Math.abs(d - 1) * Math.min(rx, ry) < t;
}

/** Element verschieben */
export function moveItem(it: AnnItem, dx: number, dy: number): AnnItem {
  if (it.t === "x") return { ...it, x: it.x + dx, y: it.y + dy };
  if (it.t === "s") return { ...it, pts: it.pts.map((q) => [q[0] + dx, q[1] + dy] as [number, number]) };
  if (it.t === "l") return { ...it, a: [it.a[0] + dx, it.a[1] + dy], b: [it.b[0] + dx, it.b[1] + dy] };
  return { ...it, x: it.x + dx, y: it.y + dy };
}

/** Element um den Faktor k um seine obere linke Ecke vergrößern oder verkleinern */
export function scaleItem(it: AnnItem, k: number): AnnItem {
  const b = itemBox(it);
  const ox = b.x;
  const oy = b.y;
  const sx = (v: number) => ox + (v - ox) * k;
  const sy = (v: number) => oy + (v - oy) * k;
  if (it.t === "x") return { ...it, h: Math.max(8, Math.min(240, it.h * k)) };
  if (it.t === "s") return { ...it, pts: it.pts.map((q) => [sx(q[0]), sy(q[1])] as [number, number]) };
  if (it.t === "l") return { ...it, a: [sx(it.a[0]), sy(it.a[1])], b: [sx(it.b[0]), sy(it.b[1])] };
  return { ...it, x: sx(it.x), y: sy(it.y), bw: it.bw * k, bh: it.bh * k };
}

/** Farbe setzen */
export const recolor = (it: AnnItem, c: string): AnnItem => ({ ...it, c });

/** Bild mit Ebene zu einem Bild zusammenrechnen (für Vollbild und Export) */
export async function composite(url: string, a: Ann | null, mime = "image/png"): Promise<string> {
  if (!a) return url;
  const img = new Image();
  img.src = url;
  await img.decode();
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  const k = w / ANN_W;
  ctx.scale(k, k);
  for (const it of a.items) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (it.t === "s") {
      ctx.strokeStyle = it.c;
      ctx.globalAlpha = it.o ?? 1;
      ctx.lineWidth = it.w;
      ctx.stroke(new Path2D(strokePath(it.pts)));
    } else if (it.t === "l") {
      ctx.strokeStyle = it.c;
      ctx.lineWidth = it.w;
      ctx.stroke(new Path2D(`M${it.a[0]} ${it.a[1]}L${it.b[0]} ${it.b[1]}${it.ar ? arrowHead(it.a, it.b, it.w) : ""}`));
    } else if (it.t === "r" || it.t === "e") {
      const b = normBox(it.x, it.y, it.bw, it.bh);
      ctx.strokeStyle = it.c;
      ctx.lineWidth = it.w;
      ctx.beginPath();
      if (it.t === "r") ctx.rect(b.x, b.y, b.bw, b.bh);
      else ctx.ellipse(b.x + b.bw / 2, b.y + b.bh / 2, Math.max(0.1, b.bw / 2), Math.max(0.1, b.bh / 2), 0, 0, Math.PI * 2);
      if (it.f) {
        ctx.save();
        ctx.globalAlpha = 0.12;
        ctx.fillStyle = it.c;
        ctx.fill();
        ctx.restore();
      }
      ctx.stroke();
    } else if (it.t === "x") {
      ctx.fillStyle = it.c;
      ctx.font = `${it.b ? "700 " : ""}${it.h}px ${FONT}`;
      ctx.textBaseline = "top";
      it.s.split("\n").forEach((ln, i) => ctx.fillText(ln, it.x, it.y + i * it.h * 1.25));
    }
    ctx.restore();
  }
  return c.toDataURL(mime, 0.92);
}
