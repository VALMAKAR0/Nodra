import { createRequire } from "node:module";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const root = new URL("..", import.meta.url).pathname;
const res = join(root, "android/app/src/main/res");
const glyph = readFileSync(join(root, "assets/glyph.svg.txt"), "utf8");
const BG = "#7c3aed";

const defs = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a855f7"/><stop offset="1" stop-color="#6d28d9"/></linearGradient></defs>`;
const wrap = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${defs}${inner}</svg>`;
const legacy = wrap(`<rect width="100" height="100" rx="24" fill="url(#g)"/>${glyph}`);
const round = wrap(`<circle cx="50" cy="50" r="50" fill="url(#g)"/><g transform="translate(50 50) scale(.9) translate(-50 -50)">${glyph}</g>`);
const foreground = wrap(`<g transform="translate(50 50) scale(.72) translate(-50 -50)">${glyph}</g>`);

const browser = await chromium.launch();
const page = await browser.newPage();

async function png(svgOrHtml, w, h, out, transparent = false) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(
    `<style>html,body{margin:0;background:${transparent ? "transparent" : BG}}svg{display:block;width:${w}px;height:${h}px}</style>${svgOrHtml}`,
  );
  await page.screenshot({ path: out, omitBackground: transparent });
}

const densities = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
for (const [d, s] of Object.entries(densities)) {
  const dir = join(res, `mipmap-${d}`);
  await png(legacy, s, s, join(dir, "ic_launcher.png"), true);
  await png(round, s, s, join(dir, "ic_launcher_round.png"), true);
  await png(foreground, Math.round((s * 108) / 48), Math.round((s * 108) / 48), join(dir, "ic_launcher_foreground.png"), true);
}

const splashDirs = readdirSync(res).filter((n) => n.startsWith("drawable") && statSync(join(res, n)).isDirectory());
const sizes = {
  "drawable": [480, 320], "drawable-land-mdpi": [480, 320], "drawable-land-hdpi": [800, 480], "drawable-land-xhdpi": [1280, 720],
  "drawable-land-xxhdpi": [1600, 960], "drawable-land-xxxhdpi": [1920, 1280], "drawable-port-mdpi": [320, 480],
  "drawable-port-hdpi": [480, 800], "drawable-port-xhdpi": [720, 1280], "drawable-port-xxhdpi": [960, 1600],
  "drawable-port-xxxhdpi": [1280, 1920],
};
for (const dir of splashDirs) {
  const size = sizes[dir];
  if (!size) continue;
  const [w, h] = size;
  const m = Math.round(Math.min(w, h) * 0.5);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" style="width:${w}px;height:${h}px"><rect width="${w}" height="${h}" fill="${BG}"/><svg x="${(w - m) / 2}" y="${(h - m) / 2}" width="${m}" height="${m}" viewBox="0 0 100 100">${glyph}</svg></svg>`;
  await png(svg, w, h, join(res, dir, "splash.png"));
}

await browser.close();
