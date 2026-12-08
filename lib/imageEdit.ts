export type Pt = [number, number];
export type Quad = [Pt, Pt, Pt, Pt];
export type Crop = { x: number; y: number; w: number; h: number };
export type Adjust = { b: number; c: number; s: number; w: number; mode: "none" | "bw" | "doc" };
export type ImageEdit = {
  persp: Quad | null;
  rot: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  angle: number;
  crop: Crop;
  adjust: Adjust;
};

export const fullCrop = (): Crop => ({ x: 0, y: 0, w: 1, h: 1 });
export const noAdjust = (): Adjust => ({ b: 0, c: 0, s: 0, w: 0, mode: "none" });
export const defaultEdit = (): ImageEdit => ({ persp: null, rot: 0, flipH: false, flipV: false, angle: 0, crop: fullCrop(), adjust: noAdjust() });
export const defaultQuad = (): Quad => [[0.06, 0.06], [0.94, 0.06], [0.94, 0.94], [0.06, 0.94]];

const adjustIsZero = (a: Adjust) => a.mode === "none" && !a.b && !a.c && !a.s && !a.w;
const cropIsFull = (c: Crop) => c.x <= 0.0005 && c.y <= 0.0005 && c.w >= 0.999 && c.h >= 0.999;

export const isIdentity = (e: ImageEdit) =>
  !e.persp && e.rot === 0 && !e.flipH && !e.flipV && e.angle === 0 && cropIsFull(e.crop) && adjustIsZero(e.adjust);

export function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

const ctxOf = (c: HTMLCanvasElement) => c.getContext("2d", { willReadFrequently: true })!;

export async function loadCanvas(blob: Blob, maxSide: number) {
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = makeCanvas(bmp.width * scale, bmp.height * scale);
  const ctx = ctxOf(c);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c;
}

export const toBlob = (c: HTMLCanvasElement, mime: string, q = 0.9) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Bild konnte nicht erzeugt werden."))), mime, q));

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function isConvex(q: Quad) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i]!;
    const b = q[(i + 1) % 4]!;
    const c = q[(i + 2) % 4]!;
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) < 1e-6) return false;
    const s = cross > 0 ? 1 : -1;
    if (sign && s !== sign) return false;
    sign = s;
  }
  return true;
}

export function warpSize(q: Quad, w: number, h: number): [number, number] {
  const p = q.map(([x, y]) => [x * w, y * h] as Pt);
  const ow = (dist(p[0]!, p[1]!) + dist(p[3]!, p[2]!)) / 2;
  const oh = (dist(p[0]!, p[3]!) + dist(p[1]!, p[2]!)) / 2;
  const s = Math.min(1, 2400 / Math.max(ow, oh));
  return [Math.max(1, Math.round(ow * s)), Math.max(1, Math.round(oh * s))];
}

function solve(a: number[][], b: number[]) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(a[r]![i]!) > Math.abs(a[p]![i]!)) p = r;
    [a[i], a[p]] = [a[p]!, a[i]!];
    [b[i], b[p]] = [b[p]!, b[i]!];
    const d = a[i]![i]!;
    for (let r = i + 1; r < n; r++) {
      const f = a[r]![i]! / d;
      for (let c = i; c < n; c++) a[r]![c]! -= f * a[i]![c]!;
      b[r]! -= f * b[i]!;
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i]!;
    for (let c = i + 1; c < n; c++) s -= a[i]![c]! * x[c]!;
    x[i] = s / a[i]![i]!;
  }
  return x;
}

function homography(dst: Pt[], src: Pt[]) {
  const a: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = dst[i]!;
    const [u, v] = src[i]!;
    a.push([x, y, 1, 0, 0, 0, -x * u, -y * u]);
    b.push(u);
    a.push([0, 0, 0, x, y, 1, -x * v, -y * v]);
    b.push(v);
  }
  return solve(a, b);
}

