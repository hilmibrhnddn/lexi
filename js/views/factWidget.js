// Fact widget setup: the Scriptable script that shows the fact of the day.
import { h } from '../ui.js';
import { ACCENTS, SUBJECTS } from '../constants.js';
import { buildWidgetScript } from '../widgetScript.js';
import { scriptSetupView } from './scriptSetup.js';

export function factWidgetConfig(state, baseUrl) {
  return {
    dataUrl: new URL('data/facts.json', baseUrl).href,
    accent: (ACCENTS.find((a) => a.id === state.accent) || ACCENTS[0]).hex,
    subjects: Object.fromEntries(SUBJECTS.map((s) => [s.id, s.label])),
  };
}

export function render(app) {
  return scriptSetupView({
    title: 'Fact widget',
    intro: 'iPhone widgets need a small helper app. Scriptable is free, has no ads and needs no account. Lexi gives it a script that shows your fact of the day.',
    fileName: 'Lexi Facts.js',
    templatePath: 'widget/lexi-facts-widget.js',
    buildScript: buildWidgetScript,
    config: factWidgetConfig(app.state, location.href),
    summary: 'Shows a new fact every day, in your colour.',
    steps: [
      h('li', {}, h('strong', {}, 'Install Scriptable'), ' (free) from the App Store.'),
      h('li', {}, 'Tap ', h('strong', {}, 'Copy widget script'), ' below.'),
      h('li', {}, 'Open Scriptable, tap ', h('strong', {}, '+'), ', paste, then tap the title at the top and rename it ', h('strong', {}, 'Lexi Facts'), '. Tap ', h('strong', {}, '▶'), ' once.'),
      h('li', {}, 'Home Screen: touch and hold an empty spot → ', h('strong', {}, 'Edit'), ' → ', h('strong', {}, 'Add Widget'), ' → Scriptable → pick a size → Add. Touch and hold the new widget → ', h('strong', {}, 'Edit Widget'), ' → Script: ', h('strong', {}, 'Lexi Facts'), ', When Interacting: ', h('strong', {}, 'Run Script'), '.'),
      h('li', {}, 'Lock Screen: touch and hold the Lock Screen → ', h('strong', {}, 'Customize'), ' → Lock Screen → tap the widget area → Scriptable → then tap it and choose Script: ', h('strong', {}, 'Lexi Facts'), '.'),
      h('li', {}, 'Lexi gets new facts in updates; the widget picks them up within a day.'),
    ],
    note: 'Tapping the widget opens Scriptable with the full fact and its source. The widget refreshes after midnight and works offline once it has downloaded the facts.',
  });
}
