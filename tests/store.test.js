import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEY, defaultState, normalizeState, loadState, saveState, recordView, toggleSaved,
  recordQuizAnswer, markQuizDone, recordGame, markFactRead, toggleFactSaved, updateSettings, exportBackup, importBackup,
  openIdea, finishIdea, toggleBookSaved, toggleHighlight, saveAnswer, togglePlanStep, recordBookAnswer, setReading,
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

const NO_BOOKS = {
  last: '', progress: {}, saved: {}, highlights: [], answers: {}, plan: {}, srs: {}, days: {}, goal: 15, size: 1, speed: 1,
};

test('default state has empty books with a 15 minute goal', () => {
  assert.deepEqual(defaultState().books, NO_BOOKS);
});

test('saved data from before books loads with defaults and nothing lost', () => {
  const { books, ...old } = { ...defaultState(), onboarded: true, level: 3, saved: { abject: '2026-12-20' }, facts: { read: { f: '2026-12-20' }, saved: {} } };
  const s = normalizeState(JSON.parse(JSON.stringify(old)));
  assert.deepEqual(s, { ...old, books: NO_BOOKS });
});

test('junk in books is repaired field by field', () => {
  const good = { book: 'b', idea: 'i1', text: 'A line.', date: '2026-12-20' };
  const s = normalizeState({
    books: {
      last: 5, goal: 7, size: 9, speed: 3,
      progress: { b: { at: 'i2' }, c: 'x', d: { at: 4, read: { i1: '2026-12-20', i2: true }, finished: 'soon' } },
      saved: { b: '2026-12-20', c: true },
      highlights: [5, null, good, { ...good, text: 3 }, { ...good, date: 'x' }],
      answers: { b: { stack: { a: 'tea', z: 4 }, bad: 'x' }, c: 3 },
      plan: { b: [true, 'x', false, true], c: 'yes' },
      srs: { 'b/i1': { box: 2, due: '2026-12-22', right: 1, wrong: -4 }, 'b/i2': { box: 99, due: '2026-12-22' }, x: 1 },
      days: { x: 1, '2026-12-20': { 'b/i1': 90, 'b/i2': 'long', 'b/i3': -5 }, '2026-12-21': 'x' },
    },
  }).books;
  assert.deepEqual(s, {
    ...NO_BOOKS,
    progress: { b: { at: 'i2', read: {}, finished: '' }, d: { at: '', read: { i1: '2026-12-20' }, finished: '' } },
    saved: { b: '2026-12-20' },
    highlights: [good],
    answers: { b: { stack: { a: 'tea' } } },
    plan: { b: [true, false, false] },
    srs: { 'b/i1': { box: 2, due: '2026-12-22', right: 1, wrong: 0 } },
    days: { '2026-12-20': { 'b/i1': 90 } },
  });
  for (const books of [null, 5, [], 'x']) assert.deepEqual(normalizeState({ books }).books, NO_BOOKS);
});

test('openIdea remembers the place without counting anything', () => {
  let s = finishIdea(defaultState(), 'b', { id: 'i1', sec: 90 }, ['i1', 'i2'], today);
  s = openIdea(s, 'b', 'i2');
  assert.equal(s.books.last, 'b');
  assert.deepEqual(s.books.progress.b, { at: 'i2', read: { i1: today }, finished: '' });
  assert.deepEqual(openIdea(defaultState(), 'b', 'i1').books.days, {});
  assert.deepEqual(openIdea(defaultState(), 'b', 'i1').activity, {});
});

test('an idea counts once per day and again on another day', () => {
  let s = finishIdea(defaultState(), 'b', { id: 'i1', sec: 90 }, ['i1', 'i2'], '2026-12-23');
  s = finishIdea(s, 'b', { id: 'i1', sec: 90 }, ['i1', 'i2'], '2026-12-23');
  assert.deepEqual(s.books.days, { '2026-12-23': { 'b/i1': 90 } });
  s = finishIdea(s, 'b', { id: 'i1', sec: 90 }, ['i1', 'i2'], '2026-12-24');
  assert.equal(s.books.progress.b.read.i1, '2026-12-23');
  assert.deepEqual(s.books.days['2026-12-24'], { 'b/i1': 90 });
});

