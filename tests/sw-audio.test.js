import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { AUDIO_CACHE } from '../js/audioStore.js';

const SOURCE = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const URL1 = 'https://x.test/lexi/audio/deep-work-0a1b2c3d.m4a';
const BYTES = Uint8Array.from({ length: 250 }, (_, i) => i);

function worker(names = {}) {
  const store = new Map(Object.entries(names).map(([k, v]) => [k, new Map(Object.entries(v))]));
  const put = [];
  const caches = {
    keys: async () => [...store.keys()],
    delete: async (k) => store.delete(k),
    open: async (k) => {
      if (!store.has(k)) store.set(k, new Map());
      const c = store.get(k);
      return { match: async (r) => c.get(r.url || r)?.(), put: async (r) => { put.push(r.url || r); }, addAll: async () => {} };
    },
  };
  const listeners = {};
  const self = { addEventListener: (t, fn) => { listeners[t] = fn; }, location: { origin: 'https://x.test' }, clients: { claim: async () => {} }, skipWaiting: async () => {} };
  const asked = [];
  const fetch = async (r) => { asked.push(r); return Object.defineProperty(new Response('from the network', { status: 200 }), 'type', { value: 'basic' }); };
  vm.runInNewContext(SOURCE, { self, caches, fetch, URL, Response, Headers, Request });
  return {
    store, put, asked,
    async get(url, range) {
      let answer;
      const request = { url, method: 'GET', mode: 'no-cors', headers: new Headers(range ? { range } : {}) };
      listeners.fetch({ request, respondWith: (p) => { answer = p; } });
      return answer;
    },
    async activate() { let p; listeners.activate({ waitUntil: (x) => { p = x; } }); await p; },
  };
}
const saved = () => worker({ [AUDIO_CACHE]: { [URL1]: () => new Response(BYTES, { headers: { 'content-type': 'audio/mp4' } }) } });

test('the audio cache is not one an app update clears', () => {
  assert.ok(!AUDIO_CACHE.startsWith('lexi-'));
  assert.ok(SOURCE.includes(`'${AUDIO_CACHE}'`), 'sw.js uses the same name');
});

for (const [range, from, to] of [['bytes=0-1', 0, 1], ['bytes=100-', 100, 249], ['bytes=0-', 0, 249], ['bytes=200-9999', 200, 249], ['bytes=-50', 200, 249]]) {
  test(`saved audio answers ${range} with just that piece`, async () => {
    const r = await saved().get(URL1, range);
    assert.equal(r.status, 206);
    assert.equal(r.headers.get('content-range'), `bytes ${from}-${to}/250`);
    assert.equal(r.headers.get('content-length'), String(to - from + 1));
    assert.equal(r.headers.get('content-type'), 'audio/mp4');
    assert.deepEqual(new Uint8Array(await r.arrayBuffer()), BYTES.slice(from, to + 1));
  });
}

test('a piece past the end is refused, and no range gives the whole file', async () => {
  const past = await saved().get(URL1, 'bytes=250-');
  assert.equal(past.status, 416);
  assert.equal(past.headers.get('content-range'), 'bytes */250');
  const whole = await saved().get(URL1);
  assert.equal(whole.status, 200);
  assert.equal((await whole.arrayBuffer()).byteLength, 250);
});

test('audio that is not saved comes from the network and is never stored', async () => {
  const sw = worker();
  const r = await sw.get(URL1, 'bytes=0-1');
  assert.equal(await r.text(), 'from the network');
  assert.equal(sw.asked[0].headers.get('range'), 'bytes=0-1', 'the range is passed on');
  assert.deepEqual(sw.put, []);
  await sw.get('https://x.test/lexi/js/new.js');
  assert.deepEqual(sw.put, ['https://x.test/lexi/js/new.js'], 'other files still are');
});

test('an app update clears old app files and keeps saved audio', async () => {
  const sw = worker({ 'lexi-3': {}, [AUDIO_CACHE]: { [URL1]: () => new Response(BYTES) }, other: {} });
  await sw.activate();
  assert.deepEqual([...sw.store.keys()].filter((k) => !/^lexi-4$/.test(k)), [AUDIO_CACHE, 'other']);
});
