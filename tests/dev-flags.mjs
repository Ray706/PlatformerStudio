// Source-text contract (PR60.2): static policy over the source: debug globals must go through dev-flags.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { exposeDevHook, devcheckEnabled, __DEV__ } from '../utils/dev-flags.js';

globalThis.window = {};
globalThis.location = { hostname: 'published.example', search: '' };
assert.equal(__DEV__, false);
exposeDevHook('state', {});
exposeDevHook('timings', () => {});
assert.deepEqual(window, {}, 'published page exposes no debug globals');
location.search = '?devcheck';
const fixture = {};
exposeDevHook('state', fixture);
assert.equal(window.__psState, fixture);
exposeDevHook('arbitrary', true);
assert.equal(window.arbitrary, undefined, 'debug hook names are allowlisted');
assert.equal(devcheckEnabled({ search: '?other=devcheck' }), false);
const root = new URL('../', import.meta.url);
for (const file of ['app.js', ...['editor', 'utils'].flatMap(dir =>
  readdirSync(new URL(dir + '/', root)).filter(name => name.endsWith('.js')).map(name => `${dir}/${name}`))]) {
  const source = readFileSync(new URL(file, root), 'utf8');
  assert(!/window\??\.__\w+\s*=/.test(source), `${file} must register debug globals through dev-flags`);
  assert(!/\.__(?:IMMUTABLE_OVERRIDE)\b/.test(source), `${file} must not use the retired write override`);
}
console.log('dev-flags: production hooks, opt-in hooks, and source inventory passed');
