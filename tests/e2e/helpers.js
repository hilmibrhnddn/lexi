// Shared end-to-end helpers: serve the repo, open the app in an emulated iPhone.
import { createRequire } from 'node:module';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../../tools/serve.mjs';
import { defaultState } from '../../js/store.js';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

export const ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const FIXTURE = JSON.parse(readFileSync(new URL('../fixtures/facts.json', import.meta.url), 'utf8'));
export const WORDS = JSON.parse(readFileSync(new URL('../../data/words.json', import.meta.url), 'utf8')).words;

const COVER = '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="720"><rect width="480" height="720" fill="#c4872b"/></svg>';

const { defaultBrowserType, ...IPHONE } = devices['iPhone 13'];

/**
 * A copy of Lexi in a temporary folder with other books in it, for tests that need the real server
 * (sound is fetched in pieces) or the service worker, which openApp's `books` option has to block.
 * books: built() output; files: { path: Buffer }. Call remove() when done.
 */
export function makeSite({ books, files = {} }) {
  const dir = mkdtempSync(join(tmpdir(), 'lexi-site-'));
  for (const name of ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'data', 'icons', 'js', 'widget']) cpSync(join(ROOT, name), join(dir, name), { recursive: true });
  const write = (path, body) => { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), body); };
  write('data/books.json', JSON.stringify(books.index));
  for (const [id, book] of Object.entries(books.books)) write(`data/books/${id}.json`, JSON.stringify(book));
  for (const b of books.index.books) write(b.cover, readFileSync(join(ROOT, 'icons/icon-192.png')));
  for (const [path, body] of Object.entries(files)) write(path, body);
  // Real books may be named in the cache list; only the copied ones exist here.
  const sw = readFileSync(join(dir, 'sw.js'), 'utf8');
  write('sw.js', sw.replace(/^ {2}'(covers|data\/books)\/.*\n/gm, ''));
  return { dir, remove: () => rmSync(dir, { recursive: true, force: true }) };
}

/**
 * Opens Lexi. Options:
 *  state: partial state merged onto defaultState() and seeded once per tab
 *  date:  'YYYY-MM-DD' → clock fixed at 09:00 local that day
 *  clock: Date → install a controllable clock at that time (page.clock.runFor etc.)
 *  hash:  route to open, e.g. '#/settings'
 *  contextOptions: extra Playwright context options
 *  facts: object → data/facts.json answers with it; a number → that HTTP status
 *  books: built() from tests/fixtures/books.mjs → the book files answer with it; a number → that HTTP status
 *  site:  makeSite().dir → serve that copy instead of the project
 *  setup: async (page) => {} run before the first navigation (init scripts, routes)
 */
export async function openApp({ state, date, clock, hash = '', contextOptions = {}, facts, books, site, setup } = {}) {
  const live = process.env.LEXI_URL && !site;
  const server = live ? null : await startServer(site || ROOT);
  const base = live ? process.env.LEXI_URL.replace(/\/$/, '') : server.url;
  const browser = await chromium.launch();
  const context = await browser.newContext({ ...IPHONE, ...(facts === undefined && books === undefined ? {} : { serviceWorkers: 'block' }), ...contextOptions });
  const page = await context.newPage();
  if (facts !== undefined) {
    await page.route('**/data/facts.json', (route) => (typeof facts === 'number'
      ? route.fulfill({ status: facts, body: 'no' })
      : route.fulfill({ json: facts })));
  }
  if (books !== undefined) {
    const json = (route, body) => (typeof books === 'number' || !body
      ? route.fulfill({ status: typeof books === 'number' ? books : 404, body: 'no' })
      : route.fulfill({ json: body }));
    await page.route('**/data/books.json', (route) => json(route, books.index));
    await page.route('**/data/books/*.json', (route) => json(route, books.books?.[route.request().url().match(/([^/]+)\.json/)[1]]));
    await page.route('**/covers/*.png', (route) => route.fulfill({ contentType: 'image/svg+xml', body: COVER }));
  }
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  if (clock) await page.clock.install({ time: clock });
  else if (date) await page.clock.setFixedTime(new Date(`${date}T09:00:00`));
  if (state) {
    const seeded = JSON.stringify({ ...defaultState(), ...state });
    await page.addInitScript((s) => {
      if (!sessionStorage.getItem('lexi-seeded')) {
        localStorage.setItem('lexi:v1', s);
        sessionStorage.setItem('lexi-seeded', '1');
      }
    }, seeded);
  }
  if (setup) await setup(page);
  const url = `${base}/index.html?test=1${hash}`;
  const close = async () => { await browser.close(); if (server) await server.close(); };
  try {
    await page.goto(url);
    await page.waitForSelector('#app[data-ready]');
  } catch (err) {
    await close();
    throw err;
  }
  return {
    page, context, browser, errors, base, url,
    stored: () => page.evaluate(() => JSON.parse(localStorage.getItem('lexi:v1'))),
    close,
  };
}
