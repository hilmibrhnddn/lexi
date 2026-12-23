// Two valid authored books made from filler text, for unit and browser tests.
import { buildBooks, speechScript } from '../../tools/build_books.mjs';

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
  ideas[2].tool = {
    kind: 'sorter', id: 'sort', title: 'Work or rest?',
    groups: [{ id: 'work', label: 'Work' }, { id: 'rest', label: 'Rest' }],
    cards: [
      { text: 'Answering email in bed', group: 'work', why: 'Your body is lying down but your head is at your desk.' },
      { text: 'A slow walk without a phone', group: 'rest', why: 'Nothing is asked of you on the way.' },
      { text: 'Planning the trip', group: 'work', why: 'Deciding things takes effort, even pleasant things.' },
      { text: 'Sitting in the garden', group: 'rest', why: 'There is nothing to finish.' },
      { text: 'Reading a report at lunch', group: 'work', why: 'Lunch is only the place, and the job goes on.' },
    ],
  };
  ideas[3].tool = {
    kind: 'reply', id: 'reply', title: 'What would you ask?',
    scenes: [
      { scene: 'A friend says the new job is hard.', options: [
        { text: 'What part of it is hardest?', good: true, why: 'It lets your friend choose what to talk about.' },
        { text: 'Why did you take it, then?', good: false, why: 'It sounds like blame, so the talk ends there.' },
        { text: 'Mine is worse.', good: false, why: 'Now the talk is about you.' },
      ] },
      { scene: 'Your neighbor looks tired.', options: [
        { text: 'You look awful.', good: false, why: 'It is a verdict, and it asks nothing.' },
        { text: 'How did you sleep?', good: true, why: 'It is easy to answer in one word or in ten.' },
      ] },
    ],
  };
  ideas[4].tool = {
    kind: 'timer', id: 'block', title: 'One small block',
    steps: [{ label: 'Work', minutes: 20, hint: 'One task, no phone.' }, { label: 'Rest', minutes: 5, hint: 'Stand up and look out of the window.' }],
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

/** Silent recordings of the fixture books: { audio } for built(), and { files } by path for a test site. */
export function recorded({ list = authored(), seconds = 2.5 } = {}) {
  const audio = {};
  const files = {};
  for (const b of list) {
    const { ver } = speechScript(b);
    const file = `audio/${b.id}-${ver}.wav`;
    const sec = b.ideas.length * seconds;
    const ideas = Object.fromEntries(b.ideas.map((idea, k) => {
      const n = idea.text.flat().length;
      return [idea.id, { start: k * seconds, at: Array.from({ length: n }, (_, i) => Number((k * seconds + 0.2 + (i * (seconds - 0.3)) / n).toFixed(3))) }];
    }));
    files[file] = silence(sec);
    audio[b.id] = { file, ver, sec, bytes: files[file].length, ideas };
  }
  return { audio, files };
}

function silence(sec, rate = 8000) {
  const n = Math.round(sec * rate);
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + n, 4); head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate, 28); head.writeUInt16LE(1, 32); head.writeUInt16LE(8, 34);
  head.write('data', 36); head.writeUInt32LE(n, 40);
  return Buffer.concat([head, Buffer.alloc(n, 0x80)]);
}
