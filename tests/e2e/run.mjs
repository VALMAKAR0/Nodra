// Startet die gebaute App (out/) und führt alle Tests in tests/e2e aus.
// Aufruf: npm run build && npm run test:e2e   (optional: nur ein Test, z. B. npm run test:e2e -- zeichnen)
import { createServer } from "node:http";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";

const root = new URL("../../out/", import.meta.url).pathname;
try {
  statSync(join(root, "index.html"));
} catch {
  console.error("out/index.html fehlt. Erst `npm run build` ausführen.");
  process.exit(2);
}

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".txt": "text/plain" };
const server = createServer((req, res) => {
  let p = normalize(decodeURIComponent((req.url ?? "/").split("?")[0])).replace(/^(\.\.[/\\])+/, "");
  if (p.endsWith("/")) p += "index.html";
  try {
    const f = join(root, p);
    const body = readFileSync(statSync(f).isDirectory() ? join(f, "index.html") : f);
    res.writeHead(200, { "content-type": types[extname(f)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end("nicht gefunden");
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;

const only = process.argv[2];
const files = readdirSync(new URL("./", import.meta.url)).filter((f) => f.endsWith(".test.mjs") && (!only || f.includes(only))).sort();
const browser = await chromium.launch();
let failed = 0;
for (const file of files) {
  const mod = await import(pathToFileURL(join(new URL("./", import.meta.url).pathname, file)).href);
  for (const [name, fn] of Object.entries(mod.tests)) {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    const errs = [];
    page.on("pageerror", (e) => errs.push(e.message));
    page.setDefaultTimeout(8000);
    const t0 = Date.now();
    try {
      await fn(page, base);
      if (errs.length) throw new Error("Konsolenfehler: " + errs.join(" | "));
      console.log(`  ok    ${file.replace(".test.mjs", "")} › ${name} (${Date.now() - t0} ms)`);
    } catch (e) {
      failed++;
      console.log(`  FEHLER ${file.replace(".test.mjs", "")} › ${name}\n        ${String(e.message ?? e).split("\n").slice(0, 6).join("\n        ")}`);
    }
    await page.close();
  }
}
await browser.close();
server.close();
console.log(failed ? `\n${failed} Test(s) fehlgeschlagen.` : "\nAlle Tests bestanden.");
process.exit(failed ? 1 : 0);
