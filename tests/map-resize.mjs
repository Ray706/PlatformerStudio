// PR34.1: map resize is an undoable MAP_RESIZE command with validated sizes, and
// loaded documents are clamped to MAX_DOCUMENT_DIMENSION. Loads the real
// editor/state.js in Node. Run: node tests/map-resize.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Map edits in this suite never take the JSON-patch fallback, so a stub that throws
// proves the MAP_RESIZE and MAP_SETTINGS_UPDATE history paths do not reach it.
installEditorStubs();

globalThis.window ??= globalThis;

const schema = await import(pathToFileURL(path.join(root, 'utils/document-schema.js')).href);
const { state, commit, undo, redo, resizeMap, resizeOverworld, normalizeDocument, deserializeMap } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);
const { MAX_DOCUMENT_DIMENSION, validateDocumentSchema } = schema;

const grid = (w, h, fill = null) => Array.from({ length: h }, () => new Array(w).fill(fill));
const bootstrap = (layers) => {
  state.map = normalizeDocument({ id: 'lvl', name: 'L', width: 4, height: 3, layers }, 'level');
  state.project = { ...(state.project || {}), levels: [state.map], activeLevelId: 'lvl' };
};

// 1. Array-based tile layer: resize keeps painted cells and fills new ones with null.
bootstrap([{ id: 'L1', name: 'Ground', type: 'tile', data: grid(4, 3) }]);
state.map.layers[0].data[1][2] = 'tile-a';
assert.equal(resizeMap(6, 5), true);
assert.equal(state.map.width, 6);
assert.equal(state.map.height, 5);
assert.equal(state.map.layers[0].data.length, 5);
assert.ok(state.map.layers[0].data.every(row => row.length === 6), 'every row resized');
assert.equal(state.map.layers[0].data[1][2], 'tile-a', 'painted cell kept');
assert.equal(state.map.layers[0].data[4][5], null, 'new cell empty');

// 2. Undo restores the previous size and cells; redo reapplies the resize.
await undo();
assert.equal(state.map.width, 4, 'undo restores width');
assert.equal(state.map.height, 3, 'undo restores height');
assert.equal(state.map.layers[0].data.length, 3);
assert.equal(state.map.layers[0].data[1][2], 'tile-a');
await redo();
assert.equal(state.map.width, 6, 'redo reapplies width');
assert.equal(state.map.layers[0].data[4].length, 6);

// 3. A bg-colour change committed before a resize is not reverted by undoing the resize.
bootstrap([{ id: 'L1', name: 'Ground', type: 'tile', data: grid(4, 3) }]);
commit('MAP_SETTINGS_UPDATE', { bgColor: '#222222' });
resizeMap(7, 7);
await undo();
assert.equal(state.map.width, 4, 'resize undone first');
assert.equal(state.map.bgColor, '#222222', 'earlier command survives the undo');

// 4. Typed (Int32Array) layer keeps its tile ids and its typed storage.
bootstrap([{ id: 'L1', name: 'Typed', type: 'tile', data: new Int32Array(12) }]);
state.map.layers[0].data[1 * 4 + 1] = 7; // row 1, col 1: stays inside 2x2
state.map.layers[0].data[1 * 4 + 3] = 9; // row 1, col 3: falls outside 2x2
assert.equal(resizeMap(2, 2), true);
assert.ok(state.map.layers[0].data instanceof Int32Array, 'typed storage kept');
assert.equal(state.map.layers[0].data.length, 4);
assert.equal(state.map.layers[0].data[1 * 2 + 1], 7, 'in-bounds tile id copied');
assert.deepEqual([...state.map.layers[0].data], [0, 0, 0, 7], 'out-of-bounds tile id dropped');

// 5. Sizes outside the limits are refused and change nothing.
bootstrap([{ id: 'L1', name: 'Ground', type: 'tile', data: grid(4, 3) }]);
const before = state.map.layers[0].data;
for (const [w, h] of [[1e5, 1e5], [MAX_DOCUMENT_DIMENSION + 1, 3], [0, 3], [3, -2], ['x', 3]]) {
  assert.equal(resizeMap(w, h), false, `refused ${w}x${h}`);
}
assert.equal(state.map.width, 4);
assert.equal(state.map.height, 3);
assert.equal(state.map.layers[0].data, before, 'layer data untouched');
assert.equal(resizeMap(MAX_DOCUMENT_DIMENSION, 1), true, 'the limit itself is allowed');
await undo();

