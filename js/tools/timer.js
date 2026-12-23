// Try it: a guided block of time. It works from the clock, and what it needs is kept, so it is right
// after the phone was asleep, after a page turn and after iOS has thrown the page away.
import { h } from '../ui.js';

const MINUTE = 60000;
const HOUR = 60 * MINUTE;
const minutes = (steps) => steps.reduce((n, s) => n + s.minutes * MINUTE, 0);

/** Which step the timer is in after `elapsed` milliseconds, and what is left of that step. */
export function timerAt(steps, elapsed) {
  let left = elapsed;
  for (const [step, { minutes }] of steps.entries()) {
    if (left < minutes * MINUTE) return { step, left: minutes * MINUTE - left, done: false };
    left -= minutes * MINUTE;
  }
  return { step: steps.length - 1, left: 0, done: true };
}

export function clockText(ms) {
  const sec = Math.ceil(ms / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

/**
 * A timer as it was left: { before, at, on } is the time from earlier runs, the last tap, and whether it runs.
 * An hour after it could have ended, it is a new one.
 */
export function resume(steps, kept, now) {
  let left = null;
  try { left = JSON.parse(kept); } catch { /* nothing kept, or damaged */ }
  const good = left && Number.isFinite(left.before) && left.before >= 0
    && Number.isFinite(left.at) && left.at <= now && now - left.at <= minutes(steps) + HOUR;
  return good ? { before: left.before, at: left.at, on: left.on === true } : { before: 0, at: now, on: false };
}

export function render(tool, { values, onSave }) {
  const { steps } = tool;
  let time = resume(steps, values.time, Date.now());
  let ticking = 0;
  let shown = '';
  const elapsed = () => time.before + (time.on ? Math.max(0, Date.now() - time.at) : 0);

  const list = steps.length > 1 ? h('ol', { class: 'tool-steps' }, steps.map((s) => h('li', {}, `${s.label}, ${s.minutes} min`))) : null;
  const value = h('p', { class: 'tool-value', role: 'timer' });
  const prompt = h('p', { class: 'tool-prompt' });
  const hint = h('p', {});
  const said = h('div', { role: 'status' }, prompt, hint);
  const main = h('button', { class: 'btn btn-primary' });
  const skip = h('button', { class: 'btn', onClick: () => set(minutes(steps.slice(0, timerAt(steps, elapsed()).step + 1)), time.on) }, 'Skip');

  function set(before, on) {
    time = { before, at: Date.now(), on };
    onSave('time', JSON.stringify(time));
    tick();
  }
  function tick() {
    clearInterval(ticking);
    if (time.on) ticking = setInterval(() => (box.isConnected ? paint() : clearInterval(ticking)), 250);
    paint();
  }
  main.addEventListener('click', () => {
    if (timerAt(steps, elapsed()).done) set(0, false);
    else set(elapsed(), !time.on);
  });

  function paint() {
    const { step, left, done } = timerAt(steps, elapsed());
    if (done) clearInterval(ticking);
    value.textContent = clockText(left);
    main.textContent = done ? 'Start again' : time.on ? 'Pause' : elapsed() ? 'Go on' : 'Start';
    skip.hidden = done;
    // Said once per step, not at every tick.
    const now = done ? 'done' : String(step);
    if (now === shown) return;
    shown = now;
    prompt.textContent = done ? 'All done' : steps[step].label;
    hint.textContent = done ? 'Take a moment before the next thing.' : steps[step].hint;
    list?.childNodes.forEach((li, i) => li.classList.toggle('past', done || i < step));
  }
  const box = h('div', { class: 'tool-body' }, list, value, said, h('div', { class: 'card-actions' }, main, skip),
    h('p', { class: 'muted small' }, "It can't ring, so look at it now and then. It keeps the time if your phone locks or you leave this page."));
  tick();
  return box;
}
