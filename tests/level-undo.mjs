// PR32.4: undo and redo for level commands that use snapshot history. Each case
// makes one tracked commit, undoes it, redoes it, and compares the affected document
// field with JSON text. NARRATIVE_UPDATE, TERRAIN_SET_* and other commands that use
// the generic JSON-patch history path need the real JSON-patch library package, which
// is not available in Node. They stay in the browser checklist (PR32.4).
// Run: node tests/level-undo.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

installEditorStubs();

globalThis.window ??= globalThis;

const store = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);
const { state } = store;

// A small level document with two layers, so LAYER_UPDATE has a target.
store.commit('MAP_SETTINGS_UPDATE', { name: 'Undo Level' }, false);
state.map.layers = [
  { id: 'L1', name: 'Ground', type: 'tile', visible: true, solid: true, data: [[null, null], [null, null]] },
  { id: 'L2', name: 'Decor', type: 'tile', visible: true, solid: false, data: [[null, null], [null, null]] },
];
state.map.width = 2;
state.map.height = 2;
state.sprites = [{ id: 'spr-1', name: 'Crate', dataUrl: 'data:image/png;base64,AA==', tiles: [] }];
state.entityAnimations = {};

const cases = [
  {
    action: 'LAYER_UPDATE', payload: { idx: 1, changes: { name: 'Renamed Decor', opacity: 0.5 } },
    read: () => JSON.stringify(state.map.layers.map(l => ({ id: l.id, name: l.name, opacity: l.opacity }))),
  },
  {
    action: 'ENTITY_ANIMATION_SET', payload: { prefix: 'walk', states: { idle: [1, 2], run: [3, 4] } },
    read: () => JSON.stringify(state.entityAnimations),
  },
  {
    action: 'SPRITE_DELETE', payload: 'spr-1',
    read: () => JSON.stringify(state.sprites.map(s => s.id)),
  },
];

const results = [];
for (const spec of cases) {
  const before = spec.read();
  store.commit(spec.action, spec.payload, true);
  const after = spec.read();
  assert.notEqual(after, before, spec.action + ' should change the document');
  await store.undo();
  assert.equal(spec.read(), before, spec.action + ' undo should restore the document');
  await store.redo();
  assert.equal(spec.read(), after, spec.action + ' redo should reapply the change');
  // Leave the next case from the same starting point.
  await store.undo();
  results.push(spec.action);
}
console.log('Level undo tests passed for ' + results.join(', ') + '.');
