// The word card used by Today and the word page.
import { h, icon, toast } from '../ui.js';
import { LEVELS, TOPICS } from '../constants.js';
import { wordRegex } from '../quiz.js';
import { speak } from '../speech.js';
import { toggleSaved } from '../store.js';

export function ipaFor(word, voice) {
  return voice === 'gb' ? word.ipa.gb || word.ipa.us : word.ipa.us || word.ipa.gb;
}

function highlight(text, w) {
  const re = new RegExp(wordRegex(w).source, 'gi');
  const out = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    out.push(text.slice(last, m.index), h('b', {}, m[0]));
    last = m.index + m[0].length;
  }
  out.push(text.slice(last));
  return out;
}

export function wordCard(app, word, { headline, kind = '' } = {}) {
  const sense = word.senses[0];
  const ipa = ipaFor(word, app.state.voice);
  const level = LEVELS.find((l) => l.id === word.level);
  const topic = TOPICS.find((t) => word.topics.includes(t.id));

  const saveBtn = h('button', { class: 'btn save-btn', 'aria-pressed': String(Boolean(app.state.saved[word.id])) });
  const paintSave = () => {
    const on = Boolean(app.state.saved[word.id]);
    saveBtn.setAttribute('aria-pressed', String(on));
    saveBtn.replaceChildren(icon('heart'), on ? 'Saved' : 'Save');
  };
  saveBtn.addEventListener('click', () => {
    app.setState(toggleSaved(app.state, word.id, app.today), { render: false });
    paintSave();
    toast(app.state.saved[word.id] ? 'Saved to My Words' : 'Removed from My Words');
  });
  paintSave();

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const shareBtn = canShare ? h('button', {
    class: 'btn', onClick: () => navigator.share({ title: word.w, text: `${word.w} (${word.pos}): ${sense.def}` }).catch(() => {}),
  }, icon('share'), 'Share') : null;

  const synonyms = word.syn.map((s) => (app.byId.has(s)
    ? h('a', { class: 'chip', href: `#/word/${encodeURIComponent(s)}` }, s)
    : h('span', { class: 'chip static' }, s)));

  return h('article', { class: `card word-card ${kind}`.trim(), 'data-id': word.id },
    headline ? h('p', { class: 'eyebrow' }, headline) : null,
    h('h2', { class: 'headword' }, word.w),
    ipa ? h('div', { class: 'pron' },
      h('span', {}, `/${ipa}/`),
      h('button', { class: 'icon-btn', 'aria-label': `Listen to ${word.w}`, onClick: () => speak(word.w, app.state.voice) }, icon('speaker'))) : null,
    h('div', { class: 'meta' },
      h('span', { class: 'pos' }, word.pos),
      level ? h('span', { class: 'chip static chip-level' }, level.label) : null,
      topic ? h('span', { class: 'chip static' }, topic.label) : null),
    h('p', { class: 'definition' }, sense.def),
    sense.ex.length ? h('ul', { class: 'examples' }, sense.ex.map((e) => h('li', {}, highlight(e, word.w)))) : null,
    word.use?.length ? h('div', { class: 'usage' },
      h('p', { class: 'block-title' }, 'How to use it'),
      h('ol', { class: 'examples' }, word.use.map((e) => h('li', {}, highlight(e, word.w))))) : null,
    synonyms.length ? h('div', { class: 'synonyms' }, h('p', { class: 'block-title' }, 'Synonyms'), h('div', { class: 'wrap' }, synonyms)) : null,
    word.origin ? h('div', {}, h('p', { class: 'block-title' }, 'Origin'), h('p', { class: 'origin' }, word.origin)) : null,
    word.senses.length > 1 ? h('div', {},
      h('p', { class: 'block-title' }, 'More meanings'),
      h('ol', { class: 'senses' }, word.senses.slice(1).map((s) => h('li', {},
        s.def,
        s.ex.length ? h('div', { class: 'muted small' }, h('i', {}, highlight(s.ex[0], word.w))) : null)))) : null,
    h('div', { class: 'card-actions' }, saveBtn, shareBtn),
  );
}
