import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  wordRegex, gapSentence, makeQuestion, buildDailyQuiz, buildLevelTest, scoreLevelTest,
} from '../js/quiz.js';
import { mulberry32, dailyWord } from '../js/daily.js';
import { defaultState } from '../js/store.js';

const POS = ['adjective', 'verb', 'noun'];
const words = Array.from({ length: 300 }, (_, i) => {
  const id = 'word' + String(i).padStart(3, '0');
  return {
    id, w: id, pos: POS[i % 3], ipa: { us: 'x' },
    senses: [{ def: 'meaning of ' + id, ex: i % 4 === 0 ? [] : [`I saw the ${id} today`] }],
    syn: [], origin: null, level: (i % 3) + 1, topics: [],
  };
});
const byId = new Map(words.map((w) => [w.id, w]));
const rng = () => mulberry32(99);

test('wordRegex matches inflections but not longer words', () => {
  assert.match('She was Candidly honest', wordRegex('candid'));
  assert.match('they related it', wordRegex('relate'));
  assert.match('she tidied up', wordRegex('tidy'));
  assert.doesNotMatch('the candidate spoke', wordRegex('candid'));
});

test('gapSentence blanks the word and its suffix', () => {
  assert.equal(gapSentence({ w: 'candid', senses: [{ ex: ['She was Candidly honest'] }] }), 'She was _____ honest');
  assert.equal(gapSentence({ w: 'candid', senses: [{ ex: [] }] }), null);
  assert.equal(gapSentence({ w: 'candid', senses: [{ ex: ['a candidate'] }] }), null);
});

test('gapSentence prefers the How to use it sentences', () => {
  const word = { w: 'candid', use: ['Ana gave a candid answer about the plan.', 'He was candid with us.'], senses: [{ ex: ['a candid remark'] }] };
  assert.equal(gapSentence(word), 'Ana gave a _____ answer about the plan.');
  assert.equal(gapSentence({ ...word, use: undefined }), 'a _____ remark');
});

for (const type of ['meaning', 'word', 'gap']) {
  test(`${type} question has 4 unique options including the answer, distractors at the same level`, () => {
    const target = byId.get('word001');
    const q = makeQuestion(type, target, words, rng());
    assert.equal(q.type, type);
    assert.equal(q.wordId, 'word001');
    assert.equal(q.answerId, 'word001');
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options.map((o) => o.label)).size, 4);
    assert.ok(q.options.some((o) => o.id === 'word001'));
    for (const o of q.options) assert.equal(byId.get(o.id).level, target.level);
    for (const o of q.options) assert.equal(byId.get(o.id).pos, target.pos);
  });
}

test('question prompts and labels match their type', () => {
  const t = byId.get('word005');
  const meaning = makeQuestion('meaning', t, words, rng());
  assert.equal(meaning.prompt, 'word005');
  assert.ok(meaning.options.every((o) => o.label.startsWith('meaning of ')));
  const word = makeQuestion('word', t, words, rng());
  assert.equal(word.prompt, 'meaning of word005');
  assert.ok(word.options.every((o) => o.label.startsWith('word')));
  const gap = makeQuestion('gap', t, words, rng());
  assert.equal(gap.prompt, 'I saw the _____ today');
});

test('gap question is null without a usable example', () => {
  assert.equal(makeQuestion('gap', byId.get('word000'), words, rng()), null);
});

test('distractors never share the definition or a synonym of the answer', () => {
  const twins = words.map((w) => ({ ...w }));
  const a = twins.find((w) => w.id === 'word001');
  const b = twins.find((w) => w.id === 'word004');
  b.senses = [{ def: a.senses[0].def, ex: b.senses[0].ex }];
  const c = twins.find((w) => w.id === 'word007');
  a.syn = ['word007'];
  for (let seed = 0; seed < 30; seed++) {
    const q = makeQuestion('word', a, twins, mulberry32(seed));
    assert.ok(!q.options.some((o) => o.id === b.id || o.id === c.id));
  }
});

test('daily quiz puts due words first and never repeats a word', () => {
  const state = {
    ...defaultState(),
    srs: {
      word010: { box: 2, due: '2026-12-20', right: 1, wrong: 0 },
      word013: { box: 1, due: '2026-12-21', right: 0, wrong: 0 },
      word016: { box: 3, due: '2026-12-30', right: 2, wrong: 0 },
    },
    history: [{ id: 'word016', date: '2026-12-20', kind: 'daily' }],
  };
  const quiz = buildDailyQuiz(words, state, '2026-12-21', rng());
  assert.equal(quiz.length, 5);
  assert.deepEqual(quiz.slice(0, 3).map((q) => q.wordId), ['word010', 'word013', 'word016']);
  assert.equal(new Set(quiz.map((q) => q.wordId)).size, 5);
});

test('daily quiz rotates types and never builds a gap question without an example', () => {
  for (let seed = 0; seed < 20; seed++) {
    const quiz = buildDailyQuiz(words, defaultState(), '2026-12-21', mulberry32(seed));
    assert.equal(quiz.length, 5);
    assert.equal(quiz[0].type, 'meaning');
    assert.equal(quiz[1].type, 'word');
    for (const q of quiz) {
      if (q.type === 'gap') assert.ok(byId.get(q.wordId).senses[0].ex.length > 0);
    }
  }
});

test('fresh daily quiz starts with today\'s word', () => {
  const quiz = buildDailyQuiz(words, defaultState(), '2026-12-21', rng());
  assert.equal(quiz[0].wordId, dailyWord(words, 1, [], '2026-12-21').id);
});

test('level test has 18 questions, 6 per level, with an I-don\'t-know option', () => {
  const t = buildLevelTest(words, rng());
  assert.equal(t.length, 18);
  for (const level of [1, 2, 3]) assert.equal(t.filter((x) => x.level === level).length, 6);
  for (const { level, question } of t) {
    assert.equal(byId.get(question.wordId).level, level);
    assert.equal(question.options.length, 5);
    assert.deepEqual(question.options[4], { id: '?', label: "I don't know" });
  }
});

const results = (a, b, c) => [1, 2, 3].flatMap((level, i) =>
  Array.from({ length: 6 }, (_, k) => ({ level, correct: k < [a, b, c][i] })));

test('level test scoring', () => {
  assert.equal(scoreLevelTest(results(6, 5, 2)), 2);
  assert.equal(scoreLevelTest(results(3, 6, 6)), 1);
  assert.equal(scoreLevelTest(results(4, 4, 4)), 3);
  assert.equal(scoreLevelTest(results(0, 0, 0)), 1);
  assert.equal(scoreLevelTest(results(5, 3, 6)), 1);
});
