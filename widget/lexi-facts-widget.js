// Lexi — fact of the day widget for Scriptable.
// Made by Lexi (Settings → Widget & reminder → Set up fact widget → Copy widget script).
// Paste the whole script into a new Scriptable script named "Lexi Facts" and tap ▶ once.
// It shows the same fact as the Lexi app on your Home Screen and Lock Screen.

/*@@CONFIG@@*/

// ---- Daily fact (copied from Lexi's js/daily.js) ----
/*@@DAILY@@*/

// ---- Widget ----
const CACHE_FILE = 'lexi-facts.json';
const MAX_AGE_DAYS = 1;
const NO_FACTS = 'Open Lexi Facts in Scriptable once with internet';

async function loadFacts() {
  const fm = FileManager.local();
  const path = fm.joinPath(fm.documentsDirectory(), CACHE_FILE);
  let cached = null;
  if (fm.fileExists(path)) {
    try {
      const data = JSON.parse(fm.readString(path));
      if (data && Array.isArray(data.facts) && data.facts.length) cached = data.facts;
    } catch (e) {
      cached = null;
    }
  }
  if (cached && Date.now() - fm.modificationDate(path).getTime() < MAX_AGE_DAYS * 86400000) return cached;
  try {
    const data = await new Request(CONFIG.dataUrl).loadJSON();
    if (data && Array.isArray(data.facts) && data.facts.length) {
      fm.writeString(path, JSON.stringify(data));
      return data.facts;
    }
  } catch (e) {
    // offline: fall back to the cache
  }
  return cached;
}

function todaysFact(facts, date) {
  return dailyFact(facts, isoDate(date));
}

function subjectOf(fact) {
  return CONFIG.subjects[fact.subject] || fact.subject;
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
  t.lineLimit = lines;
  return t;
}

function homeWidget(family, facts, now) {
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

  if (!facts) {
    addLine(w, 'Lexi Facts', Font.boldSystemFont(16), white, 1);
    w.addSpacer(6);
    addLine(w, NO_FACTS, Font.systemFont(13), soft, 4);
    return w;
  }

  const fact = todaysFact(facts, now);
  addLine(w, subjectOf(fact).toUpperCase(), Font.semiboldSystemFont(10), soft, 1);
  w.addSpacer(4);
  const title = addLine(w, fact.title, new Font('Georgia-Bold', family === 'small' ? 19 : 24), white, family === 'small' ? 4 : 2);
  title.minimumScaleFactor = 0.6;
  if (family !== 'small') {
    w.addSpacer(6);
    addLine(w, fact.hook, Font.systemFont(14), white, family === 'medium' ? 2 : 3);
  }
  if (family === 'large' || family === 'extraLarge') {
    w.addSpacer(10);
    addLine(w, fact.what, Font.systemFont(13), soft, 8);
    const book = fact.source && fact.source.book;
    if (book) {
      w.addSpacer(8);
      addLine(w, `From ${book}`, Font.italicSystemFont(11), soft, 1);
    }
  }
  w.addSpacer();
  return w;
}

function lockWidget(family, facts, now) {
  const w = new ListWidget();
  if (!facts) {
    addLine(w, family === 'accessoryInline' ? 'Lexi Facts: open once online' : NO_FACTS, Font.systemFont(12), null, 3);
    return w;
  }
  const fact = todaysFact(facts, now);
  if (family === 'accessoryInline') {
    addLine(w, `Fact · ${fact.title}`, Font.systemFont(12), null, 1);
  } else if (family === 'accessoryCircular') {
    w.addAccessoryWidgetBackground = true;
    const letter = addLine(w, subjectOf(fact)[0].toUpperCase(), new Font('Georgia-Bold', 24), null, 1);
    letter.centerAlignText();
    const label = addLine(w, 'Fact', Font.semiboldSystemFont(9), null, 1);
    label.centerAlignText();
  } else {
    const head = addLine(w, fact.title, Font.boldSystemFont(14), null, 2);
    head.minimumScaleFactor = 0.6;
    addLine(w, fact.hook, Font.systemFont(12), null, 2);
  }
  return w;
}

function buildWidget(family, facts, now) {
  let w;
  try {
    w = String(family || '').startsWith('accessory') ? lockWidget(family, facts, now) : homeWidget(family, facts, now);
  } catch (e) {
    w = String(family || '').startsWith('accessory') ? lockWidget(family, null, now) : homeWidget(family, null, now);
  }
  w.refreshAfterDate = nextMidnight(now);
  return w;
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function cardHTML(facts, now) {
  const fact = todaysFact(facts, now);
  const src = fact.source || {};
  const place = [src.chapter, src.section].filter(Boolean).join(' · ');
  const from = [src.book, place].filter(Boolean).join(', ');
  const credit = [src.publisher, src.licence].filter(Boolean).join(' · ');
  const part = (title, body) => `<h3>${esc(title)}</h3>${body}`;
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{--a:${CONFIG.accent};--bg:#f6f4ef;--card:#fff;--ink:#1d1c1a;--muted:#6d6a63}
@media (prefers-color-scheme:dark){:root{--bg:#131418;--card:#1d1e24;--ink:#edece8;--muted:#a09d96}}
body{margin:0;padding:24px 18px 40px;background:var(--bg);color:var(--ink);font:17px/1.5 -apple-system,system-ui,sans-serif}
.card{background:var(--card);border-radius:18px;padding:22px}
.eyebrow,h3{font-size:12px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:var(--muted);margin:18px 0 6px}
.eyebrow{margin-top:0}
h1{font:700 32px/1.15 ui-serif,"New York",Georgia,serif;margin:4px 0}
.hook{font:21px/1.4 ui-serif,"New York",Georgia,serif;margin:10px 0}
li{margin:4px 0}
a{color:var(--a)}
p.note{color:var(--muted);font-size:14px;margin-top:20px}
</style></head><body>
<div class="card">
<p class="eyebrow">${esc(subjectOf(fact))} · Fact of the day</p>
<h1>${esc(fact.title)}</h1>
<p class="hook">${esc(fact.hook)}</p>
${part('What it is', `<p>${esc(fact.what)}</p>`)}
${part('Key points', `<ul>${(fact.points || []).map((p) => `<li>${esc(p)}</li>`).join('')}</ul>`)}
${part('Example', `<p>${esc(fact.example)}</p>`)}
${part('Did you know?', `<p>${esc(fact.didYouKnow)}</p>`)}
${part('Source', `${from ? `<p>From ${esc(from)}</p>` : ''}${credit ? `<p class="note">${esc(credit)}</p>` : ''}${src.url ? `<p><a href="${esc(src.url)}">Read the original section</a></p>` : ''}`)}
</div>
<p class="note">Open Lexi from your Home Screen for all the facts, saved facts and Trivia.</p>
</body></html>`;
}

async function showInApp(facts, now) {
  if (!facts) {
    const a = new Alert();
    a.title = 'Lexi Facts';
    a.message = `${NO_FACTS}. Check your connection and run the script again.`;
    a.addAction('OK');
    await a.present();
    return;
  }
  const view = new WebView();
  await view.loadHTML(cardHTML(facts, now));
  await view.present();
}

const now = new Date();
const facts = await loadFacts();
if (config.runsInWidget) {
  Script.setWidget(buildWidget(config.widgetFamily, facts, now));
} else {
  await showInApp(facts, now);
}
Script.complete();
