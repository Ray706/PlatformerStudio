// OW27.15: overworld runtime progression. Compiles the real engine template and checks
// that node state survives reloads (derived from the cleared set), that requirements and
// directed/undirected connections gate movement and unlocking, and that locked nodes
// cannot be entered, and that an in-session clear unlocks successors. Run: node tests/overworld-progress.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const source = (await readFile(pathModule.join(root, 'export/templates/slime-slick.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/rocky-roads-hazards.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-rules.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/recording.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-input.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-director.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-overworld.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-pixel-frog-obstacles.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-enemies.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-collisions.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-stomper.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-interactions.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-player.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-level.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-world-objects.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine.js.tpl'), 'utf8'))
  .replace(/^import .*;[ \t]*$/gm, '')
  .replace(/^\s*export\s+/gm, '');
const api = new Function('PhysicsCore', source + '\nreturn { Engine, resolveOverworldProgress, overworldEdgeIsOpen };')({
  EPSILON: 0.0001,
  rectsOverlap: () => false
});
const { Engine, resolveOverworldProgress } = api;

// Start A (unlocked). A->B plain, A->C needs D cleared, B-E undirected.
const overworld = {
  enabled: true,
  playerNodeId: 'A',
  nodes: [
    { id: 'A', label: 'A', levelId: 'l1', x: 0, y: 0, locked: false },
    { id: 'B', label: 'B', levelId: 'l2', x: 10, y: 0, locked: true },
    { id: 'C', label: 'C', levelId: 'l3', x: 0, y: 10, locked: true },
    { id: 'D', label: 'D', levelId: 'l4', x: 20, y: 10, locked: true },
    { id: 'E', label: 'E', levelId: 'l5', x: 10, y: 10, locked: true }
  ],
  connections: [
    { from: 'A', to: 'B' },
    { from: 'A', to: 'C', requires: 'D' },
    { from: 'B', to: 'E', directed: false }
  ]
};
const authored = new Set(overworld.nodes.filter(n => n.locked !== true).map(n => n.id));
const progressFor = cleared => resolveOverworldProgress(overworld, new Set(cleared), authored);
const unlocked = cleared => [...progressFor(cleared).unlockedNodeIds].sort().join(',');

// Fresh save: only the start is open.
assert.equal(unlocked([]), 'A', 'fresh save unlocks only the start');

// Clearing A opens B (plain edge). C stays closed because its requirement D is not cleared.
assert.equal(unlocked(['l1']), 'A,B', 'clearing the start opens its plain successor only');

// Requirement met: clearing A and D opens C.
assert.ok(unlocked(['l1', 'l4']).split(',').includes('C'), 'a requirement cleared opens the gated successor');

// Undirected edge opens from either end: clearing E (l5) opens B, clearing B opens E.
assert.ok(progressFor(['l5']).unlockedNodeIds.has('B'), 'undirected edge opens its other end from E');
assert.ok(!progressFor(['l5']).unlockedNodeIds.has('C'), 'unrelated locked node stays locked');
assert.ok(progressFor(['l2']).unlockedNodeIds.has('E'), 'undirected edge opens E from B');

// Persisted progress: the same cleared set always derives the same state (no in-memory drift).
assert.equal(unlocked(['l1']), unlocked(['l1']), 'derivation is stable across reloads');

// Engine integration: a minimal context drives the real methods.
function makeEngine(cleared) {
  const ctx = {
    overworld: JSON.parse(JSON.stringify(overworld)),
    clearedLevelIds: new Set(cleared),
    _authoredUnlockedNodeIds: [...authored],
    overworldCursor: 0,
    overworldState: 'browsing',
    overworldTransition: null,
    overworldMode: true,
    gameState: 'overworld',
    keys: new Set(),
    isKeyDown(key) { return this.keys.has(key); },
    switchLevel(id) { this.switched = id; return true; }
  };
  ctx.refreshOverworldProgress = Engine.prototype.refreshOverworldProgress;
  ctx.refreshOverworldProgress();
  return ctx;
}
const tap = (ctx, key, dt = 0.016) => {
  ctx.keys = new Set([key]);
  Engine.prototype.updateOverworld.call(ctx, dt);
  ctx.keys = new Set();
  Engine.prototype.updateOverworld.call(ctx, dt); // releases the move/action lock
};

