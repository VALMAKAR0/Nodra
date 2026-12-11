const SYM: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", Delta: "Δ", epsilon: "ε", lambda: "λ", mu: "µ", pi: "π", rho: "ρ", sigma: "σ", Sigma: "Σ", tau: "τ", phi: "φ", omega: "ω", Omega: "Ω",
  cdot: "·", times: "×", div: "÷", pm: "±", le: "≤", leq: "≤", ge: "≥", geq: "≥", ne: "≠", neq: "≠", approx: "≈", infty: "∞", to: "→", rightarrow: "→", Rightarrow: "⇒", circ: "°", degree: "°", sum: "Σ", varnothing: "∅", emptyset: "∅",
};
const SUP: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻", "+": "⁺", n: "ⁿ", "°": "°", "(": "⁽", ")": "⁾" };
const SUB: Record<string, string> = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉" };

/** einfache LaTeX-Formeln als Text mit Sonderzeichen (für Fließtext im PDF) */
export function latexPlain(t: string): string {
  let s = t;
  for (let i = 0; i < 4; i++) s = s.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, "($1)/($2)").replace(/\\sqrt\{([^{}]*)\}/g, "√($1)");
  s = s.replace(/\\(?:text|mathrm|mathbf|operatorname)\{([^{}]*)\}/g, "$1");
  s = s.replace(/\\([a-zA-Z]+)/g, (m, w: string) => SYM[w] ?? w);
  s = s.replace(/\^\{([^{}]*)\}|\^(.)/g, (m, a?: string, b?: string) => [...(a ?? b ?? "")].map((ch) => SUP[ch] ?? "^" + ch).join(""));
  s = s.replace(/_\{([^{}]*)\}|_(.)/g, (m, a?: string, b?: string) => [...(a ?? b ?? "")].map((ch) => SUB[ch] ?? ch).join(""));
  return s.replace(/\((\w|[^)]{1,2})\)\/\((\w|[^)]{1,2})\)/g, "$1/$2").replace(/[{}]/g, "").replace(/\\[,;! ]/g, " ").replace(/\\([%&#$_])/g, "$1").replace(/\s+/g, " ").trim();
}
