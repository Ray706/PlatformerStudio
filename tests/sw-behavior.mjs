// Exercise the real service worker's fetch/activate handlers without a browser.
// This proves cache keys and rejection handling, not a cold offline browser boot.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const listeners = {};
const origin = 'https://studio.example';
const entries = new Map();
const removed = [];
const canonical = request => typeof request === 'string' ? new URL(request, origin).href : request.url;
const cache = {
  match: async request => entries.get(canonical(request)),
  put: async (request, response) => { entries.set(canonical(request), response); }
};
let online = false;
let fetches = 0;
const sandbox = {
  Request, URL, console,
  self: {
    location: { origin }, clients: { claim: async () => {} },
    addEventListener: (name, fn) => { listeners[name] = fn; }
  },
  caches: {
    open: async () => cache,
    keys: async () => ['another-app-cache', 'platformer-studio-v1', 'platformer-studio-v74'],
    delete: async name => removed.push(name)
  },
  fetch: async () => {
    fetches++;
    if (!online) throw new Error('offline');
    return { ok: true, clone() { return this; } };
  }
};
vm.createContext(sandbox);
vm.runInContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), sandbox);
const fetchRequest = async (url, options = {}) => {
  let response;
  const pending = [];
  const request = { method: 'GET', mode: 'cors', url: origin + url, ...options };
  listeners.fetch({
    request, respondWith: value => { response = value; },
    waitUntil: promise => pending.push(promise)
  });
  const result = await response;
  await Promise.all(pending);
  return result;
};
entries.set(origin + '/app.js', { marker: 'precache app' });
await assert.rejects(fetchRequest('/app.js?build=current'), /offline/, 'cached application code must never override a versioned revision');
await assert.rejects(fetchRequest('/styles.css'), /offline/, 'CSS must not be served stale');
entries.set(origin + '/asset.png', { marker: 'cached image' });
assert.equal((await fetchRequest('/asset.png')).marker, 'cached image', 'background refresh rejection is handled offline');
entries.set(origin + '/index.html', { marker: 'offline page' });
await assert.rejects(fetchRequest('/unvisited', { mode: 'navigate' }), /offline/, 'HTML must not be served from an older revision');
const beforeAPI = fetches;
assert.equal(await fetchRequest('/api/project'), undefined, 'API traffic is not intercepted');
assert.equal(fetches, beforeAPI);
online = true;
await fetchRequest('/app.js?build=next');
assert.equal(entries.get(origin + '/app.js').marker, 'precache app', 'network code never writes the asset cache');
assert.equal(entries.has(origin + '/app.js?build=next'), false, 'query variants cannot grow the module cache');
const pending = [];
listeners.activate({ waitUntil: promise => pending.push(promise) });
await Promise.all(pending);
assert.deepEqual(removed, ['platformer-studio-v1', 'platformer-studio-v74'], 'activation removes older platformer caches and preserves unrelated application caches');
console.log('sw-behavior: no stale HTML/JS/CSS, cached assets, background failures, API bypass, and cache ownership passed');
