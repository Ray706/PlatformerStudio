// Undo/redo for "Move all tiles to Foreground" (PR29.1).
// LAYER_MOVE_CONTENT edits two tile layers in one commit. Undo must restore both
// layers, and the flat Int32Array layer must still be an Int32Array afterwards,
// because the reducer and renderers branch on that type.
// Loads the real editor/state.js in Node. Run: node tests/layer-move-history.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

installEditorStubs();

globalThis.window ??= globalThis;

const { state, commit, undo, redo } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);

const flatMap = () => ({
  width: 2, height: 2, tileSize: 16, bgColor: '#000', entities: [], narrativeNodes: [],
  layers: [
    { id: 'L0', name: 'Ground', type: 'tile', visible: true, locked: false, data: Int32Array.from([1, 0, 2, 0]) },
    { id: 'LF', name: 'Foreground', type: 'tile', visible: true, locked: false, data: Int32Array.from([0, 3, 0, 0]) },
  ],
});

const nestedMap = () => ({
  width: 2, height: 2, tileSize: 16, bgColor: '#000', entities: [], narrativeNodes: [],
  layers: [
    { id: 'L0', name: 'Ground', type: 'tile', visible: true, locked: false, data: [['a', null], [null, 'b']] },
    { id: 'LF', name: 'Foreground', type: 'tile', visible: true, locked: false, data: [[null, 'c'], [null, null]] },
  ],
});

// 1. Flat layers: the move is applied, then undo restores both layers exactly.
state.map = flatMap();
state.activeLayerIndex = 0;
commit('LAYER_MOVE_CONTENT', { from: 0, to: 1 });
assert.deepEqual(Array.from(state.map.layers[0].data), [0, 0, 0, 0], 'source cleared');
assert.deepEqual(Array.from(state.map.layers[1].data), [1, 3, 2, 0], 'foreground receives non-empty source cells');

await undo();
assert.deepEqual(Array.from(state.map.layers[0].data), [1, 0, 2, 0], 'undo restores source');
assert.deepEqual(Array.from(state.map.layers[1].data), [0, 3, 0, 0], 'undo restores foreground');
assert.ok(state.map.layers[0].data instanceof Int32Array, 'undo keeps the flat layer typed');
assert.ok(state.map.layers[1].data instanceof Int32Array, 'undo keeps the foreground typed');

await redo();
assert.deepEqual(Array.from(state.map.layers[0].data), [0, 0, 0, 0], 'redo clears source');
assert.deepEqual(Array.from(state.map.layers[1].data), [1, 3, 2, 0], 'redo reapplies the move');

// 2. Nested row layers: same move, same undo/redo behaviour.
state.map = nestedMap();
state.activeLayerIndex = 0;
commit('LAYER_MOVE_CONTENT', { from: 0, to: 1 });
assert.deepEqual(state.map.layers[0].data, [[null, null], [null, null]], 'nested source cleared');
assert.deepEqual(state.map.layers[1].data, [['a', 'c'], [null, 'b']], 'nested foreground merged');
await undo();
assert.deepEqual(state.map.layers[0].data, [['a', null], [null, 'b']], 'nested undo restores source');
assert.deepEqual(state.map.layers[1].data, [[null, 'c'], [null, null]], 'nested undo restores foreground');

console.log('Layer move history tests passed.');
