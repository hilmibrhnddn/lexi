// Renders icons/icon.svg to the PNG icons the app needs: node tools/make_icons.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const dir = fileURLToPath(new URL('../icons/', import.meta.url));
const source = readFileSync(dir + 'icon.svg', 'utf8');

// iOS and Android round the corners themselves, so the PNGs are full-bleed squares.
const square = source.replace('rx="112"', 'rx="0"');
const maskable = square.replace('<g id="mark">', '<g id="mark" transform="translate(51.2 51.2) scale(0.8)">');

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, svg, size] of [
  ['icon-180.png', square, 180],
  ['icon-192.png', square, 192],
  ['icon-512.png', square, 512],
  ['icon-maskable-512.png', maskable, 512],
]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  await page.screenshot({ path: dir + name, clip: { x: 0, y: 0, width: size, height: size } });
  console.log('wrote', name);
}
await browser.close();
