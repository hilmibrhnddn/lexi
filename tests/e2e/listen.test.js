import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSite, openApp } from './helpers.js';
import { defaultState, finishIdea } from '../../js/store.js';
import { AUDIO_CACHE } from '../../js/audioStore.js';
import { built, recorded } from '../fixtures/books.mjs';

const DAY = '2026-12-23';
const { audio, files } = recorded();
const BOOKS = built({ audio: { 'fixture-one': audio['fixture-one'] } });
const [ONE, TWO] = BOOKS.index.books;
const SITE = makeSite({ books: BOOKS, files });
after(() => SITE.remove());

const ids = ONE.ideas.map((i) => i.id);
const at = (n) => `#/read/${ONE.id}/${ids[n]}`;
const start = () => ({ ...defaultState(), onboarded: true });
// Lets a test look at the sound itself, which is not on the page.
const spy = (page) => page.addInitScript(() => {
  const { play } = HTMLMediaElement.prototype;
  HTMLMediaElement.prototype.play = function (...a) { window.sound = this; return play.apply(this, a); };
});

async function withApp(options, fn) {
  const app = await openApp({
    date: DAY, site: SITE.dir, hash: at(0), contextOptions: { serviceWorkers: 'block' }, ...options, state: options.state || start(),
    setup: async (page) => { await spy(page); await options.setup?.(page); },
  });
  try { await fn(app.page, app); if (!options.allowErrors) assert.deepEqual(app.errors, []); } finally { await app.close(); }
}
const onIdea = (page, n) => page.waitForFunction((t) => document.querySelector('.reader h1')?.textContent === t, ONE.ideas[n].title);
const button = (page, name) => page.getByRole('button', { name, exact: true });
const listen = (page) => button(page, 'Listen').click();
const marked = (page) => page.evaluate(() => Number(document.querySelector('.s.now')?.dataset.i ?? -1));
const waitMark = (page, n) => page.waitForFunction((min) => Number(document.querySelector('.s.now')?.dataset.i ?? -1) >= min, n);
const sound = (page) => page.evaluate(() => ({ paused: window.sound.paused, time: window.sound.currentTime, rate: window.sound.playbackRate }));

test('Listen marks each sentence, then turns the page and counts the idea', () => withApp({}, async (page, app) => {
  await listen(page);
  await button(page, 'Pause').waitFor();
  await waitMark(page, 1);
  const first = await marked(page);
  await waitMark(page, first + 3);
  assert.equal(await page.locator('.s.now').count(), 1);
  await onIdea(page, 1);
  await waitMark(page, 2);
  const { books, activity } = await app.stored();
  assert.deepEqual(books.progress[ONE.id], { at: ids[1], read: { [ids[0]]: DAY }, finished: '' });
  assert.deepEqual(books.days[DAY], { [`${ONE.id}/${ids[0]}`]: ONE.ideas[0].sec });
  assert.equal(activity[DAY].read, true);
}));

test('an idea read and heard on the same day counts once', () => withApp({ state: finishIdea(start(), ONE.id, ONE.ideas[0], ids, DAY) }, async (page, app) => {
  await onIdea(page, 0);
  await listen(page);
  await onIdea(page, 1);
  assert.deepEqual((await app.stored()).books.days[DAY], { [`${ONE.id}/${ids[0]}`]: ONE.ideas[0].sec });
}));

test('Listen on the book page starts where the reader stopped', () => withApp({ hash: `#/book/${ONE.id}`, state: finishIdea(start(), ONE.id, ONE.ideas[0], ids, DAY) }, async (page) => {
  await listen(page);
  await onIdea(page, 1);
  await waitMark(page, 1);
  assert.equal((await sound(page)).paused, false);
  await button(page, 'Close').click();
  await page.waitForSelector(`#app[data-route="/book/${ONE.id}"]`);
  assert.equal((await sound(page)).paused, true, 'leaving the reader stops the sound');
}));

test('Next idea and the skip buttons move the sound with the page', () => withApp({}, async (page) => {
  await listen(page);
  await waitMark(page, 1);
  await button(page, 'Next idea').click();
  await onIdea(page, 1);
  let t = (await sound(page)).time;
  assert.ok(t >= 2.5 && t < 4.5, `time ${t}`);
  await button(page, 'Skip to the next idea').click();
  await onIdea(page, 2);
  t = (await sound(page)).time;
  assert.ok(t >= 5 && t < 7, `time ${t}`);
  await button(page, 'Go back one idea').click();
  await onIdea(page, 1);
  assert.equal((await sound(page)).paused, false);
}));

