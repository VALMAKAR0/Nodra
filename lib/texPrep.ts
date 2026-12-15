// Bequeme Schreibweise für Formeln, wird beim Speichern in echtes LaTeX umgewandelt:
//   d/2        → Bruch (untereinander), (a+b)/(c+d) ebenso, \/ bleibt ein Schrägstrich
//   a * b      → Malpunkt (\cdot)
//   h"k"       → tiefgestellter Index in aufrechter Schrift (h_{\text{k}}), h_"k" geht auch
// Alles andere bleibt unverändert; \text{…}, \mathrm{…} u. ä. werden nicht angefasst.

type Item = { ty: "t" | "o" | "s"; v: string };

const VERBATIM = new Set(["text", "textrm", "textbf", "textit", "textsf", "texttt", "mbox", "operatorname", "mathrm", "begin", "end", "color", "href", "url"]);
const OPERATOR_CMD = /^(cdot|times|div|pm|mp|leq?|geq?|neq?|approx|equiv|sim|simeq|propto|to|[Ll]eftarrow|[Rr]ightarrow|[Ll]eftrightarrow|in|notin|subset|subseteq|cup|cap|ldots|cdots|quad|qquad|left|right|,|;|:|!|\\)$/;

function match(s: string, i: number, open: string, close: string): number {
  let d = 0;
  for (let j = i; j < s.length; j++) {
    const c = s[j]!;
    if (c === "\\") { j++; continue; }
    if (c === open) d++;
    else if (c === close && --d === 0) return j;
  }
  return -1;
}

const stripParens = (t: string) => {
  if (t[0] === "(" && match(t, 0, "(", ")") === t.length - 1) return t.slice(1, -1);
  return t;
};

export function prepTex(src: string): string {
  const items: Item[] = [];
  const addTerm = (v: string) => {
    const last = items[items.length - 1];
    if (last && last.ty === "t") last.v += v;
    else items.push({ ty: "t", v });
  };
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    if (c === "\\") {
      const m = /^\\([A-Za-z]+)/.exec(src.slice(i));
      if (m) {
        const name = m[1]!;
        i += m[0].length;
        if (name === "left" || name === "right") {
          // Klammer direkt dahinter bleibt unberührt
          let d = "";
          if (src[i] === "\\") { const mm = /^\\([A-Za-z]+|.)/.exec(src.slice(i)); d = mm ? mm[0] : ""; } else if (i < src.length) d = src[i]!;
          i += d.length;
          items.push({ ty: "o", v: "\\" + name + d });
          continue;
        }
        if (VERBATIM.has(name)) {
          let out = "\\" + name;
          while (src[i] === "{") {
            const e = match(src, i, "{", "}");
            if (e < 0) break;
            out += src.slice(i, e + 1);
            i = e + 1;
            if (name !== "href" && name !== "color") break;
            if (name === "color") break;
          }
          items.push({ ty: "o", v: out });
          continue;
        }
        if (OPERATOR_CMD.test(name)) items.push({ ty: "o", v: "\\" + name + " " });
        else addTerm("\\" + name);
        continue;
      }
      // \/ → echter Schrägstrich, \\ und andere Zeichen bleiben
      const n = src[i + 1] ?? "";
      if (n === "/") { addTerm("\\mathord{/}"); i += 2; continue; }
      if (n === "\\" || n === "," || n === ";" || n === ":" || n === "!" || n === " ") { items.push({ ty: "o", v: "\\" + n }); i += 2; continue; }
      addTerm("\\" + n);
      i += 2;
      continue;
    }
    if (c === "{") {
      const e = match(src, i, "{", "}");
      if (e > 0) { addTerm("{" + prepTex(src.slice(i + 1, e)) + "}"); i = e + 1; continue; }
    }
    if (c === "(") {
      const e = match(src, i, "(", ")");
      if (e > 0) { addTerm("(" + prepTex(src.slice(i + 1, e)) + ")"); i = e + 1; continue; }
    }
    if (c === '"') {
      const e = src.indexOf('"', i + 1);
      if (e > 0) {
        const t = "\\text{" + src.slice(i + 1, e) + "}";
        const last = items[items.length - 1];
        const afterScript = last && last.ty === "t" && /[_^]$/.test(last.v);
        if (afterScript) addTerm("{" + t + "}");
        else if (last && last.ty === "t") addTerm("_{" + t + "}");
        else addTerm(t);
        i = e + 1;
        continue;
      }
    }
    if (/\s/.test(c)) {
      let j = i;
      while (j < src.length && /\s/.test(src[j]!)) j++;
      items.push({ ty: "s", v: src.slice(i, j) });
      i = j;
      continue;
    }
    if (c === "*") { items.push({ ty: "o", v: "\\cdot " }); i++; continue; }
    if (c === "/") { items.push({ ty: "o", v: "/" }); i++; continue; }
    if (c === "^" || c === "_") { addTerm(c); i++; continue; }
    if (/[A-Za-z0-9.]/.test(c)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9.]/.test(src[j]!)) j++;
      // Komma als Dezimaltrenner zwischen Ziffern
      while (src[j] === "," && /\d/.test(src[j - 1] ?? "") && /\d/.test(src[j + 1] ?? "")) {
        j++;
        while (j < src.length && /[0-9]/.test(src[j]!)) j++;
      }
      addTerm(src.slice(i, j));
      i = j;
      continue;
    }
    if (/[\u00C0-\u024F\u0370-\u03FF]/.test(c)) { addTerm(c); i++; continue; }
    items.push({ ty: "o", v: c });
    i++;
  }

  // Brüche: Term / Term, von links nach rechts
  const out: Item[] = [];
  for (let n = 0; n < items.length; n++) {
    const it = items[n]!;
    if (it.ty === "o" && it.v === "/") {
      let a = out.length - 1;
      while (a >= 0 && out[a]!.ty === "s") a--;
      let b = n + 1;
      while (b < items.length && items[b]!.ty === "s") b++;
      const L = out[a], R = items[b];
      if (L && L.ty === "t" && R && R.ty === "t") {
        out.length = a;
        out.push({ ty: "t", v: `\\frac{${stripParens(L.v)}}{${stripParens(R.v)}}` });
        n = b;
        continue;
      }
    }
    out.push(it);
  }
  return out.map((x) => x.v).join("");
}
