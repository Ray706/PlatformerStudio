// F27.13: dynamic-import recovery. A lazily loaded module (CDN dependency or
// editor chunk) can fail on a flaky network. Retry briefly, then fail with an
// error that names the module, so callers can show a useful message and the
// editor keeps working.
// Between attempts the wait is delayMs * attempt. With the defaults (two attempts)
// there is one 400 ms wait before the second try. The final error's message is the
// user-facing text; the original failure is kept in .cause for logging.
// The /* @vite-ignore */ hint has no effect here: the project has no bundler.
/**
 * @param {string} specifier
 * @param {{ label?: string | null, attempts?: number, delayMs?: number }} [options]
 */
export async function importWithRetry(specifier, { label = null, attempts = 2, delayMs = 400 } = {}) {
  /** @type {any} */
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await import(/* @vite-ignore */ specifier);
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await new Promise(resolve => setTimeout(resolve, delayMs * attempt));
    }
  }
  const reason = lastError?.message || String(lastError);
  const error = /** @type {Error & { moduleSpecifier?: string }} */ (new Error((label || specifier) + ' could not be loaded (' + reason + '). Check the connection and try again.'));
  error.cause = lastError;
  error.moduleSpecifier = specifier;
  throw error;
}

// PR32.11: relative loads of utils/ modules. The URL is resolved from this file's
// own import.meta.url, so callers in editor/ or the root can use the same helper
// without computing a path relative to themselves.
/**
 * @param {string} fileName
 * @param {string} [label]
 */
export function importUtilModule(fileName, label = fileName) {
  return importModuleFrom(import.meta.url, fileName, label);
}

// Resolve a relative path against baseUrl (pass the caller's import.meta.url), then load
// it with retry. Lets any module load its siblings without hand-computing a URL.
/**
 * @param {string} baseUrl
 * @param {string} relativePath
 * @param {string} [label]
 */
export function importModuleFrom(baseUrl, relativePath, label = relativePath) {
  return importWithRetry(new URL(relativePath, baseUrl).href, { label });
}
