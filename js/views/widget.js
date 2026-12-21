// Widget & reminder setup: step-by-step instructions and the configured Scriptable script.
import { h, icon, viewHeader, toast } from '../ui.js';
import { LEVELS, TOPICS } from '../constants.js';
import { buildWidgetScript, widgetConfigFromState } from '../widgetScript.js';

export function render(app) {
  let scriptText = null;
  const s = app.state;
  const level = LEVELS.find((l) => l.id === s.level).label;
  const topics = s.topics.length ? s.topics.map((id) => TOPICS.find((t) => t.id === id).label).join(', ') : 'all topics';
  const summary = `Set for ${level} · ${topics} · reminder ${s.reminder.on ? `at ${s.reminder.time}` : 'off'}.`;

  const status = h('p', { class: 'muted small' }, 'Preparing your script…');
  const manual = h('div', { class: 'stack' });

  function showManual(message) {
    const box = h('textarea', { class: 'code-box', readonly: true, rows: 8, 'aria-label': 'Widget script' });
    box.value = scriptText;
    manual.replaceChildren(h('p', { class: 'small' }, message), box);
    box.focus();
    box.select();
  }

  function copy() {
    if (!scriptText) return;
    const failed = () => showManual("Copying didn't work here. Tap in the box, choose Select All, then Copy.");
    try {
      navigator.clipboard.writeText(scriptText).then(
        () => toast('Copied! Now paste it into Scriptable.'),
        failed,
      );
    } catch {
      failed();
    }
  }

  function download() {
    if (!scriptText) return;
    const url = URL.createObjectURL(new Blob([scriptText], { type: 'text/javascript' }));
    const a = h('a', { href: url, download: 'Lexi.js' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const copyBtn = h('button', { class: 'btn btn-primary btn-block', disabled: true, onClick: copy }, icon('copy'), 'Copy widget script');
  const dlBtn = h('button', { class: 'btn btn-block', disabled: true, onClick: download }, icon('download'), 'Download Lexi.js');
  const showBtn = h('button', { class: 'btn btn-ghost btn-block', disabled: true, onClick: () => showManual('Select all of this and copy it.') }, 'Show the script');

  Promise.all([
    fetch('widget/lexi-widget.js').then((r) => { if (!r.ok) throw new Error(); return r.text(); }),
    fetch('js/daily.js').then((r) => { if (!r.ok) throw new Error(); return r.text(); }),
  ]).then(([template, daily]) => {
    scriptText = buildWidgetScript(template, daily, widgetConfigFromState(app.state, location.href));
    copyBtn.disabled = false;
    dlBtn.disabled = false;
    showBtn.disabled = false;
    status.textContent = summary;
  }).catch(() => {
    status.textContent = "Couldn't prepare the script. Open Lexi with internet once, then try again.";
  });

  return h('section', { class: 'view' },
    viewHeader('Widget & reminder', { back: '#/settings' }),
    h('p', { class: 'muted' }, 'iPhone widgets need a small helper app. Scriptable is free, has no ads and needs no account. Lexi gives it a script that shows your word of the day and sends your daily reminder.'),
    h('div', { class: 'card stack' },
      h('ol', { class: 'steps' },
        h('li', {}, h('strong', {}, 'Install Scriptable'), ' (free) from the App Store.'),
        h('li', {}, 'Tap ', h('strong', {}, 'Copy widget script'), ' below.'),
        h('li', {}, 'Open Scriptable, tap ', h('strong', {}, '+'), ', paste, then tap the title at the top and rename it ', h('strong', {}, 'Lexi'), '. Tap ', h('strong', {}, '▶'), ' once and allow notifications.'),
        h('li', {}, 'Home Screen: touch and hold an empty spot → ', h('strong', {}, 'Edit'), ' → ', h('strong', {}, 'Add Widget'), ' → Scriptable → pick a size → Add. Touch and hold the new widget → ', h('strong', {}, 'Edit Widget'), ' → Script: ', h('strong', {}, 'Lexi'), ', When Interacting: ', h('strong', {}, 'Run Script'), '.'),
        h('li', {}, 'Lock Screen: touch and hold the Lock Screen → ', h('strong', {}, 'Customize'), ' → Lock Screen → tap the widget area → Scriptable → then tap it and choose Script: ', h('strong', {}, 'Lexi'), '.'),
        h('li', {}, 'Changed your level, topics or reminder time? Copy the script again and paste it over the old one.'))),
    status,
    copyBtn,
    manual,
    dlBtn,
    showBtn,
    h('p', { class: 'muted small' }, 'Tapping the widget opens Scriptable with the full word card. The widget refreshes after midnight and works offline once it has downloaded the word list.'),
  );
}