test('Play reads the page on screen, even after turning pages while paused', () => withApp({}, async (page) => {
  await listen(page);
  await waitMark(page, 1);
  await button(page, 'Pause').click();
  assert.equal((await sound(page)).paused, true);
  await button(page, 'Next idea').click();
  await onIdea(page, 1);
  assert.equal(await marked(page), -1);
  await button(page, 'Play').click();
  await waitMark(page, 1);
  const t = (await sound(page)).time;
  assert.ok(t >= 2.5 && t < 5, `time ${t}`);
}));

test('the buttons for a sentence fit on one line on a small phone', () => withApp({}, async (page) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const label of ['Highlight', 'Remove highlight']) {
    if (label !== 'Highlight') await button(page, 'Highlight').click(); // the bar closes after it
    await page.locator('.s').first().evaluate((s) => s.click());
    await button(page, label).waitFor();
    const crowded = await page.locator('.sentence-bar .btn').evaluateAll((all) => all.filter((b) => {
      const range = document.createRange(); range.selectNodeContents(b.lastChild);
      const text = range.getBoundingClientRect(), box = b.getBoundingClientRect();
      return range.getClientRects().length > 1 || text.height > 24 || text.right > box.right - 8 || text.left < box.left + 8;
    }).map((b) => b.textContent));
    assert.deepEqual(crowded, [], label);
  }
}));

test('Listen from here starts at the tapped sentence', () => withApp({}, async (page) => {
  await page.locator('.s[data-i="9"]').evaluate((e) => e.click());
  await button(page, 'Listen from here').click();
  await page.waitForFunction(() => window.sound?.currentTime > 0);
  const t = (await sound(page)).time;
  const want = audio[ONE.id].ideas[ids[0]].at[9];
  assert.ok(t >= want && t < want + 1, `${t} for ${want}`);
  assert.ok(await marked(page) >= 9);
  assert.equal(await button(page, 'Listen from here').count(), 0);
}));

test('the speed has three steps and is remembered', () => withApp({}, async (page, app) => {
  await listen(page);
  const speed = page.getByRole('button', { name: /^Speed/ });
  assert.equal(await speed.textContent(), '1×');
  await speed.click();
  assert.equal(await speed.textContent(), '1.2×');
  assert.equal((await sound(page)).rate, 1.2);
  assert.equal((await app.stored()).books.speed, 1.2);
  await speed.click();
  assert.equal((await sound(page)).rate, 0.8);
  await page.reload();
  await listen(page);
  await page.waitForFunction(() => window.sound?.playbackRate === 0.8);
}));

test('hearing the last idea to the end opens the plan', () => withApp({ hash: at(5), state: ONE.ideas.slice(0, 5).reduce((s, i) => finishIdea(s, ONE.id, i, ids, DAY), start()) }, async (page, app) => {
  await listen(page);
  await page.waitForSelector('.plan');
  assert.equal((await app.stored()).books.progress[ONE.id].finished, DAY);
  assert.equal(await button(page, 'Pause').count(), 0);
}));

test('Finish and the top button both stop the sound', () => withApp({ hash: at(5) }, async (page) => {
  await listen(page);
  await waitMark(page, 0);
  await button(page, 'Listen').click();
  assert.equal((await sound(page)).paused, true);
  assert.equal(await page.locator('.player').count(), 0);
  assert.equal(await marked(page), -1);
  await listen(page);
  await waitMark(page, 0);
  await button(page, 'Finish').click();
  await page.waitForSelector('.plan');
  assert.equal((await sound(page)).paused, true);
}));

test('sound carries on when the day changes', () => withApp({ date: undefined, clock: new Date(`${DAY}T23:59:30`) }, async (page) => {
  await listen(page);
  await waitMark(page, 1);
  const before = await sound(page);
  await page.evaluate(() => { document.querySelector('.reader').dataset.old = ''; });
  await page.clock.runFor(70000);
  assert.equal(await page.locator('.reader[data-old]').count(), 0, 'the screen was redrawn');
  const now = await sound(page);
  assert.equal(now.paused, false);
  assert.ok(now.time >= before.time, 'it did not start again');
  await button(page, 'Pause').waitFor();
  await waitMark(page, 3);
}));

test('the Lock Screen shows the book, the idea and the cover', () => withApp({}, async (page) => {
  await listen(page);
  await waitMark(page, 0);
  const shown = await page.evaluate(() => {
    const { metadata, playbackState } = navigator.mediaSession;
    return { title: metadata.title, artist: metadata.artist, art: metadata.artwork[0].src, playbackState };
  });
  assert.equal(shown.title, ONE.title);
  assert.equal(shown.artist, 'Idea 1 of 6');
  assert.ok(shown.art.endsWith(`/${ONE.cover}`));
  assert.equal(shown.playbackState, 'playing');
}));

