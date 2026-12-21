import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

function loadSw() {
  const listeners = {};
  const self = { addEventListener: (type, fn) => { listeners[type] = fn; }, location: { origin: 'https://x' } };
  const ctx = vm.createContext({ self, caches: {}, fetch: () => {}, URL });
  vm.runInContext(`${readFileSync(join(ROOT, 'sw.js'), 'utf8')}\n;globalThis.__sw = { VERSION, ASSETS };`, ctx);
  return { VERSION: ctx.__sw.VERSION, ASSETS: [...ctx.__sw.ASSETS], listeners };
}

function filesUnder(dir) {
  const out = [];
  for (const name of readdirSync(join(ROOT, dir))) {
    if (name.startsWith('.')) continue;
    const rel = `${dir}/${name}`;
    if (statSync(join(ROOT, rel)).isDirectory()) out.push(...filesUnder(rel));
    else out.push(rel);
  }
  return out;
}

test('sw.js names a lexi- cache version and listens for install, activate and fetch', () => {
  const { VERSION, listeners } = loadSw();
  assert.match(VERSION, /^lexi-\d+$/);
  for (const type of ['install', 'activate', 'fetch']) assert.equal(typeof listeners[type], 'function', type);
});

test('every app file is precached', () => {
  const { ASSETS } = loadSw();
  const expected = ['index.html', 'manifest.webmanifest',
    ...['css', 'js', 'data', 'icons', 'widget'].flatMap(filesUnder)];
  const missing = expected.filter((f) => !ASSETS.includes(f));
  assert.deepEqual(missing, []);
  assert.ok(ASSETS.includes('./'), 'the start URL ./ is precached');
});

test('every precached path exists and none repeat', () => {
  const { ASSETS } = loadSw();
  const absent = ASSETS.filter((f) => f !== './' && !existsSync(join(ROOT, f)));
  assert.deepEqual(absent, []);
  assert.equal(new Set(ASSETS).size, ASSETS.length);
  assert.ok(ASSETS.every((f) => !f.startsWith('/') && !/^https?:/.test(f)), 'paths are relative');
});
