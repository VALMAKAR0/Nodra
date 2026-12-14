// Tabellenrechnen: Zahlen im deutschen Format lesen, Formeln wie =SUMME(B2:B5) oder =B2*C2 auswerten.
// Reine Funktionen auf einem Raster aus Zellentexten, ohne Editor (auch für den Export).

export type Grid = string[][];
export type CellValue = { kind: "num"; n: number } | { kind: "text" } | { kind: "err"; msg: string } | { kind: "empty" };

/** „1.234,5“, „12,5“, „12.5“, „-3“, „12 €“, „15 %“ → Zahl, sonst null */
export function parseNumber(raw: string): number | null {
  let t = raw.replace(/ /g, " ").trim().replace(/\s*(€|eur|%)$/i, "").replace(/^(€)\s*/, "");
  if (!t) return null;
  if (/^[-+]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^[-+]?\d+,\d+$/.test(t)) t = t.replace(",", ".");
  else if (!/^[-+]?(\d+(\.\d+)?|\.\d+)$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Zahl für die Anzeige: deutsches Komma, höchstens zwei Nachkommastellen */
export function fmtResult(n: number): string {
  const r = Math.round(n * 100) / 100;
  return String(r).replace(".", ",");
}

export const colName = (c: number): string => {
  let s = "";
  for (let n = c; n >= 0; n = Math.floor(n / 26) - 1) s = String.fromCharCode(65 + (n % 26)) + s;
  return s;
};
const colIndex = (s: string): number => [...s.toUpperCase()].reduce((a, ch) => a * 26 + (ch.charCodeAt(0) - 64), 0) - 1;

class FormulaError extends Error {}

type Tok = { t: "num" | "id" | "op" | "ref" | "sep"; v: string };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  const re = /\s*(?:(\d+(?:[.,]\d+)?)|([A-Za-zÄÖÜäöü]+\d+(?::[A-Za-z]+\d+)?)|([A-Za-zÄÖÜäöü]+)|([-+*/():])|(;))/y;
  let pos = 0;
  while (pos < src.length) {
    re.lastIndex = pos;
    const m = re.exec(src);
    if (!m) {
      if (!src.slice(pos).trim()) break;
      throw new FormulaError("#FEHLER");
    }
    pos = re.lastIndex;
    if (m[1] !== undefined) out.push({ t: "num", v: m[1] });
    else if (m[2] !== undefined) out.push({ t: "ref", v: m[2] });
    else if (m[3] !== undefined) out.push({ t: "id", v: m[3].toUpperCase() });
    else if (m[4] !== undefined) out.push({ t: "op", v: m[4] });
    else out.push({ t: "sep", v: ";" });
  }
  return out;
}

const FUNCS: Record<string, string> = { SUMME: "sum", SUM: "sum", MITTELWERT: "avg", AVERAGE: "avg", MIN: "min", MAX: "max", ANZAHL: "count", COUNT: "count", RUNDEN: "round", ROUND: "round" };

/** Wert einer Zelle (null = leer oder Text, wird bei Bereichen übersprungen) */
type Resolve = (r: number, c: number, strict: boolean) => number | null;

function evaluate(src: string, resolve: Resolve): number {
  const toks = tokenize(src);
  let i = 0;
  const peek = () => toks[i];
  const take = () => toks[i++];
  const ref = (s: string): [number, number] => {
    const m = /^([A-Za-z]+)(\d+)$/.exec(s);
    if (!m) throw new FormulaError("#BEZUG");
    return [Number(m[2]) - 1, colIndex(m[1]!)];
  };
  const range = (s: string): number[] => {
    const [a, b] = s.split(":") as [string, string];
    const [r1, c1] = ref(a);
    const [r2, c2] = ref(b);
    const out: number[] = [];
    for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++)
      for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
        const v = resolve(r, c, false);
        if (v !== null) out.push(v);
      }
    return out;
  };
  const args = (): number[][] => {
    const groups: number[][] = [];
    if (peek()?.t === "op" && peek()!.v === ")") return groups;
    for (;;) {
      const t = peek();
      if (t?.t === "ref" && t.v.includes(":")) {
        take();
        groups.push(range(t.v));
      } else groups.push([expr()]);
      if (peek()?.t === "sep") take();
      else break;
    }
    return groups;
  };
  const factor = (): number => {
    const t = take();
    if (!t) throw new FormulaError("#FEHLER");
    if (t.t === "num") return Number(t.v.replace(",", "."));
    if (t.t === "op" && t.v === "-") return -factor();
    if (t.t === "op" && t.v === "+") return factor();
    if (t.t === "op" && t.v === "(") {
      const v = expr();
      if (take()?.v !== ")") throw new FormulaError("#FEHLER");
      return v;
    }
    if (t.t === "ref") {
      if (t.v.includes(":")) throw new FormulaError("#WERT");
      const [r, c] = ref(t.v);
      const v = resolve(r, c, true);
      return v ?? 0;
    }
    if (t.t === "id") {
      const f = FUNCS[t.v];
      if (!f || take()?.v !== "(") throw new FormulaError("#NAME");
      const g = args();
      if (take()?.v !== ")") throw new FormulaError("#FEHLER");
      const all = g.flat();
      if (f === "round") return Math.round(((g[0]?.[0] ?? 0) * 10 ** (g[1]?.[0] ?? 0))) / 10 ** (g[1]?.[0] ?? 0);
      if (f === "count") return all.length;
      if (!all.length) return f === "sum" ? 0 : (() => { throw new FormulaError("#DIV/0"); })();
      if (f === "sum") return all.reduce((a, b) => a + b, 0);
      if (f === "avg") return all.reduce((a, b) => a + b, 0) / all.length;
      if (f === "min") return Math.min(...all);
      return Math.max(...all);
    }
    throw new FormulaError("#FEHLER");
  };
  const term = (): number => {
    let v = factor();
    while (peek()?.t === "op" && (peek()!.v === "*" || peek()!.v === "/")) {
      const op = take()!.v;
      const r = factor();
      if (op === "/" && r === 0) throw new FormulaError("#DIV/0");
      v = op === "*" ? v * r : v / r;
    }
    return v;
  };
  const expr = (): number => {
    let v = term();
    while (peek()?.t === "op" && (peek()!.v === "+" || peek()!.v === "-")) {
      const op = take()!.v;
      const r = term();
      v = op === "+" ? v + r : v - r;
    }
    return v;
  };
  const v = expr();
  if (i < toks.length) throw new FormulaError("#FEHLER");
  return v;
}

