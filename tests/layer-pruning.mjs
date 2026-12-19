// PR34.13: pruning removes only empty, unreferenced layers from the preview and
// export payload, keeps the first layer of each document, and never mutates the
// input. Run: node tests/layer-pruning.mjs
import assert from 'node:assert/strict';
import { pruneEmptyLayers } from '../utils/layer-pruning.js';

const grid = (w, h, fill = 0) => Array.from({ length: h }, () => Array(w).fill(fill));
const layer = (id, name, type, data = null) => ({ id, name, type, visible: true, data });

function level(layers, entities = [], narrativeNodes = []) {
  return { id: 'lvl1', name: 'L1', width: 4, height: 3, layers, entities, narrativeNodes };
}
const wrap = (...levels) => ({ project: { levels }, overworld: null });

// 1. Empty tile layer after a kept first layer is removed; painted layer is kept.
{
  const doc = level([
    layer('a', 'Ground', 'tile', grid(4, 3, 1)),
    layer('b', 'Empty', 'tile', grid(4, 3, 0)),
    layer('c', 'Paint', 'tile', (() => { const g = grid(4, 3); g[1][2] = 5; return g; })()),
  ]);
  const { mapData, removed } = pruneEmptyLayers(wrap(doc));
  assert.deepEqual(mapData.project.levels[0].layers.map(l => l.id), ['a', 'c']);
  assert.equal(removed, 1);
}

// 2. Entity layer kept only when an entity points at it; decoration and mask too.
{
  const doc = level([
    layer('a', 'Ground', 'tile', grid(4, 3, 1)),
    layer('e1', 'Enemies', 'entity', null),
    layer('e2', 'Spare', 'entity', null),
    layer('d1', 'Deco', 'decoration', null),
    layer('m1', 'Mask', 'mask', grid(4, 3, 0)),
    layer('m2', 'Mask2', 'mask', (() => { const g = grid(4, 3); g[0][0] = 1; return g; })()),
  ], [{ id: 'x', layerId: 'e1', type: 'spike' }]);
  const { mapData } = pruneEmptyLayers(wrap(doc));
  assert.deepEqual(mapData.project.levels[0].layers.map(l => l.id), ['a', 'e1', 'm2']);
}

// 3. Script that mentions a layer name keeps it (case-insensitive); id too.
{
  const doc = level([
    layer('a', 'Ground', 'tile', grid(4, 3, 1)),
    layer('b', 'SecretRoom', 'tile', grid(4, 3, 0)),
    layer('c', 'Hidden', 'tile', grid(4, 3, 0)),
  ], [{ id: 'e', layerId: 'a', script: 'engine.getTile("secretroom", 0, 0)' }],
     [{ id: 'n', script: 'show(c)' }]);
  const { mapData } = pruneEmptyLayers(wrap(doc));
  assert.deepEqual(mapData.project.levels[0].layers.map(l => l.id), ['a', 'b', 'c'],
    'names and ids in any script keep the layer');
}

// 4. Index access in any script disables pruning for the whole payload.
{
  const doc = level([
    layer('a', 'Ground', 'tile', grid(4, 3, 1)),
    layer('b', 'Empty', 'tile', grid(4, 3, 0)),
  ], [{ id: 'e', layerId: 'a', script: 'engine.map.layers[1].data[0][0] = 9' }]);
  const { mapData, removed } = pruneEmptyLayers(wrap(doc));
  assert.equal(mapData.project.levels[0].layers.length, 2);
  assert.equal(removed, 0);
}

// 5. First layer is kept even when empty (engine getTile fallback).
{
  const doc = level([
    layer('a', 'Empty', 'tile', grid(4, 3, 0)),
    layer('b', 'Paint', 'tile', (() => { const g = grid(4, 3); g[0][0] = 2; return g; })()),
  ]);
  const { mapData } = pruneEmptyLayers(wrap(doc));
  assert.deepEqual(mapData.project.levels[0].layers.map(l => l.id), ['a', 'b']);
}

// 6. Typed (Int32Array) tile data is scanned correctly.
{
  const typed = new Int32Array(12); typed[7] = 3;
  const doc = level([
    layer('a', 'Ground', 'tile', new Int32Array(12).fill(1)),
    layer('b', 'Typed', 'tile', typed),
    layer('c', 'TypedEmpty', 'tile', new Int32Array(12)),
  ]);
  const { mapData } = pruneEmptyLayers(wrap(doc));
  assert.deepEqual(mapData.project.levels[0].layers.map(l => l.id), ['a', 'b']);
}

// 7. Overworld layers follow the same rule, and its scripts count.
{
  const owLayers = [
    layer('o1', 'Base', 'tile', grid(2, 2, 1)),
    layer('o2', 'Unused', 'tile', grid(2, 2, 0)),
    layer('o3', 'Scripted', 'tile', grid(2, 2, 0)),
  ];
  const payload = { project: { levels: [level([layer('a', 'Ground', 'tile', grid(4, 3, 1))])] },
    overworld: { width: 2, height: 2, layers: owLayers, entities: [], nodes: [{ id: 'n', script: 'go("Scripted")' }] } };
  const { mapData, removed } = pruneEmptyLayers(payload);
  assert.deepEqual(mapData.overworld.layers.map(l => l.id), ['o1', 'o3']);
  assert.equal(removed, 1);
}

// 8. Input is not mutated; no-op returns the same layer arrays.
{
  const doc = level([
    layer('a', 'Ground', 'tile', grid(4, 3, 1)),
    layer('b', 'Empty', 'tile', grid(4, 3, 0)),
  ]);
  const input = wrap(doc);
  const before = JSON.stringify(input);
  pruneEmptyLayers(input);
  assert.equal(JSON.stringify(input), before, 'input unchanged');
  const full = wrap(level([layer('a', 'Ground', 'tile', grid(4, 3, 1))]));
  const out = pruneEmptyLayers(full);
  assert.equal(out.removed, 0);
  assert.equal(out.mapData.project.levels[0].layers.length, 1);
}

// 9. Null input is passed through.
assert.deepEqual(pruneEmptyLayers(null), { mapData: null, removed: 0 });

console.log('layer-pruning: all checks passed');
