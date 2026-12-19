// F27.1: overworld tile selection is view state. Committing a selection must not add
// an undo step, bump the project to dirty, or undo the last real edit. Loads the real
// editor/state.js. Run: node tests/overworld-selection.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

installEditorStubs();

globalThis.window ??= globalThis;

const { state, commit, undo } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);

const fixture = () => ({
  id: 'overworld-selection', kind: 'overworld', name: 'Map', width: 4, height: 3, tileSize: 16,
  layers: [{ id: 'L1', name: 'Ground', type: 'tile', visible: true, solid: true, opacity: 1 }],
  nodes: [], connections: [], entities: [], prefabs: [], playerNodeId: null,
});

// Seed the document as bootstrap does: untracked, so the baseline is clean.
commit('OVERWORLD_SET', fixture(), false);
state.isDirty = false;
state.hasUserChanges = false;

// A real tracked edit first, so undo has something to reverse.
commit('OVERWORLD_UPDATE', { name: 'Renamed' });
assert.equal(state.overworld.name, 'Renamed');
assert.equal(state.isDirty, true, 'a tracked edit marks the project dirty');

// Clean save point, then a selection-only change.
state.isDirty = false;
state.hasUserChanges = false;
const revisionBefore = state.revision;
const selection = { x: 0, y: 0, w: 2, h: 2 };
commit('OVERWORLD_UPDATE', { selection }, false);

assert.deepEqual(state.overworld.selection, selection, 'the selection is applied');
assert.equal(state.isDirty, false, 'selecting does not dirty the project');
assert.equal(state.hasUserChanges, false, 'selecting is not a user edit');
assert.ok(state.revision > revisionBefore, 'the applied change still advances the revision');

// Undo must reverse the rename, not the selection, because selection added no history step.
await undo();
assert.equal(state.overworld.name, 'Map', 'undo reverses the last real edit, not the selection');

console.log('overworld-selection: selection is untracked; undo skips it');