export const isFormula = (s: string) => s.trim().startsWith("=") && s.trim().length > 1;

/** Alle Zellen eines Rasters auswerten: Zahlen, Formelergebnisse, Fehler */
export function evalGrid(grid: Grid): CellValue[][] {
  const out: (CellValue | undefined)[][] = grid.map((r) => r.map(() => undefined));
  const busy = new Set<string>();
  const cell = (r: number, c: number): CellValue => {
    const row = grid[r];
    if (!row || c < 0 || c >= row.length) return { kind: "empty" };
    const done = out[r]![c];
    if (done) return done;
    const key = r + ":" + c;
    const raw = row[c] ?? "";
    let v: CellValue;
    if (!raw.trim()) v = { kind: "empty" };
    else if (isFormula(raw)) {
      if (busy.has(key)) return { kind: "err", msg: "#BEZUG" };
      busy.add(key);
      try {
        const n = evaluate(raw.trim().slice(1), (rr, cc, strict) => {
          const x = cell(rr, cc);
          if (x.kind === "num") return x.n;
          if (x.kind === "err") throw new FormulaError(x.msg);
          if (strict && x.kind === "text") throw new FormulaError("#WERT");
          return null;
        });
        v = Number.isFinite(n) ? { kind: "num", n } : { kind: "err", msg: "#FEHLER" };
      } catch (e) {
        v = { kind: "err", msg: e instanceof FormulaError ? e.message : "#FEHLER" };
      } finally {
        busy.delete(key);
      }
    } else {
      const n = parseNumber(raw);
      v = n === null ? { kind: "text" } : { kind: "num", n };
    }
    out[r]![c] = v;
    return v;
  };
  return grid.map((row, r) => row.map((_, c) => cell(r, c)));
}

/** Anzeige einer Zelle: Formelergebnis oder Fehler, sonst null (Text bleibt wie er ist) */
export function shown(raw: string, v: CellValue): string | null {
  if (!isFormula(raw)) return null;
  return v.kind === "num" ? fmtResult(v.n) : v.kind === "err" ? v.msg : "";
}

/** Summe, Mittelwert, Anzahl, Min, Max über Zahlen */
export function stats(nums: number[]) {
  if (!nums.length) return null;
  const sum = nums.reduce((a, b) => a + b, 0);
  return { n: nums.length, sum, avg: sum / nums.length, min: Math.min(...nums), max: Math.max(...nums) };
}

/** Vergleich für „Sortieren“: Zahlen vor Text, Zahlen nach Wert, Text natürlich nach Deutsch */
export function compareCells(a: { raw: string; v: CellValue }, b: { raw: string; v: CellValue }): number {
  const rank = (x: { v: CellValue }) => (x.v.kind === "num" ? 0 : x.v.kind === "text" ? 1 : x.v.kind === "err" ? 2 : 3);
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra - rb;
  if (a.v.kind === "num" && b.v.kind === "num") return a.v.n - b.v.n;
  return a.raw.localeCompare(b.raw, "de", { numeric: true, sensitivity: "base" });
}
