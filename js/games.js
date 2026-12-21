// Rules for Hangman and Word Relay. Pure functions.

export function newHangman(word) {
  return { answer: word.w, wordId: word.id, guessed: [], lives: 6 };
}

export function hangmanStatus(game) {
  if (game.lives <= 0) return 'lost';
  const letters = game.answer.toLowerCase().replace(/[^a-z]/g, '').split('');
  return letters.every((l) => game.guessed.includes(l)) ? 'won' : 'playing';
}

export function guessLetter(game, letter) {
  const l = String(letter).toLowerCase();
  if (!/^[a-z]$/.test(l) || game.guessed.includes(l) || hangmanStatus(game) !== 'playing') return game;
  const hit = game.answer.toLowerCase().includes(l);
  return { ...game, guessed: [...game.guessed, l], lives: hit ? game.lives : game.lives - 1 };
}

export function maskedWord(game) {
  return game.answer.split('').map((ch) => (game.guessed.includes(ch.toLowerCase()) ? ch : null));
}

export const RELAY = { start: 60, bonus: 2, penalty: 3 };

export function newRelay() {
  return { timeLeft: RELAY.start, score: 0 };
}

export function relayAnswer(run, correct) {
  return correct
    ? { timeLeft: run.timeLeft + RELAY.bonus, score: run.score + 1 }
    : { timeLeft: Math.max(0, run.timeLeft - RELAY.penalty), score: run.score };
}

export function relayOver(run) {
  return run.timeLeft <= 0;
}

// Picks a hangman answer: about half the time a word you've seen, otherwise a
// new one from your level, and never the answer you just played.
export function pickHangmanWord(seen, pool, avoidId, rand = Math.random) {
  const fits = (w) => Boolean(w) && /^[a-z]{4,12}$/.test(w.w);
  const fresh = (list) => list.filter((w) => fits(w) && w.id !== avoidId);
  const a = fresh(seen);
  const b = fresh(pool);
  const from = a.length && (!b.length || rand() < 0.5) ? a : b;
  if (from.length) return from[Math.floor(rand() * from.length)];
  return [...seen, ...pool].find(fits) || null;
}
