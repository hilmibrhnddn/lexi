// Two valid authored books made from filler text, for unit and browser tests.
import { buildBooks } from '../../tools/build_books.mjs';

const TITLES = ['Start small', 'Keep a record', 'Rest on purpose', 'Ask better questions', 'Finish one thing', 'Look back often'];
const slug = (s) => s.toLowerCase().replace(/ /g, '-');

function idea(bookNo, title, n) {
  const text = Array.from({ length: 4 }, (_, p) => Array.from({ length: 4 }, (_, s) => (p === 0 && s === 0
    ? `An aberrant week tells you little about a steady routine in part ${n} of book ${bookNo}.`
    : `Line ${p * 4 + s + 1} of "${title}" says that a patient person repeats small things without much fuss.`)));
  const question = (kind, answer) => ({
    q: `What does "${title}" say in the ${kind} question?`,
    options: ['Repeat small things', 'Wait for luck', 'Do it all at once', 'Give up early'].map((o) => `${o} (${kind} ${n})`),
    answer,
    why: `The page on ${title} says that small things repeated beat one big push.`,
  });
  return {
    id: slug(title), title, text,
    words: [{ t: 'aberrant', lexi: 'aberrant' }, { t: 'routine', d: 'the things you do in the same order each day' }],
    ask: question('reader', 0), quiz: question('quiz', 2),
  };
}

function book(no, id, shelf, title) {
  const ideas = TITLES.map((t, i) => idea(no, t, i + 1));
  ideas[0].tool = {
    kind: 'slider', id: 'gains', title: 'Watch small gains grow', label: 'Get 1% better every day for',
    min: 0, max: 365, step: 5, start: 180, unit: 'days', formula: 'compound', rate: 0.01, result: 'You end up about {x} times better.',
  };
  ideas[1].tool = {
    kind: 'fillin', id: 'stack', title: 'Write your own', sentence: 'After I {a}, I will {b}.',
    fields: [{ id: 'a', label: 'Something you already do', placeholder: 'pour my coffee' }, { id: 'b', label: 'Your new habit', placeholder: 'read one page' }],
  };
  return {
    id, shelf, title, author: `Author ${no}`, year: 2000 + no,
    promise: `Small steps, taken often, change more than one big effort ever will (${no}).`,
    link: { label: 'example.com', url: `https://example.com/${id}` },
    worth: 'Some readers say the book repeats itself, and a few of the studies it leans on were small. The main advice is still easy to try, costs nothing, and does no harm if it turns out not to suit you.',
    ideas,
    plan: ['Choose one small thing to repeat this week.', 'Write down each day that you do it.', 'Look at your record on Sunday and adjust.'],
    quotes: [{ text: 'repeats small things without much fuss', source: `https://example.com/${id}` }],
    sources: ['a', 'b', 'c'].map((x) => ({ url: `https://example.com/${id}/${x}`, for: `Idea ${x}` })),
    checked: true,
  };
}

export const authored = () => [book(1, 'fixture-one', 'habits', 'The First Fixture'), book(2, 'fixture-two', 'money', 'The Second Fixture')];

export const LEXI_IDS = new Set(['aberrant']);

/** What the app would load: { index, books }. */
export const built = ({ list = authored(), order = list.map((b) => b.id), audio = {}, say = {} } = {}) =>
  buildBooks(list, { order, audio, say, lexiIds: LEXI_IDS });
