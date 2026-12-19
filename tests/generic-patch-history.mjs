// PR35.5: generic JSON-patch history. The real JSON-patch library package (vendored at
// tests/vendor/JSON-patch library.js, v3.1.1, MIT) is loaded, not a stub. Each commit that uses
// the generic patch path is undone and redone, and the affected document is compared
// with the pre-edit fixture text. A redo must reapply the change, and a mutated patch
// direction would make these checks fail.
// Run: node tests/generic-patch-history.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');


installEditorStubs({ jsonPatch: 'vendored' });

globalThis.window ??= globalThis;

const { state, commit, undo, redo, clearHistory, getTileIdFromIndex } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);

// The active level is also a project level, so LEVEL_ADD/LEVEL_DELETE act on the real list.
state.map.id = 'main';
state.map.name = 'Main';
state.map.layers = [
  { id: 'L1', name: 'Ground', type: 'tile', visible: true, solid: true, data: [[null, null], [null, null]] },
];
state.map.width = 2;
state.map.height = 2;
state.map.narrativeNodes = [];
state.map.entities = [];
state.project.levels = [state.map];
state.project.activeLevelId = 'main';
state.project.recordings = [];
state.sprites = [];
state.entityAnimations = {};
state.terrainSets = [];
state.project.name = 'Patch Fixture';

const docText = () => JSON.stringify({
  name: state.project.name,
  levelIds: state.project.levels.map(l => l.id),
  mainNodes: state.map.narrativeNodes,
  terrainSets: state.terrainSets,
  bgColor: state.map.bgColor,
  levelNames: state.project.levels.map(l => l.name),
});

const terrain = (id, name) => ({ id, name, tiles: [], rules: [] });

// One generic commit, undo, redo, undo. The document must return to the pre-edit text each time.
async function roundTrip(label, run, check) {
  const before = docText();
  run();
  const after = docText();
  assert.notEqual(after, before, label + ' should change the document');
  assert.ok(check(), label + ' applied its change');
  await undo();
  assert.equal(docText(), before, label + ' undo restores the pre-edit document');
  await redo();
  assert.equal(docText(), after, label + ' redo reapplies the change');
  await undo();
  assert.equal(docText(), before, label + ' second undo returns to the fixture');
}

const covered = [];
const cover = (label) => covered.push(label);

// Single-step cases.
await roundTrip('PROJECT_RENAME', () => commit('PROJECT_RENAME', 'Renamed Once', true),
  () => state.project.name === 'Renamed Once');
cover('PROJECT_RENAME');

await roundTrip('TERRAIN_SET_ADD', () => commit('TERRAIN_SET_ADD', terrain('t-1', 'Grass'), true),
  () => state.terrainSets.some(s => s.id === 't-1'));
cover('TERRAIN_SET_ADD');

// Terrain update and delete need an existing set to change.
commit('TERRAIN_SET_ADD', terrain('t-2', 'Sand'), false);
commit('TERRAIN_SET_ADD', terrain('t-3', 'Snow'), false);
await roundTrip('TERRAIN_SET_UPDATE', () => commit('TERRAIN_SET_UPDATE', terrain('t-2', 'Sand Dunes'), true),
  () => state.terrainSets.find(s => s.id === 't-2')?.name === 'Sand Dunes');
cover('TERRAIN_SET_UPDATE');

await roundTrip('TERRAIN_SET_DELETE', () => commit('TERRAIN_SET_DELETE', 't-3', true),
  () => !state.terrainSets.some(s => s.id === 't-3'));
cover('TERRAIN_SET_DELETE');

// Narrative branches: add a node, change it, then remove the node's edge with an update.
await roundTrip('NARRATIVE_ADD', () => commit('NARRATIVE_ADD', { id: 'n-1', text: 'Hello', next: [] }, true),
  () => state.map.narrativeNodes.some(n => n.id === 'n-1'));
cover('NARRATIVE_ADD');

