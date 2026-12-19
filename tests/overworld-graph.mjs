// OW27.14 contract: graph diagnostics, repair, and depth auto-layout for the
// overworld progression graph. Pure functions; no editor state is loaded.
// Run: node tests/overworld-graph.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { reachableNodeIds, analyzeGraph, repairGraph, autoLayoutNodes } =
  await import(pathToFileURL(path.join(root, 'utils/overworld-graph.js')).href);

const node = (id, over = {}) => ({ id, label: id, x: 0, y: 0, levelId: '', locked: false, cleared: false, ...over });
const edge = (id, from, to) => ({ id, from, to, directed: true });
const graph = (over = {}) => ({
  playerNodeId: 'a',
  nodes: [node('a'), node('b'), node('c')],
  connections: [edge('e1', 'a', 'b'), edge('e2', 'b', 'c')],
  ...over,
});

// Reachability follows direction and ignores disconnected nodes.
assert.deepEqual([...reachableNodeIds(graph())].sort(), ['a', 'b', 'c']);
assert.deepEqual([...reachableNodeIds(graph({ connections: [edge('e2', 'b', 'c')] }))], ['a']);
assert.equal(reachableNodeIds(graph({ playerNodeId: null })).size, 0);

// Orphaned levels and locked dead ends.
const withLevels = graph({ nodes: [node('a', { levelId: 'L1' }), node('b'), node('c', { locked: true })] });
const issues = analyzeGraph(withLevels, { levelIds: ['L1', 'L2'] });
assert.deepEqual(issues.map(i => i.code + ':' + (i.levelId || i.node.id)), ['orphaned-level:L2', 'locked-dead-end:c']);
// A locked node with an outgoing link is not a dead end.
assert.equal(analyzeGraph(graph({ nodes: [node('a'), node('b', { locked: true })], connections: [edge('e', 'b', 'a')] })).length, 0);
// Cleared locked nodes are not dead ends (progression already passed them).
assert.equal(analyzeGraph(graph({ nodes: [node('a'), node('b', { locked: true, cleared: true })], connections: [] })).filter(i => i.code === 'locked-dead-end').length, 0);

// Repair: dangling, self, and duplicate links are removed; positions and manual
// content survive; the start node is restored when it was deleted.
const dirty = graph({
  playerNodeId: 'gone',
  nodes: [node('a', { label: 'Start', x: 7 }), node('b', { levelId: 'missing' }), node('c')],
  connections: [edge('e1', 'a', 'b'), edge('e2', 'a', 'b'), edge('e3', 'b', 'b'), edge('e4', 'c', 'zzz'), edge('e5', 'b', 'c')],
});
const { document: fixed, fixes } = repairGraph(dirty, { levelIds: new Set(['L1']) });
assert.deepEqual(fixes.map(f => f.code), ['duplicate-link', 'self-link', 'dangling-link', 'invalid-start-node', 'missing-start-node', 'missing-level']);
assert.deepEqual(fixed.connections.map(c => c.id), ['e1', 'e5']);
assert.equal(fixed.playerNodeId, 'a');
assert.equal(fixed.nodes[0].label, 'Start');
assert.equal(fixed.nodes[0].x, 7);
assert.equal(fixed.nodes[1].levelId, '');
// The input document is never mutated.
assert.equal(dirty.connections.length, 5);
// A clean graph reports no fixes and is unchanged.
const clean = repairGraph(graph());
assert.deepEqual(clean.fixes, []);
assert.deepEqual(clean.document, graph());

// Auto-layout: columns follow depth from the start, unreachable nodes trail,
// pinned nodes keep their place, positions snap to the grid.
const layoutDoc = graph({
  nodes: [node('a'), node('b'), node('c'), node('d'), node('e', { pinned: true, x: 500, y: 500 })],
  connections: [edge('e1', 'a', 'b'), edge('e2', 'a', 'c'), edge('e3', 'b', 'd')],
});
const changes = autoLayoutNodes(layoutDoc, { spacing: 100, rowSpacing: 50, snap: 10, origin: { x: 30, y: 30 } });
const at = Object.fromEntries(changes.map(c => [c.id, [c.x, c.y]]));
assert.deepEqual(at.a, [30, 30]);
assert.deepEqual(at.b, [130, 30]);
assert.deepEqual(at.c, [130, 80]);
assert.deepEqual(at.d, [230, 30]);
assert.equal(at.e, undefined, 'pinned node must not move');
// Unreachable, unpinned nodes sit in the column after the deepest reachable one.
const floating = autoLayoutNodes(graph({ nodes: [node('a'), node('x')], connections: [] }), { spacing: 100, origin: { x: 0, y: 0 }, snap: 1 });
assert.deepEqual(floating.map(c => [c.id, c.x]), [['x', 100]], 'x should be placed in the trailing column');
// Layout is idempotent: applying its changes yields no further changes.
const applied = { ...layoutDoc, nodes: layoutDoc.nodes.map(n => ({ ...n, ...(changes.find(c => c.id === n.id) || {}) })) };
assert.deepEqual(autoLayoutNodes(applied, { spacing: 100, rowSpacing: 50, snap: 10, origin: { x: 30, y: 30 } }), []);

// OW27.13: a route requirement pointing at a deleted node is a warning and is repaired.
const requiring = graph({ connections: [{ ...edge('e1', 'a', 'b'), requires: 'gone' }, { ...edge('e2', 'b', 'c'), requires: 'a' }] });
assert.deepEqual(analyzeGraph(requiring).map(i => i.code + ':' + i.connectionId), ['dangling-requirement:e1']);
const repairedRequirement = repairGraph(requiring);
assert.deepEqual(repairedRequirement.fixes, [{ code: 'dangling-requirement', connectionId: 'e1' }]);
assert.equal(repairedRequirement.document.connections[0].requires, '');
assert.equal(repairedRequirement.document.connections[1].requires, 'a');

console.log('overworld-graph: OK');
