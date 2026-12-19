// F27.1 contract: every OVERWORLD_* command that commit() handles must be (a) covered
// here with a payload, (b) tracked for undo, (c) announced on the shared change events
// that autosave, collaboration and dirty-state use, and (d) reversible by undo.
// A new command without coverage fails the test. Loads the real editor/state.js.
// Run: node tests/overworld-contract.mjs
// Source-text contract (PR60.2): enumerates the OVERWORLD_* cases in the commit() switch so a new command cannot skip coverage.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

installEditorStubs();

globalThis.window ??= globalThis;

const { state, commit, undo, getCommitLog } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);
const { events } = await import(pathToFileURL(path.join(root, 'utils/events.js')).href);

// (a) The set of commands in the source. Read from the commit() switch.
// PR58.6: the commit() switch moved to editor/state-history.js; read both modules.
const source = ['editor/state.js', 'editor/state-history.js'].map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
const inSource = new Set([...source.matchAll(/case '(OVERWORLD_[A-Z_]+)':/g)].map(m => m[1]));

const fixture = () => ({
  id: 'overworld-test', kind: 'overworld', name: 'Map', width: 4, height: 3, tileSize: 16,
  layers: [
    { id: 'L1', name: 'Ground', type: 'tile', visible: true, solid: true, opacity: 1 },
    { id: 'L2', name: 'Decor', type: 'tile', visible: true, solid: false, opacity: 1 },
  ],
  nodes: [{ id: 'a', x: 0, y: 0, label: 'A' }, { id: 'b', x: 32, y: 0, label: 'B' }],
  connections: [{ id: 'c0', from: 'a', to: 'b', directed: true }],
  entities: [{ id: 'e1', x: 8, y: 8, type: 'marker' }],
  prefabs: [{ id: 'p1', name: 'Stamp' }],
  playerNodeId: 'a',
});

// Each case: optional untracked setup, then one tracked command.
const cases = {
  OVERWORLD_SET: { payload: () => fixture() },
  OVERWORLD_UPDATE: { payload: () => ({ name: 'Renamed' }) },
  OVERWORLD_TILE_DRAW: { payload: () => ({ layerId: 'L1', tx: 1, ty: 1, tileId: 'tile-x' }) },
  OVERWORLD_TILE_ERASE: { setup: [['OVERWORLD_TILE_DRAW', { layerId: 'L1', tx: 1, ty: 1, tileId: 'tile-x' }, false]],
    payload: () => ({ layerId: 'L1', tx: 1, ty: 1 }) },
  OVERWORLD_TILE_STROKE: { payload: () => ({ layerId: 'L1', cells: [{ tx: 1, ty: 1, tileId: 't' }, { tx: 2, ty: 1, tileId: 't' }] }) },
  OVERWORLD_ENTITY_ADD: { payload: () => ({ id: 'e2', x: 1, y: 2, type: 'marker' }) },
  OVERWORLD_ENTITY_UPDATE: { payload: () => ({ id: 'e1', changes: { x: 20 } }) },
  OVERWORLD_ENTITY_MOVE: { payload: () => ({ id: 'e1', changes: { x: 24, y: 16 } }) },
  OVERWORLD_ENTITY_DELETE: { payload: () => 'e1' },
  OVERWORLD_PREFAB_ADD: { payload: () => ({ id: 'p2', name: 'Other' }) },
  OVERWORLD_PREFAB_DELETE: { payload: () => 'p1' },
  OVERWORLD_LAYER_ADD: { payload: () => ({ name: 'Routes', type: 'tile' }) },
  OVERWORLD_LAYER_UPDATE: { payload: () => ({ id: 'L1', changes: { name: 'Ground 2' } }) },
  OVERWORLD_LAYER_DELETE: { payload: () => 'L2' },
  OVERWORLD_LAYER_MOVE: { payload: () => ({ from: 0, to: 1 }) },
  OVERWORLD_NODE_ADD: { payload: () => ({ id: 'c', x: 8, y: 8, label: 'C' }) },
  OVERWORLD_NODE_UPDATE: { payload: () => ({ id: 'a', changes: { label: 'AA' } }) },
  OVERWORLD_NODE_MOVE: { payload: () => ({ changes: [{ id: 'b', x: 64, y: 16 }] }) },
  OVERWORLD_NODE_DELETE: { payload: () => 'b' },
  OVERWORLD_CONNECTION_ADD: { setup: [['OVERWORLD_NODE_ADD', { id: 'c', x: 8, y: 8 }, false]],
    payload: () => ({ id: 'c1', from: 'b', to: 'a' }) },
  OVERWORLD_CONNECTION_DELETE: { payload: () => 'c0' },
  OVERWORLD_CONNECTION_UPDATE: { payload: () => ({ id: 'c0', changes: { directed: false, requires: 'a' } }) },
  OVERWORLD_PROGRESS_UPDATE: { payload: () => ({ playerNodeId: 'b', nodeId: 'a', cleared: true }) },
};

