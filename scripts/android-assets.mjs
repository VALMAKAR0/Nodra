import { createRequire } from "node:module";
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const root = new URL("..", import.meta.url).pathname;
const res = join(root, "android/app/src/main/res");
const glyph = readFileSync(join(root, "assets/glyph.svg.txt"), "utf8");
const BG = "#171a27";
const SPLASH = "#09090a";

const defs = `<defs><linearGradient id="g" x1="0.15" y1="0" x2="0.85" y2="1"><stop offset="0" stop-color="#242839"/><stop offset="0.55" stop-color="#171a27"/><stop offset="1" stop-color="#12141e"/></linearGradient><radialGradient id="gl" cx=".5" cy=".5" r=".48"><stop offset="0" stop-color="#8fa0ff" stop-opacity=".24"/><stop offset="1" stop-color="#8fa0ff" stop-opacity="0"/></radialGradient><radialGradient id="hl" cx=".2" cy=".1" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".05"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>`;
const wrap = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${defs}${inner}</svg>`;
const legacy = wrap(`<rect width="100" height="100" rx="24" fill="url(#g)"/><rect width="100" height="100" rx="24" fill="url(#gl)"/><rect width="100" height="100" rx="24" fill="url(#hl)"/>${glyph}`);
const round = wrap(`<circle cx="50" cy="50" r="50" fill="url(#g)"/><circle cx="50" cy="50" r="50" fill="url(#gl)"/><circle cx="50" cy="50" r="50" fill="url(#hl)"/><g transform="translate(50 50) scale(.88) translate(-50 -50)">${glyph}</g>`);
const background = wrap(`<rect width="100" height="100" fill="url(#g)"/><rect width="100" height="100" fill="url(#gl)"/><rect width="100" height="100" fill="url(#hl)"/>`);
const foreground = wrap(`<g transform="translate(50 50) scale(.75) translate(-50 -50)">${glyph}</g>`);

const browser = await chromium.launch();
const page = await browser.newPage();

async function png(svgOrHtml, w, h, out, transparent = false) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(
    `<style>html,body{margin:0;background:${transparent ? "transparent" : BG}}svg{display:block;width:${w}px;height:${h}px}</style>${svgOrHtml}`,
  );
  await page.screenshot({ path: out, omitBackground: transparent });
}

// Das Icon liegt unter eigenen Namen (nodra_icon*) als drawable, nicht mehr als mipmap/ic_launcher:
// Android und die Launcher merken sich Icons nach Ressource, ein neuer Name zwingt sie zum Neuladen.
const densities = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
for (const [d, s] of Object.entries(densities)) {
  const dir = join(res, `drawable-${d}`);
  mkdirSync(dir, { recursive: true });
  const big = Math.round((s * 108) / 48);
  await png(legacy, s, s, join(dir, "nodra_icon.png"), true);
  await png(round, s, s, join(dir, "nodra_icon_round.png"), true);
  await png(foreground, big, big, join(dir, "nodra_icon_fg.png"), true);
  await png(background, big, big, join(dir, "nodra_icon_bg.png"), false);
}
const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/nodra_icon_bg"/>
    <foreground android:drawable="@drawable/nodra_icon_fg"/>
</adaptive-icon>
`;
mkdirSync(join(res, "drawable-anydpi-v26"), { recursive: true });
writeFileSync(join(res, "drawable-anydpi-v26/nodra_icon.xml"), adaptive);
writeFileSync(join(res, "drawable-anydpi-v26/nodra_icon_round.xml"), adaptive);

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
  const m2 = Math.round(Math.min(w, h) * 0.24);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" style="width:${w}px;height:${h}px"><rect width="${w}" height="${h}" fill="${SPLASH}"/><svg x="${(w - m2) / 2}" y="${(h - m2) / 2}" width="${m2}" height="${m2}" viewBox="0 0 100 100">${legacy.replace(/^<svg[^>]*>|<\/svg>$/g, "")}</svg></svg>`;
  await png(svg, w, h, join(res, dir, "splash.png"));
}

await browser.close();
