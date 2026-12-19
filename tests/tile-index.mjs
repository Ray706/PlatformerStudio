// Tests for utils/tile-index.js (PR29.2).
import assert from 'node:assert/strict';
import { findTileById, countTileUsage } from '../utils/tile-index.js';

const tiles = [
  { id: 'a', sx: 0, sy: 0 },
  { id: 'b', sx: 16, sy: 0 },
  { id: 'a', sx: 99, sy: 99 }, // duplicate: first match wins, like Array#find
];

assert.equal(findTileById(tiles, 'a'), tiles[0]);
assert.equal(findTileById(tiles, 'b'), tiles[1]);
assert.equal(findTileById(tiles, 'missing'), undefined);
assert.equal(findTileById(null, 'a'), undefined);
assert.equal(findTileById(tiles, ''), undefined);

// Replacing a slot in place (same length) must not return the stale object.
tiles[1] = { id: 'c', sx: 32, sy: 0 };
assert.equal(findTileById(tiles, 'b'), undefined);
assert.equal(findTileById(tiles, 'c'), tiles[1]);

// Growing the list rebuilds the index.
tiles.push({ id: 'd', sx: 48, sy: 0 });
assert.equal(findTileById(tiles, 'd'), tiles[3]);

// Usage: typed layers resolve palette indexes; array layers count IDs directly.
const typedDoc = {
  width: 2, height: 2,
  layers: [{ type: 'tile', data: Int32Array.from([1, 1, 2, 0]) }, { type: 'entity', data: [] }],
};
const resolve = index => ({ 1: 'a', 2: 'b' })[index] ?? null;
assert.deepEqual(countTileUsage(typedDoc, { revision: 1, resolveTileId: resolve }), { a: 2, b: 1 });

const arrayDoc = { width: 2, height: 1, layers: [{ type: 'tile', data: [['x', null]] }] };
assert.deepEqual(countTileUsage(arrayDoc, { revision: 1 }), { x: 1 });

// Cached per revision: the same object is returned until the revision changes.
const first = countTileUsage(typedDoc, { revision: 2, resolveTileId: resolve });
assert.equal(countTileUsage(typedDoc, { revision: 2, resolveTileId: resolve }), first);
typedDoc.layers[0].data[3] = 2;
assert.equal(countTileUsage(typedDoc, { revision: 2, resolveTileId: resolve }), first, 'stale until the revision bumps');
assert.deepEqual(countTileUsage(typedDoc, { revision: 3, resolveTileId: resolve }), { a: 2, b: 2 });

console.log('Tile index tests passed.');
