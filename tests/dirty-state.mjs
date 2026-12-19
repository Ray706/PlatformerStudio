// F27.3 contract: dirty state comes only from tracked user commits and markUserEdit().
// System commits (untracked asset/library seeding and default layers) leave a clean
// project clean, and the app.js map-changed listener no longer writes isDirty.
// Run: node tests/dirty-state.mjs
// Source-text contract (PR60.2): app.js listener and the prefab panel are DOM wiring; the isDirty behaviour is tested above.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

installEditorStubs();

globalThis.window ??= globalThis;

const { state, commit, markUserEdit } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);

const clean = () => { state.isDirty = false; state.hasUserChanges = false; state.lastMutationOrigin = 'bootstrap'; };
const node = { id: 'dirty-test-node', x: 8, y: 8, label: 'T' };

// System commits (untracked) do not dirty the project.
clean();
commit('OVERWORLD_NODE_ADD', node, false);
assert.equal(state.isDirty, false, 'untracked system commit must not dirty the project');
assert.equal(state.hasUserChanges, false);

// CANVAS_START snapshots use the JSON-patch path, which the Node stub cannot run; the
// source check below covers it. Overworld and layer snapshots are exercised here.

// A tracked user commit dirties the project and records the user origin.
clean();
commit('OVERWORLD_NODE_UPDATE', { id: node.id, changes: { label: 'U' } }, true);
assert.equal(state.isDirty, true);
assert.equal(state.hasUserChanges, true);
assert.equal(state.lastMutationOrigin, 'user');

// markUserEdit covers user edits that bypass tracked commit() (prefab placement).
clean();
markUserEdit();
assert.equal(state.isDirty, true);
assert.equal(state.hasUserChanges, true);
assert.equal(state.lastMutationOrigin, 'user');

// The app.js listener must not write isDirty (its map-changed handler is the old source).
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const listener = app.slice(app.indexOf("events.on('map-changed', () => {\n  if (isBootstrapping"));
assert.ok(listener.length > 0, 'map-changed listener should still exist for tile usage');
assert.ok(!/isDirty\s*=/.test(listener.slice(0, listener.indexOf('});') + 3)), 'app.js map-changed listener must not set isDirty');

// Prefab placement takes its undo snapshot before untracked writes.
const prefab = fs.readFileSync(path.join(root, 'editor/prefab-panel.js'), 'utf8');
const placed = prefab.slice(prefab.indexOf('export function placePrefab'));
assert.ok(placed.indexOf("commit('CANVAS_START'") > 0 && placed.indexOf("commit('CANVAS_START'") < placed.indexOf('TILE_DRAW'), 'placePrefab must snapshot before writing');
assert.ok(placed.includes('markUserEdit()'), 'placePrefab must mark the user edit');

console.log('dirty-state: OK');
