import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, WORDS } from './helpers.js';
import { defaultState, finishIdea, toggleHighlight } from '../../js/store.js';
import { authored, built } from '../fixtures/books.mjs';

const DAY = '2026-12-23';
const BOOKS = built();
const [ONE] = BOOKS.index.books;
const TEXT = BOOKS.books[ONE.id];
const ids = ONE.ideas.map((i) => i.id);
const at = (n) => `#/read/${ONE.id}/${ids[n]}`;
const start = () => ({ ...defaultState(), onboarded: true });
const readAll = (n) => ONE.ideas.slice(0, n).reduce((s, i) => finishIdea(s, ONE.id, i, ids, DAY), start());

async function withApp(options, fn) {
  const app = await openApp({ date: DAY, books: BOOKS, hash: at(0), ...options, state: options.state || start() });
  try { await fn(app.page, app); if (!options.allowErrors) assert.deepEqual(app.errors, []); } finally { await app.close(); }
}
const onIdea = (page, n) => page.waitForFunction((t) => document.querySelector('.reader h1')?.textContent === t, ONE.ideas[n].title);
const next = (page) => page.getByRole('button', { name: /^(Next idea|Finish)$/ }).click();
// A sentence that starts mid-line wraps, so tap the middle of its longest line.
async function tap(page, i) {
  await page.waitForSelector(`.s[data-i="${i}"]`);
  const [x, y] = await page.locator(`.s[data-i="${i}"]`).evaluate((e) => {
    e.scrollIntoView({ block: 'center' });
    const r = [...e.getClientRects()].sort((a, b) => b.width - a.width)[0];
    return [r.x + r.width / 2, r.y + r.height / 2];
  });
  await page.mouse.click(x, y);
}

test('an idea shows its title, place and every sentence', () => withApp({}, async (page) => {
  await onIdea(page, 0);
  assert.equal(await page.locator('.reader-place').textContent(), 'Idea 1 of 6');
  assert.deepEqual(await page.locator('.reader .s').allTextContents(), TEXT.ideas[0].text.flat());
  assert.equal(await page.locator('.reader .rt').count(), TEXT.ideas[0].text.length);
  assert.equal(await page.isVisible('nav.tabbar'), false);
  assert.equal(await page.getByRole('button', { name: 'Back', exact: true }).count(), 0, 'nothing before the first idea');
}));

test('Next stores progress, minutes and the streak, and the book reopens there', () => withApp({}, async (page, app) => {
  await onIdea(page, 0);
  assert.deepEqual((await app.stored()).books.days, {}, 'opening counts nothing');
  await next(page);
  await onIdea(page, 1);
  assert.equal(await page.evaluate(() => window.scrollY), 0);
  const { books, activity } = await app.stored();
  assert.deepEqual(books.progress[ONE.id], { at: ids[1], read: { [ids[0]]: DAY }, finished: '' });
  assert.deepEqual(books.days, { [DAY]: { [`${ONE.id}/${ids[0]}`]: ONE.ideas[0].sec } });
  assert.equal(activity[DAY].read, true);
  await page.evaluate(() => { location.hash = '#/books'; });
  await page.getByRole('link', { name: 'Continue' }).click();
  await onIdea(page, 1);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await onIdea(page, 0);
}));

test('the phone\'s Back leaves the reader however many ideas were turned', () => withApp({ hash: `#/book/${ONE.id}` }, async (page) => {
  await page.getByRole('link', { name: /^Read, / }).click();
  for (const n of [0, 1, 2]) { await onIdea(page, n); await next(page); }
  await onIdea(page, 3);
  await page.goBack();
  await page.waitForSelector(`#app[data-route="/book/${ONE.id}"]`);
  assert.equal(await page.locator('.idea-list .read-tick').count(), 3);
  await page.getByRole('link', { name: 'Continue' }).click();
  await onIdea(page, 3);
  await page.getByRole('button', { name: 'Close' }).click();
  await page.waitForSelector(`#app[data-route="/book/${ONE.id}"]`);
}));

