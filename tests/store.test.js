import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEY, defaultState, normalizeState, loadState, saveState, recordView, toggleSaved,
  recordQuizAnswer, markQuizDone, recordGame, markFactRead, toggleFactSaved, updateSettings, exportBackup, importBackup,
} from '../js/store.js';

function memoryStorage(initial) {
  const data = new Map(initial === undefined ? [] : [[STORAGE_KEY, initial]]);
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)) };
}

const today = '2026-12-21';

test('storage key is lexi:v1', () => {
  assert.equal(STORAGE_KEY, 'lexi:v1');
});

test('default state has the documented shape', () => {
  const s = defaultState();
  assert.equal(s.v, 1);
  assert.equal(s.onboarded, false);
  assert.equal(s.level, 1);
  assert.deepEqual(s.topics, []);
  assert.equal(s.theme, 'auto');
  assert.equal(s.accent, 'indigo');
  assert.equal(s.voice, 'us');
  assert.deepEqual(s.reminder, { on: true, time: '08:30' });
  assert.deepEqual(s.games, { hangman: { played: 0, won: 0 }, gaps: { best: 0 }, relay: { best: 0 }, trivia: { played: 0, best: 0 } });
  assert.deepEqual(s.quiz, { answered: 0, correct: 0 });
});

test('loadState falls back to defaults on missing or broken data', () => {
  for (const raw of [undefined, '{not json', '42', 'null', '[]']) {
    assert.deepEqual(loadState(memoryStorage(raw)), defaultState(), String(raw));
  }
});

test('loadState merges partial saved data onto defaults', () => {
  const s = loadState(memoryStorage('{"v":1,"level":3,"games":{"relay":{"best":9}}}'));
  assert.equal(s.level, 3);
  assert.equal(s.games.relay.best, 9);
  assert.deepEqual(s.games.hangman, { played: 0, won: 0 });
  assert.equal(s.reminder.time, '08:30');
});

test('loadState drops fields of the wrong type', () => {
  const s = loadState(memoryStorage('{"topics":"x","level":"high","saved":[],"reminder":{"on":"yes","time":"07:00"}}'));
  assert.deepEqual(s.topics, []);
  assert.equal(s.level, 1);
  assert.deepEqual(s.saved, {});
  assert.deepEqual(s.reminder, { on: true, time: '07:00' });
});

test('save then load round-trips', () => {
  const storage = memoryStorage();
  const s = recordView(defaultState(), 'tacit', today, 'daily');
  saveState(s, storage);
  assert.deepEqual(loadState(storage), s);
});

test('recordView adds history once per word and day, enrolls and marks activity', () => {
  const s0 = defaultState();
  const s1 = recordView(s0, 'tacit', today, 'daily');
  const s2 = recordView(s1, 'tacit', today, 'daily');
  assert.deepEqual(s2.history, [{ id: 'tacit', date: today, kind: 'daily' }]);
  assert.equal(s2.srs.tacit.box, 1);
  assert.deepEqual(s2.activity[today], { viewed: true });
  assert.deepEqual(s0, defaultState());
});

test('recordView puts the newest entry first', () => {
  let s = recordView(defaultState(), 'a', today, 'daily');
  s = recordView(s, 'b', today, 'extra');
  assert.deepEqual(s.history.map((h) => h.id), ['b', 'a']);
});

test('toggleSaved adds then removes', () => {
  const s1 = toggleSaved(defaultState(), 'tacit', today);
  assert.equal(s1.saved.tacit, today);
  assert.ok(s1.srs.tacit);
  const s2 = toggleSaved(s1, 'tacit', today);
  assert.equal(s2.saved.tacit, undefined);
});

test('recordQuizAnswer reviews the word and counts answers', () => {
  let s = recordView(defaultState(), 'tacit', today, 'daily');
  s = recordQuizAnswer(s, 'tacit', true, '2026-12-22');
  assert.equal(s.srs.tacit.box, 2);
  assert.deepEqual(s.quiz, { answered: 1, correct: 1 });
  s = recordQuizAnswer(s, 'tacit', false, '2026-12-22');
  assert.deepEqual(s.quiz, { answered: 2, correct: 1 });
});

test('markQuizDone marks the day', () => {
  const s = markQuizDone(recordView(defaultState(), 'a', today, 'daily'), today);
  assert.deepEqual(s.activity[today], { viewed: true, quiz: true });
});

test('recordGame keeps best scores and counts hangman results', () => {
  let s = recordGame(defaultState(), 'relay', { score: 5 });
  s = recordGame(s, 'relay', { score: 3 });
  assert.equal(s.games.relay.best, 5);
  s = recordGame(s, 'gaps', { score: 7 });
  assert.equal(s.games.gaps.best, 7);
  s = recordGame(s, 'hangman', { won: true });
  s = recordGame(s, 'hangman', { won: false });
  assert.deepEqual(s.games.hangman, { played: 2, won: 1 });
});

