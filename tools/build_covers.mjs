// Renders content/covers/<id>.svg to covers/<id>.png at 480x720:
//   node tools/build_covers.mjs [id ...]     (all books when no id is given)
// The drawings are made for Lexi from each book's main idea. They are not copies of published covers.
// Lettering uses Liberation Serif and Inter, so install those fonts before you render.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = fileURLToPath(new URL('..', import.meta.url));
const all = readdirSync(`${root}content/covers`).filter((f) => f.endsWith('.svg')).map((f) => f.slice(0, -4));
const ids = process.argv.length > 2 ? process.argv.slice(2) : all;
mkdirSync(`${root}covers`, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 480, height: 720 } });
for (const id of ids) {
  const svg = readFileSync(`${root}content/covers/${id}.svg`, 'utf8');
  await page.setContent(`<style>html,body{margin:0}svg{display:block;width:480px;height:720px}</style>${svg}`);
  await page.evaluate(() => document.fonts.ready);
  const path = `${root}covers/${id}.png`;
  await page.screenshot({ path });
  console.log(`covers/${id}.png ${Math.round(statSync(path).size / 1024)} KB`);
}
await browser.close();
