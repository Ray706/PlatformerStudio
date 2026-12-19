// Coalesced undo for rapid edits (PR29.1 history integrity).
// Typing in a number box fires one commit per keystroke; those commits must
// share one undo step, while a different field or a pause starts a new step.
// Loads the real editor/state.js in Node. Run: node tests/history-coalescing.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// JSON-patch library is only reached by the generic fallback; these commands never take it.
installEditorStubs();

globalThis.window ??= globalThis;

const { state, commit, undo } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);

const realNow = Date.now;
let fakeNow = 1_000_000;
Date.now = () => fakeNow;

// Seed one entity so ENTITY_UPDATE has a target.
commit('ENTITY_ADD', { id: 'e1', subtype: 'coin', x: 0, y: 0, props: { speed: 80 } }, false);
const speed = () => state.map.entities.find(entity => entity.id === 'e1')?.props?.speed;

// 1. Keystrokes inside the window collapse into one undo step.
commit('ENTITY_UPDATE', { id: 'e1', changes: { props: { speed: 1 } } });
fakeNow += 200;
commit('ENTITY_UPDATE', { id: 'e1', changes: { props: { speed: 12 } } });
fakeNow += 200;
commit('ENTITY_UPDATE', { id: 'e1', changes: { props: { speed: 120 } } });
assert.equal(speed(), 120);
await undo();
assert.equal(speed(), 80, 'one undo should restore the value from before the burst');

// 2. A pause longer than the window starts a new undo step.
commit('ENTITY_UPDATE', { id: 'e1', changes: { props: { speed: 50 } } });
fakeNow += 5000;
commit('ENTITY_UPDATE', { id: 'e1', changes: { props: { speed: 60 } } });
await undo();
assert.equal(speed(), 50, 'a pause should separate undo steps');
await undo();
assert.equal(speed(), 80);

// 3. Undo resets the burst: a new edit right after undo is its own step.
commit('MAP_SETTINGS_UPDATE', { name: 'A' });
fakeNow += 100;
commit('MAP_SETTINGS_UPDATE', { name: 'AB' });
await undo();
const beforeEdit = state.map.name;
commit('MAP_SETTINGS_UPDATE', { name: 'C' });
await undo();
assert.equal(state.map.name, beforeEdit, 'undo after a new edit should restore the pre-edit name');

// 4. A different field is never merged into the previous burst.
commit('MAP_SETTINGS_UPDATE', { name: 'X' });
fakeNow += 50;
commit('MAP_SETTINGS_UPDATE', { bgColor: '#123456' });
await undo();
assert.equal(state.map.name, 'X', 'changing a different field should start a new undo step');

Date.now = realNow;
console.log('History coalescing tests passed.');
