// Preferences are optional: blocked storage must never prevent the editor booting.
// Text helpers preserve existing keys; JSON writes use a versioned envelope and
// reads still accept the legacy unwrapped values.
const JSON_VERSION = 1;
let reported = false;

/** @param {unknown} error */
function report(error) {
  if (reported) return;
  reported = true;
  console.warn('[preferences] Browser storage is unavailable; preferences may not persist.', error);
}

/**
 * @param {string} key
 * @param {string | null} [fallback]
 * @returns {string | null}
 */
export function readText(key, fallback = null) {
  try {
    return globalThis.localStorage.getItem(key) ?? fallback;
  } catch (error) {
    report(error);
    return fallback;
  }
}

/**
 * @param {string} key
 * @param {unknown} value
 */
export function writeText(key, value) {
  try {
    globalThis.localStorage.setItem(key, String(value));
    return true;
  } catch (error) {
    report(error);
    return false;
  }
}

/** @param {string} key */
export function removeStored(key) {
  try {
    globalThis.localStorage.removeItem(key);
    return true;
  } catch (error) {
    report(error);
    return false;
  }
}

/**
 * JSON.parse output is untyped; callers narrow it.
 * @param {string} key
 * @param {unknown} [fallback]
 * @returns {any}
 */
export function readJSON(key, fallback = null) {
  const text = readText(key);
  if (text === null) return fallback;
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && Object.hasOwn(parsed, 'psStorageVersion')) {
      return parsed.psStorageVersion === JSON_VERSION && Object.hasOwn(parsed, 'value')
        ? parsed.value : fallback;
    }
    return parsed;
  } catch (error) {
    report(error);
    return fallback;
  }
}

/**
 * @param {string} key
 * @param {unknown} value
 */
export function writeJSON(key, value) {
  try {
    return writeText(key, JSON.stringify({ psStorageVersion: JSON_VERSION, value }));
  } catch (error) {
    report(error);
    return false;
  }
}
