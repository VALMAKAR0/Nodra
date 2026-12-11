import { cachedPrims } from "./ops";
import { frameLines, sheetSize, sheetXf, widths, type Prim } from "./render";
import { ISO_PATTERN } from "./dash";
import { layerOf, type DrawingDoc, type Ent, type LayerId, type LineType, type P } from "./types";

// DXF R12 (AC1009): Geometrie in echten Millimetern (Modell), Beschriftung als Linien auf eigenen Layern

const LAYER: Record<LayerId | "rahmen", { name: string; color: number; lt: string }> = {
  kanten: { name: "KANTEN", color: 7, lt: "CONTINUOUS" },
  verdeckt: { name: "VERDECKT", color: 4, lt: "DASHED" },
  mittel: { name: "MITTELLINIEN", color: 1, lt: "CENTER" },
  masse: { name: "BEMASSUNG", color: 3, lt: "CONTINUOUS" },
  schraffur: { name: "SCHRAFFUR", color: 8, lt: "CONTINUOUS" },
  werkstoff: { name: "WERKSTOFF", color: 6, lt: "CONTINUOUS" },
  furnier: { name: "FURNIER", color: 6, lt: "CONTINUOUS" },
  anleimer: { name: "KANTEN-ANLEIMER", color: 7, lt: "CONTINUOUS" },
  verbinder: { name: "VERBINDER", color: 1, lt: "CENTER" },
  position: { name: "POSITIONEN", color: 2, lt: "CONTINUOUS" },
  symbole: { name: "SYMBOLE", color: 2, lt: "CONTINUOUS" },
  schnitt: { name: "SCHNITTE", color: 2, lt: "CONTINUOUS" },
  text: { name: "TEXT", color: 2, lt: "CONTINUOUS" },
  stueckliste: { name: "STUECKLISTE", color: 2, lt: "CONTINUOUS" },
  hilfs: { name: "HILFSLINIEN", color: 9, lt: "CONTINUOUS" },
  rahmen: { name: "RAHMEN", color: 7, lt: "CONTINUOUS" },
};

const LT_NAME: Partial<Record<LineType, string>> = { verdeckt: "DASHED", mittel: "CENTER", zweipunkt: "PHANTOM" };

const n = (x: number) => (Math.abs(x) < 1e-9 ? "0" : String(Math.round(x * 1e4) / 1e4));

