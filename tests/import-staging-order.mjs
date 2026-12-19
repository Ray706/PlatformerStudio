// PR35.4: a project import stages its async steps (sprite decode, MIDI decode) and the storage
// version write before it replaces live state or publishes an event. A failure in any stage
// leaves the previous project exactly as it was, and a retry with the same file succeeds.
// Loads the real editor/state.js (same JSON-patch library stub as project-import-rollback.mjs).
// Run: node tests/import-staging-order.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// The MIDI parser stub fails to evaluate while globalThis.__midiFail is set. Each resolve gets a
// unique URL, so a retry evaluates the module again instead of reusing the failed one.
installEditorStubs({ midi: 'controlled' });

globalThis.window ??= globalThis;

const { state, deserializeMap } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);
const { events } = await import(pathToFileURL(path.join(root, 'utils/events.js')).href);

const level = (id, name, width, height, legacy = false) => ({
  id, name, width, height, tileSize: 16,
  layers: [{ id: id + '-ground', name: 'Ground', visible: true, type: 'tile', solid: true,
    data: Array.from({ length: height }, () => Array(width).fill(legacy ? 0 : null)) }],
  entities: [], narrativeNodes: []
});
const project = (name, levels, extra = {}) => ({
  version: 1,
  project: { name, levels, activeLevelId: levels[0].id },
  sprites: [], sounds: [], tileFlags: {}, tileAnimations: {}, entityAnimations: {}, fxAnimations: {}, entityFxDefaults: {},
  ...extra
});

// Blob URL bookkeeping, so a failed import can be checked for leaked URLs.
const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
globalThis.Image = class {
  width = 1; height = 1;
  set src(url) { queueMicrotask(() => (String(url).startsWith('blob:') ? this.onload?.() : this.onerror?.())); }
};
const created = [];
const revoked = new Set();
const realCreate = URL.createObjectURL;
const realRevoke = URL.revokeObjectURL;
URL.createObjectURL = blob => { const url = realCreate.call(URL, blob); created.push(url); return url; };
URL.revokeObjectURL = url => { revoked.add(url); return realRevoke.call(URL, url); };
const sheet = (id, name) => ({ id, name, blob: new Blob([PNG_1X1], { type: 'image/png' }) });

// Every event a publish step emits. A failed import must emit none of them.
const PUBLISH_EVENTS = ['sprites-changed', 'map-changed', 'zoom-changed', 'force-full-resync', 'project-loaded', 'legacy-layer-migrated'];
function countEvents() {
  const counts = Object.fromEntries(PUBLISH_EVENTS.map(name => [name, 0]));
  const offs = PUBLISH_EVENTS.map(name => events.on(name, () => { counts[name]++; }));
  return { counts, stop: () => offs.forEach(off => off()) };
}

// 1. Baseline project.
const alphaSounds = [{ id: 'a-snd', name: 'Alpha Sound', wave: 'sine' }];
const alphaFlags = { alpha: 1 };
await deserializeMap(project('Alpha', [level('a-1', 'Alpha 1', 4, 3)], { sounds: alphaSounds, tileFlags: alphaFlags }), { origin: 'test' });
const alpha = {
  name: state.project.name, sounds: state.sounds, tileFlags: state.tileFlags, sprites: state.sprites,
  midiFiles: state.midiFiles, mapWidth: state.map.width, storage: storage.get('ps_storage_version')
};
assert.equal(alpha.name, 'Alpha');
assert.equal(state.isProcessingAssets, false);

const sameLive = () => {
  assert.equal(state.project.name, alpha.name, 'project name is the previous one');
  assert.deepEqual(state.sounds, alpha.sounds, 'sounds are the previous ones');
  assert.deepEqual(state.tileFlags, alpha.tileFlags, 'tile flags are the previous ones');
  assert.equal(state.sprites, alpha.sprites, 'sprite list is the previous array');
  assert.equal(state.midiFiles, alpha.midiFiles, 'MIDI list is the previous array');
  assert.equal(state.map.width, alpha.mapWidth, 'map is the previous one');
  assert.equal(state.isProcessingAssets, false, 'assets flag cleared');
};

// 2. MIDI decode fails after sprites are decoded and the import has been staged.
{
  const beta = project('Beta', [level('b-1', 'Beta 1', 9, 9, true)], {
    sprites: [sheet(901, 'Hero')],
    sounds: [{ id: 'b-snd', name: 'Beta Sound', wave: 'sine' }],
    tileFlags: { beta: 2 },
    midiFiles: [{ id: 'm1', name: 'Song', bytes: [1, 2, 3] }],
  });
  globalThis.__midiFail = true;
  created.length = 0;
  const watch = countEvents();
  await assert.rejects(deserializeMap(beta, { origin: 'test' }), /MIDI parser could not be loaded/);
  watch.stop();
  globalThis.__midiFail = false;
  sameLive();
  assert.equal(created.length, 1, 'the sprite sheet created one blob URL');
  for (const url of created) assert.ok(revoked.has(url), 'blob URL from the failed import is revoked: ' + url);
  for (const [name, n] of Object.entries(watch.counts)) assert.equal(n, 0, name + ' is not emitted by a failed import');
  assert.equal(storage.get('ps_storage_version'), alpha.storage, 'storage version untouched');
}

// 3. The same file succeeds once the MIDI parser loads, and publishes everything.
{
  const beta = project('Beta', [level('b-1', 'Beta 1', 9, 9, true)], {
    sprites: [sheet(901, 'Hero')],
    sounds: [{ id: 'b-snd', name: 'Beta Sound', wave: 'sine' }],
    tileFlags: { beta: 2 },
    midiFiles: [{ id: 'm1', name: 'Song', bytes: [1, 2, 3] }],
  });
  await deserializeMap(beta, { origin: 'test' });
  assert.equal(state.project.name, 'Beta');
  assert.equal(state.map.width, 9);
  assert.equal(state.sounds[0].id, 'b-snd');
  assert.deepEqual(state.tileFlags, { beta: 2 });
  assert.equal(state.sprites.length, 1);
  assert.equal(state.midiFiles.length, 1);
  assert.equal(state.midiFiles[0].type, 'midi');
  assert.equal(storage.get('ps_storage_version'), '4', 'legacy layers mark the storage version');
  assert.equal(state.isProcessingAssets, false);
}

// 4. A failure after the storage version is written puts the previous version back.
{
  const before = { name: state.project.name, storage: storage.get('ps_storage_version') };
  storage.set('ps_storage_version', '3');
  const legacy = project('Gamma', [level('g-1', 'Gamma 1', 6, 2, true)]);
  const off = events.on('force-full-resync', () => {
    if (!off.fired) { off.fired = true; throw new Error('injected failure at force-full-resync'); }
  });
  await assert.rejects(deserializeMap(legacy, { origin: 'test' }), /injected failure at force-full-resync/);
  off();
  assert.equal(state.project.name, 'Beta', 'live project is the one before the failed import');
  assert.equal(storage.get('ps_storage_version'), '3', 'storage version restored after rollback');
  assert.ok(before.name);
  // A retry parses the file again (the failed import converted the layers in place), then imports cleanly.
  await deserializeMap(project('Gamma', [level('g-1', 'Gamma 1', 6, 2, true)]), { origin: 'test' });
  assert.equal(state.project.name, 'Gamma');
  assert.equal(storage.get('ps_storage_version'), '4');
}

console.log('import-staging-order: MIDI and storage failures leave the previous project; retries publish.');
