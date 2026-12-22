// A minimal stand-in for Scriptable's API, enough to run the Lexi widget script in Node.
import vm from 'node:vm';

const staticProxy = (cls, make) => new Proxy(cls, {
  get(target, prop, recv) {
    if (prop in target) return Reflect.get(target, prop, recv);
    return (...args) => make(String(prop), ...args);
  },
});

/**
 * Runs `source` as Scriptable would. Options:
 *  family: widget family ('small', 'accessoryInline', ...) or null for an app run
 *  now: Date the script sees as "now"
 *  fetchResult: object returned by Request.loadJSON, or an Error to throw (default: Error)
 *  cacheName: cache file name (default lexi-words.json)
 *  cachedWords: object stored in the cache file before the run
 *  cacheAgeDays: age of that cache file
 *  pending: notifications already scheduled ({identifier})
 */
export async function runScript(source, {
  family = null, now, fetchResult = new Error('offline'), cachedWords, cacheAgeDays = 0, pending = [], cacheName = 'lexi-words.json',
} = {}) {
  const record = { texts: [], widget: null, presentedHTML: null, alerts: [], requests: [], refreshAfter: null };

  class WidgetText {
    constructor(text) { this.text = text; record.texts.push(text); }
    centerAlignText() {}
    leftAlignText() {}
    rightAlignText() {}
  }
  class WidgetImage { constructor(img) { this.image = img; } }
  class WidgetStack {
    constructor() { this.children = []; }
    addText(t) { const x = new WidgetText(String(t)); this.children.push(x); return x; }
    addStack() { const s = new WidgetStack(); this.children.push(s); return s; }
    addImage(img) { const i = new WidgetImage(img); this.children.push(i); return i; }
    addSpacer() { return {}; }
    layoutHorizontally() {}
    layoutVertically() {}
    centerAlignContent() {}
    topAlignContent() {}
    bottomAlignContent() {}
    setPadding() {}
  }
  class ListWidget extends WidgetStack {
    set refreshAfterDate(d) { record.refreshAfter = d; this._refresh = d; }
    get refreshAfterDate() { return this._refresh; }
  }

  class FontBase { constructor(name, size) { this.name = name; this.size = size; } }
  const Font = staticProxy(FontBase, (name, size) => new FontBase(name, size));
  class ColorBase { constructor(hex, alpha = 1) { this.hex = hex; this.alpha = alpha; } static dynamic(light) { return light; } }
  const Color = staticProxy(ColorBase, (name) => new ColorBase(name));
  class LinearGradient { constructor() { this.colors = []; this.locations = []; } }
  class Point { constructor(x, y) { this.x = x; this.y = y; } }
  class Size { constructor(w, hgt) { this.width = w; this.height = hgt; } }

  const files = new Map();
  if (cachedWords) files.set(`/docs/${cacheName}`, { text: JSON.stringify(cachedWords), mtime: new Date(now.getTime() - cacheAgeDays * 86400000) });
  const fm = {
    documentsDirectory: () => '/docs',
    joinPath: (a, b) => `${a}/${b}`,
    fileExists: (p) => files.has(p),
    readString: (p) => files.get(p).text,
    writeString: (p, text) => files.set(p, { text, mtime: new Date(now.getTime()) }),
    modificationDate: (p) => files.get(p).mtime,
  };
  const FileManager = { local: () => fm, iCloud: () => fm };

  class Request {
    constructor(url) { this.url = url; record.requests.push(url); }
    async loadJSON() {
      if (fetchResult instanceof Error) throw fetchResult;
      return JSON.parse(JSON.stringify(fetchResult));
    }
  }

  const store = pending.map((p) => ({ ...p }));
  class Notification {
    constructor() { this.identifier = null; this.title = ''; this.body = ''; this.threadIdentifier = null; this.triggerDate = null; }
    setTriggerDate(d) { this.triggerDate = d; }
    async schedule() {
      const i = store.findIndex((n) => n.identifier === this.identifier);
      if (i >= 0) store.splice(i, 1);
      store.push(this);
    }
    static async allPending() { return store.slice(); }
    static async removePending(ids) {
      for (const id of ids) {
        const i = store.findIndex((n) => n.identifier === id);
        if (i >= 0) store.splice(i, 1);
      }
    }
  }

  class WebView {
    async loadHTML(html) { record.presentedHTML = html; }
    async present() {}
    static async loadHTML(html) { record.presentedHTML = html; }
  }
  class Alert {
    constructor() { this.actions = []; }
    addAction(a) { this.actions.push(a); }
    async present() { record.alerts.push({ title: this.title, message: this.message }); return 0; }
  }

  const Script = { setWidget: (w) => { record.widget = w; }, complete: () => {}, name: () => 'Lexi' };
  const config = { runsInWidget: family !== null, runsInApp: family === null, widgetFamily: family || undefined };

  const fixed = now.getTime();
  class FakeDate extends Date {
    constructor(...a) { if (a.length === 0) super(fixed); else super(...a); }
    static now() { return fixed; }
  }

  const context = vm.createContext({
    ListWidget, Font, Color, LinearGradient, Point, Size, Request, FileManager, Notification, WebView, Alert,
    Script, config, args: { widgetParameter: null }, Device: { locale: () => 'en_GB' }, Date: FakeDate, console,
  });
  await vm.runInContext(`(async () => {\n${source}\n})()`, context);
  record.pending = store;
  return record;
}
