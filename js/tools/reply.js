// Try it: choose the wiser reply in a short scene. A poor choice says why, and you can choose again.
import { h } from '../ui.js';
import { fnv1a, shuffled } from '../daily.js';

export function render(tool) {
  const box = h('div', { class: 'tool-body' });
  const { scenes } = tool;

  function show(i, focus) {
    const prompt = h('p', { class: 'tool-prompt', tabindex: -1 }, scenes[i].scene);
    const after = h('div', { class: 'tool-body', role: 'status' });
    const options = shuffled(scenes[i].options, fnv1a(`${tool.id}/${i}`));
    const buttons = options.map((o, n) => h('button', { class: 'option', onClick: () => pick(o, n) }, o.text));
    function pick(o, n) {
      buttons[n].disabled = true;
      buttons[n].classList.add(o.good ? 'correct' : 'wrong');
      if (o.good) buttons.forEach((b, k) => { if (k !== n && !b.disabled) { b.disabled = true; b.classList.add('dim'); } });
      const last = i + 1 === scenes.length;
      after.replaceChildren(
        h('div', { class: `feedback ${o.good ? 'good' : 'bad'}` }, h('strong', {}, o.good ? 'Good choice. ' : 'Try another. '), o.why),
        ...(o.good ? [h('button', { class: 'btn btn-soft', onClick: () => show(last ? 0 : i + 1, true) }, last ? 'Start again' : 'Next scene')] : []));
    }
    box.replaceChildren(h('p', { class: 'tool-count muted small' }, `Scene ${i + 1} of ${scenes.length}`), prompt, h('div', { class: 'options' }, buttons), after);
    if (focus) prompt.focus({ preventScroll: true });
  }
  show(0);
  return box;
}