test('updateSettings changes only settings fields', () => {
  const s = updateSettings(defaultState(), { level: 2, topics: ['mind'], accent: 'teal', saved: { x: 1 } });
  assert.equal(s.level, 2);
  assert.deepEqual(s.topics, ['mind']);
  assert.equal(s.accent, 'teal');
  assert.deepEqual(s.saved, {});
});

test('backup export and import round-trip', () => {
  let s = recordView(defaultState(), 'tacit', today, 'daily');
  s = toggleSaved(s, 'tacit', today);
  s = updateSettings(s, { onboarded: true, level: 3 });
  s = markFactRead(s, 'f1', today);
  s = toggleFactSaved(s, 'f2', today);
  s = recordGame(s, 'trivia', { score: 6 });
  assert.deepEqual(importBackup(exportBackup(s)), s);
});

test('importing something else throws', () => {
  assert.throws(() => importBackup('{"foo":1}'), { message: 'Not a Lexi backup' });
  assert.throws(() => importBackup('not json'), { message: 'Not a Lexi backup' });
});

test('normalizeState repairs bad values inside saved data', () => {
  const s = normalizeState({
    level: 4, topics: ['bogus', 'mind', 'mind', 3], theme: 'neon', accent: 'gold', voice: 'fr',
    reminder: { on: true, time: '25:99' },
    saved: { tacit: true, candid: '2026-12-20', x: null },
    history: [null, 'w', { id: 'tacit' }, { id: 'candid', date: '2026-12-20', kind: 'daily' }],
    srs: { abc: null, bad: { box: 9, due: 'soon' }, ok: { box: 2, due: '2026-12-22', right: 1, wrong: 0 }, partial: { box: 3, due: '2026-12-23' } },
    activity: { '2026-12-20': { viewed: true }, junk: { viewed: true }, '2026-12-19': 5 },
  });
  assert.equal(s.level, 1);
  assert.deepEqual(s.topics, ['mind']);
  assert.equal(s.theme, 'auto');
  assert.equal(s.accent, 'indigo');
  assert.equal(s.voice, 'us');
  assert.deepEqual(s.reminder, { on: true, time: '08:30' });
  assert.deepEqual(s.saved, { candid: '2026-12-20' });
  assert.deepEqual(s.history, [{ id: 'candid', date: '2026-12-20', kind: 'daily' }]);
  assert.deepEqual(s.srs, {
    ok: { box: 2, due: '2026-12-22', right: 1, wrong: 0 },
    partial: { box: 3, due: '2026-12-23', right: 0, wrong: 0 },
  });
  assert.deepEqual(s.activity, { '2026-12-20': { viewed: true } });
});

test('normalizeState keeps good settings as they are', () => {
  const good = { level: 3, topics: ['nature', 'talk'], theme: 'dark', accent: 'teal', voice: 'gb', reminder: { on: false, time: '21:05' } };
  const s = normalizeState(good);
  for (const [k, v] of Object.entries(good)) assert.deepEqual(s[k], v, k);
});

test('default state has empty facts and Trivia scores', () => {
  const s = defaultState();
  assert.deepEqual(s.facts, { read: {}, saved: {} });
  assert.deepEqual(s.games.trivia, { played: 0, best: 0 });
});

test('saved data from before facts loads with defaults and nothing lost', () => {
  const old = defaultState();
  delete old.facts;
  delete old.games.trivia;
  old.saved = { tacit: today };
  old.games.relay.best = 4;
  const s = normalizeState(old);
  assert.deepEqual(s.facts, { read: {}, saved: {} });
  assert.deepEqual(s.games.trivia, { played: 0, best: 0 });
  assert.deepEqual(s.saved, { tacit: today });
  assert.equal(s.games.relay.best, 4);
});

test('junk in facts and Trivia scores is repaired', () => {
  const s = normalizeState({
    ...defaultState(),
    facts: { read: { a: true, b: '2026-12-20' }, saved: 5 },
    games: { ...defaultState().games, trivia: { played: -1, best: 'x' } },
  });
  assert.deepEqual(s.facts, { read: { b: '2026-12-20' }, saved: {} });
  assert.deepEqual(s.games.trivia, { played: 0, best: 0 });
});

test('markFactRead keeps the first read date', () => {
  let s = markFactRead(defaultState(), 'f1', '2026-12-20');
  s = markFactRead(s, 'f1', today);
  assert.deepEqual(s.facts.read, { f1: '2026-12-20' });
});

test('toggleFactSaved adds then removes', () => {
  let s = toggleFactSaved(defaultState(), 'f1', today);
  assert.deepEqual(s.facts.saved, { f1: today });
  s = toggleFactSaved(s, 'f1', today);
  assert.deepEqual(s.facts.saved, {});
});

test('recordGame trivia counts plays and keeps the best score', () => {
  let s = recordGame(defaultState(), 'trivia', { score: 7 });
  s = recordGame(s, 'trivia', { score: 4 });
  assert.deepEqual(s.games.trivia, { played: 2, best: 7 });
});
