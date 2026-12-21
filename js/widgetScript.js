// Builds the Scriptable widget script: template + this app's daily-word code + the user's settings.
import { ACCENTS } from './constants.js';

const CONFIG_MARK = '/*@@CONFIG@@*/';
const DAILY_MARK = '/*@@DAILY@@*/';

export function widgetConfigFromState(state, baseUrl) {
  const accent = (ACCENTS.find((a) => a.id === state.accent) || ACCENTS[0]).hex;
  return {
    dataUrl: new URL('data/words.json', baseUrl).href,
    level: state.level,
    topics: state.topics.slice(),
    voice: state.voice,
    accent,
    reminder: { on: state.reminder.on, time: state.reminder.time },
  };
}

export function buildWidgetScript(template, dailySource, config) {
  if (!template.includes(CONFIG_MARK) || !template.includes(DAILY_MARK)) {
    throw new Error('Widget template marker missing');
  }
  const daily = dailySource.replace(/^export /gm, '');
  return template
    .replace(CONFIG_MARK, () => `const CONFIG = ${JSON.stringify(config)};`)
    .replace(DAILY_MARK, () => daily);
}
