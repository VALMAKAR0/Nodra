// Pfeile aus Tastenkombinationen: -> → , <- ← , <-> ↔ , => ⇒ , L> ↳
// Die längeren Kombinationen stehen vorn, damit „<->“ nicht schon bei „->“ zu „<→“ wird.

export const ARROW_RULES: { re: RegExp; ch: string }[] = [
  { re: /<->$/, ch: "↔" },
  { re: /←>$/, ch: "↔" },
  { re: /-{1,2}>$/, ch: "→" },
  { re: /<-$/, ch: "←" },
  { re: /=>$/, ch: "⇒" },
  // „L>“ nur als eigenes Wort, nicht in „XL>“
  { re: /(?:^|\s)L>$/, ch: "↳" },
];

/** Passt am Ende von „before“ eine Kombination? len = Zahl der zu ersetzenden Zeichen */
export function arrowAt(before: string): { len: number; ch: string } | null {
  for (const r of ARROW_RULES) {
    const m = r.re.exec(before);
    if (!m) continue;
    const len = m[0].startsWith("L") ? 2 : m[0].length > 2 && /^\s/.test(m[0]) ? 2 : m[0].length;
    return { len, ch: r.ch };
  }
  return null;
}