// roundTrip leaves the document at its fixture, so the update target is re-added without history.
commit('NARRATIVE_ADD', { id: 'n-1', text: 'Hello', next: [] }, false);
commit('NARRATIVE_ADD', { id: 'n-2', text: 'Branch', next: [] }, false);
await roundTrip('NARRATIVE_UPDATE branch', () => commit('NARRATIVE_UPDATE', { id: 'n-1', changes: { next: ['n-2'] } }, true),
  () => state.map.narrativeNodes.find(n => n.id === 'n-1')?.next?.includes('n-2'));
cover('NARRATIVE_UPDATE branch');

// Level add and delete: the level list and the active level's references are part of the document.
const extra = { id: 'extra', name: 'Extra', width: 2, height: 2, tileSize: 16, layers: [], entities: [], narrativeNodes: [] };
await roundTrip('LEVEL_ADD', () => commit('LEVEL_ADD', extra, true),
  () => state.project.levels.some(l => l.id === 'extra'));
cover('LEVEL_ADD');

commit('LEVEL_ADD', extra, false);
await roundTrip('LEVEL_DELETE', () => commit('LEVEL_DELETE', 'extra', true),
  () => !state.project.levels.some(l => l.id === 'extra'));
cover('LEVEL_DELETE');

// Coalescing: two NARRATIVE_UPDATE commits on the same node and keys share one history entry.
// One undo must return to the text before the first edit, and redo must restore the second value.
const coalesceStart = docText();
commit('NARRATIVE_UPDATE', { id: 'n-1', changes: { text: 'B' } }, true);
const coalesceMid = docText();
commit('NARRATIVE_UPDATE', { id: 'n-1', changes: { text: 'C' } }, true);
const coalesceEnd = docText();
assert.notEqual(coalesceEnd, coalesceMid, 'second coalesced edit changed the document');
await undo();
assert.equal(docText(), coalesceStart, 'one undo reverts both coalesced edits');
await redo();
assert.equal(docText(), coalesceEnd, 'redo restores the last coalesced value');
await undo();
assert.equal(docText(), coalesceStart, 'coalesced edit returns to the fixture');
cover('NARRATIVE_UPDATE coalescing');

// Remote apply: clearHistory() runs when a peer's state is applied, so undo must not revert it.
commit('PROJECT_RENAME', 'Local Before Remote', true);
clearHistory();
const remoteState = docText();
await undo();
assert.equal(docText(), remoteState, 'undo after a remote apply cannot revert the peer state');
commit('PROJECT_RENAME', 'Local After Remote', true);
await undo();
assert.equal(docText(), remoteState, 'a local edit after the remote apply is undoable without touching it');
cover('remote apply (clearHistory)');

// Interleaving: a patch entry, then a non-patch snapshot entry (MAP_SETTINGS_UPDATE), then another patch.
// Each undo must revert only its own edit, so the earlier patch's baseline is not stale.
const start = docText();
commit('TERRAIN_SET_ADD', terrain('t-4', 'Dirt'), true);
const afterTerrain = docText();
commit('MAP_SETTINGS_UPDATE', { bgColor: '#123456' }, true);
const afterBg = docText();
commit('PROJECT_RENAME', 'Interleaved', true);
const afterRename = docText();
assert.match(afterRename, /Interleaved/);

await undo();
assert.equal(docText(), afterBg, 'undo reverts only the rename');
await undo();
assert.equal(docText(), afterTerrain, 'undo reverts only the background colour');
await undo();
assert.equal(docText(), start, 'undo reverts the terrain add');
await redo();
assert.equal(docText(), afterTerrain, 'redo reapplies the terrain add');
await redo();
assert.equal(docText(), afterBg, 'redo reapplies the background colour');
await redo();
assert.equal(docText(), afterRename, 'redo reapplies the rename');
cover('interleaved patch and snapshot entries');

