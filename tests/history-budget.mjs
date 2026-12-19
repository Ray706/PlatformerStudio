// PR35.2: undo history memory budget through the real editor/state.js and the real JSON-patch library.
// Run: node tests/history-budget.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');


installEditorStubs({ jsonPatch: 'vendored' });

globalThis.window ??= globalThis;

const { state, commit, undo, redo, clearHistory } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);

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

const covered = ['history character budget'];
const cover = (l) => covered.push(l);

const docName = () => state.project.name;
const fixtureName = 'Patch Fixture';
state.project.name = fixtureName;
state.map.narrativeNodes = [];
state.terrainSets = [];

// 40 renames of ~3M characters each. The whole history would hold ~120M characters, above the
// budget, so the oldest entries must be dropped while the newest edit stays undoable.
const COUNT = 40;
const names = Array.from({ length: COUNT }, (_, i) => 'N' + i + 'x'.repeat(3_000_000));
for (const name of names) commit('PROJECT_RENAME', name, true);
assert.equal(docName(), names[COUNT - 1], 'all renames applied');

let undone = 0;
while (undone < COUNT + 5) {
  const before = docName();
  await undo();
  if (docName() === before) break;
  undone++;
}
assert.ok(undone > 0, 'at least the newest edit is undoable');
assert.ok(undone < COUNT, 'oldest entries were dropped to fit the budget (' + undone + ' kept)');
const expected = COUNT - undone - 1 >= 0 ? names[COUNT - undone - 1] : fixtureName;
assert.equal(docName(), expected, 'after ' + undone + ' undos the document matches the oldest kept state');
cover('oldest entries dropped');

// Redo still reapplies the newest kept step after the budget trim.
await redo();
assert.equal(docName(), undone === 0 ? names[COUNT - 1] : names[COUNT - undone], 'redo reapplies the next kept edit');
cover('redo after trim');

// Redo entries count toward the budget. Undo stores each undone patch edit as a 'full' redo
// snapshot that carries the whole document, so small edits made beside a large node leave small
// history entries but ~3M-character redo entries.
clearHistory();
state.map.narrativeNodes = [{ type: 'dialogue', id: 'big', text: 'y'.repeat(3_000_000), next: [] }];
const SMALL = 40;
for (let i = 0; i < SMALL; i++) commit('TERRAIN_SET_ADD', { id: 't-' + i, name: 'T' + i, tiles: [], rules: [] }, true);
assert.equal(state.terrainSets.length, SMALL, 'all small edits applied');
let undoneSmall = 0;
for (;;) {
  const rev = state.revision;
  await undo();
  if (state.revision === rev) break;
  undoneSmall++;
}
assert.ok(undoneSmall > 0, 'at least one small edit is undoable');
let redone = 0;
for (;;) {
  const rev = state.revision;
  await redo();
  if (state.revision === rev) break;
  redone++;
}
const BUDGET = 96 * 1024 * 1024;
assert.ok(redone < SMALL, 'redo entries were trimmed to the budget (' + redone + ' of ' + SMALL + ' kept)');
assert.ok(redone * 3_000_000 <= BUDGET + 3_000_000, 'kept redo entries fit the character budget');
cover('redo entries counted toward the budget');

console.log('history-budget: ' + covered.join(', ') + ' (kept ' + undone + ' of ' + COUNT + ' edits under the character budget).');
