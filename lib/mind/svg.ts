import { layout, MIND_COLORS, type MindDoc, type MindNode } from "./types";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Mindmap als eigenständiges SVG (Export, Druck) */
export function mindSvg(d: MindDoc, titleOf: (id?: string) => string = () => "", title = "Thema"): { svg: string; w: number; h: number } {
  const pos = layout(d, titleOf);
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  const root = d.nodes.find((n) => n.parent === null)!;
  const color = (n: MindNode): string => {
    if (n.color) return n.color;
    if (!n.parent) return "#6d28d9";
    const p = byId.get(n.parent);
    if (p && p.parent === null) {
      const i = d.nodes.filter((x) => x.parent === root.id).findIndex((x) => x.id === n.id);
      return MIND_COLORS[(i + 1) % MIND_COLORS.length]!;
    }
    return p ? color(p) : "#6d28d9";
  };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pos.values()) {
    x0 = Math.min(x0, p.x - p.w / 2); x1 = Math.max(x1, p.x + p.w / 2);
    y0 = Math.min(y0, p.y - p.h / 2); y1 = Math.max(y1, p.y + p.h / 2);
  }
  const pad = 16;
  const W = Math.ceil(x1 - x0 + 2 * pad), H = Math.ceil(y1 - y0 + 2 * pad);
  const parts: string[] = [];
  for (const n of d.nodes) {
    if (!n.parent) continue;
    const a = pos.get(n.parent), b = pos.get(n.id);
    if (!a || !b) continue;
    const side = b.x >= a.x ? 1 : -1;
    const xa = a.x + (side * a.w) / 2, xb = b.x - (side * b.w) / 2, mx = (xa + xb) / 2;
    parts.push(`<path d="M${xa} ${a.y} C${mx} ${a.y} ${mx} ${b.y} ${xb} ${b.y}" fill="none" stroke="${color(n)}" stroke-width="${a.depth === 0 ? 3 : 2}" stroke-linecap="round" opacity="0.75"/>`);
  }
  for (const n of d.nodes) {
    const p = pos.get(n.id);
    if (!p) continue;
    const c = color(n);
    const isRoot = !n.parent;
    const label = n.text || titleOf(n.page) || (isRoot ? title : "");
    parts.push(
      `<g transform="translate(${p.x - p.w / 2} ${p.y - p.h / 2})"><rect width="${p.w}" height="${p.h}" rx="${isRoot ? 12 : 9}" fill="${isRoot ? c : "#fff"}" stroke="${c}" stroke-width="1.5"/>` +
        `<text x="${p.w / 2}" y="${p.h / 2 + 4.5}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="${isRoot ? 14.5 : 13}" font-weight="${isRoot ? 700 : 500}" fill="${isRoot ? "#fff" : "#17171c"}">${esc(label)}${n.page ? " ↗" : ""}</text></g>`,
    );
  }
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${x0 - pad} ${y0 - pad} ${W} ${H}"><rect x="${x0 - pad}" y="${y0 - pad}" width="${W}" height="${H}" fill="#fff"/>${parts.join("")}</svg>`,
    w: W,
    h: H,
  };
}
