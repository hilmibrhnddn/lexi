import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isoDate, addDays, dayNumber, fnv1a, mulberry32, shuffled,
  wordPool, dailyWord, recentDailyWords, pickExtraWord,
} from '../js/daily.js';
import { TOPICS, LEVELS, ACCENTS } from '../js/constants.js';

const TOPIC_IDS = TOPICS.map((t) => t.id);

function fixture(count) {
  const words = [];
  for (let i = 0; i < count; i++) {
    const id = 'w' + String(i).padStart(4, '0');
    words.push({
      id, w: id, pos: 'noun', ipa: { us: 'x' },
      senses: [{ def: 'def ' + id, ex: [] }], syn: [], origin: null,
      level: (i % 3) + 1,
      topics: i % 10 === 0 ? [] : [TOPIC_IDS[i % TOPIC_IDS.length]],
    });
  }
  return words;
}

const small = fixture(300);
const big = fixture(2100);

test('constants define levels, topics and accents', () => {
  assert.deepEqual(LEVELS.map((l) => l.id), [1, 2, 3]);
  assert.deepEqual(TOPIC_IDS, ['feelings', 'mind', 'talk', 'society', 'nature', 'action', 'everyday']);
  assert.equal(ACCENTS.find((a) => a.id === 'rose').hex, '#e11d48');
  assert.equal(ACCENTS.length, 5);
});

test('isoDate formats the local calendar date', () => {
  assert.equal(isoDate(new Date(2026, 0, 5)), '2026-01-05');
  assert.equal(isoDate(new Date(2026, 11, 21, 23, 59)), '2026-12-21');
});

test('addDays crosses month, year and leap-day boundaries', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2024-03-01', -1), '2024-02-29');
  assert.equal(addDays('2026-12-21', 14), '2027-01-04');
});

test('dayNumber counts calendar days since 1970-01-01', () => {
  assert.equal(dayNumber('1970-01-02'), 1);
  assert.equal(dayNumber('1970-01-01'), 0);
});

test('dayNumber increases by exactly one per calendar day all year (DST safe)', () => {
  let d = '2026-01-01';
  while (d !== '2027-01-01') {
    const next = addDays(d, 1);
    assert.equal(dayNumber(next) - dayNumber(d), 1, `between ${d} and ${next}`);
    const [y, m, day] = d.split('-').map(Number);
    assert.equal(dayNumber(new Date(y, m - 1, day, 23, 59)), dayNumber(new Date(y, m - 1, day, 0, 1)));
    assert.equal(dayNumber(new Date(y, m - 1, day, 12)), dayNumber(d));
    d = next;
  }
});

test('fnv1a is stable, unsigned 32-bit and discriminating', () => {
  const a = fnv1a('lexi|1');
  assert.equal(a, fnv1a('lexi|1'));
  assert.ok(Number.isInteger(a) && a >= 0 && a < 2 ** 32);
  assert.notEqual(fnv1a('a'), fnv1a('b'));
});

test('mulberry32 yields repeatable floats in [0,1)', () => {
  const r1 = mulberry32(7); const r2 = mulberry32(7);
  for (let i = 0; i < 100; i++) {
    const v = r1();
    assert.equal(v, r2());
    assert.ok(v >= 0 && v < 1);
  }
});

test('shuffled returns a stable permutation without mutating input', () => {
  const arr = Array.from({ length: 50 }, (_, i) => i);
  const copy = arr.slice();
  const s = shuffled(arr, 42);
  assert.deepEqual(arr, copy);
  assert.deepEqual(s.slice().sort((a, b) => a - b), arr);
  assert.deepEqual(shuffled(arr, 42), s);
  assert.notDeepEqual(shuffled(arr, 43), s);
});

test('wordPool keeps only the level, in id order, when no topics are chosen', () => {
  const pool = wordPool(small, 1, []);
  assert.equal(pool.length, 100);
  assert.ok(pool.every((w) => w.level === 1));
  assert.deepEqual(pool.map((w) => w.id), pool.map((w) => w.id).slice().sort());
});

test('wordPool uses only chosen-topic words when there are at least 60', () => {
  const pool = wordPool(big, 1, ['mind', 'talk']);
  const onTopic = big.filter((w) => w.level === 1 && ['mind', 'talk'].includes(w.topics[0]));
  assert.ok(onTopic.length >= 60);
  assert.deepEqual(pool.map((w) => w.id), onTopic.map((w) => w.id));
});

test('wordPool tops a small topic up to 60 words, the same ones every time', () => {
  const pool = wordPool(small, 1, ['mind']);
  const onTopic = small.filter((w) => w.level === 1 && w.topics[0] === 'mind');
  assert.ok(onTopic.length > 0 && onTopic.length < 60);
  assert.equal(pool.length, 60);
  assert.ok(pool.every((w) => w.level === 1));
  assert.deepEqual(pool.slice(0, onTopic.length).map((w) => w.id), onTopic.map((w) => w.id));
  assert.equal(new Set(pool.map((w) => w.id)).size, 60);
  assert.deepEqual(wordPool(small, 1, ['mind']).map((w) => w.id), pool.map((w) => w.id));
  assert.deepEqual(wordPool(small, 1, ['talk', 'mind']).map((w) => w.id), wordPool(small, 1, ['mind', 'talk']).map((w) => w.id));
});

test('wordPool treats all seven topics like no filter', () => {
  assert.equal(wordPool(big, 2, TOPIC_IDS).length, wordPool(big, 2, []).length);
});

test('dailyWord is the same all day and accepts Date or ISO string', () => {
  const a = dailyWord(small, 1, [], '2026-12-21');
  const b = dailyWord(small, 1, [], new Date(2026, 11, 21, 22, 0));
  const c = dailyWord(small, 1, [], new Date(2026, 11, 21, 0, 0, 1));
  assert.equal(a.id, b.id);
  assert.equal(a.id, c.id);
  assert.equal(a.level, 1);
});

test('dailyWord gives distinct words on 100 consecutive days', () => {
  const ids = new Set();
  let d = '2026-12-21';
  for (let i = 0; i < 100; i++) { ids.add(dailyWord(small, 1, [], d).id); d = addDays(d, 1); }
  assert.equal(ids.size, 100);
});

test('recentDailyWords lists today first then previous days', () => {
  const recent = recentDailyWords(small, 1, [], '2026-12-21', 4);
  assert.deepEqual(recent.map((r) => r.date), ['2026-12-21', '2026-12-20', '2026-12-19', '2026-12-18']);
  assert.equal(recent[0].word.id, dailyWord(small, 1, [], '2026-12-21').id);
  assert.equal(recent[2].word.id, dailyWord(small, 1, [], '2026-12-19').id);
});

test('pickExtraWord prefers unseen pool words', () => {
  const pool = wordPool(small, 2, []);
  const seen = new Set(pool.slice(1).map((w) => w.id));
  const rng = mulberry32(1);
  assert.equal(pickExtraWord(small, 2, [], seen, rng).id, pool[0].id);
});

test('pickExtraWord falls back to any pool word when all are seen', () => {
  const pool = wordPool(small, 2, []);
  const seen = new Set(pool.map((w) => w.id));
  const w = pickExtraWord(small, 2, [], seen, mulberry32(3));
  assert.ok(pool.some((p) => p.id === w.id));
});
