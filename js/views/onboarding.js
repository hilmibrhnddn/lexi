// First launch: welcome → level test (or pick a level) → topics → Today.
// With ?retake=1 (from Settings): level test → level → back to Settings, topics kept.
import { h } from '../ui.js';
import { LEVELS, TOPICS } from '../constants.js';
import { buildLevelTest, scoreLevelTest } from '../quiz.js';
import { mulberry32 } from '../daily.js';
import { updateSettings } from '../store.js';

const LEVEL_NOTES = {
  1: 'Useful words a confident reader knows.',
  2: 'Richer words from books, news and essays.',
  3: 'Rare, literary and precise words.',
};

export function render(app, { query }) {
  const retake = query.get('retake') === '1';
  const root = h('section', { class: 'view onboarding' });
  let test = null;
  let results = [];
  let level = retake ? app.state.level : 1;
  let topics = retake ? app.state.topics.slice() : [];

  const show = (...nodes) => { root.replaceChildren(...nodes); window.scrollTo(0, 0); };

  function welcome() {
    show(
      h('div', { class: 'hero' },
        h('p', { class: 'eyebrow' }, retake ? 'Level test' : 'Welcome'),
        h('h1', {}, retake ? 'Find your level again' : 'A new word, every day.'),
        h('p', {}, retake
          ? '18 quick questions. Pick the meaning you think is right, or "I don\'t know".'
          : 'Lexi picks a word for you each day, helps you remember it, and keeps score of your streak. First, 18 quick questions to find your level.')),
      h('button', { class: 'btn btn-primary btn-block', onClick: startTest }, 'Start'),
      retake ? h('a', { class: 'btn btn-ghost btn-block', href: '#/settings' }, 'Cancel')
        : h('button', { class: 'btn btn-ghost btn-block', onClick: () => pickLevel(null) }, "Skip, I'll choose my level"),
    );
  }

  function startTest() {
    test = buildLevelTest(app.words, mulberry32(Date.now() >>> 0));
    results = [];
    question(0);
  }

  function question(i) {
    if (i >= test.length) {
      level = scoreLevelTest(results);
      return pickLevel(level);
    }
    const { level: qLevel, question: q } = test[i];
    const answer = (id) => {
      results.push({ level: qLevel, correct: id === q.answerId });
      question(i + 1);
    };
    show(
      h('div', { class: 'progress-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': test.length, 'aria-valuenow': i },
        h('span', { style: { width: `${(i / test.length) * 100}%` } })),
      h('div', { class: 'question stack', 'data-index': i, 'data-level': qLevel },
        h('p', { class: 'eyebrow' }, `Question ${i + 1} of ${test.length}`),
        h('p', { class: 'muted' }, 'What does this word mean?'),
        h('h2', { class: 'prompt' }, q.prompt),
        h('div', { class: 'options' }, q.options.map((o) => h('button', {
          class: 'option' + (o.id === '?' ? ' idk' : ''),
          'data-answer': app.testMode && o.id === q.answerId ? 'true' : null,
          onClick: () => answer(o.id),
        }, o.label)))),
    );
  }

  function pickLevel(suggested) {
    const buttons = LEVELS.map((l) => h('button', {
      class: 'list-item', 'aria-pressed': String(l.id === level),
      onClick: () => { level = l.id; pickLevel(suggested); },
    },
    h('span', { class: 'grow' },
      h('span', { class: 'title' }, l.label + (l.id === suggested ? ' · suggested' : '')),
      h('span', { class: 'sub', style: { display: 'block' } }, LEVEL_NOTES[l.id])),
    h('span', { class: 'icon', icon: l.id === level ? 'check' : null })));
    const chosen = LEVELS.find((l) => l.id === level).label;
    show(
      h('div', { class: 'hero result' },
        h('p', { class: 'eyebrow' }, suggested ? 'Your level' : 'Choose your level'),
        h('h1', {}, suggested ? LEVELS.find((l) => l.id === suggested).label : chosen),
        h('p', {}, suggested
          ? 'You can pick a different level below, and change it any time in Settings.'
          : 'You can change this any time in Settings.')),
      h('div', { class: 'list' }, buttons),
      h('button', { class: 'btn btn-primary btn-block', onClick: retake ? finish : chooseTopics }, 'Use this level'),
    );
  }

  function chooseTopics() {
    const all = topics.length === 0;
    const toggle = (id) => {
      topics = topics.includes(id) ? topics.filter((t) => t !== id) : [...topics, id];
      if (topics.length === TOPICS.length) topics = [];
      chooseTopics();
    };
    show(
      h('div', { class: 'hero' },
        h('p', { class: 'eyebrow' }, 'Topics'),
        h('h1', {}, 'What do you like reading about?'),
        h('p', {}, 'Daily words lean towards these topics. Words that fit any topic still appear.')),
      h('div', { class: 'wrap' },
        h('button', { class: 'chip', 'aria-pressed': String(all), onClick: () => { topics = []; chooseTopics(); } }, 'All topics'),
        TOPICS.map((t) => h('button', { class: 'chip', 'aria-pressed': String(topics.includes(t.id)), onClick: () => toggle(t.id) }, t.label))),
      h('button', { class: 'btn btn-primary btn-block', onClick: finish }, 'Finish'),
    );
  }

  function finish() {
    const patch = retake ? { level } : { level, topics, onboarded: true };
    app.setState(updateSettings(app.state, patch), { render: false });
    app.go(retake ? '#/settings' : '#/today');
  }

  welcome();
  return root;
}