export function warp(src: HTMLCanvasElement, q: Quad) {
  const [ow, oh] = warpSize(q, src.width, src.height);
  const sd = ctxOf(src).getImageData(0, 0, src.width, src.height);
  const out = makeCanvas(ow, oh);
  const octx = ctxOf(out);
  const od = octx.createImageData(ow, oh);
  const h = homography(
    [[0, 0], [ow, 0], [ow, oh], [0, oh]],
    q.map(([x, y]) => [x * src.width, y * src.height] as Pt),
  );
  const [h0, h1, h2, h3, h4, h5, h6, h7] = h as [number, number, number, number, number, number, number, number];
  const sw = src.width;
  const sh = src.height;
  const s = sd.data;
  const o = od.data;
  for (let y = 0; y < oh; y++) {
    for (let x = 0; x < ow; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const d = h6 * px + h7 * py + 1;
      let u = (h0 * px + h1 * py + h2) / d - 0.5;
      let v = (h3 * px + h4 * py + h5) / d - 0.5;
      u = Math.min(sw - 1.001, Math.max(0, u));
      v = Math.min(sh - 1.001, Math.max(0, v));
      const x0 = u | 0;
      const y0 = v | 0;
      const fx = u - x0;
      const fy = v - y0;
      const i00 = (y0 * sw + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;
      const k = (y * ow + x) * 4;
      for (let c = 0; c < 3; c++) {
        const top = s[i00 + c]! * (1 - fx) + s[i10 + c]! * fx;
        const bot = s[i01 + c]! * (1 - fx) + s[i11 + c]! * fx;
        o[k + c] = top * (1 - fy) + bot * fy;
      }
      o[k + 3] = 255;
    }
  }
  octx.putImageData(od, 0, 0);
  return out;
}

export function baseDims(w: number, h: number, e: Pick<ImageEdit, "persp" | "rot">): [number, number] {
  let [bw, bh] = e.persp ? warpSize(e.persp, w, h) : [w, h];
  if (e.rot === 90 || e.rot === 270) [bw, bh] = [bh, bw];
  return [bw, bh];
}

export function inscribed(bw: number, bh: number, angle: number): Crop {
  if (!angle) return fullCrop();
  const t = (Math.abs(angle) * Math.PI) / 180;
  const cos = Math.cos(t);
  const sin = Math.sin(t);
  const W = bw * cos + bh * sin;
  const H = bw * sin + bh * cos;
  const s = Math.min(bw / (bw * cos + bh * sin), bh / (bw * sin + bh * cos));
  const cw = bw * s;
  const ch = bh * s;
  return { x: (W - cw) / 2 / W, y: (H - ch) / 2 / H, w: cw / W, h: ch / H };
}

export function geometry(src: HTMLCanvasElement, e: ImageEdit) {
  const a = e.persp ? warp(src, e.persp) : src;
  const swap = e.rot === 90 || e.rot === 270;
  const bw = swap ? a.height : a.width;
  const bh = swap ? a.width : a.height;
  const b = makeCanvas(bw, bh);
  const bctx = ctxOf(b);
  bctx.translate(bw / 2, bh / 2);
  bctx.scale(e.flipH ? -1 : 1, e.flipV ? -1 : 1);
  bctx.rotate((e.rot * Math.PI) / 180);
  bctx.drawImage(a, -a.width / 2, -a.height / 2);
  if (!e.angle) return b;
  const t = (Math.abs(e.angle) * Math.PI) / 180;
  const W = bw * Math.cos(t) + bh * Math.sin(t);
  const H = bw * Math.sin(t) + bh * Math.cos(t);
  const c = makeCanvas(W, H);
  const cctx = ctxOf(c);
  cctx.imageSmoothingQuality = "high";
  cctx.translate(c.width / 2, c.height / 2);
  cctx.rotate((e.angle * Math.PI) / 180);
  cctx.drawImage(b, -bw / 2, -bh / 2);
  return c;
}

function boxBlur(data: Uint8ClampedArray, w: number, h: number, r: number) {
  const tmp = new Float32Array(w * h * 3);
  const n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let x = -r; x <= r; x++) sum += data[(y * w + Math.min(w - 1, Math.max(0, x))) * 4 + c]!;
      for (let x = 0; x < w; x++) {
        tmp[(y * w + x) * 3 + c] = sum / n;
        sum += data[(y * w + Math.min(w - 1, x + r + 1)) * 4 + c]! - data[(y * w + Math.max(0, x - r)) * 4 + c]!;
      }
    }
  }
  for (let x = 0; x < w; x++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let y = -r; y <= r; y++) sum += tmp[(Math.min(h - 1, Math.max(0, y)) * w + x) * 3 + c]!;
      for (let y = 0; y < h; y++) {
        data[(y * w + x) * 4 + c] = sum / n;
        sum += tmp[(Math.min(h - 1, y + r + 1) * w + x) * 3 + c]! - tmp[(Math.max(0, y - r) * w + x) * 3 + c]!;
      }
    }
  }
}

