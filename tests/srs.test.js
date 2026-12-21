import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INTERVALS, enroll, review, dueIds, isLearned } from '../js/srs.js';

const today = '2026-12-21';

test('intervals double from 1 to 32 days', () => {
  assert.deepEqual(INTERVALS, { 1: 1, 2: 2, 3: 4, 4: 8, 5: 16, 6: 32 });
});

test('enroll adds a box-1 entry due tomorrow without mutating input', () => {
  const srs = {};
  const next = enroll(srs, 'a', today);
  assert.deepEqual(next.a, { box: 1, due: '2026-12-22', right: 0, wrong: 0 });
  assert.deepEqual(srs, {});
});

test('enrolling twice keeps the first entry', () => {
  const once = enroll({}, 'a', today);
  const twice = enroll(once, 'a', '2026-12-25');
  assert.deepEqual(twice.a, once.a);
});

test('correct answers on each due date climb from box 1 to box 6', () => {
  let srs = enroll({}, 'a', today);
  const days = [];
  for (let i = 0; i < 5; i++) {
    const day = srs.a.due;
    days.push(day);
    srs = review(srs, 'a', true, day);
  }
  assert.deepEqual(days, ['2026-12-22', '2026-12-24', '2026-12-28', '2027-01-05', '2027-01-21']);
  assert.equal(srs.a.box, 6);
  assert.equal(srs.a.right, 5);
  assert.equal(srs.a.due, '2027-02-22');
});

test('a correct answer when due moves box 1 to box 2, due two days later', () => {
  const srs = review(enroll({}, 'a', today), 'a', true, '2026-12-22');
  assert.equal(srs.a.box, 2);
  assert.equal(srs.a.due, '2026-12-24');
});

test('a correct answer before the word is due keeps its box and due date', () => {
  const start = { a: { box: 3, due: '2026-12-25', right: 2, wrong: 0 } };
  const srs = review(start, 'a', true, today);
  assert.deepEqual(srs.a, { box: 3, due: '2026-12-25', right: 3, wrong: 0 });
});

test('quizzing a word over and over on day one does not mark it learned', () => {
  let srs = enroll({}, 'a', today);
  for (let i = 0; i < 6; i++) srs = review(srs, 'a', true, today);
  assert.equal(srs.a.box, 1);
  assert.equal(isLearned(srs.a), false);
});

test('a wrong answer resets to box 1 due tomorrow', () => {
  const start = { a: { box: 4, due: today, right: 3, wrong: 0 } };
  const srs = review(start, 'a', false, today);
  assert.deepEqual(srs.a, { box: 1, due: '2026-12-22', right: 3, wrong: 1 });
  assert.equal(start.a.box, 4);
});

test('reviewing an unknown word enrolls it first', () => {
  const srs = review({}, 'new', true, today);
  assert.deepEqual(srs.new, { box: 1, due: '2026-12-22', right: 1, wrong: 0 });
});

test('dueIds lists due words oldest first, ties by id', () => {
  const srs = {
    b: { box: 1, due: '2026-12-20', right: 0, wrong: 0 },
    a: { box: 1, due: '2026-12-20', right: 0, wrong: 0 },
    c: { box: 2, due: '2026-12-19', right: 0, wrong: 0 },
    d: { box: 2, due: '2026-12-21', right: 0, wrong: 0 },
    e: { box: 2, due: '2026-12-22', right: 0, wrong: 0 },
  };
  assert.deepEqual(dueIds(srs, today), ['c', 'a', 'b', 'd']);
});

test('isLearned from box 5', () => {
  assert.equal(isLearned({ box: 5 }), true);
  assert.equal(isLearned({ box: 6 }), true);
  assert.equal(isLearned({ box: 4 }), false);
  assert.equal(isLearned(undefined), false);
});
