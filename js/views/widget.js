// Widget & reminder setup: step-by-step instructions and the configured Scriptable script.
import { h } from '../ui.js';
import { LEVELS, TOPICS } from '../constants.js';
import { buildWidgetScript, widgetConfigFromState } from '../widgetScript.js';
import { scriptSetupView } from './scriptSetup.js';

export function render(app) {
  const s = app.state;
  const level = LEVELS.find((l) => l.id === s.level).label;
  const topics = s.topics.length ? s.topics.map((id) => TOPICS.find((t) => t.id === id).label).join(', ') : 'all topics';
  const summary = `Set for ${level} words, ${topics}, with the reminder ${s.reminder.on ? `at ${s.reminder.time}` : 'off'}.`;

  return scriptSetupView({
    title: 'Widget & reminder',
    intro: 'iPhone widgets need a small helper app. Scriptable is free, has no ads and needs no account. Lexi gives it a script that shows your word of the day and sends your daily reminder.',
    fileName: 'Lexi.js',
    templatePath: 'widget/lexi-widget.js',
    buildScript: buildWidgetScript,
    config: widgetConfigFromState(s, location.href),
    summary,
    steps: [
      h('li', {}, h('strong', {}, 'Install Scriptable'), ' (free) from the App Store.'),
      h('li', {}, 'Tap ', h('strong', {}, 'Copy widget script'), ' below.'),
      h('li', {}, 'Open Scriptable, tap ', h('strong', {}, '+'), ', paste, then tap the title at the top and rename it ', h('strong', {}, 'Lexi'), '. Tap ', h('strong', {}, '▶'), ' once and allow notifications.'),
      h('li', {}, 'Home Screen: touch and hold an empty spot → ', h('strong', {}, 'Edit'), ' → ', h('strong', {}, 'Add Widget'), ' → Scriptable → pick a size → Add. Touch and hold the new widget → ', h('strong', {}, 'Edit Widget'), ' → Script: ', h('strong', {}, 'Lexi'), ', When Interacting: ', h('strong', {}, 'Run Script'), '.'),
      h('li', {}, 'Lock Screen: touch and hold the Lock Screen → ', h('strong', {}, 'Customize'), ' → Lock Screen → tap the widget area → Scriptable → then tap it and choose Script: ', h('strong', {}, 'Lexi'), '.'),
      h('li', {}, 'Changed your level, topics or reminder time? Copy the script again and paste it over the old one.'),
    ],
    note: 'Tapping the widget opens Scriptable with the full word card. The widget refreshes after midnight and works offline once it has downloaded the word list.',
  });
}