function background(src: HTMLCanvasElement) {
  const sw = Math.max(8, Math.round(src.width / 8));
  const sh = Math.max(8, Math.round(src.height / 8));
  const small = makeCanvas(sw, sh);
  const sctx = ctxOf(small);
  sctx.imageSmoothingQuality = "high";
  sctx.drawImage(src, 0, 0, sw, sh);
  const d = sctx.getImageData(0, 0, sw, sh);
  const r = Math.max(3, Math.round(Math.min(sw, sh) / 10));
  boxBlur(d.data, sw, sh, r);
  boxBlur(d.data, sw, sh, r);
  sctx.putImageData(d, 0, 0);
  const up = makeCanvas(src.width, src.height);
  const uctx = ctxOf(up);
  uctx.imageSmoothingQuality = "high";
  uctx.drawImage(small, 0, 0, up.width, up.height);
  return uctx.getImageData(0, 0, up.width, up.height).data;
}

export function applyAdjust(c: HTMLCanvasElement, a: Adjust) {
  if (adjustIsZero(a)) return;
  const ctx = ctxOf(c);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const bg = a.mode === "doc" ? background(c) : null;
  const f = a.c >= 0 ? 1 + a.c / 100 : 1 + a.c / 200;
  const add = a.b * 1.28;
  const sf = 1 + a.s / 100;
  const warm = a.w * 0.35;
  const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i]!;
    let g = d[i + 1]!;
    let b = d[i + 2]!;
    if (bg) {
      const n = (v: number, bgv: number) => clamp(((v / Math.max(1, bgv * 0.97) - 0.4) / 0.52) * 255);
      r = n(r, bg[i]!);
      g = n(g, bg[i + 1]!);
      b = n(b, bg[i + 2]!);
    }
    if (a.mode === "bw") r = g = b = 0.299 * r + 0.587 * g + 0.114 * b;
    r = (r - 128) * f + 128 + add;
    g = (g - 128) * f + 128 + add;
    b = (b - 128) * f + 128 + add;
    if (a.s) {
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      r = l + (r - l) * sf;
      g = l + (g - l) * sf;
      b = l + (b - l) * sf;
    }
    d[i] = clamp(r + warm);
    d[i + 1] = clamp(g);
    d[i + 2] = clamp(b - warm);
  }
  ctx.putImageData(img, 0, 0);
}

export function autoAdjust(c: HTMLCanvasElement): { b: number; c: number } {
  const step = Math.max(1, Math.floor(Math.sqrt((c.width * c.height) / 40000)));
  const sw = Math.floor(c.width / step);
  const sh = Math.floor(c.height / step);
  const small = makeCanvas(sw, sh);
  const sctx = ctxOf(small);
  sctx.drawImage(c, 0, 0, sw, sh);
  const d = sctx.getImageData(0, 0, sw, sh).data;
  const hist = new Array<number>(256).fill(0);
  for (let i = 0; i < d.length; i += 4) hist[Math.round(0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!)]!++;
  const total = sw * sh;
  let acc = 0;
  let lo = 0;
  let hi = 255;
  for (let v = 0; v < 256; v++) {
    acc += hist[v]!;
    if (acc >= total * 0.01) {
      lo = v;
      break;
    }
  }
  acc = 0;
  for (let v = 255; v >= 0; v--) {
    acc += hist[v]!;
    if (acc >= total * 0.01) {
      hi = v;
      break;
    }
  }
  if (hi - lo < 20) return { b: 0, c: 0 };
  const f = Math.min(2, Math.max(1, 255 / (hi - lo)));
  const add = (128 - (lo + hi) / 2) * f;
  return { b: Math.round(Math.max(-100, Math.min(100, add / 1.28))), c: Math.round((f - 1) * 100) };
}

export function render(src: HTMLCanvasElement, e: ImageEdit, maxSide: number) {
  const c = geometry(src, e);
  const cx = Math.round(e.crop.x * c.width);
  const cy = Math.round(e.crop.y * c.height);
  const cw = Math.max(1, Math.min(c.width - cx, Math.round(e.crop.w * c.width)));
  const ch = Math.max(1, Math.min(c.height - cy, Math.round(e.crop.h * c.height)));
  const s = Math.min(1, maxSide / Math.max(cw, ch));
  const out = makeCanvas(cw * s, ch * s);
  const octx = ctxOf(out);
  octx.fillStyle = "#fff";
  octx.fillRect(0, 0, out.width, out.height);
  octx.imageSmoothingQuality = "high";
  octx.drawImage(c, cx, cy, cw, ch, 0, 0, out.width, out.height);
  applyAdjust(out, e.adjust);
  return out;
}
