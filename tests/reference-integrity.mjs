// F27.7: deleting a level must not leave silent dead links. Builds a two-level
// project with cross-level references (entity warps, a recording, the start screen,
// overworld nodes), deletes the target level through commit('LEVEL_DELETE'), and
// checks every reference is cleared or reassigned and validateOverworld reports no
// missing-level error. The history patch functions are stubbed as no-ops because this
// test covers reference repair only; undo of LEVEL_DELETE is not checked here.
// Run: node tests/reference-integrity.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

installEditorStubs({ jsonPatch: 'noop' });

globalThis.window ??= globalThis;

const store = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);
const { state, commit, validateOverworld } = store;

const level = (id, entities) => ({
  id, name: id, width: 2, height: 2, tileSize: 16, entities,
  layers: [{ id: id + '-L1', name: 'Ground', type: 'tile', visible: true, solid: true, data: [[null, null], [null, null]] }],
  narrativeNodes: [],
});

state.project.levels = [
  level('L1', [
    { id: 'e1', type: 'warp', x: 0, y: 0, props: { nextMapId: 'L2', levelId: 'L2' } },
    { id: 'e2', type: 'pair', x: 16, y: 0, props: { pairedEntityId: 'e9' } },
    { id: 'e3', type: 'pair', x: 32, y: 0, props: { pairedEntityId: 'e4' } },
    { id: 'e4', type: 'pair', x: 48, y: 0, props: { pairId: 'e3' } },
  ]),
  level('L2', [{ id: 'e9', type: 'warp', x: 0, y: 0, props: {} }]),
];
state.project.activeLevelId = 'L1';
state.project.recordings = [{ id: 'r1', name: 'Intro', levelId: 'L2' }];
state.project.projectId = state.project.projectId || 'ref-test';
state.map = state.project.levels[0];
state.startScreenConfig = { startLevelId: 'L2', recordingId: 'r1' };
state.overworld = {
  version: 1,
  width: 2, height: 2, tileSize: 16,
  layers: [],
  nodes: [
    { id: 'n1', x: 0, y: 0, levelId: 'L2', locked: false },
    { id: 'n2', x: 1, y: 0, levelId: 'L1', locked: false },
  ],
  connections: [{ id: 'c1', from: 'n1', to: 'n2' }],
  playerNodeId: 'n1',
  entities: [],
};

// Sanity: before the delete, every reference resolves.
assert.equal(state.project.levels[0].entities[0].props.nextMapId, 'L2');

commit('LEVEL_DELETE', 'L2');

const l1 = state.project.levels.find(l => l.id === 'L1');
assert.ok(l1, 'L1 should survive');
assert.equal(l1.entities[0].props.nextMapId, '', 'entity nextMapId should be cleared');
assert.equal(l1.entities[0].props.levelId, '', 'entity levelId should be cleared');
assert.equal(l1.entities[1].props.pairedEntityId, '', 'dangling pair should be cleared');
assert.equal(l1.entities[2].props.pairedEntityId, 'e4', 'valid pair must be kept');
assert.equal(l1.entities[3].props.pairId, 'e3', 'valid pair must be kept');

const recording = state.project.recordings.find(r => r.id === 'r1');
assert.equal(recording.levelId, null, 'recording should drop the deleted level');

assert.equal(state.startScreenConfig.startLevelId, 'L1', 'start level should fall back to a live level');
assert.equal(state.startScreenConfig.recordingId, 'r1', 'recording still exists and stays assigned');

const n1 = state.overworld.nodes.find(n => n.id === 'n1');
assert.equal(n1.levelId, '', 'node should drop the deleted level');
assert.equal(n1.locked, true, 'node linked to a deleted level should be locked');
assert.equal(state.overworld.nodes.find(n => n.id === 'n2').levelId, 'L1');

const issues = validateOverworld(state.overworld);
const missing = issues.filter(issue => issue.code === 'missing-level' || issue.code === 'missing-node-link');
assert.deepEqual(missing, [], 'no dead overworld links after delete');

// The start-level fallback must reference a live level in every case.
const liveIds = new Set(state.project.levels.map(l => l.id));
assert.ok(liveIds.has(state.startScreenConfig.startLevelId), 'start level must exist');

console.log('Reference integrity tests passed (LEVEL_DELETE clears entity, recording, start screen, and overworld links).');
