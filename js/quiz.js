// Question builders for the daily quiz, games and the level test.
import { dailyWord, wordPool } from './daily.js';
import { dueIds, isLearned } from './srs.js';

const SUFFIXES = '(?:s|es|d|ed|ing|ly|er|ers|est|ness)?';
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The word plus its regular inflections (same rule as tools/build_words.py).
export function wordRegex(w) {
  const stems = new Set([w, w + w[w.length - 1]]);
  if (w.endsWith('e')) stems.add(w.slice(0, -1));
  if (w.endsWith('y')) stems.add(w.slice(0, -1) + 'i');
  const alt = [...stems].sort((a, b) => b.length - a.length).map(escape).join('|');
  return new RegExp(`\\b(?:${alt})${SUFFIXES}\\b`, 'i');
}

export function gapSentence(word) {
  const re = wordRegex(word.w);
  const ex = (word.use || []).find((e) => re.test(e)) || word.senses[0].ex.find((e) => re.test(e));
  return ex ? ex.replace(re, '_____') : null;
}

export function shuffleWith(items, rng) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function makeQuestion(type, word, words, rng) {
  let prompt;
  if (type === 'gap') {
    prompt = gapSentence(word);
    if (!prompt) return null;
  } else {
    prompt = type === 'meaning' ? word.w : word.senses[0].def;
  }
  const label = (w) => (type === 'meaning' ? w.senses[0].def : w.w);
  const fair = (w) => w.id !== word.id
    && w.senses[0].def !== word.senses[0].def
    && !word.syn.includes(w.w)
    && !w.syn.includes(word.w);
  let pool = words.filter((w) => w.level === word.level && w.pos === word.pos && fair(w));
  if (pool.length < 3) pool = words.filter((w) => w.level === word.level && fair(w));
  if (pool.length < 3) pool = words.filter(fair);
  const labels = new Set([label(word)]);
  const picked = [];
  for (const w of shuffleWith(pool, rng)) {
    if (picked.length === 3) break;
    if (labels.has(label(w))) continue;
    labels.add(label(w));
    picked.push(w);
  }
  const options = shuffleWith([word, ...picked], rng).map((w) => ({ id: w.id, label: label(w) }));
  return { type, wordId: word.id, prompt, options, answerId: word.id };
}

const TYPES = ['meaning', 'word', 'gap'];

export function buildDailyQuiz(words, state, today, rng, n = 5) {
  const byId = new Map(words.map((w) => [w.id, w]));
  const ids = [];
  const add = (id) => { if (byId.has(id) && !ids.includes(id)) ids.push(id); };
  dueIds(state.srs, today).forEach(add);
  state.history.filter((h) => !isLearned(state.srs[h.id])).forEach((h) => add(h.id));
  add(dailyWord(words, state.level, state.topics, today).id);
  if (ids.length < n) shuffleWith(wordPool(words, state.level, state.topics), rng).forEach((w) => add(w.id));
  return ids.slice(0, n).map((id, i) => {
    const word = byId.get(id);
    return makeQuestion(TYPES[i % 3], word, words, rng) || makeQuestion('meaning', word, words, rng);
  });
}

export function buildLevelTest(words, rng) {
  const items = [];
  for (const level of [1, 2, 3]) {
    const picks = shuffleWith(words.filter((w) => w.level === level), rng).slice(0, 6);
    for (const w of picks) {
      const question = makeQuestion('meaning', w, words, rng);
      question.options.push({ id: '?', label: "I don't know" });
      items.push({ level, question });
    }
  }
  return items;
}

export function scoreLevelTest(results) {
  let level = 1;
  for (const l of [1, 2, 3]) {
    const correct = results.filter((r) => r.level === l && r.correct).length;
    if (correct < 4) break;
    level = l;
  }
  return level;
}
