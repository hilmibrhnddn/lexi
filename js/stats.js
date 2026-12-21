// Streaks and progress numbers derived from state.
import { addDays } from './daily.js';
import { isLearned } from './srs.js';

const isActive = (activity, day) => Boolean(activity[day] && (activity[day].viewed || activity[day].quiz));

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

export function summary(state, today, factIds) {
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
    accuracy: answered ? Math.round((correct / answered) * 100) : null,
    last30,
  };
}
