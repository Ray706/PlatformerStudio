// PR33.3: development-only runtime guard for document roots.
//
// The static scan (tests/state-direct-writes.mjs) catches direct writes in source.
// This module is the runtime backstop: with `?devcheck` in the URL, any write to a
// document root (project, map, overworld, sounds, sprites) made outside a trusted
// scope throws, and the write is recorded in globalThis.__docViolations.
//
// Trusted scope: commit(), undo(), redo(), and the load/normalize/switch paths in
// editor/state.js run inside trusted() / trustedAsync(). A depth counter tracks them,
// so only writes made by editor code outside those paths are reported.
//
// Limits (documented, not hidden):
//  * Only the root value and its direct properties are guarded. Nested writes such as
//    state.map.layers[0].name = x are covered by the static scan, not by this guard.
//  * Typed arrays are not wrapped (a Proxy breaks their internal slots).
//  * While a trustedAsync() body is awaiting, its trust covers code that runs meanwhile.
//  * Proxied roots are not identical (===) to the raw objects inside project.levels.
//    Enable the guard only for debugging, never for shipping.
//
// Dependency-free and DOM-free, so tests/doc-guard.mjs can load it in Node.

import { devcheckEnabled } from './dev-flags.js';
export { devcheckEnabled };

let trustedDepth = 0;

/** True only inside a lexical trusted scope. A global cannot grant write access. */
export function isTrustedWrite() {
  return trustedDepth > 0;
}

/** Runs fn inside a trusted scope and returns its result. */
/** @param {(...args: any[]) => any} fn */
export function trusted(fn) {
  trustedDepth++;
  try {
    return fn();
  } finally {
    trustedDepth--;
  }
}

/** Runs fn inside a trusted scope until the promise it returns settles. */
/** @param {(...args: any[]) => any} fn */
export function trustedAsync(fn) {
  trustedDepth++;
  let pending;
  try {
    pending = Promise.resolve(fn());
  } catch (error) {
    trustedDepth--;
    throw error;
  }
  return pending.finally(() => {
    trustedDepth--;
  });
}

const MAX_RECORDED_VIOLATIONS = 100;

/** Default reporter: records the violation on globalThis and throws. */
/** @param {string} message */
export function reportViolation(message) {
  const list = /** @type {any} */ (globalThis).__docViolations ||= [];
  list.push({ at: Date.now(), message });
  if (list.length > MAX_RECORDED_VIOLATIONS) list.shift();
  throw new Error('[devcheck] ' + message);
}

// Maps each guard proxy to the object it wraps. A Proxy cannot be structuredClone()d or
// stored in IndexedDB, so save paths call unguard() on guarded roots first.
const proxyTargets = new WeakMap();

/** Returns the raw object behind a guard proxy, or the value unchanged. */
/** @param {any} value */
export function unguard(value) {
  return (value && typeof value === 'object' && proxyTargets.get(value)) || value;
}

/**
 * @param {any} value
 * @param {string} name
 * @param {(message: string) => void} report
 */
function guardValue(value, name, report) {
  if (!value || typeof value !== 'object' || ArrayBuffer.isView(value)) return value;
  const proxy = new Proxy(value, {
    set(obj, prop, next) {
      if (!isTrustedWrite()) report(`state.${name}.${String(prop)} written outside commit()`);
      obj[prop] = next;
      return true;
    },
    deleteProperty(obj, prop) {
      if (!isTrustedWrite()) report(`state.${name}.${String(prop)} deleted outside commit()`);
      delete obj[prop];
      return true;
    }
  });
  proxyTargets.set(proxy, value);
  return proxy;
}

/**
 * Guards the named keys of target. Reassigning a key, or writing or deleting a
 * property of its value, outside a trusted scope calls report(message).
 * Does nothing when enabled is false, so production builds pay no cost.
 */
const guardedKeys = new WeakMap();

/**
 * @param {any} target
 * @param {string[]} keys
 * @param {{ enabled?: boolean, report?: (message: string) => void }} [options]
 */
export function installDocumentGuard(target, keys, { enabled = true, report = reportViolation } = {}) {
  if (!enabled || !target) return target;
  const done = guardedKeys.get(target) ?? new Set();
  guardedKeys.set(target, done);
  for (const key of keys) {
    // Idempotent: a second install must not wrap an already-guarded value again.
    if (done.has(key)) continue;
    const descriptor = Object.getOwnPropertyDescriptor(target, key);
    if (descriptor && !descriptor.configurable) continue;
    done.add(key);
    let value = guardValue(target[key], key, report);
    Object.defineProperty(target, key, {
      configurable: true,
      enumerable: true,
      get: () => value,
      set(next) {
        if (!isTrustedWrite()) report(`state.${key} reassigned outside commit()`);
        value = guardValue(next, key, report);
      }
    });
  }
  return target;
}