// refresh writes node.locked and node.cleared on the runtime copy.
{
  const ctx = makeEngine(['l1']);
  const byId = Object.fromEntries(ctx.overworld.nodes.map(n => [n.id, n]));
  assert.equal(byId.A.cleared, true);
  assert.equal(byId.B.locked, false, 'refresh unlocks B after A is cleared');
  assert.equal(byId.C.locked, true, 'refresh keeps C locked behind its requirement');
}

// Restart derivation: after progress (A and D cleared, C open), a restart restores the authored
// overworld and an empty cleared set. Refresh must re-lock everything except the start.
{
  const ctx = makeEngine(['l1', 'l4']);
  assert.equal(ctx.overworld.nodes.find(n => n.id === 'C').locked, false, 'C is open before restart');
  ctx.overworld = JSON.parse(JSON.stringify(overworld)); // authored state, as _initialOverworldState
  ctx.clearedLevelIds = new Set();
  Engine.prototype.refreshOverworldProgress.call(ctx);
  const byId = Object.fromEntries(ctx.overworld.nodes.map(n => [n.id, n]));
  assert.equal(byId.A.cleared, false, 'restart clears the cleared flag');
  assert.equal(byId.C.locked, true, 'restart re-locks C');
  assert.equal(byId.B.locked, true, 'restart re-locks B');
  assert.deepEqual([...ctx.overworldProgress.unlockedNodeIds], ['A'], 'restart leaves only the start open');
}

// Locked nodes cannot be selected by movement.
{
  const ctx = makeEngine([]);
  tap(ctx, 'right');
  assert.equal(ctx.overworldCursor, 0, 'cursor does not move onto locked B');
}

// Clearing A lets the cursor move to B; then action enters B's level.
{
  const ctx = makeEngine(['l1']);
  tap(ctx, 'right');
  assert.equal(ctx.overworld.nodes[ctx.overworldCursor].id, 'B', 'cursor moves onto unlocked B');
  tap(ctx, 'action');
  assert.ok(ctx.overworldTransition && ctx.overworldTransition.levelId === 'l2', 'action on unlocked B starts its level');
  Engine.prototype.updateOverworld.call(ctx, 0.5);
  assert.equal(ctx.switched, 'l2', 'transition timer enters the level through switchLevel');
  assert.equal(ctx.overworldMode, false);
}

// Action on a locked node never starts a level.
{
  const ctx = makeEngine([]);
  ctx.overworldCursor = 2; // C
  tap(ctx, 'action');
  assert.equal(ctx.overworldTransition, null, 'locked C cannot be entered');
}

// Directed edge: B->A is not followed backwards when the edge is A->B only.
{
  const ctx = makeEngine(['l1']);
  ctx.overworldCursor = 1; // B
  tap(ctx, 'left');
  assert.equal(ctx.overworldCursor, 1, 'a directed edge is not crossed backwards');
}

// Undirected edge: from B, E is reachable once B is cleared.
{
  const ctx = makeEngine(['l1', 'l2']);
  ctx.overworldCursor = 1; // B
  tap(ctx, 'down');
  assert.equal(ctx.overworld.nodes[ctx.overworldCursor].id, 'E', 'undirected edge is crossed from B to E');
}

// In-session completion: markLevelCleared unlocks the successor without a reload, and the
// cursor can move onto it (the completion path calls markLevelCleared).
{
  globalThis.localStorage ??= { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const ctx = makeEngine([]);
  ctx.levelProgressStorageKey = 'overworld-progress-test';
  Engine.prototype.markLevelCleared.call(ctx, 'l1');
  assert.ok(ctx.clearedLevelIds.has('l1'), 'level is recorded as cleared');
  assert.equal(ctx.overworld.nodes[0].cleared, true, 'start node reports cleared after the in-session clear');
  tap(ctx, 'right');
  assert.equal(ctx.overworld.nodes[ctx.overworldCursor].id, 'B', 'node unlocked by an in-session clear is reachable');
}

console.log('overworld-progress: all checks passed');
