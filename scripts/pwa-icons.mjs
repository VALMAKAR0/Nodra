import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const root = new URL("..", import.meta.url).pathname;
const glyph = readFileSync(join(root, "assets/glyph.svg.txt"), "utf8");

const defs = `<defs><linearGradient id="g" x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0" stop-color="#a78bfa"/><stop offset=".45" stop-color="#7c3aed"/><stop offset="1" stop-color="#4c1d95"/></linearGradient><radialGradient id="gl" cx=".85" cy=".9" r=".75"><stop offset="0" stop-color="#ec4899" stop-opacity=".42"/><stop offset="1" stop-color="#ec4899" stop-opacity="0"/></radialGradient><radialGradient id="hl" cx=".22" cy=".12" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>`;
const wrap = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${defs}${inner}</svg>`;
const scaled = (s) => `<g transform="translate(50 50) scale(${s}) translate(-50 -50)">${glyph}</g>`;

// "any": abgerundetes Quadrat auf transparentem Grund; "maskable"/"apple": randlos, Glyph in der sicheren Zone
const any = wrap(`<rect width="100" height="100" rx="22" fill="url(#g)"/><rect width="100" height="100" rx="22" fill="url(#gl)"/><rect width="100" height="100" rx="22" fill="url(#hl)"/>${scaled(0.86)}`);
const full = wrap(`<rect width="100" height="100" fill="url(#g)"/><rect width="100" height="100" fill="url(#gl)"/><rect width="100" height="100" fill="url(#hl)"/>${scaled(0.66)}`);

const browser = await chromium.launch();
const page = await browser.newPage();

async function png(svg, size, file, transparent) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  await page.screenshot({ path: join(root, "public", file), omitBackground: transparent });
}

await png(any, 192, "icon-192.png", true);
await png(any, 512, "icon-512.png", true);
await png(full, 512, "icon-maskable-512.png", false);
await png(full, 180, "apple-touch-icon.png", false);

await browser.close();