test('a Lexi word opens a sheet where it can be saved', () => withApp({}, async (page, app) => {
  const lexi = WORDS.find((w) => w.id === 'aberrant');
  await page.getByRole('button', { name: 'aberrant' }).click();
  const sheet = page.locator('.word-sheet');
  assert.ok((await sheet.textContent()).includes(lexi.senses[0].def));
  await sheet.getByRole('button', { name: 'Save' }).click();
  assert.deepEqual((await app.stored()).saved, { aberrant: DAY });
  assert.equal(await sheet.getByRole('button', { name: 'Saved' }).getAttribute('aria-pressed'), 'true');
  await sheet.getByRole('button', { name: 'Close' }).click();
  assert.equal(await sheet.count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'aberrant', 'focus goes back to the word');
  await page.keyboard.press('Enter');
  await sheet.getByRole('link', { name: 'See more' }).click();
  await page.waitForSelector('#app[data-route="/word/aberrant"]');
  await page.goBack();
  await onIdea(page, 0);
}));

test('a word Lexi does not have shows its own meaning', () => withApp({}, async (page) => {
  await page.getByRole('button', { name: 'routine' }).click();
  const sheet = page.locator('.word-sheet');
  assert.ok((await sheet.textContent()).includes('the things you do in the same order each day'));
  assert.equal(await sheet.getByRole('button', { name: 'Save' }).count(), 0);
  assert.equal(await sheet.getByRole('link').count(), 0);
  await page.keyboard.press('Escape');
  assert.equal(await sheet.count(), 0);
}));

test('a sentence can be highlighted, is still marked later, and can be cleared', () => withApp({}, async (page, app) => {
  await tap(page, 5);
  await page.locator('.sentence-bar').getByRole('button', { name: 'Highlight' }).click();
  assert.equal(await page.locator('.sentence-bar').count(), 0);
  const text = TEXT.ideas[0].text.flat()[5];
  assert.deepEqual((await app.stored()).books.highlights, [{ book: ONE.id, idea: ids[0], text, date: DAY }]);
  await next(page); await onIdea(page, 1);
  assert.equal(await page.locator('.s.hl').count(), 0);
  await page.getByRole('button', { name: 'Back', exact: true }).click(); await onIdea(page, 0);
  assert.deepEqual(await page.locator('.s.hl').allTextContents(), [text]);
  await tap(page, 5);
  await page.locator('.sentence-bar').getByRole('button', { name: 'Remove highlight' }).click();
  assert.deepEqual((await app.stored()).books.highlights, []);
  assert.equal(await page.locator('.s.hl').count(), 0);
}));

test('tapping the same sentence again, or another, moves or closes the bar', () => withApp({}, async (page) => {
  await tap(page, 5);
  assert.deepEqual(await page.locator('.s.picked').evaluateAll((e) => e.map((x) => x.dataset.i)), ['5']);
  await tap(page, 6);
  assert.deepEqual(await page.locator('.s.picked').evaluateAll((e) => e.map((x) => x.dataset.i)), ['6']);
  await tap(page, 6);
  assert.equal(await page.locator('.sentence-bar').count(), 0);
  assert.equal(await page.locator('.s.picked').count(), 0);
}));

test('a highlight whose sentence was reworded does no harm', () => withApp({
  state: toggleHighlight(start(), { book: ONE.id, idea: ids[0], text: 'A sentence that is gone.' }, DAY),
}, async (page, app) => {
  await onIdea(page, 0);
  assert.equal(await page.locator('.s.hl').count(), 0);
  await tap(page, 5);
  await page.locator('.sentence-bar').getByRole('button', { name: 'Highlight' }).click();
  assert.equal((await app.stored()).books.highlights.length, 2);
}));

test('a wrong answer shows the right one and why, and scores nothing', () => withApp({}, async (page, app) => {
  const { ask } = TEXT.ideas[0];
  const block = page.locator('.ask');
  assert.ok((await block.textContent()).includes(ask.q));
  await block.getByRole('button', { name: ask.options[3] }).click();
  assert.equal(await block.locator('.option.correct').textContent(), ask.options[ask.answer]);
  assert.equal(await block.locator('.option.wrong').textContent(), ask.options[3]);
  assert.ok((await block.locator('.feedback').textContent()).includes(ask.why));
  assert.equal(await block.locator('.option:not([disabled])').count(), 0);
  const s = await app.stored();
  assert.deepEqual([s.quiz, s.books.srs], [{ answered: 0, correct: 0 }, {}]);
}));