// Full-document snapshots and typed tiles. A patch commit's redo entry is stored as a 'full'
// snapshot (capturePartialSnapshot falls back to captureSnapshot), so redo and the next undo
// both restore through restoreSnapshot. Int32Array tile layers record tile_delta entries
// instead, so typed and patch entries alternate in one history.
state.HAS_TYPED_LAYERS = true;
state.map.layers.push({ id: 'T1', name: 'Typed', type: 'tile', visible: true, solid: false, data: new Int32Array(state.map.width * state.map.height) });
const typedIdx = () => state.map.layers.findIndex(l => l.id === 'T1');
const tileCells = () => {
  const layer = state.map.layers.find(l => l.id === 'T1');
  assert.ok(layer, 'typed layer still exists');
  return Array.isArray(layer.data) ? layer.data.flat() : Array.from(layer.data, i => getTileIdFromIndex(i));
};
const fullText = () => docText() + '|' + JSON.stringify(tileCells());
const expectTyped = label => assert.ok(state.map.layers.find(l => l.id === 'T1').data instanceof Int32Array, label + ' keeps the typed layer');

const typedStart = fullText();
commit('TILE_DRAW', { lIdx: typedIdx(), tx: 0, ty: 0, tileId: 'grass' }, true);
const afterGrass = fullText();
commit('TERRAIN_SET_ADD', terrain('t-5', 'Mud'), true);
const afterMud = fullText();
commit('TILE_DRAW', { lIdx: typedIdx(), tx: 1, ty: 0, tileId: 'stone' }, true);
const afterStone = fullText();
commit('TILE_ERASE', { lIdx: typedIdx(), tx: 0, ty: 0 }, true);
const afterErase = fullText();
assert.equal(new Set([typedStart, afterGrass, afterMud, afterStone, afterErase]).size, 5, 'each interleaved step changes the document');
assert.equal(tileCells()[0], null, 'erase cleared the grass tile');

// Undo walks back through tile_delta, patch and tile_delta entries.
for (const [label, expected] of [['the erase', afterStone], ['the stone draw', afterMud], ['the terrain patch', afterGrass], ['the grass draw', typedStart]]) {
  await undo();
  assert.equal(fullText(), expected, 'undo reverts ' + label);
}
expectTyped('undo to the start');
// Redo walks forward through the same entries.
for (const [label, expected] of [['the grass draw', afterGrass], ['the terrain patch', afterMud], ['the stone draw', afterStone], ['the erase', afterErase]]) {
  await redo();
  assert.equal(fullText(), expected, 'redo reapplies ' + label);
}
expectTyped('redo to the end');
cover('typed tile deltas interleaved with patch entries');

// The 'full' path: undo back past the terrain patch, so its redo entry becomes a full snapshot.
// Redo that entry (the full snapshot moves into history), undo it again, then redo to the end.
await undo(); await undo(); await undo();
assert.equal(fullText(), afterGrass, 'undo reverts the erase, stone and terrain patch');
await redo();
assert.equal(fullText(), afterMud, 'redo of a patch restores the full post-edit document');
await undo();
assert.equal(fullText(), afterGrass, 'undo of a restored full snapshot returns to the pre-edit document');
await redo();
assert.equal(fullText(), afterMud, 'a second redo of the full snapshot is exact');
await redo(); await redo();
assert.equal(fullText(), afterErase, 'redo finishes the chain after the full-snapshot round trip');
expectTyped('full-snapshot round trip');
cover("'full' snapshot redo and undo");

// A new typed edit after undo discards the redo branch; redo must then do nothing.
await undo(); await undo();
assert.equal(fullText(), afterMud, 'rewound to the shared ancestor before branching');
commit('TILE_DRAW', { lIdx: typedIdx(), tx: 1, ty: 1, tileId: 'grass' }, true);
const branch = fullText();
assert.notEqual(branch, afterMud, 'the branch edit changed the document');
await redo();
assert.equal(fullText(), branch, 'redo after a new typed edit does nothing');
await undo();
assert.equal(fullText(), afterMud, 'undo of the branch edit returns to the ancestor');
await undo();
assert.equal(fullText(), afterGrass, 'undo continues on the shared history');
cover('redo branch discarded by a typed edit');

console.log('generic-patch-history: undo and redo through the real JSON-patch library restore the pre-edit document for ' +
  covered.join(', ') + '.');
