// Mindmap: Knoten mit Text, optional Link auf eine Seite. Layout automatisch (Baum nach rechts, nach beiden Seiten) oder frei.
export type MindNode = { id: string; text: string; parent: string | null; x?: number; y?: number; page?: string; color?: string; folded?: boolean };
export type MindLayout = "rechts" | "beidseitig" | "frei";
export type MindDoc = { v: 1; nodes: MindNode[]; layout: MindLayout; h: number };

export const MIND_COLORS = ["#6d28d9", "#2563eb", "#16a34a", "#dc2626", "#f59e0b", "#0891b2", "#db2777"];

export const mid = () => Math.random().toString(36).slice(2, 10);

export function newMind(title = "Thema"): MindDoc {
  const root = mid();
  return {
    v: 1,
    layout: "beidseitig",
    h: 420,
    nodes: [
      { id: root, text: title, parent: null },
      { id: mid(), text: "Idee", parent: root },
      { id: mid(), text: "Idee", parent: root },
    ],
  };
}

export function parseMind(s: string | null | undefined, title?: string): MindDoc {
  try {
    const d = JSON.parse(String(s ?? "")) as Partial<MindDoc>;
    if (d && Array.isArray(d.nodes) && d.nodes.some((n) => n.parent === null)) return { v: 1, nodes: d.nodes as MindNode[], layout: (d.layout as MindLayout) ?? "beidseitig", h: Math.max(240, Number(d.h) || 420) };
  } catch {}
  return newMind(title);
}

export const NODE_H = 34;
const GAP_X = 56;
const GAP_Y = 14;

/** Breite eines Knotens aus dem Text (grobe Zeichenbreite) */
export const nodeW = (n: MindNode, title = "") => Math.max(64, Math.min(260, ((n.text || title || "…").length * 7.4 + 28) * (n.parent === null ? 1.15 : 1)));

export type Placed = { id: string; x: number; y: number; w: number; h: number; side: 1 | -1; depth: number };

/** Positionen aller sichtbaren Knoten (Mitte), Wurzel bei 0,0 */
export function layout(d: MindDoc, titleOf: (id?: string) => string = () => ""): Map<string, Placed> {
  const kids = new Map<string | null, MindNode[]>();
  for (const n of d.nodes) {
    const k = kids.get(n.parent) ?? [];
    k.push(n);
    kids.set(n.parent, k);
  }
  const root = d.nodes.find((n) => n.parent === null)!;
  const out = new Map<string, Placed>();
  const w = (n: MindNode) => nodeW(n, titleOf(n.page));
  const visibleKids = (n: MindNode) => (n.folded ? [] : (kids.get(n.id) ?? []));
  if (d.layout === "frei") {
    const walk = (n: MindNode, depth: number, side: 1 | -1, px: number, py: number) => {
      const x = n.x ?? px + side * (GAP_X + 120);
      const y = n.y ?? py;
      out.set(n.id, { id: n.id, x, y, w: w(n), h: NODE_H, side, depth });
      visibleKids(n).forEach((c, i, arr) => walk(c, depth + 1, (c.x ?? x + 1) >= x ? 1 : -1, x, y + (i - (arr.length - 1) / 2) * (NODE_H + GAP_Y)));
    };
    walk(root, 0, 1, 0, 0);
    return out;
  }
  // Höhe eines Teilbaums
  const hOf = new Map<string, number>();
  const height = (n: MindNode): number => {
    const ks = visibleKids(n);
    const hh = ks.length ? ks.reduce((a, c) => a + height(c), 0) + GAP_Y * (ks.length - 1) : NODE_H;
    hOf.set(n.id, Math.max(NODE_H, hh));
    return Math.max(NODE_H, hh);
  };
  const place = (n: MindNode, x: number, yTop: number, side: 1 | -1, depth: number) => {
    const hh = hOf.get(n.id)!;
    const nw = w(n);
    out.set(n.id, { id: n.id, x, y: yTop + hh / 2, w: nw, h: NODE_H, side, depth });
    let y = yTop;
    for (const c of visibleKids(n)) {
      const ch = hOf.get(c.id)!;
      const cw = w(c);
      place(c, x + side * (nw / 2 + GAP_X + cw / 2), y, side, depth + 1);
      y += ch + GAP_Y;
    }
  };
  const top = visibleKids(root);
  for (const c of top) height(c);
  const rw = w(root);
  out.set(root.id, { id: root.id, x: 0, y: 0, w: rw, h: NODE_H + 6, side: 1, depth: 0 });
  const sides: [MindNode[], 1 | -1][] = d.layout === "rechts" ? [[top, 1]] : [[top.filter((_, i) => i % 2 === 0), 1], [top.filter((_, i) => i % 2 === 1), -1]];
  for (const [list, side] of sides) {
    const total = list.reduce((a, c) => a + hOf.get(c.id)!, 0) + GAP_Y * Math.max(0, list.length - 1);
    let y = -total / 2;
    for (const c of list) {
      const cw = w(c);
      place(c, side * (rw / 2 + GAP_X + cw / 2), y, side, 1);
      y += hOf.get(c.id)! + GAP_Y;
    }
  }
  return out;
}

/** Alle Nachkommen eines Knotens */
export function subtree(d: MindDoc, id: string): Set<string> {
  const s = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const n of d.nodes) if (n.parent && s.has(n.parent) && !s.has(n.id)) {
      s.add(n.id);
      grew = true;
    }
  }
  return s;
}

/** Seiten, auf die die Mindmap verweist */
export const mindLinks = (d: MindDoc) => [...new Set(d.nodes.map((n) => n.page).filter((x): x is string => !!x))];
export const mindText = (d: MindDoc) => d.nodes.map((n) => n.text).filter(Boolean).join(" · ");
