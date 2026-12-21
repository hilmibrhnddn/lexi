// Lexi — word of the day widget for Scriptable.
// Made by Lexi (Settings → Widget & reminder → Copy widget script). Paste the whole
// script into a new Scriptable script named "Lexi" and tap ▶ once.
// It shows the same word as the Lexi app on your Home Screen and Lock Screen and
// schedules a daily reminder. Copy it again from Lexi after changing your settings.

/*@@CONFIG@@*/

// ---- Daily word (copied from Lexi's js/daily.js) ----
/*@@DAILY@@*/

// ---- Widget ----
const CACHE_FILE = 'lexi-words.json';
const MAX_AGE_DAYS = 7;
const NO_WORDS = 'Open Lexi in Scriptable once with internet';
const REMINDER_DAYS = 14;

async function loadWords() {
  const fm = FileManager.local();
  const path = fm.joinPath(fm.documentsDirectory(), CACHE_FILE);
  let cached = null;
  if (fm.fileExists(path)) {
    try {
      const data = JSON.parse(fm.readString(path));
      if (data && Array.isArray(data.words) && data.words.length) cached = data.words;
    } catch (e) {
      cached = null;
    }
  }
  if (cached && Date.now() - fm.modificationDate(path).getTime() < MAX_AGE_DAYS * 86400000) return cached;
  try {
    const data = await new Request(CONFIG.dataUrl).loadJSON();
    if (data && Array.isArray(data.words) && data.words.length) {
      fm.writeString(path, JSON.stringify(data));
      return data.words;
    }
  } catch (e) {
    // offline: fall back to the cache
  }
  return cached;
}

function todaysWord(words, date) {
  return dailyWord(words, CONFIG.level, CONFIG.topics, isoDate(date));
}

function ipaOf(word) {
  const ipa = word.ipa || {};
  return CONFIG.voice === 'gb' ? ipa.gb || ipa.us : ipa.us || ipa.gb;
}

function shade(hex, factor) {
  const n = parseInt(hex.replace('#', ''), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * factor));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}

function nextMidnight(now) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 1);
}

function addLine(stack, text, font, color, lines) {
  const t = stack.addText(text);
  t.font = font;
  if (color) t.textColor = color;
  if (lines) t.lineLimit = lines;
  return t;
}

function homeWidget(family, words, now) {
  const w = new ListWidget();
  const bg = new LinearGradient();
  bg.colors = [new Color(CONFIG.accent), new Color(shade(CONFIG.accent, 0.62))];
  bg.locations = [0, 1];
  bg.startPoint = new Point(0, 0);
  bg.endPoint = new Point(1, 1);
  w.backgroundGradient = bg;
  w.setPadding(14, 16, 14, 16);
  const white = Color.white();
  const soft = new Color('#ffffff', 0.72);

  if (!words) {
    addLine(w, 'Lexi', Font.boldSystemFont(16), white);
    w.addSpacer(6);
    addLine(w, NO_WORDS, Font.systemFont(13), soft, 4);
    return w;
  }

  const word = todaysWord(words, now);
  const big = family !== 'small';
  addLine(w, 'WORD OF THE DAY', Font.semiboldSystemFont(10), soft);
  w.addSpacer(4);
  const head = addLine(w, word.w, new Font('Georgia-Bold', big ? 30 : 24), white, 1);
  head.minimumScaleFactor = 0.5;
  const ipa = ipaOf(word);
  addLine(w, big && ipa ? `/${ipa}/ · ${word.pos}` : word.pos, Font.italicSystemFont(12), soft, 1);
  w.addSpacer(6);
  const medium = family === 'medium';
  const def = addLine(w, word.senses[0].def, Font.systemFont(big ? 15 : 13), white, 3);
  // The medium widget is short: show the shorter sentence and let text shrink rather than cut off.
  if (medium) def.minimumScaleFactor = 0.8;
  const use = word.use?.length ? (medium ? word.use.reduce((a, b) => (b.length < a.length ? b : a)) : word.use[0]) : null;
  const example = use ?? word.senses[0].ex?.[0];
  if (big && example) {
    w.addSpacer(4);
    const line = addLine(w, `“${example}”`, Font.italicSystemFont(13), soft, 2);
    if (medium) line.minimumScaleFactor = 0.8;
  }
  if (family === 'large' || family === 'extraLarge') {
    w.addSpacer(12);
    addLine(w, 'RECENT', Font.semiboldSystemFont(10), soft);
    for (const r of recentDailyWords(words, CONFIG.level, CONFIG.topics, isoDate(now), 4).slice(1)) {
      w.addSpacer(4);
      const row = w.addStack();
      row.layoutHorizontally();
      addLine(row, r.word.w, Font.semiboldSystemFont(14), white, 1);
      row.addSpacer(6);
      addLine(row, r.word.senses[0].def, Font.systemFont(13), soft, 1);
    }
  }
  w.addSpacer();
  return w;
}

function lockWidget(family, words, now) {
  const w = new ListWidget();
  if (!words) {
    addLine(w, family === 'accessoryInline' ? 'Lexi: open once online' : NO_WORDS, Font.systemFont(12), null, 3);
    return w;
  }
  const word = todaysWord(words, now);
  if (family === 'accessoryInline') {
    addLine(w, `Lexi · ${word.w}`, Font.systemFont(12));
  } else if (family === 'accessoryCircular') {
    w.addAccessoryWidgetBackground = true;
    const letter = addLine(w, word.w[0].toUpperCase(), new Font('Georgia-Bold', 24));
    letter.centerAlignText();
    const label = addLine(w, 'Lexi', Font.semiboldSystemFont(9));
    label.centerAlignText();
  } else {
    const head = addLine(w, word.w, Font.boldSystemFont(15), null, 1);
    head.minimumScaleFactor = 0.6;
    addLine(w, word.senses[0].def, Font.systemFont(12), null, 2);
  }
  return w;
}

