/**
 * Small runtime locale service.
 *
 * The editor is deliberately dependency-free, so translations are loaded from
 * plain JSON files at runtime. `t()` always returns the English fallback until
 * a locale has loaded, which keeps the first paint synchronous.
 */
import { events } from './events.js';

const DEFAULT_LOCALE = 'en';
/** @type {Map<string, Record<string, string>>} */
const localeCache = new Map();
let activeLocale = DEFAULT_LOCALE;
/** @type {Record<string, string>} */
let messages = {};

/**
 * @param {string} value
 * @param {Record<string, unknown>} [variables]
 */
function interpolate(value, variables = {}) {
  return value.replace(/\{(\w+)\}/g, (_, key) =>
    variables[key] === undefined ? `{${key}}` : String(variables[key])
  );
}

/**
 * @param {string} key
 * @param {string} [fallback]
 * @param {Record<string, unknown>} [variables]
 */
export function t(key, fallback = key, variables = {}) {
  const value = messages[key] || fallback;
  return interpolate(value, variables);
}

export function getLocale() {
  return activeLocale;
}

/** @param {string} [locale] */
export async function loadLocale(locale = DEFAULT_LOCALE) {
  if (localeCache.has(locale)) {
    messages = localeCache.get(locale) ?? {};
    activeLocale = locale;
    events.emit('locale-changed', locale);
    return messages;
  }

  try {
    const response = await fetch(`./locales/${encodeURIComponent(locale)}.json`);
    if (!response.ok) throw new Error(`Locale ${locale} returned ${response.status}`);
    const loaded = await response.json();
    localeCache.set(locale, loaded);
    messages = loaded;
    activeLocale = locale;
    events.emit('locale-changed', locale);
  } catch (error) {
    console.warn('[i18n] Failed to load locale:', locale, error);
    if (locale !== DEFAULT_LOCALE) return loadLocale(DEFAULT_LOCALE);
  }
  return messages;
}

/** @param {string} locale */
export async function setLocale(locale) {
  return loadLocale(locale);
}

// Keep the editor usable immediately, even when the locale file is offline.
loadLocale(DEFAULT_LOCALE);
