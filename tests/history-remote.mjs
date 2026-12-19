// OW27.18: after a remote state is applied, clearHistory() empties undo and redo, so undo
// cannot revert the peer's work. Run: node tests/history-remote.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

installEditorStubs();

globalThis.window ??= globalThis;

const { state, commit, undo, redo, clearHistory } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);

const nodeIds = () => (state.overworld.nodes || []).map(node => node.id);

// Control: with history intact, undo reverts a tracked local edit.
commit('OVERWORLD_NODE_ADD', { id: 'hist-a', x: 8, y: 8, label: 'A' }, true);
assert.ok(nodeIds().includes('hist-a'));
await undo();
assert.equal(nodeIds().includes('hist-a'), false, 'undo reverts the local node add');
await redo();
assert.ok(nodeIds().includes('hist-a'));

// A remote apply clears history. An edit made before the clear is no longer undoable, so
// an undo after the remote apply cannot roll back to a state that predates the peer's work.
commit('OVERWORLD_NODE_ADD', { id: 'hist-local', x: 16, y: 16, label: 'L' }, true);
clearHistory();
await undo();
assert.ok(nodeIds().includes('hist-local'), 'undo after clearHistory leaves pre-clear edits in place');

// Redo stack is cleared too.
commit('OVERWORLD_NODE_ADD', { id: 'hist-c', x: 32, y: 32, label: 'C' }, true);
await undo();
clearHistory();
await redo();
assert.equal(nodeIds().includes('hist-c'), false, 'cleared redo stack does not restore edits');

console.log('history-remote: all checks passed');
