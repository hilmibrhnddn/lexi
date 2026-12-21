import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildWidgetScript, widgetConfigFromState } from '../js/widgetScript.js';
import { dailyWord, addDays } from '../js/daily.js';
import { defaultState } from '../js/store.js';
import { runScript } from './helpers/scriptable-mock.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const TEMPLATE = read('../widget/lexi-widget.js');
const DAILY = read('../js/daily.js');
const DATA = JSON.parse(read('../data/words.json'));
const WORDS = DATA.words;
const NOON = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, 10, 0); };

function script(patch = {}) {
  const state = { ...defaultState(), level: 2, ...patch };
  return buildWidgetScript(TEMPLATE, DAILY, widgetConfigFromState(state, 'https://me.github.io/lexi/index.html?x=1#/settings/widget'));
}

test('config comes from the state and the page address', () => {
  const cfg = widgetConfigFromState({ ...defaultState(), level: 3, topics: ['mind'], accent: 'teal', voice: 'gb', reminder: { on: false, time: '07:00' } },
    'https://me.github.io/lexi/index.html#/settings/widget');
  assert.deepEqual(cfg, {
    dataUrl: 'https://me.github.io/lexi/data/words.json', level: 3, topics: ['mind'], voice: 'gb',
    accent: '#0f766e', reminder: { on: false, time: '07:00' },
  });
});

