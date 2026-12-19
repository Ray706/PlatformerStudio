// One place for optional diagnostics. Document write authorization lives in
// doc-guard's lexical scopes; no global flag can bypass it.
export const __DEV__ = typeof location !== 'undefined' &&
  ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

export function devcheckEnabled(loc = globalThis.location) {
  try {
    return new URLSearchParams(loc?.search || '').has('devcheck');
  } catch {
    return false;
  }
}

/** @type {Readonly<Record<string, string>>} */
const HOOK_NAMES = Object.freeze({
  state: '__psState',
  timings: '__platformerTimings'
});

/**
 * @param {string} name
 * @param {unknown} value
 */
export function exposeDevHook(name, value) {
  if (!(__DEV__ || devcheckEnabled()) || !globalThis.window || !Object.hasOwn(HOOK_NAMES, name)) return;
  const win = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (globalThis.window));
  win[HOOK_NAMES[name]] = value;
}

/** @param {...unknown} args */
export function debugLog(...args) {
  if (__DEV__ || devcheckEnabled()) console.log(...args);
}
