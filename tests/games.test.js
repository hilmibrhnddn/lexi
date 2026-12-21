import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newHangman, guessLetter, hangmanStatus, maskedWord, RELAY, newRelay, relayAnswer, relayOver, pickHangmanWord,
} from '../js/games.js';
import { mulberry32 } from '../js/daily.js';

const apple = { id: 'apple', w: 'apple' };

test('new hangman game has 6 lives and no guesses', () => {
  assert.deepEqual(newHangman(apple), { answer: 'apple', wordId: 'apple', guessed: [], lives: 6 });
});

test('guessing every letter wins with all lives', () => {
  let g = newHangman(apple);
  for (const l of 'aple') g = guessLetter(g, l);
  assert.equal(hangmanStatus(g), 'won');
  assert.equal(g.lives, 6);
});

test('six distinct misses lose', () => {
  let g = newHangman(apple);
  for (const l of 'bcdfgh') g = guessLetter(g, l);
  assert.equal(g.lives, 0);
  assert.equal(hangmanStatus(g), 'lost');
});

test('repeats and non-letters change nothing; uppercase counts as lowercase', () => {
  let g = guessLetter(newHangman(apple), 'b');
  assert.deepEqual(guessLetter(g, 'b'), g);
  assert.deepEqual(guessLetter(g, '1'), g);
  assert.deepEqual(guessLetter(g, 'ab'), g);
  g = guessLetter(g, 'A');
  assert.ok(g.guessed.includes('a'));
  assert.equal(hangmanStatus(g), 'playing');
});

test('guesses after the game ends are ignored', () => {
  let g = newHangman(apple);
  for (const l of 'bcdfgh') g = guessLetter(g, l);
  assert.deepEqual(guessLetter(g, 'a'), g);
});

test('masked word shows only guessed letters', () => {
  const g = guessLetter(guessLetter(newHangman(apple), 'p'), 'z');
  assert.deepEqual(maskedWord(g), [null, 'p', 'p', null, null]);
});

test('relay timing', () => {
  assert.deepEqual(RELAY, { start: 60, bonus: 2, penalty: 3 });
  let r = newRelay();
  assert.deepEqual(r, { timeLeft: 60, score: 0 });
  r = relayAnswer(r, true);
  assert.deepEqual(r, { timeLeft: 62, score: 1 });
  r = relayAnswer({ timeLeft: 2, score: 1 }, false);
  assert.deepEqual(r, { timeLeft: 0, score: 1 });
  assert.equal(relayOver(r), true);
  assert.equal(relayOver({ timeLeft: 1, score: 0 }), false);
});

test('pickHangmanWord mixes seen and new words and never repeats the last answer', () => {
  const mk = (w) => ({ id: w, w });
  const seen = [mk('tacit')];
  const pool = ['candid', 'serene', 'brisk', 'vivid', 'ample', 'x', 'two words'].map(mk);
  const rand = mulberry32(7);
  let last = null;
  const picked = new Set();
  for (let i = 0; i < 60; i++) {
    const w = pickHangmanWord(seen, pool, last && last.id, rand);
    assert.ok(w, 'a word is picked');
    assert.notEqual(w.id, last && last.id, 'no repeat of the previous answer');
    assert.match(w.w, /^[a-z]{4,12}$/);
    picked.add(w.id);
    last = w;
  }
  assert.ok(picked.has('tacit'), 'seen words still come up');
  assert.ok(picked.size >= 4, `variety: ${[...picked]}`);
});

test('pickHangmanWord falls back to the only word there is', () => {
  const only = [{ id: 'tacit', w: 'tacit' }];
  assert.equal(pickHangmanWord(only, [], 'tacit', () => 0.3).id, 'tacit');
  assert.equal(pickHangmanWord([], [], null, () => 0.3), null);
});
