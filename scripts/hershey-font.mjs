// Erzeugt lib/draw/fontData.ts aus der Hershey-Schrift „futural“ (Paket hersheytext, MIT).
// Aufruf: node scripts/hershey-font.mjs <pfad/zu/hersheytext.json>
import { readFileSync, writeFileSync } from "node:fs";

const src = process.argv[2];
if (!src) throw new Error("Pfad zu hersheytext.json fehlt");
const chars = JSON.parse(readFileSync(src, "utf8")).futural.chars;
const glyphs = {};
const parse = (d) => {
  const lines = [];
  let cur = null;
  for (const tok of d.trim().split(/\s+/)) {
    let t = tok;
    if (t[0] === "M") {
      cur = [];
      lines.push(cur);
      t = t.slice(1);
    } else if (t[0] === "L") t = t.slice(1);
    const [x, y] = t.split(",").map(Number);
    cur.push(x, y);
  }
  return lines;
};
chars.forEach((c, i) => {
  const code = 33 + i;
  if (code > 126) return;
  glyphs[String.fromCharCode(code)] = [c.o * 2, parse(c.d)];
});
glyphs[" "] = [16, []];
const out = `// Automatisch erzeugt aus der Hershey-Schrift „futural“ (hersheytext, MIT). Nicht von Hand ändern.
// Einheit: Hershey-Einheiten, y nach unten, Grundlinie bei y = 22, Versalhöhe 21.
export const GLYPHS: Record<string, [number, number[][]]> = ${JSON.stringify(glyphs)};
`;
writeFileSync(new URL("../lib/draw/fontData.ts", import.meta.url), out);
console.log("Glyphen:", Object.keys(glyphs).length);
