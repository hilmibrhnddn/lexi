import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newHangman, guessLetter, hangmanStatus, maskedWord, RELAY, newRelay, relayAnswer, relayOver,
} from '../js/games.js';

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
