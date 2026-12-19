// Undo/redo parity for Overworld commands (F27.2 acceptance).
// Loads the real editor/state.js in Node. JSON-patch library is only used by the
// generic JSON-patch fallback, which Overworld commands never take, so a stub
// resolves it. Run: node tests/overworld-history.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

installEditorStubs();

// Minimal browser globals used by state.js on import.
globalThis.window ??= globalThis;

const { state, commit, undo, redo, normalizeDocument } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);

const freshOverworld = () => ({
  id: 'overworld-test', kind: 'overworld', name: 'Map', width: 4, height: 3, tileSize: 16,
  layers: [{ id: 'L1', name: 'Ground', type: 'tile', visible: true, solid: true, opacity: 1 }],
  nodes: [
    { id: 'a', x: 0, y: 0, label: 'A' },
    { id: 'b', x: 32, y: 0, label: 'B' },
  ],
  connections: [],
  entities: [],
  prefabs: [],
  playerNodeId: 'a',
});

commit('OVERWORLD_SET', freshOverworld(), false);
const ow = () => state.overworld;
const nodePos = id => {
  const node = ow().nodes.find(entry => entry.id === id);
  return node ? { x: node.x, y: node.y } : null;
};
const layerJson = () => JSON.stringify(ow().layers.find(layer => layer.id === 'L1'));

// 1. Settings change: undo restores the old name, redo reapplies it.
commit('OVERWORLD_UPDATE', { name: 'Renamed' });
assert.equal(ow().name, 'Renamed');
await undo();
assert.equal(ow().name, 'Map', 'undo should restore the settings change');
await redo();
assert.equal(ow().name, 'Renamed', 'redo should reapply the settings change');

// 2. Node move: undo returns to the pre-drag position.
const beforeMove = JSON.parse(JSON.stringify(ow()));
commit('OVERWORLD_NODE_MOVE', {
  before: { ...beforeMove },
  changes: [{ id: 'b', x: 64, y: 16 }],
});
assert.deepEqual(nodePos('b'), { x: 64, y: 16 });
await undo();
assert.deepEqual(nodePos('b'), { x: 32, y: 0 }, 'undo should restore the node position');
await redo();
assert.deepEqual(nodePos('b'), { x: 64, y: 16 }, 'redo should reapply the node position');

// 3. Connection change.
commit('OVERWORLD_CONNECTION_ADD', { id: 'c1', from: 'a', to: 'b' });
assert.equal(ow().connections.length, 1);
await undo();
assert.equal(ow().connections.length, 0, 'undo should remove the connection');
await redo();
assert.equal(ow().connections.length, 1, 'redo should restore the connection');

// 4. Tile stroke: one grouped undo step reverses every cell.
const before = layerJson();
commit('OVERWORLD_TILE_STROKE', {
  layerId: 'L1',
  cells: [{ tx: 1, ty: 1, tileId: 'tile-x' }, { tx: 2, ty: 1, tileId: 'tile-x' }],
});
const painted = layerJson();
assert.notEqual(painted, before, 'the stroke should change the layer');
const paintedLayer = ow().layers.find(layer => layer.id === 'L1');
assert.ok(paintedLayer.data[5] && paintedLayer.data[6], 'both stroke cells should be painted');
await undo();
assert.equal(layerJson(), before, 'undo should reverse the whole stroke');
await redo();
assert.equal(layerJson(), painted, 'redo should reapply the whole stroke');

// 5. Independence: undoing the stroke must not revert the later node move.
await undo(); // reverts the stroke (the last undo-able step after redo)
assert.equal(nodePos('b')?.x, 64, 'node move should survive undoing an earlier stroke');

// 6. Document normalization accepts the snapshot shapes used above.
assert.equal(normalizeDocument(freshOverworld(), 'overworld').kind, 'overworld');

console.log('Overworld history tests passed.');
