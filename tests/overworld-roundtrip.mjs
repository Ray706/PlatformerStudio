// OW27.1 / OW27.4: an overworld document must survive the same serialize/parse/
// normalize pipeline the editor uses for `.owproj` export and import. Paints
// tiles, serializes through serializeMap (the path behind Export .owproj), parses
// the JSON text, re-imports it, and compares structure and tile cells.
// Run: node tests/overworld-roundtrip.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

installEditorStubs();

globalThis.window ??= globalThis;

const state = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);
const { events } = await import(pathToFileURL(path.join(root, 'utils/events.js')).href);

const fixture = {
  id: 'overworld-rt', kind: 'overworld', name: 'Round Trip', width: 4, height: 3, tileSize: 16,
  layers: [
    { id: 'L1', name: 'Ground', type: 'tile', visible: true, solid: true, opacity: 1 },
    { id: 'L2', name: 'Decor', type: 'tile', visible: true, solid: false, opacity: 0.5 },
  ],
  nodes: [{ id: 'a', x: 0, y: 0, label: 'A' }, { id: 'b', x: 32, y: 16, label: 'B' }],
  connections: [{ id: 'c0', from: 'a', to: 'b', directed: false }],
  entities: [{ id: 'e1', x: 8, y: 8, type: 'marker', layerId: 'L1' }],
  prefabs: [{ id: 'p1', name: 'Stamp' }],
  playerNodeId: 'a',
};

state.commit('OVERWORLD_SET', fixture, false);
state.commit('OVERWORLD_TILE_DRAW', { layerId: 'L1', tx: 1, ty: 1, tileId: 'tile-grass' }, true);
state.commit('OVERWORLD_TILE_DRAW', { layerId: 'L2', tx: 3, ty: 2, tileId: 'tile-flower' }, true);

// Cells as tile ids, row-major, regardless of the storage format (typed or rows).
const cellsOf = layer => {
  const { width, height } = state.state.overworld;
  const out = [];
  for (let ty = 0; ty < height; ty++) for (let tx = 0; tx < width; tx++) {
    const value = Array.isArray(layer.data) ? layer.data[ty]?.[tx] : layer.data[ty * width + tx];
    out.push(typeof value === 'number' ? state.getTileIdFromIndex(value) : (value ?? null));
  }
  return out;
};
const summary = doc => ({
  nodes: doc.nodes, connections: doc.connections, entities: doc.entities,
  playerNodeId: doc.playerNodeId, width: doc.width, height: doc.height,
  layers: doc.layers.map(l => ({ id: l.id, type: l.type, solid: l.solid, opacity: l.opacity, cells: cellsOf(l) })),
});

const before = summary(state.state.overworld);
assert.equal(before.layers[0].cells[1 * 4 + 1], 'tile-grass', 'precondition: tile painted before export');

// Export exactly as editor/overworld.js does: serializeMap, then pick .overworld.
const data = await state.serializeMap(false);
const text = JSON.stringify({ version: 1, kind: 'overworld', projectId: 'p', overworld: data.overworld }, null, 2);

// Import exactly as editor/overworld.js does: parse, validate, normalize, set.
const parsed = JSON.parse(text);
const imported = parsed.overworld || (parsed.kind === 'overworld' ? parsed : null);
assert.ok(imported, 'exported file must contain an overworld document');
const issues = state.validateDocumentShape(imported, 'overworld').filter(issue => issue.severity === 'error');
assert.deepEqual(issues, [], 'exported overworld must pass the shared validator');
const migrated = state.normalizeDocument(imported, 'overworld');
assert.deepEqual(summary(migrated), before, 'import of the exported file must reproduce the document');

// Embedded project path: the same document survives deserializeMap.
state.commit('OVERWORLD_SET', fixture, false);
state.commit('OVERWORLD_TILE_DRAW', { layerId: 'L1', tx: 1, ty: 1, tileId: 'tile-grass' }, true);
const project = await state.serializeMap(false);
state.commit('OVERWORLD_SET', { ...fixture, nodes: [] }, false);
await state.deserializeMap(JSON.parse(JSON.stringify(project)), { origin: 'restore' });
assert.equal(state.state.overworld.nodes.length, 2, 'embedded overworld nodes must survive a project round trip');
assert.equal(cellsOf(state.state.overworld.layers[0])[5], 'tile-grass', 'embedded tile must survive a project round trip');

events.emit('noop');
console.log('Overworld round-trip tests passed.');
