// Try it: drag a slider and watch a number grow.
import { h } from '../ui.js';

export const compound = (rate, n) => (1 + rate) ** n;

/** What `amount` a month becomes after some years at a yearly rate, compounded monthly. */
export function savings(amount, rate, years) {
  const months = years * 12;
  const r = rate / 12;
  return r ? (amount * ((1 + r) ** months - 1)) / r : amount * months;
}

const value = (tool, n) => (tool.formula === 'savings' ? savings(tool.amount, tool.rate, n) : compound(tool.rate, n));

/** The result sentence: one decimal for "times", three meaningful digits for money. */
export function sliderResult(tool, n) {
  const x = value(tool, n);
  const text = tool.formula === 'savings' ? Number(x.toPrecision(3)).toLocaleString('en') : x.toFixed(1);
  return tool.result.replace('{x}', () => text);
}

const [W, H] = [300, 84];
function curve(tool, to) {
  const top = value(tool, tool.max);
  const base = value(tool, tool.min);
  const y = (n) => H - 4 - ((value(tool, n) - base) / (top - base || 1)) * (H - 8);
  const steps = 48;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const n = tool.min + ((to - tool.min) * i) / steps;
    return `${i ? 'L' : 'M'}${(3 + ((n - tool.min) / (tool.max - tool.min)) * (W - 6)).toFixed(1)} ${y(n).toFixed(1)}`;
  }).join('');
}

export function render(tool) {
  const amount = h('p', { class: 'tool-value' });
  const result = h('p', { class: 'tool-result' });
  const graph = h('div', { class: 'tool-graph', 'aria-hidden': 'true' });
  const input = h('input', { type: 'range', min: tool.min, max: tool.max, step: tool.step, 'aria-label': tool.label });
  const paint = () => {
    const n = Number(input.value);
    amount.textContent = `${n.toLocaleString('en')} ${tool.unit}`;
    input.setAttribute('aria-valuetext', amount.textContent);
    result.textContent = sliderResult(tool, n);
    // Numbers only, so this markup is safe.
    graph.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path class="all" d="${curve(tool, tool.max)}"/><path d="${curve(tool, n)}"/></svg>`;
  };
  input.value = tool.start;
  input.addEventListener('input', paint);
  paint();
  return [h('p', {}, tool.label), amount, input, graph, result];
}
