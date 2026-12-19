// OW27.20: HTML overworld-to-level transitions. Compiles the real engine template (the same
// harness as tests/overworld-progress.mjs) and drives the real updateOverworld, switchLevel and
// enterOverworld methods through: the 0.18s node-entry timer, held-action lock, the cutscene
// deferral, the missing-level error recovery path, and returning to the overworld node.
// Run: node tests/overworld-transitions.mjs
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

const TIMER = 0.18;

// A (unlocked start, level l1), B (unlocked, level l2), C (unlocked, no level), D (unlocked, level ghost-missing).
const overworld = () => ({
  enabled: true,
  playerNodeId: 'A',
  nodes: [
    { id: 'A', label: 'A', levelId: 'l1', x: 0, y: 0, locked: false },
    { id: 'B', label: 'B', levelId: 'l2', x: 10, y: 0, locked: false },
    { id: 'C', label: 'C', x: 20, y: 0, locked: false },
    { id: 'D', label: 'D', levelId: 'missing-level', x: 30, y: 0, locked: false }
  ],
  connections: [
    { from: 'A', to: 'B' },
    { from: 'B', to: 'C' },
    { from: 'C', to: 'D' }
  ]
});

function makeOverworldCtx({ levels = ['l1', 'l2'], switchResult = true } = {}) {
  const ctx = {
    overworld: overworld(),
    clearedLevelIds: new Set(['l1']),
    _authoredUnlockedNodeIds: ['A', 'B', 'C', 'D'],
    overworldCursor: 0,
    overworldState: 'browsing',
    overworldTransition: null,
    overworldMode: true,
    gameState: 'overworld',
    keys: new Set(),
    switches: [],
    isKeyDown(key) { return this.keys.has(key); },
    switchLevel(id) { this.switches.push(id); return switchResult; }
  };
  ctx.refreshOverworldProgress = Engine.prototype.refreshOverworldProgress;
  ctx.refreshOverworldProgress();
  ctx.levelIds = levels;
  return ctx;
}

const step = (ctx, dt, keys = []) => {
  ctx.keys = new Set(keys);
  Engine.prototype.updateOverworld.call(ctx, dt);
};
const tap = (ctx, key, dt = 0.016) => {
  step(ctx, dt, [key]);
  step(ctx, dt, []); // releases the move/action lock
};

// 1. Entering an unlocked node: state flips to loading, the level is entered only after the timer.
{
  const ctx = makeOverworldCtx();
  ctx.overworldCursor = 1; // B
  step(ctx, 0.016, ['action']);
  assert.equal(ctx.overworldState, 'loading', 'entering a node shows the loading state');
  assert.deepEqual(
    { nodeId: ctx.overworldTransition.nodeId, levelId: ctx.overworldTransition.levelId },
    { nodeId: 'B', levelId: 'l2' },
    'transition payload names the node and its level'
  );
  assert.ok(Math.abs(ctx.overworldTransition.timer - (TIMER - 0.016)) < 1e-9, 'timer starts at 0.18s and loses the frame delta');
  step(ctx, 0.1, []);
  assert.deepEqual(ctx.switches, [], 'level is not entered before the timer ends');
  assert.equal(ctx.overworldMode, true, 'overworld stays active while the transition waits');
  step(ctx, 0.1, []);
  assert.deepEqual(ctx.switches, ['l2'], 'timer end enters the node level once');
  assert.equal(ctx.overworldMode, false, 'overworld is left when the level is entered');
  assert.equal(ctx.overworldTransition, null, 'transition is cleared after it fires');
}

// 2. Held action fires exactly one transition; the lock releases only when action is released.
{
  const ctx = makeOverworldCtx();
  ctx.overworldCursor = 1;
  for (let i = 0; i < 30; i++) step(ctx, 0.016, ['action']);
  assert.deepEqual(ctx.switches, ['l2'], 'holding action does not re-trigger the transition');
}

// 3. A node without a level never starts a transition (C has no levelId).
{
  const ctx = makeOverworldCtx();
  ctx.overworldCursor = 2; // C
  tap(ctx, 'action');
  assert.equal(ctx.overworldTransition, null, 'a node without a level does not transition');
  assert.equal(ctx.overworldState, 'browsing');
}

// 4. Missing level: the failed load returns to the overworld on the node with an error state.
{
  const ctx = makeOverworldCtx({ switchResult: false });
  ctx.overworldCursor = 3; // D, levelId missing
  step(ctx, 0.016, ['action']);
  step(ctx, TIMER + 0.01, []);
  assert.deepEqual(ctx.switches, ['missing-level'], 'the failed level is attempted once');
  assert.equal(ctx.overworldMode, true, 'failed load stays in the overworld');
  assert.equal(ctx.overworldState, 'error', 'failed load shows the recoverable error state');
  assert.equal(ctx.gameState, 'overworld');
  assert.equal(ctx.overworldCursor, 3, 'cursor is returned to the node that failed');
  assert.equal(ctx.overworldTransition, null);
}

// 5. Error state: movement is ignored, action or jump recovers to browsing, and the node can be retried.
{
  const ctx = makeOverworldCtx({ switchResult: false });
  ctx.overworldCursor = 3;
  ctx.overworldState = 'error';
  tap(ctx, 'left');
  assert.equal(ctx.overworldCursor, 3, 'error state ignores movement');
  tap(ctx, 'action');
  assert.equal(ctx.overworldState, 'browsing', 'action dismisses the error');
  assert.equal(ctx.overworldTransition, null, 'dismissing the error does not start a transition');
  ctx.overworldState = 'error';
  tap(ctx, 'jump');
  assert.equal(ctx.overworldState, 'browsing', 'jump also dismisses the error');
  assert.equal(ctx.overworldTransition, null, 'jump in error state does not start a transition');
}

