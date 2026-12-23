// Settings: learning, look, widget & reminder, backup, reset, about.
import { h, icon, viewHeader, toast } from '../ui.js';
import { LEVELS, TOPICS, ACCENTS, APP_VERSION } from '../constants.js';
import { updateSettings, setReading, exportBackup, importBackup, defaultState, GOALS } from '../store.js';

function row(label, control, forId) {
  return h('div', { class: 'setting' }, h('label', { for: forId || null, class: 'label' }, label), control);
}

async function saveBackup(app) {
  const name = `lexi-backup-${app.today}.json`;
  const text = exportBackup(app.state);
  const file = typeof File === 'function' ? new File([text], name, { type: 'application/json' }) : null;
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Lexi backup' });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function render(app) {
  const s = app.state;
  const set = (patch) => app.setState(updateSettings(app.state, patch));

  const level = h('select', { id: 'level', onChange: (e) => set({ level: Number(e.target.value) }) },
    LEVELS.map((l) => h('option', { value: String(l.id), selected: l.id === s.level }, l.label)));

  const goal = h('select', { id: 'goal', onChange: (e) => app.setState(setReading(app.state, { goal: Number(e.target.value) })) },
    GOALS.map((g) => h('option', { value: String(g), selected: g === s.books.goal }, g ? `${g} minutes` : 'Off')));

  const toggleTopic = (id) => {
    let topics = s.topics.includes(id) ? s.topics.filter((t) => t !== id) : [...s.topics, id];
    if (topics.length === TOPICS.length) topics = [];
    set({ topics });
  };
  const topics = h('div', { class: 'wrap', style: { padding: '12px 16px 16px' } },
    h('button', { class: 'chip', 'aria-pressed': String(s.topics.length === 0), onClick: () => set({ topics: [] }) }, 'All topics'),
    TOPICS.map((t) => h('button', { class: 'chip', 'aria-pressed': String(s.topics.includes(t.id)), onClick: () => toggleTopic(t.id) }, t.label)));

  const appearance = h('div', { class: 'segmented', style: { minWidth: '200px' } },
    [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']].map(([id, label]) =>
      h('button', { 'aria-pressed': String(s.theme === id), onClick: () => set({ theme: id }) }, label)));

  const swatches = h('div', { class: 'swatches' }, ACCENTS.map((a) => h('button', {
    class: 'swatch', 'data-accent': a.id, 'aria-label': a.label, 'aria-pressed': String(s.accent === a.id),
    style: { background: a.hex }, onClick: () => set({ accent: a.id }),
  })));

  const voice = h('select', { id: 'voice', onChange: (e) => set({ voice: e.target.value }) },
    h('option', { value: 'us', selected: s.voice === 'us' }, 'American'),
    h('option', { value: 'gb', selected: s.voice === 'gb' }, 'British'));

  const reminderOn = h('input', {
    id: 'reminder-on', type: 'checkbox', class: 'switch', role: 'switch', checked: s.reminder.on,
    onChange: (e) => set({ reminder: { ...app.state.reminder, on: e.target.checked } }),
  });
  const reminderTime = h('input', {
    id: 'reminder-time', type: 'time', value: s.reminder.time,
    onChange: (e) => { if (e.target.value) set({ reminder: { ...app.state.reminder, time: e.target.value } }); },
  });

  const importInput = h('input', {
    id: 'import-file', type: 'file', accept: 'application/json,.json', hidden: true,
    onChange: async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        app.setState(importBackup(await file.text()));
        toast('Backup restored');
      } catch (err) {
        toast(err.message || 'Not a Lexi backup');
      }
    },
  });

  const reset = () => {
    if (!window.confirm('Reset Lexi? This deletes your saved words, facts and books, your highlights and written answers, and all your history and progress on this phone.')) return;
    app.setState(defaultState(), { render: false });
    app.go('#/onboarding');
  };

  return h('section', { class: 'view' },
    viewHeader('Settings', { back: '#/today' }),

    h('div', { class: 'list' },
      h('a', { class: 'setting', href: '#/progress' }, h('span', { class: 'label row' }, icon('progress'), 'Progress'), icon('next'))),

    h('p', { class: 'section-title' }, 'Learning'),
    h('div', { class: 'list' },
      row('Level', level, 'level'),
      row('Daily reading goal', goal, 'goal'),
      h('a', { class: 'setting', href: '#/onboarding?retake=1' }, h('span', { class: 'label' }, 'Retake level test'), icon('next')),
      h('div', {}, h('div', { class: 'setting', style: { borderBottom: 0, minHeight: '40px', paddingBottom: 0 } },
        h('span', { class: 'label' }, 'Topics')), topics)),

    h('p', { class: 'section-title' }, 'Look & sound'),
    h('div', { class: 'list' },
      row('Appearance', appearance),
      row('Colour', swatches),
      row('Pronunciation', voice, 'voice')),

    h('p', { class: 'section-title' }, 'Widget & reminder'),
    h('div', { class: 'list' },
      row('Daily reminder', reminderOn, 'reminder-on'),
      row('Reminder time', reminderTime, 'reminder-time'),
      h('a', { class: 'setting', href: '#/settings/widget' }, h('span', { class: 'label row' }, icon('widget'), 'Set up widget & reminder'), icon('next')),
      h('a', { class: 'setting', href: '#/settings/fact-widget' }, h('span', { class: 'label row' }, icon('widget'), 'Set up fact widget'), icon('next'))),
    h('p', { class: 'muted small', style: { margin: '-6px 4px 0' } },
      'The widget and reminder come from the Scriptable script. Copy it again after changing your level, topics or reminder.'),

    h('p', { class: 'section-title' }, 'Backup'),
    h('div', { class: 'list' },
      h('button', { class: 'list-item', onClick: () => saveBackup(app) }, icon('download'), h('span', { class: 'grow' }, 'Export backup')),
      h('button', { class: 'list-item', onClick: () => importInput.click() }, icon('copy'), h('span', { class: 'grow' }, 'Import backup')),
      importInput),
    h('p', { class: 'muted small', style: { margin: '-6px 4px 0' } },
      'Your words and progress live only on this phone. Export a backup before changing phones.'),

    h('button', { class: 'btn btn-danger btn-block', onClick: reset }, 'Reset Lexi'),

    h('div', { class: 'card stack about' },
      h('p', { class: 'block-title' }, 'About'),
      h('p', {}, h('strong', {}, `Lexi ${APP_VERSION}`), ` · word list ${app.dataVersion || ''}`),
      h('ul', { class: 'muted small', style: { margin: 0, paddingLeft: '18px' } }, app.credits.map((c) => h('li', {}, c))),
      app.factCredits.length ? h('p', { class: 'muted small' }, 'Facts adapted from:') : null,
      app.factCredits.length ? h('ul', { class: 'muted small', style: { margin: 0, paddingLeft: '18px' } }, app.factCredits.map((c) => h('li', {}, c))) : null,
      app.factCredits.length ? h('p', { class: 'muted small' }, 'Facts are written for Lexi from these sources and shared under CC BY-NC-SA 4.0.') : null,
      h('p', { class: 'muted small' }, 'Lexi is a personal project and is not affiliated with any other word-of-the-day app. No accounts, no ads, no tracking.')),
  );
}
