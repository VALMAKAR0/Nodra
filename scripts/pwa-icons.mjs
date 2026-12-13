import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const root = new URL("..", import.meta.url).pathname;
const glyph = readFileSync(join(root, "assets/glyph.svg.txt"), "utf8");

const defs = `<defs><linearGradient id="g" x1="0.15" y1="0" x2="0.85" y2="1"><stop offset="0" stop-color="#242839"/><stop offset="0.55" stop-color="#171a27"/><stop offset="1" stop-color="#12141e"/></linearGradient><radialGradient id="gl" cx=".5" cy=".5" r=".48"><stop offset="0" stop-color="#8fa0ff" stop-opacity=".24"/><stop offset="1" stop-color="#8fa0ff" stop-opacity="0"/></radialGradient><radialGradient id="hl" cx=".2" cy=".1" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".05"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>`;
const wrap = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${defs}${inner}</svg>`;
const scaled = (s) => `<g transform="translate(50 50) scale(${s}) translate(-50 -50)">${glyph}</g>`;

// "any": abgerundetes Quadrat auf transparentem Grund; "maskable"/"apple": randlos, Glyph in der sicheren Zone
const any = wrap(`<rect width="100" height="100" rx="22" fill="url(#g)"/><rect width="100" height="100" rx="22" fill="url(#gl)"/><rect width="100" height="100" rx="22" fill="url(#hl)"/>${scaled(1)}`);
const full = wrap(`<rect width="100" height="100" fill="url(#g)"/><rect width="100" height="100" fill="url(#gl)"/><rect width="100" height="100" fill="url(#hl)"/>${scaled(0.8)}`);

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
