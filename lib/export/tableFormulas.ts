import { evalGrid, isFormula, shown } from "@/lib/tableCalc";
import type { TNode } from "./tree";

const textOf = (n: TNode): string => (n.text ?? "") + n.content.map(textOf).join("");

/** Formelzellen durch ihr Ergebnis ersetzen, damit alle Exportformate die Zahlen zeigen statt „=SUMME(…)“ */
export function resolveFormulas(nodes: TNode[]): TNode[] {
  for (const n of nodes) {
    if (n.type === "table") {
      const rows = n.content.filter((r) => r.type === "tableRow");
      const grid = rows.map((r) => r.content.map((c) => textOf(c).replace(/\s+/g, " ").trim()));
      if (grid.some((r) => r.some(isFormula))) {
        const vals = evalGrid(grid);
        rows.forEach((r, ri) =>
          r.content.forEach((cell, ci) => {
            const out = shown(grid[ri]![ci]!, vals[ri]![ci]!);
            if (out === null) return;
            cell.content = [{ type: "paragraph", attrs: {}, content: out ? [{ type: "text", attrs: {}, content: [], text: out, marks: {} }] : [] }];
          }),
        );
      }
    } else if (n.content.length) resolveFormulas(n.content);
  }
  return nodes;
}
