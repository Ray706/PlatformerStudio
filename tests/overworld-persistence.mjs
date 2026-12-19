// OW51.2: overworld persistence edge cases through the real engine template.
// Covers blocked localStorage (reads and writes throw), corrupt stored values, repeat
// clears, and two nodes that reference the same level. Run: node tests/overworld-persistence.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const source = (await readFile(pathModule.join(root, 'export/templates/slime-slick.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/rocky-roads-hazards.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-rules.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/recording.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-input.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-director.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-overworld.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-pixel-frog-obstacles.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-enemies.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-collisions.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-stomper.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-interactions.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-player.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-level.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-world-objects.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine.js.tpl'), 'utf8'))
  .replace(/^import .*;[ \t]*$/gm, '')
  .replace(/^\s*export\s+/gm, '');
const { Engine } = new Function('PhysicsCore', source + '\nreturn { Engine };')({
  EPSILON: 0.0001,
  rectsOverlap: () => false
});

// A (start, l1) -> B (l2) and A -> C (l3); B and C both point at level l2 too (shared level).
const authoredOverworld = () => ({
  enabled: true,
  playerNodeId: 'A',
  nodes: [
    { id: 'A', label: 'A', levelId: 'l1', x: 0, y: 0, locked: false },
    { id: 'B', label: 'B', levelId: 'l2', x: 10, y: 0, locked: true },
    { id: 'C', label: 'C', levelId: 'l2', x: 0, y: 10, locked: true }
  ],
  connections: [{ from: 'A', to: 'B' }, { from: 'A', to: 'C' }]
});

function makeEngine({ storage, stored = null } = {}) {
  const writes = [];
  const store = storage ?? {
    getItem: key => (key === 'k' ? stored : null),
    setItem: (key, value) => writes.push([key, value]),
    removeItem: () => {}
  };
  globalThis.localStorage = store;
  const ctx = {
    project: { levels: [{ id: 'l1' }, { id: 'l2' }, { id: 'l3' }] },
    levelProgressStorageKey: 'k',
    overworld: authoredOverworld(),
    _authoredUnlockedNodeIds: ['A'],
    overworldCursor: 0,
    overworldState: 'browsing',
    overworldTransition: null,
    overworldMode: true,
    gameState: 'overworld',
    keys: new Set(),
    isKeyDown() { return false; },
    switchLevel() { return true; },
    activeLevelId: 'l1'
  };
  ctx.loadClearedLevelIds = Engine.prototype.loadClearedLevelIds;
  ctx.clearedLevelIds = ctx.loadClearedLevelIds();
  ctx.refreshOverworldProgress = Engine.prototype.refreshOverworldProgress;
  ctx.markLevelCleared = Engine.prototype.markLevelCleared;
  ctx.refreshOverworldProgress();
  return { ctx, writes };
}

// Blocked storage: reads fall back to an empty set and the editor-free runtime still boots.
{
  const blocked = {
    getItem() { throw new DOMException('denied', 'SecurityError'); },
    setItem() { throw new DOMException('denied', 'SecurityError'); }
  };
  const { ctx } = makeEngine({ storage: blocked });
  assert.equal(ctx.clearedLevelIds.size, 0, 'blocked read yields no saved progress');
  assert.deepEqual([...ctx.overworldProgress.unlockedNodeIds], ['A'], 'only the start is open');

  // Blocked write: the in-session clear still unlocks successors and is not thrown.
  assert.doesNotThrow(() => ctx.markLevelCleared('l1'));
  assert.ok(ctx.clearedLevelIds.has('l1'), 'in-session clear is kept for this session');
  assert.ok(ctx.overworldProgress.unlockedNodeIds.has('B'), 'successor opens without storage');
}

// Corrupt stored values: non-JSON, non-array and unknown IDs are discarded.
for (const stored of ['{not json', '{"l1":true}', '"l1"', JSON.stringify(['ghost', 'l3-removed'])]) {
  const { ctx } = makeEngine({ stored });
  assert.equal(ctx.clearedLevelIds.size, 0, 'corrupt value ' + stored + ' yields no progress');
}
{
  const { ctx } = makeEngine({ stored: JSON.stringify(['l1', 'ghost', 42]) });
  assert.deepEqual([...ctx.clearedLevelIds], ['l1'], 'only valid saved level IDs are restored');
  assert.ok(ctx.overworldProgress.unlockedNodeIds.has('B'), 'restored clear reopens B');
}

// Repeat clear is a no-op: no second write and no re-derivation of progress.
{
  const { ctx, writes } = makeEngine();
  ctx.markLevelCleared('l1');
  ctx.markLevelCleared('l1');
  assert.equal(writes.length, 1, 'the second clear of the same level does not write');
  assert.equal(JSON.parse(writes[0][1]).length, 1, 'the saved set holds the level once');
}

// Shared level: clearing l2 marks both B and C cleared (each node reports the level clear).
{
  const { ctx } = makeEngine({ stored: JSON.stringify(['l1']) });
  ctx.markLevelCleared('l2');
  const byId = Object.fromEntries(ctx.overworld.nodes.map(n => [n.id, n]));
  assert.equal(byId.B.cleared, true, 'B reports cleared through its shared level');
  assert.equal(byId.C.cleared, true, 'C reports cleared through its shared level');
}

console.log('overworld-persistence: blocked storage, corrupt values, repeat clears and shared-level nodes passed');