// 6. switchLevel on success moves the engine into level play and clears the overworld transition.
{
  const ctx = makeOverworldCtx();
  const stubs = {
    project: { levels: [{ id: 'l2', width: 1, height: 1 }] },
    recording: { mode: 'idle' },
    audio: { play() {}, setBackgroundMusic() {} },
    playLevelCutscene: () => false,
    hideRestartModal() {},
    applyLevelViewport() {},
    getGravityDirection: () => ({ x: 0, y: 1 }),
    initEntities() {},
    updateUI() {},
    overworldTransition: { nodeId: 'B', levelId: 'l2', timer: 0 }
  };
  Object.assign(ctx, stubs);
  assert.equal(Engine.prototype.switchLevel.call(ctx, 'l2'), true, 'a known level loads');
  assert.equal(ctx.activeLevelId, 'l2');
  assert.equal(ctx.gameState, 'playing');
  assert.equal(ctx.overworldState, 'level');
  assert.equal(ctx.overworldTransition, null, 'switchLevel clears the pending transition');
}

// 7. switchLevel with an unknown id fails without changing the active level.
{
  const ctx = makeOverworldCtx();
  ctx.project = { levels: [{ id: 'l1' }] };
  ctx.activeLevelId = 'l1';
  assert.equal(Engine.prototype.switchLevel.call(ctx, 'nope'), false);
  assert.equal(ctx.activeLevelId, 'l1', 'active level is unchanged after a failed switch');
  assert.equal(ctx.overworldState, 'error');
  assert.equal(ctx.gameState, 'overworld');
}

// 8. A level cutscene defers the switch: the level loads only when the cutscene completes.
{
  const ctx = makeOverworldCtx();
  let deferred = null;
  Object.assign(ctx, {
    project: { levels: [{ id: 'l2' }] },
    activeLevelId: 'l1',
    recording: { mode: 'idle' },
    audio: { play() {}, setBackgroundMusic() {} },
    playLevelCutscene: onComplete => { deferred = onComplete; return true; },
    hideRestartModal() {}
  });
  assert.equal(Engine.prototype.switchLevel.call(ctx, 'l2'), true, 'a cutscene takes over the switch');
  assert.equal(ctx.activeLevelId, 'l1', 'level is not entered while the cutscene plays');
  assert.equal(typeof deferred, 'function', 'cutscene holds the switch callback');
  // The cutscene completes; the callback re-enters through switchLevel with skipCutscene.
  ctx.switchLevel = function (id, opts) { return Engine.prototype.switchLevel.call(this, id, opts); };
  ctx.playLevelCutscene = () => false;
  ctx.applyLevelViewport = () => {};
  ctx.getGravityDirection = () => ({ x: 0, y: 1 });
  ctx.initEntities = () => {};
  ctx.updateUI = () => {};
  deferred();
  assert.equal(ctx.activeLevelId, 'l2', 'completing the cutscene enters the level');
  assert.equal(ctx.gameState, 'playing');
}

// 9. Returning from a completed level: enterOverworld selects the node and resets locks.
{
  const ctx = makeOverworldCtx();
  ctx.overworldMode = false;
  ctx.gameState = 'playing';
  ctx.overworldState = 'level';
  ctx._overworldActionLock = true;
  ctx._overworldMoveLock = true;
  Engine.prototype.enterOverworld.call(ctx, 'B');
  assert.equal(ctx.overworldMode, true);
  assert.equal(ctx.overworldState, 'browsing');
  assert.equal(ctx.gameState, 'overworld');
  assert.equal(ctx.overworldCursor, 1, 'cursor lands on the completed node');
  assert.equal(ctx._overworldActionLock, false, 'action lock is released on return');
  assert.equal(ctx._overworldMoveLock, false, 'move lock is released on return');
}

// 10. enterOverworld with an unknown node keeps the cursor where it was.
{
  const ctx = makeOverworldCtx();
  ctx.overworldCursor = 2;
  Engine.prototype.enterOverworld.call(ctx, 'ghost');
  assert.equal(ctx.overworldCursor, 2, 'unknown node id leaves the cursor unchanged');
  assert.equal(ctx.overworldMode, true);
}

// 11. Full round trip in one runtime: enter B, the level loads, the level completes and returns to B.
{
  const ctx = makeOverworldCtx();
  ctx.overworldCursor = 1;
  step(ctx, 0.016, ['action']);
  step(ctx, TIMER, []);
  assert.deepEqual(ctx.switches, ['l2']);
  // The engine's switchLevel would now run; model the return the completion path performs.
  ctx.overworldMode = false;
  ctx.gameState = 'playing';
  Engine.prototype.enterOverworld.call(ctx, 'B');
  assert.equal(ctx.overworldCursor, 1, 'return lands on B');
  assert.equal(ctx.overworldState, 'browsing');
  step(ctx, 0.016, []);
  assert.equal(ctx.overworldTransition, null, 'no stale transition after returning');
}

console.log('overworld-transitions: all checks passed');

// OW51: long routes used to fail the score > -20 distance cutoff.
for (const distance of [64, 128, 512]) {
  const ctx = makeOverworldCtx();
  ctx.overworld.nodes[1].x = distance;
  step(ctx, 0.016, ['right', 'action']);
  assert.equal(ctx.overworldCursor, 1, 'connected route is traversable at distance ' + distance);
  assert.equal(ctx.overworldTransition.nodeId, 'B', 'same-frame action enters newly selected node');
}
console.log('OW51 long-route and same-frame entry regressions passed');
