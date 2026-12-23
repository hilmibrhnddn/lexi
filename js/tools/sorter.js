// Try it: put each card in the group the book would, and see why.
import { h } from '../ui.js';

export function render(tool) {
  const box = h('div', { class: 'tool-body' });
  const label = (id) => tool.groups.find((g) => g.id === id).label;
  let right = 0;

  function show(i, focus) {
    const card = tool.cards[i];
    const prompt = h('p', { class: 'tool-prompt', tabindex: -1 }, card.text);
    const after = h('div', { class: 'tool-body', role: 'status' });
    const buttons = tool.groups.map((g) => h('button', { class: 'option', onClick: () => pick(g) }, g.label));
    function pick(g) {
      const ok = g.id === card.group;
      if (ok) right += 1;
      buttons.forEach((b, n) => {
        b.disabled = true;
        b.classList.add(tool.groups[n].id === card.group ? 'correct' : tool.groups[n] === g ? 'wrong' : 'dim');
      });
      after.append(
        h('div', { class: `feedback ${ok ? 'good' : 'bad'}` }, h('strong', {}, ok ? 'Yes. ' : `It goes under "${label(card.group)}". `), card.why),
        h('button', { class: 'btn btn-soft', onClick: () => (i + 1 < tool.cards.length ? show(i + 1, true) : finish()) }, i + 1 < tool.cards.length ? 'Next card' : 'See how you did'));
    }
    box.replaceChildren(h('p', { class: 'tool-count muted small' }, `Card ${i + 1} of ${tool.cards.length}`), prompt,
      h('div', { class: `options${tool.groups.length === 2 ? ' two' : ''}` }, buttons), after);
    if (focus) prompt.focus({ preventScroll: true });
  }
  function finish() {
    const total = h('p', { class: 'tool-prompt', tabindex: -1 }, `You put ${right} of ${tool.cards.length} where the book would.`);
    box.replaceChildren(total, h('button', { class: 'btn btn-soft', onClick: () => { right = 0; show(0, true); } }, 'Sort again'));
    total.focus({ preventScroll: true });
  }
  show(0);
  return box;
}