// (a) every source case has coverage, and no stale coverage remains.
assert.deepEqual([...inSource].sort(), Object.keys(cases).sort(),
  'every OVERWORLD_* case in commit() needs a contract case here (and vice versa)');

const changeLog = [];
const offChanged = events.on('overworld-changed', e => changeLog.push(['overworld-changed', e.action]));
const offMap = events.on('map-changed', () => changeLog.push(['map-changed']));

const results = [];
for (const [action, spec] of Object.entries(cases)) {
  // Start every case from the same known document.
  commit('OVERWORLD_SET', fixture(), false);
  for (const [setupAction, setupPayload, track] of spec.setup || []) commit(setupAction, setupPayload, track);

  const before = JSON.stringify(state.overworld);
  const historyBefore = state.revision;
  changeLog.length = 0;
  // (b) tracked: a user commit marks the document dirty and bumps the revision.
  state.isDirty = false;
  commit(action, spec.payload(), true);
  assert.ok(state.revision > historyBefore, action + ' should bump the revision');
  assert.equal(state.isDirty, true, action + ' should mark the document dirty');
  // (c) announced on the shared change events.
  assert.ok(changeLog.some(([name, act]) => name === 'overworld-changed' && act === action),
    action + ' should emit overworld-changed with its action');
  assert.ok(changeLog.some(([name]) => name === 'map-changed'), action + ' should emit map-changed');
  const after = JSON.stringify(state.overworld);
  // (d) undo restores the document exactly.
  await undo();
  assert.equal(JSON.stringify(state.overworld), before, action + ' undo should restore the document');
  // (e) F27.1 diagnostics: the command log records the tracked commit with its revision.
  const logged = getCommitLog().filter(entry => entry.action === action);
  assert.ok(logged.length > 0, action + ' should appear in getCommitLog()');
  const last = logged[logged.length - 1];
  assert.equal(last.tracked, true, action + ' log entry should be tracked');
  assert.equal(last.error, undefined, action + ' should not log an error');
  assert.ok(last.revision >= 1, action + ' log entry should carry the revision');
  results.push(action);
}

offChanged?.(); offMap?.();

// OW27.1 parity: the same shape validator accepts the level map and the overworld document.
const { validateDocumentShape } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);
commit('OVERWORLD_SET', fixture(), false);
const errorsOf = issues => issues.filter(issue => issue.severity === 'error');
assert.deepEqual(errorsOf(validateDocumentShape(state.map, 'level')), [], 'level map should pass the shared validator');
assert.deepEqual(errorsOf(validateDocumentShape(state.overworld, 'overworld')), [], 'overworld should pass the shared validator');
// OW27.1: a compact legacy document, once normalized, has no schema issues of any
// severity for either kind, so the normalizer and the declarative schema agree.
const { normalizeDocument } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);
const { validateDocumentSchema } = await import(pathToFileURL(path.join(root, 'utils/document-schema.js')).href);
const compact = { width: 3, height: 2, layers: [{ id: 'x', type: 'tile', data: [[null]] }] };
for (const kind of ['level', 'overworld']) {
  const normalized = normalizeDocument(structuredClone(compact), kind);
  assert.deepEqual(validateDocumentSchema(normalized, kind), [], kind + ' normalized document should have no schema issues');
}
// (e) The log is bounded: it never grows past its limit.
for (let i = 0; i < 230; i++) commit('OVERWORLD_UPDATE', { name: 'N' + i }, false);
assert.ok(getCommitLog().length <= 200, 'command log should stay within its limit');
// OW27.1: an entity whose layerId names no layer is repaired onto a live layer.
{
  const doc = normalizeDocument({
    id: 'lvl-x', name: 'Lvl', width: 2, height: 2,
    layers: [
      { id: 'L-main', name: 'Main', type: 'tile', data: [[0, 0], [0, 0]] },
      { id: 'L-ent', name: 'Entities', type: 'entity' }
    ],
    entities: [{ id: 'e-dangling', type: 'spawn', x: 1, y: 1, layerId: 'deleted-layer' }]
  }, 'level');
  assert.equal(doc.entities[0].layerId, 'L-ent', 'dangling entity layer should fall back to the live entity layer');
}

console.log('Overworld contract tests passed for ' + results.length + ' commands.');
