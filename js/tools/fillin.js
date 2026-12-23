// Try it: finish a sentence, or answer a few short prompts, in your own words.
import { h } from '../ui.js';

const typed = (values, id) => (values[id] || '').trim();

export function fillSentence(tool, values) {
  return tool.sentence.replace(/\{([^}]*)\}/g, (_, id) => typed(values, id) || '____');
}

export function render(tool, { values, onSave }) {
  const now = { ...values };
  const made = tool.sentence ? h('p', { class: 'made', role: 'status' }, fillSentence(tool, now)) : null;
  return [
    tool.fields.map((f) => h('label', { class: 'tool-field' }, h('span', {}, f.label), h('input', {
      class: 'field', type: 'text', value: now[f.id] || '', placeholder: f.placeholder, maxlength: 200, autocomplete: 'off',
      onInput: (e) => {
        now[f.id] = e.target.value;
        onSave(f.id, e.target.value);
        if (made) made.textContent = fillSentence(tool, now);
      },
    }))),
    made,
  ];
}

/** The reader's answer as lines of text, or none if nothing was written. */
export function answer(tool, values) {
  const filled = tool.fields.filter((f) => typed(values, f.id));
  if (!filled.length) return [];
  return tool.sentence ? [fillSentence(tool, values)] : filled.map((f) => `${f.label}: ${typed(values, f.id)}`);
}