test('the page follows the voice, but not after you scroll away', () => withApp({}, async (page) => {
  await onIdea(page, 0);
  await page.locator('.s[data-i="8"]').evaluate((e) => e.click());
  await page.evaluate(() => { const e = document.querySelector('.s[data-i="8"]'); window.scrollBy(0, e.getBoundingClientRect().top - 300); });
  await button(page, 'Listen from here').click();
  await waitMark(page, 14);
  // Waits, because the page glides there.
  await page.waitForFunction(() => {
    const r = document.querySelector('.s.now')?.getBoundingClientRect();
    return r && r.top > 60 && r.bottom <= document.querySelector('.reader-dock').getBoundingClientRect().top;
  });
  await button(page, 'Next idea').click();
  await onIdea(page, 1);
  await waitMark(page, 0);
  await page.evaluate(() => window.scrollTo(0, 9999));
  const y = await page.evaluate(() => window.scrollY);
  await waitMark(page, 4);
  assert.equal(await page.evaluate(() => window.scrollY), y);
}));

test('a book without a recording has no Listen button', () => withApp({ hash: `#/book/${TWO.id}` }, async (page) => {
  await page.waitForSelector('.worth');
  assert.equal(await page.getByRole('button', { name: /Listen|audio/ }).count(), 0);
  await page.evaluate((h) => { location.hash = h; }, `#/read/${TWO.id}/${TWO.ideas[0].id}`);
  await page.waitForSelector('.reader h1');
  assert.equal(await button(page, 'Listen').count(), 0);
}));

test('saved audio plays, and can jump, with no internet', () => withApp({ hash: `#/book/${ONE.id}`, contextOptions: {} }, async (page, app) => {
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.reload();
  await button(page, 'Save audio for offline (about 1 MB)').click();
  await button(page, 'Remove audio').waitFor();
  assert.deepEqual(await page.evaluate(async (n) => (await (await caches.open(n)).keys()).map((r) => new URL(r.url).pathname), AUDIO_CACHE), [`/${ONE.audio.file}`]);
  await app.context.setOffline(true);
  await page.reload();
  await listen(page);
  await waitMark(page, 1);
  await button(page, 'Skip to the next idea').click();
  await onIdea(page, 1);
  await waitMark(page, 1);
  assert.ok((await sound(page)).time >= 2.5);
  await button(page, 'Close').click();
  await button(page, 'Remove audio').click();
  await button(page, 'Save audio for offline (about 1 MB)').waitFor();
  assert.equal(await page.evaluate(async (n) => (await (await caches.open(n)).keys()).length, AUDIO_CACHE), 0);
}));

test('with nothing saved and no internet, it says what to do', () => withApp({ allowErrors: true }, async (page, app) => {
  await onIdea(page, 0);
  await app.context.setOffline(true);
  await listen(page);
  await page.getByText('Connect to the internet to listen, or save the audio first.').waitFor();
  assert.equal(await button(page, 'Play').count(), 1);
  await app.context.setOffline(false);
  await button(page, 'Play').click();
  await waitMark(page, 1);
  assert.equal(await page.getByText('Connect to the internet').count(), 0);
}));

for (const [how, cut] of [['breaks off', (c) => c.error(new Error('cut'))], ['ends early', (c) => c.close()]]) {
  test(`a save that ${how} keeps nothing and says so`, () => withApp({
    hash: `#/book/${ONE.id}`,
    setup: (page) => page.addInitScript(`{
      const real = window.fetch;
      const half = () => new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(1000)); setTimeout(() => (${cut})(c), 50); } }));
      window.fetch = (u, o) => (String(u).includes('/audio/') ? Promise.resolve(half()) : real(u, o));
    }`),
  }, async (page) => {
    await button(page, 'Save audio for offline (about 1 MB)').click();
    await page.getByText("The audio couldn't be saved.").waitFor();
    assert.equal(await page.evaluate(async (n) => (await (await caches.open(n)).keys()).length, AUDIO_CACHE), 0);
    assert.equal(await button(page, 'Save audio for offline (about 1 MB)').isEnabled(), true);
  }));
}