function buildWidget(family, words, now) {
  let w;
  try {
    w = String(family || '').startsWith('accessory') ? lockWidget(family, words, now) : homeWidget(family, words, now);
  } catch (e) {
    w = String(family || '').startsWith('accessory') ? lockWidget(family, null, now) : homeWidget(family, null, now);
  }
  w.refreshAfterDate = nextMidnight(now);
  return w;
}

async function scheduleReminders(words, now) {
  const pending = await Notification.allPending();
  const old = pending.map((n) => n.identifier).filter((id) => id && id.startsWith('lexi-'));
  if (old.length) await Notification.removePending(old);
  if (!CONFIG.reminder.on || !words) return;
  const [hh, mm] = CONFIG.reminder.time.split(':').map(Number);
  let count = 0;
  for (let i = 0; count < REMINDER_DAYS && i <= REMINDER_DAYS; i++) {
    const when = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, hh, mm, 0);
    if (when <= now) continue;
    const day = isoDate(when);
    const word = dailyWord(words, CONFIG.level, CONFIG.topics, day);
    const n = new Notification();
    n.identifier = `lexi-${day}`;
    n.threadIdentifier = 'lexi';
    n.title = `Word of the day: ${word.w}`;
    n.body = `${word.pos} · ${word.senses[0].def}`;
    n.setTriggerDate(when);
    await n.schedule();
    count++;
  }
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function cardHTML(words, now) {
  const word = todaysWord(words, now);
  const sense = word.senses[0];
  const ipa = ipaOf(word);
  const recent = recentDailyWords(words, CONFIG.level, CONFIG.topics, isoDate(now), 4).slice(1);
  const block = (title, body) => `<h3>${title}</h3>${body}`;
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{--a:${CONFIG.accent};--bg:#f6f4ef;--card:#fff;--ink:#1d1c1a;--muted:#6d6a63}
@media (prefers-color-scheme:dark){:root{--bg:#131418;--card:#1d1e24;--ink:#edece8;--muted:#a09d96}}
body{margin:0;padding:24px 18px 40px;background:var(--bg);color:var(--ink);font:17px/1.5 -apple-system,system-ui,sans-serif}
.card{background:var(--card);border-radius:18px;padding:22px}
.eyebrow,h3{font-size:12px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:var(--muted);margin:18px 0 6px}
.eyebrow{margin-top:0}
h1{font:700 40px/1.1 ui-serif,"New York",Georgia,serif;margin:4px 0}
.ipa{color:var(--muted)}
.pos{font:italic 17px ui-serif,Georgia,serif;color:var(--muted)}
.def{font:21px/1.4 ui-serif,"New York",Georgia,serif;margin:10px 0}
blockquote{margin:6px 0;padding-left:12px;border-left:3px solid var(--a);font-style:italic}
.chips span{display:inline-block;border:1px solid #8884;border-radius:99px;padding:3px 10px;margin:0 6px 6px 0;font-size:15px}
.recent div{padding:8px 0;border-bottom:1px solid #8883}.recent b{font-family:ui-serif,Georgia,serif}
p.note{color:var(--muted);font-size:14px;margin-top:20px}
</style></head><body>
<div class="card">
<p class="eyebrow">Word of the day</p>
<h1>${esc(word.w)}</h1>
${ipa ? `<div class="ipa">/${esc(ipa)}/</div>` : ''}
<div class="pos">${esc(word.pos)}</div>
<p class="def">${esc(sense.def)}</p>
${(sense.ex || []).map((e) => `<blockquote>${esc(e)}</blockquote>`).join('')}
${word.use && word.use.length ? `<h3>How to use it</h3><ol>${word.use.map((e) => `<li>${esc(e)}</li>`).join('')}</ol>` : ''}
${word.syn && word.syn.length ? block('Synonyms', `<div class="chips">${word.syn.map((s) => `<span>${esc(s)}</span>`).join('')}</div>`) : ''}
${word.origin ? block('Origin', `<div>${esc(word.origin)}</div>`) : ''}
${word.senses.length > 1 ? block('More meanings', `<ol>${word.senses.slice(1).map((s) => `<li>${esc(s.def)}</li>`).join('')}</ol>`) : ''}
</div>
<h3>Recent words</h3>
<div class="recent">${recent.map((r) => `<div><b>${esc(r.word.w)}</b> — ${esc(r.word.senses[0].def)}</div>`).join('')}</div>
<p class="note">Open Lexi from your Home Screen for quizzes, games and your saved words.</p>
</body></html>`;
}

async function showInApp(words, now) {
  if (!words) {
    const a = new Alert();
    a.title = 'Lexi';
    a.message = `${NO_WORDS}. Check your connection and run the script again.`;
    a.addAction('OK');
    await a.present();
    return;
  }
  const view = new WebView();
  await view.loadHTML(cardHTML(words, now));
  await view.present();
}

const now = new Date();
const words = await loadWords();
try {
  await scheduleReminders(words, now);
} catch (e) {
  // notifications may be unavailable in this context
}
if (config.runsInWidget) {
  Script.setWidget(buildWidget(config.widgetFamily, words, now));
} else {
  await showInApp(words, now);
}
Script.complete();
