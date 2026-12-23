// Shared end-to-end helpers: serve the repo, open the app in an emulated iPhone.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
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
 * Opens Lexi. Options:
 *  state: partial state merged onto defaultState() and seeded once per tab
 *  date:  'YYYY-MM-DD' → clock fixed at 09:00 local that day
 *  clock: Date → install a controllable clock at that time (page.clock.runFor etc.)
 *  hash:  route to open, e.g. '#/settings'
 *  contextOptions: extra Playwright context options
 *  facts: object → data/facts.json answers with it; a number → that HTTP status
 *  books: built() from tests/fixtures/books.mjs → the book files answer with it; a number → that HTTP status
 *  setup: async (page) => {} run before the first navigation (init scripts, routes)
 */
export async function openApp({ state, date, clock, hash = '', contextOptions = {}, facts, books, setup } = {}) {
  const server = process.env.LEXI_URL ? null : await startServer(ROOT);
  const base = process.env.LEXI_URL ? process.env.LEXI_URL.replace(/\/$/, '') : server.url;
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