export function toDxf(doc: DrawingDoc, label = ""): string {
  const xf = sheetXf(doc.sheet);
  const [, H] = sheetSize(doc.sheet);
  const s = xf.s;
  const d = widths(doc.sheet.group).schmal * doc.sheet.style.dashScale;
  const out: string[] = [];
  const g = (code: number, v: string | number) => out.push(String(code), typeof v === "number" ? n(v) : v);
  const toModel = (x: number, yDown: number): P => [(x - xf.ox) / s, (H - yDown - xf.oy) / s];

  // Kopf
  g(0, "SECTION");
  g(2, "HEADER");
  g(9, "$ACADVER");
  g(1, "AC1009");
  g(9, "$INSUNITS");
  g(70, "4");
  g(9, "$MEASUREMENT");
  g(70, "1");
  g(9, "$LTSCALE");
  g(40, 1);
  g(0, "ENDSEC");

  // Linientypen in Modell-mm (Blattmaß geteilt durch den Maßstab)
  g(0, "SECTION");
  g(2, "TABLES");
  g(0, "TABLE");
  g(2, "LTYPE");
  g(70, "4");
  const ltype = (name: string, desc: string, pat: number[]) => {
    g(0, "LTYPE");
    g(2, name);
    g(70, "0");
    g(3, desc);
    g(72, "65");
    g(73, String(pat.length));
    g(40, pat.reduce((a, b) => a + Math.abs(b), 0));
    for (const x of pat) g(49, x);
  };
  ltype("CONTINUOUS", "Volllinie", []);
  const iso = (p: readonly number[]) => p.map((x, i) => ((i % 2 === 0 ? 1 : -1) * x * d) / s);
  ltype("DASHED", "Strichlinie ISO 128", iso(ISO_PATTERN.verdeckt));
  ltype("CENTER", "Strichpunktlinie ISO 128", iso(ISO_PATTERN.mittel));
  ltype("PHANTOM", "Strich-Zweipunktlinie ISO 128", iso(ISO_PATTERN.zweipunkt));
  g(0, "ENDTAB");
  g(0, "TABLE");
  g(2, "LAYER");
  g(70, String(Object.keys(LAYER).length));
  for (const l of Object.values(LAYER)) {
    g(0, "LAYER");
    g(2, l.name);
    g(70, "0");
    g(62, String(l.color));
    g(6, l.lt);
  }
  g(0, "ENDTAB");
  g(0, "ENDSEC");

  g(0, "SECTION");
  g(2, "ENTITIES");
  const poly = (pts: P[], layer: string, closed = false) => {
    if (pts.length < 2) return;
    if (pts.length === 2 && !closed) {
      g(0, "LINE");
      g(8, layer);
      g(10, pts[0]![0]);
      g(20, pts[0]![1]);
      g(11, pts[1]![0]);
      g(21, pts[1]![1]);
      return;
    }
    g(0, "POLYLINE");
    g(8, layer);
    g(66, "1");
    g(10, 0);
    g(20, 0);
    g(70, closed ? "1" : "0");
    for (const p of pts) {
      g(0, "VERTEX");
      g(8, layer);
      g(10, p[0]);
      g(20, p[1]);
    }
    g(0, "SEQEND");
    g(8, layer);
  };
  const prims = (ps: Prim[], layer: string) => {
    for (const p of ps) {
      const br = [0, ...(p.breaks ?? []), p.pts.length / 2];
      for (let k = 0; k + 1 < br.length; k++) {
        const pts: P[] = [];
        for (let i = br[k]!; i < br[k + 1]!; i++) pts.push(toModel(p.pts[2 * i]!, p.pts[2 * i + 1]!));
        poly(pts, layer, !!p.closed || !!p.fill);
      }
    }
  };
  const lay = (e: Ent) => LAYER[layerOf(e)].name;
  for (const e of doc.ents) {
    const L = layerOf(e);
    if (!doc.layers[L].visible || L === "hilfs") continue;
    const lt = "lt" in e ? LT_NAME[e.lt] : undefined;
    const ltg = () => lt && g(6, lt);
    switch (e.t) {
      case "line":
        g(0, "LINE");
        g(8, lay(e));
        ltg();
        g(10, e.a[0]);
        g(20, e.a[1]);
        g(11, e.b[0]);
        g(21, e.b[1]);
        break;
      case "poly":
        g(0, "POLYLINE");
        g(8, lay(e));
        ltg();
        g(66, "1");
        g(10, 0);
        g(20, 0);
        g(70, e.closed ? "1" : "0");
        for (const p of e.pts) {
          g(0, "VERTEX");
          g(8, lay(e));
          g(10, p[0]);
          g(20, p[1]);
        }
        g(0, "SEQEND");
        g(8, lay(e));
        break;
      case "circle":
        g(0, "CIRCLE");
        g(8, lay(e));
        ltg();
        g(10, e.c[0]);
        g(20, e.c[1]);
        g(40, e.r);
        break;
      case "arc":
        g(0, "ARC");
        g(8, lay(e));
        ltg();
        g(10, e.c[0]);
        g(20, e.c[1]);
        g(40, e.r);
        g(50, (e.a0 * 180) / Math.PI);
        g(51, (e.a1 * 180) / Math.PI);
        break;
      case "xline":
        break;
      default:
        // Teile einer Schraffur (Hinweise, Furnier, Kanten) auf ihre eigenen Layer
        for (const pr of cachedPrims(e, xf, doc)) {
          const r = pr.role ?? L;
          if (doc.layers[r]?.visible !== false) prims([pr], LAYER[r].name);
        }
    }
  }
  prims(frameLines(doc.sheet, label), LAYER.rahmen.name);
  g(0, "ENDSEC");
  g(0, "EOF");
  return out.join("\r\n") + "\r\n";
}