test('the player stays still while the page turns', () => withApp({}, async (page) => {
  await listen(page);
  await button(page, 'Pause').waitFor();
  const seen = await page.evaluate(async () => {
    const places = new Set();
    document.querySelector('.reader-foot .btn-primary').click();
    for (let i = 0; i < 24; i += 1) {
      await new Promise(requestAnimationFrame);
      const player = document.querySelector('.player');
      if (!player) { places.add('gone'); continue; }
      let shown = 1;
      for (let e = player; e; e = e.parentElement) shown *= getComputedStyle(e).opacity;
      places.add(`${Math.round(player.getBoundingClientRect().bottom)} ${shown}`);
    }
    return [...places];
  });
  await onIdea(page, 1);
  assert.equal(seen.length, 1, seen.join(', '));
}));

test('listening from a page opened to look moves the place in the book there', () => {
  const place = { [ONE.id]: { at: ids[4], read: {}, finished: '' } };
  const state = start();
  return withApp({ hash: `${at(2)}?look=1`, state: { ...state, books: { ...state.books, progress: place } } }, async (page, app) => {
    await onIdea(page, 2);
    assert.equal((await app.stored()).books.progress[ONE.id].at, ids[4]);
    await listen(page);
    await button(page, 'Pause').waitFor();
    assert.equal((await app.stored()).books.progress[ONE.id].at, ids[2]);
  });
});

test('Listen on the book page says when the book cannot load, where you can see it', () => {
  let broken = true;
  return withApp({
    hash: `#/book/${ONE.id}`, allowErrors: true,
    setup: (page) => page.route(`**/data/books/${ONE.id}.json`, (route) => (broken ? route.fulfill({ status: 500, body: 'no' }) : route.fallback())),
  }, async (page) => {
    // A short screen, where the buttons sit just above the bottom bar.
    const { y, height } = await button(page, 'Listen').boundingBox();
    await page.setViewportSize({ width: 390, height: Math.round(y + height + (await page.locator('nav.tabbar').boundingBox()).height + 8) });
    await listen(page);
    const note = page.getByText("This book couldn't load, so it can't play yet.");
    await note.waitFor();
    const box = await note.boundingBox();
    assert.ok(box.y + box.height < (await page.locator('nav.tabbar').boundingBox()).y, JSON.stringify(box));
    broken = false;
    await listen(page);
    await onIdea(page, 0);
  });
});

test('saved recordings are kept when the list of books cannot be trusted', () => withApp({ hash: '#/today' }, async (page) => {
  const names = () => page.evaluate(async (n) => (await (await caches.open(n)).keys()).map((r) => r.url.split('/').pop()), AUDIO_CACHE);
  const mine = ONE.audio.file.split('/').pop();
  await page.evaluate(async ([cache, n]) => (await caches.open(cache)).put(`audio/${n}`, new Response('mine')), [AUDIO_CACHE, mine]);
  const clean = (books) => page.evaluate(async (list) => (await import(new URL('js/audioStore.js', document.baseURI))).cleanAudio(list), books);
  await clean([]);
  assert.deepEqual(await names(), [mine], 'an empty list');
  await clean([{ ...ONE, audio: null }, TWO]);
  assert.deepEqual(await names(), [mine], 'a book whose recording is missing from the list');
  const { ideas, ...broken } = ONE;
  await page.route('**/data/books.json', (route) => route.fulfill({ json: { ...BOOKS.index, books: [broken, TWO] } }));
  await page.reload();
  await page.waitForSelector('#app[data-ready]');
  await page.waitForTimeout(300);
  assert.deepEqual(await names(), [mine], 'a book whose entry is broken');
}));

test('old recordings are cleaned up, and a re-recorded book offers Update audio', () => withApp({ hash: '#/today' }, async (page, app) => {
  const put = (names) => page.evaluate(async ([cache, list]) => {
    const c = await caches.open(cache);
    for (const n of list) await c.put(`audio/${n}`, new Response('old'));
  }, [AUDIO_CACHE, names]);
  const names = () => page.evaluate(async (n) => (await (await caches.open(n)).keys()).map((r) => r.url.split('/').pop()), AUDIO_CACHE);
  await put([`${ONE.id}-00000000.wav`, 'gone-00000000.wav']);
  await page.reload();
  await page.waitForSelector('#app[data-ready]');
  await page.waitForFunction(async (n) => (await (await caches.open(n)).keys()).length === 1, AUDIO_CACHE);
  assert.deepEqual(await names(), [`${ONE.id}-00000000.wav`]);
  await page.goto(`${app.base}/index.html?test=1#/book/${ONE.id}`);
  await button(page, 'Update audio (about 1 MB)').click();
  await button(page, 'Remove audio').waitFor();
  assert.deepEqual(await names(), [ONE.audio.file.split('/').pop()]);
}));
