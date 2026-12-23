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
    ...['css', 'js', 'data', 'icons', 'widget', 'covers'].filter((d) => existsSync(join(ROOT, d))).flatMap(filesUnder)];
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
  assert.ok(ASSETS.every((f) => !f.startsWith('audio/')), 'book audio is too big to download with the app');
});

// sw.js ends with lines like "// lexi-3 1a2b3c4d5e6f": one per released version,
// with a hash of every precached file. Changing any file changes the hash, so
// this test fails until a new line and a matching VERSION are added.
import { createHash } from 'node:crypto';

function assetsHash(assets) {
  const h = createHash('sha256');
  for (const f of assets.filter((a) => a !== './').sort()) h.update(f).update('\0').update(readFileSync(join(ROOT, f))).update('\0');
  return h.digest('hex').slice(0, 12);
}

test('VERSION was bumped for the current files', () => {
  const { VERSION, ASSETS } = loadSw();
  const lines = [...readFileSync(join(ROOT, 'sw.js'), 'utf8').matchAll(/^\/\/ (lexi-\d+) ([0-9a-f]{12})$/gm)];
  const hash = assetsHash(ASSETS);
  const next = `lexi-${Number(VERSION.split('-')[1]) + 1}`;
  assert.ok(lines.length > 0, `add this line at the end of sw.js: // ${VERSION} ${hash}`);
  const [, lastVersion, lastHash] = lines[lines.length - 1];
  assert.equal(new Set(lines.map((m) => m[1])).size, lines.length, 'each version appears once');
  assert.equal(lastVersion, VERSION, `the last version line must match VERSION (${VERSION})`);
  assert.equal(lastHash, hash, `files changed: set VERSION to '${next}' and add the line: // ${next} ${hash}`);
});
