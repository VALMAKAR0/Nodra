import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const registry = readFileSync(join(root, "lib/plannedFeatures.ts"), "utf8");
const keys = [...registry.matchAll(/^\s{2}(\w+): f\(/gm)].map((m) => m[1]);

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    if (["node_modules", ".next", "out", "android", "scripts"].includes(name)) continue;
    const p = join(dir, name);
    if (/[\\/](lib|components)[\\/]draw$/.test(p)) continue;
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(tsx|ts)$/.test(name) && !p.endsWith("plannedFeatures.ts")) files.push(p);
  }
};
walk(root);

const code = files.map((f) => readFileSync(f, "utf8")).join("\n");
const used = new Set([...code.matchAll(/\b(?:k|feature)\s*[=:]\s*"(\w+)"/g)].map((m) => m[1]));
for (const m of code.matchAll(/\bk:\s*"(\w+)"/g)) used.add(m[1]);

const missing = [...used].filter((k) => !keys.includes(k));
const unused = keys.filter((k) => !used.has(k));

console.log(`${keys.length} Einträge in der Registry, ${used.size} werden benutzt.`);
if (missing.length) console.log("FEHLT in der Registry:", missing.join(", "));
if (unused.length) console.log("UNBENUTZT (Eintrag ohne Platzhalter):", unused.join(", "));
process.exit(missing.length || unused.length ? 1 : 0);
