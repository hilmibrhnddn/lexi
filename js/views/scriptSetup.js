// Shared setup page for a Scriptable script: steps, then copy, download or show the built script.
import { h, icon, viewHeader, toast } from '../ui.js';

/**
 * Builds the page. `templatePath` is fetched next to js/daily.js and combined with `config`
 * by buildScript(template, daily, config). `steps` are list items (Nodes); `summary` is shown
 * once the script is ready. `fileName` is the name of the downloaded file.
 */
export function scriptSetupView({ title, intro, fileName, templatePath, buildScript, config, summary, steps, note }) {
  let scriptText = null;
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
    const a = h('a', { href: url, download: fileName });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const copyBtn = h('button', { class: 'btn btn-primary btn-block', disabled: true, onClick: copy }, icon('copy'), 'Copy widget script');
  const dlBtn = h('button', { class: 'btn btn-block', disabled: true, onClick: download }, icon('download'), `Download ${fileName}`);
  const showBtn = h('button', { class: 'btn btn-ghost btn-block', disabled: true, onClick: () => showManual('Select all of this and copy it.') }, 'Show the script');

  Promise.all([
    fetch(templatePath).then((r) => { if (!r.ok) throw new Error(); return r.text(); }),
    fetch('js/daily.js').then((r) => { if (!r.ok) throw new Error(); return r.text(); }),
  ]).then(([template, daily]) => {
    scriptText = buildScript(template, daily, config);
    copyBtn.disabled = false;
    dlBtn.disabled = false;
    showBtn.disabled = false;
    status.textContent = summary;
  }).catch(() => {
    status.textContent = "Couldn't prepare the script. Open Lexi with internet once, then try again.";
  });

  return h('section', { class: 'view' },
    viewHeader(title, { back: '#/settings' }),
    h('p', { class: 'muted' }, intro),
    h('div', { class: 'card stack' }, h('ol', { class: 'steps' }, ...steps)),
    status,
    copyBtn,
    manual,
    dlBtn,
    showBtn,
    h('p', { class: 'muted small' }, note),
  );
}
