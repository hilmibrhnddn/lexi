import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currentStreak, bestStreak, minutesOn, summary } from '../js/stats.js';
import { defaultState, finishIdea, markFactRead, toggleFactSaved } from '../js/store.js';

const act = (...days) => Object.fromEntries(days.map((d) => [d, { viewed: true }]));

test('streak counts consecutive days ending today', () => {
  assert.equal(currentStreak(act('2026-12-19', '2026-12-20', '2026-12-21'), '2026-12-21'), 3);
});

test('streak stays alive until today is over', () => {
  assert.equal(currentStreak(act('2026-12-19', '2026-12-20', '2026-12-21'), '2026-12-22'), 3);
});

test('streak breaks after a missed day', () => {
  assert.equal(currentStreak(act('2026-12-19', '2026-12-20', '2026-12-21'), '2026-12-23'), 0);
  assert.equal(currentStreak({}, '2026-12-23'), 0);
});

test('best streak finds the longest run', () => {
  const a = act('2026-12-01', '2026-12-02', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08');
  assert.equal(bestStreak(a), 4);
  assert.equal(bestStreak({}), 0);
});

test('summary reports counts and accuracy', () => {
  const s = {
    ...defaultState(),
    history: [
      { id: 'a', date: '2026-12-21', kind: 'daily' },
      { id: 'b', date: '2026-12-21', kind: 'extra' },
      { id: 'a', date: '2026-12-20', kind: 'extra' },
    ],
    srs: {
      a: { box: 5, due: '2027-01-01', right: 4, wrong: 0 },
      b: { box: 2, due: '2026-12-23', right: 1, wrong: 0 },
    },
    saved: { b: '2026-12-21' },
    quiz: { answered: 3, correct: 2 },
    activity: act('2026-12-20', '2026-12-21'),
  };
  const sum = summary(s, '2026-12-21');
  assert.equal(sum.streak, 2);
  assert.equal(sum.best, 2);
  assert.equal(sum.seen, 2);
  assert.equal(sum.learned, 1);
  assert.equal(sum.saved, 1);
  assert.equal(sum.accuracy, 67);
  assert.equal(sum.last30.length, 30);
  assert.deepEqual(sum.last30[29], { date: '2026-12-21', active: true });
  assert.deepEqual(sum.last30[0], { date: '2026-11-22', active: false });
});

test('accuracy is null before any quiz answer', () => {
  assert.equal(summary(defaultState(), '2026-12-21').accuracy, null);
});

test('summary counts read and saved facts, only known ids when given', () => {
  let s = defaultState();
  for (const id of ['a', 'b', 'gone']) s = markFactRead(s, id, '2026-12-21');
  s = toggleFactSaved(s, 'b', '2026-12-21');
  s = toggleFactSaved(s, 'gone', '2026-12-21');
  assert.equal(summary(s, '2026-12-21').factsRead, 3);
  assert.equal(summary(s, '2026-12-21').factsSaved, 2);
  const known = summary(s, '2026-12-21', new Set(['b']));
  assert.equal(known.factsRead, 1);
  assert.equal(known.factsSaved, 1);
});

test('reading facts does not change the streak', () => {
  const s = markFactRead(defaultState(), 'a', '2026-12-21');
  assert.equal(currentStreak(s.activity, '2026-12-21'), 0);
  assert.equal(summary(s, '2026-12-21').streak, 0);
});

test('finishing an idea keeps the streak and schedules it for the quiz', () => {
  const s = finishIdea(defaultState(), 'b', { id: 'i1', sec: 90 }, ['i1'], '2026-12-23');
  assert.equal(currentStreak(s.activity, '2026-12-23'), 1);
  assert.equal(bestStreak(s.activity), 1);
  assert.equal(s.books.srs['b/i1'].due, '2026-12-24');
  assert.equal(s.books.progress.b.finished, '2026-12-23');
});

test('minutesOn adds up the day and rounds once', () => {
  let s = defaultState();
  for (const id of ['i1', 'i2', 'i3']) s = finishIdea(s, 'b', { id, sec: 80 }, ['i1', 'i2', 'i3', 'i4'], '2026-12-23');
  assert.equal(minutesOn(s, '2026-12-23'), 4);
  assert.equal(minutesOn(s, '2026-12-24'), 0);
});

test('summary counts books, ideas and minutes, only known ones when the list is given', () => {
  let s = finishIdea(defaultState(), 'b', { id: 'i1', sec: 90 }, ['i1'], '2026-12-23');
  s = finishIdea(s, 'gone', { id: 'i1', sec: 90 }, ['i1'], '2026-12-23');
  s = finishIdea(s, 'c', { id: 'old', sec: 60 }, ['old', 'i2'], '2026-12-23');
  s = finishIdea(s, 'c', { id: 'i2', sec: 60 }, ['i2', 'i3'], '2026-12-23');
  const pick = ({ booksFinished, ideasRead, minutesToday }) => ({ booksFinished, ideasRead, minutesToday });
  assert.deepEqual(pick(summary(s, '2026-12-23')), { booksFinished: 2, ideasRead: 4, minutesToday: 5 });
  const index = new Map([['b', { ideas: [{ id: 'i1' }] }], ['c', { ideas: [{ id: 'i2' }, { id: 'i3' }] }]]);
  assert.deepEqual(pick(summary(s, '2026-12-23', undefined, index)), { booksFinished: 1, ideasRead: 2, minutesToday: 5 });
});