test('the last idea leads to the plan, whose ticks are kept', () => withApp({ hash: at(5), state: readAll(5) }, async (page, app) => {
  await onIdea(page, 5);
  await page.getByRole('button', { name: 'Finish' }).click();
  await page.waitForSelector('.plan');
  assert.equal(await page.textContent('.reader h1'), `You finished ${ONE.title}`);
  assert.equal((await app.stored()).books.progress[ONE.id].finished, DAY);
  assert.deepEqual((await page.locator('.plan label').allTextContents()).map((t) => t.trim()), TEXT.plan);
  await page.getByLabel(TEXT.plan[1]).check();
  assert.deepEqual((await app.stored()).books.plan, { [ONE.id]: [false, true, false] });
  assert.ok((await page.textContent('.reader')).includes(TEXT.worth));
  await page.reload();
  await page.waitForSelector('.plan');
  assert.equal(await page.getByLabel(TEXT.plan[1]).isChecked(), true);
  await page.evaluate((id) => { location.hash = `#/book/${id}`; }, ONE.id);
  await page.waitForSelector('.plan');
  assert.equal(await page.getByLabel(TEXT.plan[1]).isChecked(), true, 'the book page shows the plan too');
  await page.getByRole('link', { name: /^Read again/ }).click();
  await onIdea(page, 0);
}));

