// Wissens-Karte: Seiten als Knoten, Verweise ([[Seite]]) und Tags als Kanten. Einfache Kräfte-Anordnung ohne Fremdpaket.

export type GKind = "text" | "freehand" | "drawing" | "mindmap" | "report" | "tag";
export type GNode = { id: string; title: string; kind: GKind; x: number; y: number; vx: number; vy: number; r: number; deg: number; fixed?: boolean; page?: string };
export type GEdge = { a: number; b: number; tag?: boolean };
export type Graph = { nodes: GNode[]; edges: GEdge[] };

export type GInPage = { id: string; title: string; kind: Exclude<GKind, "tag">; links?: string[]; tags: string[] };

/** Knoten und Kanten aus den Seiten; mit tags = true kommen Tag-Knoten dazu, die Seiten mit demselben Tag verbinden */
export function buildGraph(pages: GInPage[], withTags: boolean): Graph {
  const nodes: GNode[] = [];
  const index = new Map<string, number>();
  const edges: GEdge[] = [];
  const seen = new Set<string>();
  const addEdge = (a: number, b: number, tag = false) => {
    if (a === b) return;
    const k = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (seen.has(k)) return;
    seen.add(k);
    edges.push({ a, b, tag });
  };
  for (const p of pages) {
    index.set(p.id, nodes.length);
    nodes.push({ id: p.id, page: p.id, title: p.title || "Ohne Titel", kind: p.kind, x: 0, y: 0, vx: 0, vy: 0, r: 6, deg: 0 });
  }
  for (const p of pages) for (const l of p.links ?? []) if (index.has(l)) addEdge(index.get(p.id)!, index.get(l)!);
  if (withTags) {
    const tagNode = new Map<string, number>();
    for (const p of pages) {
      for (const t of p.tags) {
        const key = t.toLowerCase();
        // ein Tag, das nur eine Seite hat, bringt keine Verbindung
        if (pages.filter((q) => q.tags.some((x) => x.toLowerCase() === key)).length < 2) continue;
        if (!tagNode.has(key)) {
          tagNode.set(key, nodes.length);
          nodes.push({ id: "#" + key, title: "#" + t, kind: "tag", x: 0, y: 0, vx: 0, vy: 0, r: 4, deg: 0 });
        }
        addEdge(index.get(p.id)!, tagNode.get(key)!, true);
      }
    }
  }
  for (const e of edges) {
    nodes[e.a]!.deg++;
    nodes[e.b]!.deg++;
  }
  for (const n of nodes) n.r = n.kind === "tag" ? 4 + Math.min(4, n.deg * 0.6) : 6 + Math.min(10, Math.sqrt(n.deg) * 3);
  // Startlage: Kreis, damit nichts übereinander liegt
  const R = 60 + nodes.length * 7;
  nodes.forEach((n, i) => {
    const a = (i / Math.max(1, nodes.length)) * Math.PI * 2;
    n.x = Math.cos(a) * R;
    n.y = Math.sin(a) * R;
  });
  return { nodes, edges };
}

/** Ein Schritt der Anordnung; alpha 1 → 0 kühlt ab. Gibt die größte Bewegung zurück. */
export function stepGraph(g: Graph, alpha: number): number {
  const { nodes, edges } = g;
  const n = nodes.length;
  for (let i = 0; i < n; i++) {
    const a = nodes[i]!;
    for (let j = i + 1; j < n; j++) {
      const b = nodes[j]!;
      let dx = a.x - b.x;
      let dy = a.y - b.y;
      let d2 = dx * dx + dy * dy;
      if (d2 < 0.01) {
        dx = (i - j) * 0.5 + 0.1;
        dy = 0.1;
        d2 = dx * dx + dy * dy;
      }
      if (d2 > 160000) continue;
      const f = (2600 * alpha) / d2;
      const d = Math.sqrt(d2);
      const fx = (dx / d) * f * d;
      const fy = (dy / d) * f * d;
      a.vx += fx / d;
      a.vy += fy / d;
      b.vx -= fx / d;
      b.vy -= fy / d;
    }
  }
  for (const e of edges) {
    const a = nodes[e.a]!;
    const b = nodes[e.b]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    const L = e.tag ? 120 : 80;
    const f = (d - L) * 0.06 * alpha;
    a.vx += (dx / d) * f;
    a.vy += (dy / d) * f;
    b.vx -= (dx / d) * f;
    b.vy -= (dy / d) * f;
  }
  let move = 0;
  for (const a of nodes) {
    a.vx -= a.x * 0.012 * alpha;
    a.vy -= a.y * 0.012 * alpha;
    a.vx *= 0.82;
    a.vy *= 0.82;
    if (a.fixed) {
      a.vx = a.vy = 0;
      continue;
    }
    const m = Math.hypot(a.vx, a.vy);
    const cap = 40;
    if (m > cap) {
      a.vx = (a.vx / m) * cap;
      a.vy = (a.vy / m) * cap;
    }
    a.x += a.vx;
    a.y += a.vy;
    move = Math.max(move, Math.hypot(a.vx, a.vy));
  }
  return move;
}

/** Anordnung bis zur Ruhe rechnen */
export function settle(g: Graph, steps = 260) {
  for (let i = 0; i < steps; i++) if (stepGraph(g, Math.max(0.05, 1 - i / steps)) < 0.01 && i > 40) break;
}

export function boundsOf(g: Graph): [number, number, number, number] {
  if (!g.nodes.length) return [-100, -100, 100, 100];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const n of g.nodes) {
    x0 = Math.min(x0, n.x - n.r);
    y0 = Math.min(y0, n.y - n.r);
    x1 = Math.max(x1, n.x + n.r);
    y1 = Math.max(y1, n.y + n.r);
  }
  return [x0, y0, x1, y1];
}
