// Streaks and progress numbers derived from state.
import { addDays } from './daily.js';
import { isLearned } from './srs.js';

const isActive = (activity, day) => Boolean(activity[day] && (activity[day].viewed || activity[day].quiz || activity[day].read));

export function currentStreak(activity, today) {
  let day = isActive(activity, today) ? today : addDays(today, -1);
  let n = 0;
  while (isActive(activity, day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

export function bestStreak(activity) {
  const days = Object.keys(activity).filter((d) => isActive(activity, d)).sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const d of days) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

const countKnown = (ids, known) => Object.keys(ids).filter((id) => !known || known.has(id)).length;

/** Minutes of books read or heard on a day. */
export function minutesOn(state, date) {
  return Math.round(Object.values(state.books.days[date] || {}).reduce((n, sec) => n + sec, 0) / 60);
}

// bookIndex: Map of book id to its list entry. With it, books and ideas that no longer exist are not counted.
function bookCounts(progress, bookIndex) {
  let booksFinished = 0;
  let ideasRead = 0;
  for (const [id, p] of Object.entries(progress)) {
    const book = bookIndex?.get(id);
    if (bookIndex && !book) continue;
    if (p.finished) booksFinished++;
    ideasRead += book ? book.ideas.filter((i) => p.read[i.id]).length : Object.keys(p.read).length;
  }
  return { booksFinished, ideasRead };
}

export function summary(state, today, factIds, bookIndex) {
  const last30 = [];
  for (let i = 29; i >= 0; i--) {
    const date = addDays(today, -i);
    last30.push({ date, active: isActive(state.activity, date) });
  }
  const { answered, correct } = state.quiz;
  return {
    streak: currentStreak(state.activity, today),
    best: bestStreak(state.activity),
    seen: new Set(state.history.map((h) => h.id)).size,
    learned: Object.values(state.srs).filter(isLearned).length,
    saved: Object.keys(state.saved).length,
    factsRead: countKnown(state.facts.read, factIds),
    factsSaved: countKnown(state.facts.saved, factIds),
    ...bookCounts(state.books.progress, bookIndex),
    minutesToday: minutesOn(state, today),
    accuracy: answered ? Math.round((correct / answered) * 100) : null,
    last30,
  };
}