// 6. Loading clamps oversized dimensions and the validator reports them as a warning.
const huge = normalizeDocument({ id: 'big', name: 'Big', width: 1e6, height: 2, layers: [] }, 'level');
assert.equal(huge.width, MAX_DOCUMENT_DIMENSION, 'width clamped on load');
assert.equal(huge.height, 2);
assert.deepEqual(
  validateDocumentSchema({ id: 'big', name: 'Big', width: 1e6, height: 2, layers: [] }, 'level').map(i => i.code),
  ['dimension-too-large']
);
assert.deepEqual(validateDocumentSchema(huge, 'level'), [], 'clamped document validates clean');

// 7. Legacy layer type "entities" is rewritten to "entity"; an inherited property name is not.
const legacy = normalizeDocument({ id: 'x', name: 'X', width: 2, height: 2, layers: [
  { id: 'E', name: 'Entities', type: 'entities', data: grid(2, 2) },
  { id: 'C', name: 'Odd', type: 'constructor', data: grid(2, 2) },
] }, 'level');
assert.equal(legacy.layers[0].type, 'entity');
assert.equal(legacy.layers[1].type, 'constructor', 'inherited property name is not an alias');

// 8. An unknown placement mode is repaired to grid.
const placed = normalizeDocument({ id: 'p', name: 'P', width: 2, height: 2, layers: [
  { id: 'T', name: 'T', type: 'tile', placementMode: 'diagonal', data: grid(2, 2) },
] }, 'level');
assert.equal(placed.layers[0].placementMode, 'grid');

// 9. Overworld resize is an undoable OVERWORLD_SET command with the same size rules.
const ow = state.overworld;
const ow0 = { w: ow.width, h: ow.height };
assert.equal(resizeOverworld(ow0.w + 2, ow0.h + 1), true, 'overworld resize accepted');
assert.equal(state.overworld.width, ow0.w + 2);
assert.ok(state.overworld.layers.every(l => (l.data?.length ?? l.height ?? state.overworld.height) >= 0));
assert.equal(resizeOverworld(1e5, 1e5), false, 'overworld size cap enforced');
await undo();
assert.equal(state.overworld.width, ow0.w, 'overworld undo restores width');
assert.equal(state.overworld.height, ow0.h, 'overworld undo restores height');

// 10. The per-side cap must not admit multi-gigabyte documents. Refusals
// precede revision, dirty flags, history and allocation, including direct commands.
bootstrap([{ id: 'L1', type: 'tile', data: grid(4, 3) }]);
const beforeBudget = { map: state.map, data: state.map.layers[0].data, revision: state.revision, dirty: state.isDirty };
assert.equal(resizeMap(MAX_DOCUMENT_DIMENSION, MAX_DOCUMENT_DIMENSION), false);
assert.equal(resizeOverworld(MAX_DOCUMENT_DIMENSION, MAX_DOCUMENT_DIMENSION), false);
assert.throws(() => commit('MAP_RESIZE', { width: MAX_DOCUMENT_DIMENSION, height: MAX_DOCUMENT_DIMENSION }), /allocation limit/);
assert.equal(state.revision, beforeBudget.revision);
assert.equal(state.isDirty, beforeBudget.dirty);
assert.equal(state.map.layers[0].data, beforeBudget.data);
assert.throws(() => normalizeDocument({ width: MAX_DOCUMENT_DIMENSION, height: MAX_DOCUMENT_DIMENSION }), /allocation limit/);
await assert.rejects(deserializeMap({ project: { levels: [{ width: MAX_DOCUMENT_DIMENSION, height: MAX_DOCUMENT_DIMENSION }] } }), /allocation limit/);
assert.equal(state.map, beforeBudget.map, 'oversized import must not replace the live map');
assert.equal(state.isProcessingAssets, false, 'preflight refusal must not lock asset processing');
assert.equal(schema.isWithinDocumentBudget(2048, 256, 7), true, 'large benchmark remains supported');
assert.equal(schema.isWithinDocumentBudget(2048, 256, 9), false, 'layer count participates in the budget');
assert.equal(schema.isWithinDocumentBudget(1, 1, Infinity), false);

// 11. Changing the overworld row stride preserves cell coordinates.
state.overworld = normalizeDocument({ width: 4, height: 3, layers: [{ id: 'ow-grid', type: 'tile', data: new Int32Array(12) }] }, 'overworld');
state.overworld.layers[0].data[6] = 7;
assert.equal(resizeOverworld(6, 4), true);
assert.equal(state.overworld.layers[0].data[8], 7, 'cell (2,1) stays at (2,1)');
assert.equal(state.overworld.layers[0].data[6], 0, 'old flat index is not reused');
await undo();
assert.equal(state.overworld.layers[0].data[6], 7);

console.log('map-resize: all checks passed (including allocation preflight and overworld stride)');
