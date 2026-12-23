// Book quiz: up to five questions on ideas already read. Missed ideas come back tomorrow.
import { h, viewHeader } from '../ui.js';
import { bookQuestion, quizIdeas } from '../books.js';
import { recordBookAnswer } from '../store.js';
import { choiceQuestion } from './choice.js';
import { booksFailed, lookHref, retry } from './books.js';

// Ideas to ask about, once their books are loaded. A book that won't load is left out.
async function pickQuestions(app) {
  let list = app.books;
  for (;;) {
    const picks = quizIdeas(list, app.state.books, app.today);
    const ids = [...new Set(picks.map((p) => p.bookId))];
    const loads = await Promise.allSettled(ids.map((id) => app.loadBook(id)));
    const failed = ids.filter((_, i) => loads[i].status === 'rejected');
    if (!failed.length) return picks.map((p) => bookQuestion(app.bookTexts.get(p.bookId), p.ideaId, Math.random));
    list = list.filter((b) => !failed.includes(b.id));
  }
}

const ideaTitle = (app, q) => app.bookIndex.get(q.bookId).ideas.find((i) => i.id === q.ideaId).title;

export function render(app) {
  const header = viewHeader('Book quiz', { back: '#/practice' });
  const view = (...body) => h('section', { class: 'view' }, header, ...body);
  if (app.booksError) return view(booksFailed(app));
  if (!quizIdeas(app.books, app.state.books, app.today).length) {
    return view(h('div', { class: 'empty stack' }, h('p', {}, "Read an idea first. The quiz asks about ideas you've read."),
      h('div', {}, h('a', { class: 'btn btn-soft', href: '#/books' }, 'Go to Books'))));
  }

  const body = h('div', { class: 'stack' }, h('p', { class: 'loading' }, 'Loading…'));
  // The run lives on app, so leaving to read an idea does not lose it.
  let run = app.bookQuizRun;

  function show(i) {
    const { questions } = run;
    if (i >= questions.length) return finish();
    run.index = i;
    run.answered = false;
    const q = questions[i];
    body.replaceChildren(choiceQuestion(app, q, i, questions.length, {
      title: 'Book quiz',
      onAnswer: (correct) => {
        run.answered = true;
        if (!correct) run.missed.push(q);
        app.setState(recordBookAnswer(app.state, `${q.bookId}/${q.ideaId}`, correct, app.today), { render: false });
      },
      onNext: () => show(i + 1),
    }));
    window.scrollTo(0, 0);
  }

  function finish() {
    const { questions, missed } = run;
    app.bookQuizRun = null;
    body.replaceChildren(h('div', { class: 'card stack quiz-result' },
      h('h2', { class: 'tool-title' }, 'Quiz complete'),
      h('p', { class: 'big-number' }, `${questions.length - missed.length}/${questions.length}`),
      h('p', {}, missed.length ? 'The ideas you missed come back tomorrow.' : 'All right. These ideas will now wait longer before they come back.'),
      missed.length ? h('div', { class: 'wrap' }, missed.map((q) => h('a', { class: 'chip', href: lookHref(q.bookId, q.ideaId) }, ideaTitle(app, q)))) : null,
      h('a', { class: 'btn btn-primary btn-block', href: '#/practice' }, 'Done')));
  }

  async function start() {
    const questions = await pickQuestions(app);
    if (!body.isConnected) return;
    if (!questions.length) {
      body.replaceChildren(retry("These books couldn't load. Check your internet connection, then try again.", start));
      return;
    }
    run = app.bookQuizRun = { questions, index: 0, answered: false, missed: [] };
    show(0);
  }

  const known = (q) => app.bookIndex.get(q.bookId)?.ideas.some((i) => i.id === q.ideaId);
  // An answered question is not asked again, so it cannot count twice.
  if (run?.questions.every(known)) show(run.answered ? run.index + 1 : run.index);
  else start();
  return view(body);
}
