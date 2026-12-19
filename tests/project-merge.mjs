// Collaborative three-way merge (OW27.18). Run: node tests/project-merge.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { mergeSnapshots } = await import(pathToFileURL(path.join(root, 'utils/project-merge.js')).href);

const clone = value => JSON.parse(JSON.stringify(value));
const baseDoc = () => ({
  name: 'Map',
  width: 4,
  height: 1,
  playerNodeId: 'a',
  nodes: [
    { id: 'a', x: 0, y: 0, label: 'A' },
    { id: 'b', x: 32, y: 0, label: 'B' }
  ],
  connections: [{ id: 'e1', from: 'a', to: 'b' }],
  layers: [{ id: 'L1', type: 'tile', data: [0, 0, 0, 0] }],
  overworld: { theme: 'day' }
});

// 1. Independent tile edits on different cells both survive.
{
  const base = baseDoc();
  const local = clone(base); local.layers[0].data[0] = 7;
  const remote = clone(base); remote.layers[0].data[3] = 9;
  const { merged, conflictCount } = mergeSnapshots(base, local, remote);
  assert.deepEqual(merged.layers[0].data, [7, 0, 0, 9]);
  assert.equal(conflictCount, 0);
}

// 2. The same cell edited differently is a conflict; local value is kept and reported.
{
  const base = baseDoc();
  const local = clone(base); local.layers[0].data[1] = 5;
  const remote = clone(base); remote.layers[0].data[1] = 6;
  const { merged, conflicts, conflictCount } = mergeSnapshots(base, local, remote);
  assert.equal(merged.layers[0].data[1], 5, 'local value kept on conflict');
  assert.equal(conflictCount, 1);
  assert.ok(conflicts[0].includes('L1'), 'conflict path names the layer');
}

// 3. Remote adds a node while local moves another node: both changes apply.
{
  const base = baseDoc();
  const local = clone(base); local.nodes[0].x = 64;
  const remote = clone(base); remote.nodes.push({ id: 'c', x: 96, y: 0, label: 'C' });
  const { merged, conflictCount } = mergeSnapshots(base, local, remote);
  assert.equal(merged.nodes.find(n => n.id === 'a').x, 64);
  assert.ok(merged.nodes.some(n => n.id === 'c'), 'remote-added node is kept');
  assert.equal(conflictCount, 0);
}

// 4. Remote deletes a node that local left alone: the deletion applies.
{
  const base = baseDoc();
  const local = clone(base); local.nodes[0].label = 'Start';
  const remote = clone(base); remote.nodes = remote.nodes.filter(n => n.id !== 'b');
  const { merged, conflictCount } = mergeSnapshots(base, local, remote);
  assert.deepEqual(merged.nodes.map(n => n.id), ['a']);
  assert.equal(merged.nodes[0].label, 'Start');
  assert.equal(conflictCount, 0);
}

// 5. Local deletes a connection that remote left alone: local deletion survives.
{
  const base = baseDoc();
  const local = clone(base); local.connections = [];
  const remote = clone(base); remote.nodes[1].label = 'Bee';
  const { merged, conflictCount } = mergeSnapshots(base, local, remote);
  assert.deepEqual(merged.connections, []);
  assert.equal(merged.nodes.find(n => n.id === 'b').label, 'Bee');
  assert.equal(conflictCount, 0);
}

// 6. The same field changed on both sides is a conflict.
{
  const base = baseDoc();
  const local = clone(base); local.name = 'Local';
  const remote = clone(base); remote.name = 'Remote';
  const { merged, conflicts } = mergeSnapshots(base, local, remote);
  assert.equal(merged.name, 'Local');
  assert.deepEqual(conflicts, ['name']);
}

// 7. Remote resize (length change) applies when local did not change the layer.
{
  const base = baseDoc();
  const local = clone(base); local.overworld.theme = 'night';
  const remote = clone(base); remote.layers[0].data = [0, 0, 0, 0, 0, 0];
  const { merged, conflictCount } = mergeSnapshots(base, local, remote);
  assert.equal(merged.layers[0].data.length, 6);
  assert.equal(merged.overworld.theme, 'night');
  assert.equal(conflictCount, 0);
}

// 8. Both sides resizing differently is a conflict, not a silent overwrite.
{
  const base = baseDoc();
  const local = clone(base); local.layers[0].data = [1, 1];
  const remote = clone(base); remote.layers[0].data = [2, 2, 2];
  const { conflictCount } = mergeSnapshots(base, local, remote);
  assert.equal(conflictCount, 1);
}

// 9. Typed arrays keep their type through a merge.
{
  const base = { data: new Int32Array([0, 0, 0]) };
  const local = { data: new Int32Array([4, 0, 0]) };
  const remote = { data: new Int32Array([0, 0, 8]) };
  const { merged } = mergeSnapshots(base, local, remote);
  assert.ok(merged.data instanceof Int32Array);
  assert.deepEqual(Array.from(merged.data), [4, 0, 8]);
}

// 10. No base (first sync): differing values are conflicts, local is kept.
{
  const local = { a: 1 };
  const remote = { a: 2, b: 3 };
  const { merged, conflictCount } = mergeSnapshots(undefined, local, remote);
  assert.equal(merged.a, 1);
  assert.equal(conflictCount, 1);
}

// 11. Identical snapshots merge to themselves.
{
  const base = baseDoc();
  const { merged, conflictCount } = mergeSnapshots(base, clone(base), clone(base));
  assert.deepEqual(merged, base);
  assert.equal(conflictCount, 0);
}

console.log('project-merge: all checks passed');