test('skipped ideas are pointed out at the end', () => withApp({ hash: at(5), state: readAll(2) }, async (page) => {
  await onIdea(page, 5);
  await page.getByRole('button', { name: 'Finish' }).click();
  await page.waitForSelector('.plan');
  assert.equal(await page.textContent('.reader h1'), 'Your plan');
  assert.match(await page.textContent('.reader'), /You've read 3 of 6 ideas/);
  await page.getByRole('link', { name: 'Go to the next unread idea' }).click();
  await onIdea(page, 2);
}));

for (const [name, leave] of [
  ['Close', async () => {}],
  ['Done', async (page) => { for (const n of [2, 3, 4, 5]) { await onIdea(page, n); await next(page); } await page.waitForSelector('.plan'); }],
]) {
  test(`after going back for a skipped idea, ${name} leaves the reader with one tap`, () => withApp({ hash: `#/book/${ONE.id}`, state: readAll(2) }, async (page) => {
    await page.locator('.idea-list a').nth(5).click();
    await onIdea(page, 5);
    await next(page);
    await page.getByRole('link', { name: 'Go to the next unread idea' }).click();
    await onIdea(page, 2);
    await leave(page);
    await page.getByRole('button', { name }).click();
    await page.waitForSelector(`#app[data-route="/book/${ONE.id}"]`);
  }));
}

test('See more on a word, then Back, returns to the same place in the text', () => withApp({}, async (page) => {
  await onIdea(page, 0);
  await page.evaluate(() => window.scrollTo(0, 260));
  await page.locator('.w').first().evaluate((w) => w.click());
  await page.getByRole('link', { name: 'See more' }).click();
  await page.waitForSelector('#app[data-route^="/word/"]');
  await page.goBack();
  await onIdea(page, 0);
  assert.equal(await page.evaluate(() => window.scrollY), 260);
  await next(page);
  await onIdea(page, 1);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await onIdea(page, 0);
  assert.equal(await page.evaluate(() => window.scrollY), 0, 'only once');
}));

test('when the phone cannot save, reading goes on and Lexi says so', () => withApp({
  setup: (page) => page.addInitScript(() => {
    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = function (...a) { if (window.full) throw new DOMException('full', 'QuotaExceededError'); return setItem.apply(this, a); };
  }),
}, async (page) => {
  await onIdea(page, 0);
  await page.evaluate(() => { window.full = true; });
  await next(page);
  await onIdea(page, 1);
  await page.getByText("Lexi can't save right now.").first().waitFor();
}));

test('no box is drawn around the title or the word sheet when a page opens by itself', () => withApp({}, async (page) => {
  await onIdea(page, 0);
  const line = (sel) => page.waitForFunction((s) => document.activeElement?.matches(s), sel)
    .then(() => page.evaluate((s) => getComputedStyle(document.querySelector(s)).outlineStyle, sel));
  assert.equal(await line('.reader h1'), 'none');
  await page.locator('.w').first().focus();
  await page.keyboard.press('Enter');
  assert.equal(await line('.word-sheet'), 'none');
}));

test('text size has three steps and is remembered', () => withApp({}, async (page) => {
  const px = () => page.locator('.rt').first().evaluate((e) => getComputedStyle(e).fontSize);
  const btn = page.getByRole('button', { name: /^Text size/ });
  const seen = [await px()];
  for (let i = 0; i < 2; i++) { await btn.click(); seen.push(await px()); }
  assert.deepEqual(seen, ['20px', '23px', '18px']);
  await page.reload();
  await onIdea(page, 0);
  assert.equal(await px(), '18px');
}));

test('an idea finished just after midnight counts for the new day', () => withApp({ date: undefined, clock: new Date(`${DAY}T23:59:30`) }, async (page, app) => {
  await onIdea(page, 0);
  await page.clock.runFor(40000);
  await next(page);
  await onIdea(page, 1);
  assert.deepEqual(Object.keys((await app.stored()).books.days), ['2026-12-24']);
}));

test('the page keeps its place when the day changes', () => withApp({ date: undefined, clock: new Date(`${DAY}T23:59:30`) }, async (page) => {
  await onIdea(page, 0);
  await page.evaluate(() => window.scrollTo(0, 300));
  await page.clock.runFor(70000);
  assert.equal(await page.evaluate(() => window.scrollY), 300);
}));

test('an idea that no longer exists opens a real one, and an unknown book says so', () => withApp({ hash: `#/read/${ONE.id}/renamed`, state: readAll(2) }, async (page) => {
  await onIdea(page, 2);
  await page.evaluate(() => { location.hash = '#/read/gone/x'; });
  await page.waitForFunction(() => document.querySelector('#app h1')?.textContent === 'Book not found');
}));

test('a book that cannot load offers Try again', () => {
  let broken = true;
  return withApp({ allowErrors: true, setup: (page) => page.route('**/data/books/*.json', (route) => (broken ? route.abort() : route.fallback())) }, async (page) => {
    const again = page.getByRole('button', { name: 'Try again' });
    await again.waitFor();
    assert.equal(await page.getByRole('button', { name: 'Close' }).count(), 1);
    broken = false;
    await again.click();
    await onIdea(page, 0);
  });
});

const lum = (rgb) => rgb.match(/[\d.]+/g).slice(0, 3).map(Number).map((v) => v / 255)
  .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
for (const theme of ['light', 'dark']) {
  test(`highlighted text is easy to read in ${theme}`, () => withApp({
    state: { ...toggleHighlight(start(), { book: ONE.id, idea: ids[0], text: TEXT.ideas[0].text[0][0] }, DAY), theme },
  }, async (page) => {
    const [ink, paper, page2] = await page.locator('.s.hl').evaluate((e) => [getComputedStyle(e).color, getComputedStyle(e).backgroundColor, getComputedStyle(document.body).backgroundColor]);
    assert.ok(contrast(ink, paper) >= 4.5, `${ink} on ${paper}`);
    assert.ok(contrast(ink, page2) >= 4.5, `${ink} on ${page2}`);
    assert.notEqual(paper, page2);
  }));
}

test('every control in the reader is at least 44px and nothing scrolls sideways', () => withApp({ contextOptions: { viewport: { width: 320, height: 640 } } }, async (page) => {
  await onIdea(page, 0);
  await tap(page, 5);
  const small = await page.locator('.reader button:visible, .reader a:visible').evaluateAll((els) => els.map((e) => [e.textContent || e.ariaLabel, e.getBoundingClientRect()]).filter(([, r]) => r.height < 43.5).map(([t, r]) => `${t} ${r.height}`));
  assert.deepEqual(small, []);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
}));
