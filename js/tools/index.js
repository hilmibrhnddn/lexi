// The "Try it" tools inside ideas. Each kind has render(tool, { values, onSave }) and may have answer(tool, values).
import { h } from '../ui.js';
import * as slider from './slider.js';
import * as fillin from './fillin.js';
import * as sorter from './sorter.js';
import * as reply from './reply.js';
import * as timer from './timer.js';

const KINDS = { slider, fillin, sorter, reply, timer };

export function renderTool(tool, { values = {}, onSave = () => {} } = {}) {
  const kind = KINDS[tool.kind];
  if (!kind) return null;
  return h('div', { class: `tool tool-${tool.kind}` }, h('h2', { class: 'tool-title' }, tool.title), kind.render(tool, { values, onSave }));
}

/** What the reader wrote in a tool, as lines of text. */
export function toolAnswer(tool, values = {}) {
  return KINDS[tool.kind]?.answer?.(tool, values) || [];
}
