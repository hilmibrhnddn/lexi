// Trivia questions built from the facts' own two questions each.
import { shuffleWith } from './quiz.js';

/** Up to n questions, each from a different fact; rng picks the facts, one of their questions, and the option order. */
export function buildTrivia(facts, rng, n = 10) {
  return shuffleWith(facts, rng).slice(0, n).map((fact) => {
    const src = fact.questions[Math.floor(rng() * fact.questions.length)];
    const options = shuffleWith(src.options.map((label, i) => ({ id: String(i), label })), rng);
    return { type: 'trivia', factId: fact.id, prompt: src.q, options, answerId: String(src.answer) };
  });
}
