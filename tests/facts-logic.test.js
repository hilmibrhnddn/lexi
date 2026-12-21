import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, dailyFact } from '../js/daily.js';
import { SUBJECTS } from '../js/constants.js';
import { factFeed } from '../js/facts.js';

const facts = SUBJECTS.flatMap((s) => Array.from({ length: 10 }, (_, i) => ({
  id: `${s.id}-f${String(i + 1).padStart(2, '0')}`, subject: s.id, title: `Fact ${i + 1}`,
})));

test('dailyFact is stable all day, changes by day, and ignores input order', () => {
  assert.equal(dailyFact(facts, '2026-12-21').id, dailyFact([...facts].reverse(), new Date(2026, 11, 21, 23, 59)).id);
  const ids = new Set(Array.from({ length: 30 }, (_, i) => dailyFact(facts, addDays('2026-12-21', i)).id));
  assert.ok(ids.size >= 25);
  assert.equal(dailyFact([], '2026-12-21'), null);
});
test('factFeed: subject filter, excludes the daily fact, unread before read, same order all day', () => {
  const read = { 'history-f01': '2026-12-20', 'history-f02': '2026-12-20' };
  const feed = factFeed(facts, { subject: 'history', read, date: '2026-12-21', excludeId: 'history-f03' });
  assert.equal(feed.length, 9);
  assert.ok(feed.every((f) => f.subject === 'history' && f.id !== 'history-f03'));
  assert.deepEqual(feed.slice(-2).map((f) => f.id).sort(), ['history-f01', 'history-f02']);
  assert.deepEqual(feed.map((f) => f.id), factFeed(facts, { subject: 'history', read, date: '2026-12-21', excludeId: 'history-f03' }).map((f) => f.id));
  assert.notDeepEqual(feed.map((f) => f.id), factFeed(facts, { subject: 'history', read, date: '2026-12-22', excludeId: 'history-f03' }).map((f) => f.id));
});
test('factFeed saved: newest saved first, unknown ids skipped', () => {
  const saved = { 'arts-f01': '2026-12-19', 'arts-f02': '2026-12-21', 'gone-f99': '2026-12-21' };
  assert.deepEqual(factFeed(facts, { subject: 'saved', saved, date: '2026-12-21' }).map((f) => f.id), ['arts-f02', 'arts-f01']);
});
test('SUBJECTS lists the seven subjects in order', () => {
  assert.deepEqual(SUBJECTS.map((s) => s.id), ['history', 'philosophy', 'science', 'psychology', 'economics', 'arts', 'geography']);
});