test('built script embeds the config and the daily-word code without exports', () => {
  const s = script();
  assert.match(s, /const CONFIG = \{"dataUrl":"https:\/\/me\.github\.io\/lexi\/data\/words\.json"/);
  assert.match(s, /function dailyWord/);
  assert.doesNotMatch(s, /^export /m);
  assert.doesNotMatch(s, /@@CONFIG@@|@@DAILY@@/);
});

test('a template without markers is rejected', () => {
  assert.throws(() => buildWidgetScript('nothing here', DAILY, {}), /marker/);
});

for (const family of ['small', 'medium', 'large', 'accessoryRectangular', 'accessoryInline', 'accessoryCircular']) {
  test(`${family} widget shows the daily word`, async () => {
    const expected = dailyWord(WORDS, 2, [], '2026-12-21');
    const r = await runScript(script(), { family, now: NOON('2026-12-21'), fetchResult: DATA });
    assert.ok(r.widget, 'setWidget called');
    if (family === 'accessoryCircular') assert.ok(r.texts.includes(expected.w[0].toUpperCase()), r.texts.join('|'));
    else assert.ok(r.texts.some((t) => t.includes(expected.w)), r.texts.join('|'));
    assert.equal(r.requests[0], 'https://me.github.io/lexi/data/words.json');
    const refresh = r.refreshAfter;
    assert.ok(refresh && refresh.getDate() === 22 && refresh.getHours() === 0, String(refresh));
  });
}

test('large widget also lists recent words', async () => {
  const r = await runScript(script(), { family: 'large', now: NOON('2026-12-21'), fetchResult: DATA });
  for (const d of ['2026-12-20', '2026-12-19', '2026-12-18']) {
    const w = dailyWord(WORDS, 2, [], d).w;
    assert.ok(r.texts.some((t) => t.includes(w)), `${d} ${w}`);
  }
});

test('widget and app agree on the word for 30 days across levels and topics', async () => {
  let day = '2027-01-01';
  for (let i = 0; i < 30; i++) {
    const level = (i % 3) + 1;
    const s = script({ level, topics: ['mind'] });
    const r = await runScript(s, { family: 'small', now: NOON(day), cachedWords: DATA });
    const expected = dailyWord(WORDS, level, ['mind'], day).w;
    assert.ok(r.texts.some((t) => t.includes(expected)), `${day} level ${level}: ${expected}`);
    day = addDays(day, 1);
  }
});

test('offline with a cached list shows the cached word and keeps the cache', async () => {
  const r = await runScript(script(), { family: 'small', now: NOON('2026-12-21'), fetchResult: new Error('offline'), cachedWords: DATA, cacheAgeDays: 30 });
  assert.ok(r.texts.some((t) => t.includes(dailyWord(WORDS, 2, [], '2026-12-21').w)));
});

test('a fresh cache is used without going online', async () => {
  const r = await runScript(script(), { family: 'small', now: NOON('2026-12-21'), cachedWords: DATA, cacheAgeDays: 1 });
  assert.deepEqual(r.requests, []);
});

test('offline with no cache shows a message instead of crashing', async () => {
  const r = await runScript(script(), { family: 'medium', now: NOON('2026-12-21'), fetchResult: new Error('offline') });
  assert.ok(r.widget);
  assert.ok(r.texts.some((t) => t.includes('Open Lexi in Scriptable once with internet')), r.texts.join('|'));
});

test('reminders: the next 14 days with that day\'s word', async () => {
  const r = await runScript(script({ reminder: { on: true, time: '08:30' } }), { family: 'small', now: NOON('2026-12-21'), fetchResult: DATA });
  const lexi = r.pending.filter((n) => n.identifier.startsWith('lexi-'));
  assert.equal(lexi.length, 14);
  assert.equal(lexi[0].identifier, 'lexi-2026-12-22');
  assert.equal(lexi[13].identifier, 'lexi-2027-01-04');
  assert.equal(lexi[0].threadIdentifier, 'lexi');
  assert.equal(lexi[0].title, `Word of the day: ${dailyWord(WORDS, 2, [], '2026-12-22').w}`);
  assert.equal(lexi[0].triggerDate.getHours(), 8);
  assert.equal(lexi[0].triggerDate.getMinutes(), 30);
});

test('reminders include today when the time has not passed yet', async () => {
  const early = new Date(2026, 11, 21, 6, 0);
  const r = await runScript(script({ reminder: { on: true, time: '08:30' } }), { family: 'small', now: early, fetchResult: DATA });
  const ids = r.pending.map((n) => n.identifier);
  assert.equal(ids[0], 'lexi-2026-12-21');
  assert.equal(ids.length, 14);
});

test('running again replaces old reminders and leaves other notifications alone', async () => {
  const pending = [{ identifier: 'lexi-2026-12-01' }, { identifier: 'lexi-2026-12-22' }, { identifier: 'other-app' }];
  const r = await runScript(script(), { family: 'small', now: NOON('2026-12-21'), fetchResult: DATA, pending });
  const ids = r.pending.map((n) => n.identifier);
  assert.equal(ids.filter((id) => id.startsWith('lexi-')).length, 14);
  assert.ok(ids.includes('other-app'));
  assert.ok(!ids.includes('lexi-2026-12-01'));
});

test('reminders off removes Lexi reminders', async () => {
  const pending = [{ identifier: 'lexi-2026-12-22' }];
  const r = await runScript(script({ reminder: { on: false, time: '08:30' } }), { family: 'small', now: NOON('2026-12-21'), fetchResult: DATA, pending });
  assert.equal(r.pending.length, 0);
});

test('running in the app shows the word card', async () => {
  const w = dailyWord(WORDS, 2, [], '2026-12-21');
  const r = await runScript(script(), { family: null, now: NOON('2026-12-21'), fetchResult: DATA });
  assert.ok(r.presentedHTML.includes(w.w));
  assert.ok(r.presentedHTML.includes(w.senses[0].def.replace(/&/g, '&amp;').replace(/</g, '&lt;')));
  assert.equal(r.widget, null);
});

test('running in the app with no words shows an alert', async () => {
  const r = await runScript(script(), { family: null, now: NOON('2026-12-21'), fetchResult: new Error('offline') });
  assert.equal(r.alerts.length, 1);
  assert.match(r.alerts[0].message, /internet/);
});

const USE = ['Her candid reply & answer surprised <everyone>.', 'He is always candid with us.'];
const withUse = (use) => {
  const target = dailyWord(WORDS, 2, [], '2026-12-21');
  return { ...DATA, words: WORDS.map((w) => (w.id === target.id ? { ...w, use } : w)) };
};
// The control word must lack `use` whatever batches have shipped, so strip it explicitly.
const withoutUse = () => {
  const target = dailyWord(WORDS, 2, [], '2026-12-21');
  return { ...DATA, words: WORDS.map((w) => { if (w.id !== target.id) return w; const { use, ...rest } = w; return rest; }) };
};

test('medium widget prefers the shorter How to use it sentence, else the dictionary example', async () => {
  const target = dailyWord(WORDS, 2, [], '2026-12-21');
  const r = await runScript(script(), { family: 'medium', now: NOON('2026-12-21'), cachedWords: withUse(USE), cacheAgeDays: 1 });
  assert.ok(r.texts.includes(`“${USE[1]}”`), r.texts.join('|'));
  assert.ok(!r.texts.includes(`“${USE[0]}”`), r.texts.join('|'));
  const old = await runScript(script(), { family: 'medium', now: NOON('2026-12-21'), cachedWords: withoutUse(), cacheAgeDays: 1 });
  const ex = target.senses[0].ex[0];
  if (ex) assert.ok(old.texts.includes(`“${ex}”`), old.texts.join('|'));
  assert.ok(!old.texts.some((t) => t.includes('How to use')));
});

test('the app view lists How to use it with escaped sentences', async () => {
  const r = await runScript(script(), { family: null, now: NOON('2026-12-21'), cachedWords: withUse(USE), cacheAgeDays: 1 });
  assert.match(r.presentedHTML, /<h3>How to use it<\/h3>/);
  assert.ok(r.presentedHTML.includes('Her candid reply &amp; answer surprised &lt;everyone&gt;.'));
  assert.ok(r.presentedHTML.includes('He is always candid with us.'));
  const old = await runScript(script(), { family: null, now: NOON('2026-12-21'), cachedWords: withoutUse(), cacheAgeDays: 1 });
  assert.doesNotMatch(old.presentedHTML, /How to use it/);
});

test('medium widget lets the definition and sentence shrink to fit; large keeps the first sentence', async () => {
  const target = dailyWord(WORDS, 2, [], '2026-12-21');
  const medium = await runScript(script(), { family: 'medium', now: NOON('2026-12-21'), cachedWords: withUse(USE), cacheAgeDays: 1 });
  const nodes = medium.widget.children;
  for (const text of [target.senses[0].def, `“${USE[1]}”`]) {
    const node = nodes.find((c) => c.text === text);
    assert.ok(node, text);
    assert.ok(node.minimumScaleFactor > 0 && node.minimumScaleFactor < 1, `${text}: ${node.minimumScaleFactor}`);
  }
  const large = await runScript(script(), { family: 'large', now: NOON('2026-12-21'), cachedWords: withUse(USE), cacheAgeDays: 1 });
  assert.ok(large.texts.includes(`“${USE[0]}”`), large.texts.join('|'));
});