test('finishing every idea finishes the book, and the first finish date stays', () => {
  const ids = ['i1', 'i2'];
  let s = finishIdea(defaultState(), 'b', { id: 'i2', sec: 90 }, ids, '2026-12-23');
  assert.equal(s.books.progress.b.finished, '');
  s = finishIdea(s, 'b', { id: 'i1', sec: 80 }, ids, '2026-12-24');
  assert.equal(s.books.progress.b.finished, '2026-12-24');
  assert.equal(finishIdea(s, 'b', { id: 'i1', sec: 80 }, ids, '2026-12-25').books.progress.b.finished, '2026-12-24');
  assert.equal(s.books.last, 'b');
});

test('finishing an idea again does not reset its quiz schedule', () => {
  let s = finishIdea(defaultState(), 'b', { id: 'i1', sec: 90 }, ['i1'], '2026-12-23');
  assert.deepEqual(s.books.srs, { 'b/i1': { box: 1, due: '2026-12-24', right: 0, wrong: 0 } });
  s = recordBookAnswer(s, 'b/i1', true, '2026-12-24');
  assert.equal(s.books.srs['b/i1'].box, 2);
  assert.equal(finishIdea(s, 'b', { id: 'i1', sec: 90 }, ['i1'], '2026-12-25').books.srs['b/i1'].box, 2);
  s = recordBookAnswer(s, 'b/i1', false, '2026-12-25');
  assert.deepEqual([s.books.srs['b/i1'].box, s.books.srs['b/i1'].due], [1, '2026-12-26']);
  assert.deepEqual(s.quiz, { answered: 0, correct: 0 }, 'word accuracy is untouched');
});

test('books can be saved and unsaved', () => {
  const s = toggleBookSaved(defaultState(), 'b', today);
  assert.deepEqual(s.books.saved, { b: today });
  assert.deepEqual(toggleBookSaved(s, 'b', today).books.saved, {});
});

test('highlights are added newest first and removed by their exact text', () => {
  const a = { book: 'b', idea: 'i1', text: 'One.' };
  let s = toggleHighlight(defaultState(), a, '2026-12-22');
  s = toggleHighlight(s, { ...a, text: 'Two.' }, '2026-12-23');
  assert.deepEqual(s.books.highlights.map((h) => [h.text, h.date]), [['Two.', '2026-12-23'], ['One.', '2026-12-22']]);
  s = toggleHighlight(s, { ...a, idea: 'i2' }, '2026-12-23');
  assert.equal(s.books.highlights.length, 3, 'the same sentence in another idea is another highlight');
  assert.deepEqual(toggleHighlight(s, a, '2026-12-24').books.highlights.map((h) => [h.idea, h.text]), [['i2', 'One.'], ['i1', 'Two.']]);
});

test('typed answers and plan ticks are kept per book', () => {
  let s = saveAnswer(defaultState(), 'b', 'stack', 'a', 'pour coffee');
  s = saveAnswer(s, 'b', 'stack', 'c', 'read');
  s = saveAnswer(s, 'c', 'stack', 'a', 'x');
  assert.deepEqual(s.books.answers, { b: { stack: { a: 'pour coffee', c: 'read' } }, c: { stack: { a: 'x' } } });
  s = togglePlanStep(s, 'b', 1);
  assert.deepEqual(s.books.plan, { b: [false, true, false] });
  assert.deepEqual(togglePlanStep(s, 'b', 1).books.plan, { b: [false, false, false] });
});

test('reading settings accept only offered values', () => {
  const s = setReading(defaultState(), { goal: 0, size: 2, speed: 1.2 });
  assert.deepEqual([s.books.goal, s.books.size, s.books.speed], [0, 2, 1.2]);
  const same = setReading(s, { goal: 7, size: 5, speed: 9, last: 'x' });
  assert.deepEqual(same.books, s.books);
});

test('books survive a backup', () => {
  let s = finishIdea(defaultState(), 'b', { id: 'i1', sec: 90 }, ['i1'], today);
  s = toggleHighlight(saveAnswer(togglePlanStep(toggleBookSaved(s, 'b', today), 'b', 0), 'b', 't', 'a', 'x'), { book: 'b', idea: 'i1', text: 'One.' }, today);
  assert.deepEqual(importBackup(exportBackup(s)), s);
});
